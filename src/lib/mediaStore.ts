import { useEffect, useState } from 'react';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

const MEDIA_COLLECTION = 'media_assets';
const MEDIA_PREFIX = 'media://';
const MAX_DATA_URL_CHARS = 780_000;

// In-memory cache prevents duplicate Firestore reads during a session
const memoryCache = new Map<string, string>();
const inflightRequests = new Map<string, Promise<string>>();

export function isMediaRef(url?: string | null): boolean {
  return Boolean(url && url.startsWith(MEDIA_PREFIX));
}

export function extractMediaId(url: string): string {
  return url.slice(MEDIA_PREFIX.length);
}

/**
 * Resolves a `media://<id>` reference to its cached image data URL.
 * External https:// and local /src/assets/ paths pass through immediately.
 */
export async function resolveMediaUrl(url?: string | null): Promise<string> {
  if (!url) return '';
  if (!isMediaRef(url)) return url;

  const cached = memoryCache.get(url);
  if (cached) return cached;

  const pending = inflightRequests.get(url);
  if (pending) return pending;

  const mediaId = extractMediaId(url);
  const promise = (async () => {
    try {
      const snap = await getDoc(doc(db, MEDIA_COLLECTION, mediaId));
      if (!snap.exists()) return '';
      const dataUrl = String(snap.data().dataUrl ?? '');
      if (dataUrl) {
        memoryCache.set(url, dataUrl);
      }
      return dataUrl;
    } catch (error) {
      console.warn('Erro ao carregar imagem salva:', error);
      return '';
    } finally {
      inflightRequests.delete(url);
    }
  })();

  inflightRequests.set(url, promise);
  return promise;
}

/**
 * React hook returning a display-ready image URL for CSS 3D covers, thumbnails,
 * and cart items while supporting transparent caching of `media://<id>` assets.
 */
export function useResolvedImageUrl(url?: string | null): string {
  const [resolved, setResolved] = useState<string>(() => {
    if (!url) return '';
    if (!isMediaRef(url)) return url;
    return memoryCache.get(url) ?? '';
  });

  useEffect(() => {
    if (!url) {
      setResolved('');
      return;
    }
    if (!isMediaRef(url)) {
      setResolved(url);
      return;
    }
    const cached = memoryCache.get(url);
    if (cached) {
      setResolved(cached);
      return;
    }
    let active = true;
    resolveMediaUrl(url).then((result) => {
      if (active) setResolved(result);
    });
    return () => {
      active = false;
    };
  }, [url]);

  return resolved;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível ler o arquivo de imagem selecionado.'));
    };
    img.src = objectUrl;
  });
}

async function encodeImagepreservingRatio(
  file: File,
  kind: 'cover' | 'disc',
  onProgress?: (percent: number) => void,
): Promise<{
  dataUrl: string;
  contentType: 'image/webp' | 'image/jpeg';
  width: number;
  height: number;
}> {
  onProgress?.(20);
  const img = await loadImageElement(file);
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  if (!naturalW || !naturalH) {
    throw new Error('Dimensões de imagem inválidas.');
  }

  // High resolution preserving exact original aspect ratio (zero cropping or distortion!)
  const maxWidth = kind === 'cover' ? 1600 : 800;
  const maxHeight = kind === 'cover' ? 1150 : 800;
  const scaleSteps = [1, 0.85, 0.72, 0.6];
  const qualitySteps = [0.88, 0.8, 0.72, 0.62];

  const baseScale = Math.min(1, maxWidth / naturalW, maxHeight / naturalH);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas indisponível neste navegador.');
  }

  const preferredType: 'image/webp' | 'image/jpeg' = 'image/webp';

  onProgress?.(45);
  for (const s of scaleSteps) {
    const targetW = Math.max(16, Math.round(naturalW * baseScale * s));
    const targetH = Math.max(16, Math.round(naturalH * baseScale * s));
    canvas.width = targetW;
    canvas.height = targetH;
    ctx.clearRect(0, 0, targetW, targetH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);

    for (const q of qualitySteps) {
      let dataUrl = canvas.toDataURL(preferredType, q);
      let contentType: 'image/webp' | 'image/jpeg' = preferredType;
      if (!dataUrl.startsWith('data:image/webp')) {
        dataUrl = canvas.toDataURL('image/jpeg', q);
        contentType = 'image/jpeg';
      }
      if (dataUrl.length <= MAX_DATA_URL_CHARS) {
        onProgress?.(75);
        return { dataUrl, contentType, width: targetW, height: targetH };
      }
    }
  }

  throw new Error('A imagem é muito complexa para compactar mantendo nitidez. Tente uma imagem menor.');
}

/**
 * Optimizes an admin-uploaded cover or disc image on the client (preserving exact aspect ratio
 * and artwork) and persists it permanently in the dedicated Firestore `media_assets` collection.
 * Returns a clean `media://<id>` URI that never hits Firebase Storage configuration issues.
 */
export async function uploadMediaAssetToFirestore(
  file: File,
  kind: 'covers' | 'discs',
  onProgress?: (percent: number) => void,
): Promise<string> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Faça login como administrador antes de enviar imagens.');
  }
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecione um arquivo de imagem válido (PNG, JPG ou WebP).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('O arquivo excede o limite máximo de 15 MB.');
  }

  const normalizedKind: 'cover' | 'disc' = kind === 'covers' ? 'cover' : 'disc';
  const encoded = await encodeImagepreservingRatio(file, normalizedKind, onProgress);

  const mediaId = `${normalizedKind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const path = `${MEDIA_COLLECTION}/${mediaId}`;

  try {
    await setDoc(doc(db, MEDIA_COLLECTION, mediaId), {
      kind: normalizedKind,
      contentType: encoded.contentType,
      dataUrl: encoded.dataUrl,
      width: encoded.width,
      height: encoded.height,
      createdBy: uid,
      createdAt: serverTimestamp(),
    });
    const mediaUrl = `${MEDIA_PREFIX}${mediaId}`;
    memoryCache.set(mediaUrl, encoded.dataUrl);
    onProgress?.(100);
    return mediaUrl;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteMediaAssetIfOwned(url?: string | null): Promise<void> {
  if (!isMediaRef(url)) return;
  const mediaId = extractMediaId(url!);
  try {
    await deleteDoc(doc(db, MEDIA_COLLECTION, mediaId));
    memoryCache.delete(url!);
  } catch {
    // Non-fatal cleanup
  }
}
