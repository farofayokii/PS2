import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Session signing key stays strictly in server memory (process.env override supported).
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 32
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 4 * 60 * 60 * 1000; // 4 hours
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
const SCRYPT_KEY_LEN = 64;

interface StoredCredential {
  username: string;
  salt: string;
  hash: string;
}

interface RateLimitEntry {
  attempts: number;
  lockedUntil: number;
}

// One-time claimed fallback credential kept in server memory only when env vars are unset.
let claimedCredential: StoredCredential | null = null;
const failedAttemptsByIp = new Map<string, RateLimitEntry>();

function hashSecret(value: string, saltHex: string): Buffer {
  return crypto.scryptSync(value, Buffer.from(saltHex, 'hex'), SCRYPT_KEY_LEN);
}

function getEnvCredential(): { username: string; password: string } | null {
  const username = (process.env.ADMIN_USERNAME || '').trim();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!username || !password) return null;
  return { username, password };
}

function isGateConfigured(): boolean {
  return getEnvCredential() !== null || claimedCredential !== null;
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = crypto.createHash('sha256').update(a).digest();
  const bufB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyPasswordHash(password: string, cred: StoredCredential): boolean {
  const derived = hashSecret(password, cred.salt);
  const stored = Buffer.from(cred.hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function signSessionToken(username: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: username,
      exp: Date.now() + TOKEN_TTL_MS,
      nonce: crypto.randomBytes(12).toString('hex'),
    }),
    'utf8',
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): { valid: boolean; username?: string } {
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };
  const [payload, sig] = parts;
  if (!payload || !sig) return { valid: false };

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { valid: false };
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: unknown;
      exp?: unknown;
    };
    if (
      typeof decoded.sub !== 'string' ||
      typeof decoded.exp !== 'number' ||
      Date.now() > decoded.exp
    ) {
      return { valid: false };
    }
    return { valid: true, username: decoded.sub };
  } catch {
    return { valid: false };
  }
}

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function checkRateLimit(ip: string): { blocked: boolean; retryAfterSec: number } {
  const entry = failedAttemptsByIp.get(ip);
  if (!entry) return { blocked: false, retryAfterSec: 0 };
  if (entry.lockedUntil > Date.now()) {
    return {
      blocked: true,
      retryAfterSec: Math.ceil((entry.lockedUntil - Date.now()) / 1000),
    };
  }
  if (entry.lockedUntil !== 0 && entry.lockedUntil <= Date.now()) {
    failedAttemptsByIp.delete(ip);
  }
  return { blocked: false, retryAfterSec: 0 };
}

function recordFailedAttempt(ip: string): { locked: boolean; remaining: number } {
  const current = failedAttemptsByIp.get(ip) || { attempts: 0, lockedUntil: 0 };
  const nextAttempts = current.attempts + 1;
  if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
    failedAttemptsByIp.set(ip, {
      attempts: nextAttempts,
      lockedUntil: Date.now() + LOCKOUT_MS,
    });
    return { locked: true, remaining: 0 };
  }
  failedAttemptsByIp.set(ip, { attempts: nextAttempts, lockedUntil: 0 });
  return { locked: false, remaining: MAX_FAILED_ATTEMPTS - nextAttempts };
}

function clearRateLimit(ip: string): void {
  failedAttemptsByIp.delete(ip);
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (typeof header !== 'string') return null;
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 && token.length <= 1024 ? token : null;
}

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '16kb' }));

// Security headers for API responses
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

app.get('/api/admin-gate/status', (_req: Request, res: Response) => {
  res.json({
    configured: isGateConfigured(),
    source: getEnvCredential() ? 'env' : claimedCredential ? 'claimed' : 'unconfigured',
  });
});

app.post('/api/admin-gate/setup', (req: Request, res: Response) => {
  // Never allow overriding configured env vars or an already-claimed credential.
  if (isGateConfigured()) {
    res.status(409).json({
      error: 'A credencial administrativa já foi configurada.',
    });
    return;
  }

  const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

  if (rawUsername.length < 3 || rawUsername.length > 40 || !/^[a-zA-Z0-9._-]+$/.test(rawUsername)) {
    res.status(400).json({
      error: 'Informe um usuário válido (3 a 40 caracteres, sem espaços).',
    });
    return;
  }

  if (rawPassword.length < 4 || rawPassword.length > 128) {
    res.status(400).json({
      error: 'A senha deve ter entre 4 e 128 caracteres.',
    });
    return;
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashSecret(rawPassword, salt).toString('hex');
  claimedCredential = {
    username: rawUsername.toLowerCase(),
    salt,
    hash,
  };

  const token = signSessionToken(claimedCredential.username);
  res.status(201).json({
    token,
    username: claimedCredential.username,
    expiresInMs: TOKEN_TTL_MS,
  });
});

app.post('/api/admin-gate/verify', (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const limitStatus = checkRateLimit(ip);
  if (limitStatus.blocked) {
    res.status(429).json({
      error: `Muitas tentativas incorretas. Aguarde ${Math.ceil(limitStatus.retryAfterSec / 60)} minuto(s) e tente novamente.`,
      retryAfterSec: limitStatus.retryAfterSec,
    });
    return;
  }

  if (!isGateConfigured()) {
    res.status(409).json({
      error: 'Configure o usuário e a senha inicial antes de entrar.',
    });
    return;
  }

  const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
  const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!rawUsername || !rawPassword || rawUsername.length > 64 || rawPassword.length > 128) {
    res.status(400).json({ error: 'Preencha usuário e senha.' });
    return;
  }

  const envCred = getEnvCredential();
  let matched = false;
  let verifiedUsername = '';

  if (envCred) {
    const userOk = safeEqualStrings(rawUsername.toLowerCase(), envCred.username.toLowerCase());
    const passOk = safeEqualStrings(rawPassword, envCred.password);
    matched = userOk && passOk;
    verifiedUsername = envCred.username.toLowerCase();
  } else if (claimedCredential) {
    const userOk = safeEqualStrings(rawUsername.toLowerCase(), claimedCredential.username);
    const passOk = verifyPasswordHash(rawPassword, claimedCredential);
    matched = userOk && passOk;
    verifiedUsername = claimedCredential.username;
  }

  if (!matched) {
    const status = recordFailedAttempt(ip);
    if (status.locked) {
      res.status(429).json({
        error: 'Muitas tentativas incorretas. Acesso bloqueado temporariamente por 15 minutos.',
      });
      return;
    }
    res.status(401).json({
      error: `Usuário ou senha incorretos. Tentativas restantes: ${status.remaining}.`,
    });
    return;
  }

  clearRateLimit(ip);
  const token = signSessionToken(verifiedUsername);
  res.json({
    token,
    username: verifiedUsername,
    expiresInMs: TOKEN_TTL_MS,
  });
});

app.get('/api/admin-gate/session', (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ valid: false });
    return;
  }
  const result = verifySessionToken(token);
  if (!result.valid) {
    res.status(401).json({ valid: false });
    return;
  }
  res.json({ valid: true, username: result.username });
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[OSG] Server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
