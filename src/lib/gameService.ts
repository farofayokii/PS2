import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  deriveFallbackProductCode,
  generateProductCode,
  normalizeProductCode,
  slugifyTitle,
  type GameCategory,
  type GameFormInput,
  type GameProduct,
  type GameStatus,
} from '../types/game';
import { clampSpineRatios } from './coverSlicer';
import { LOCAL_DEMO_GAMES } from './demoData';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { uploadMediaAssetToFirestore } from './mediaStore';

const GAMES_COLLECTION = 'games';
const SETTINGS_COLLECTION = 'store_settings';
const CATALOG_SETTING_ID = 'catalog';

function timestampToMs(value: unknown): number {
  if (value && typeof value === 'object' && 'toMillis' in value && typeof value.toMillis === 'function') {
    return value.toMillis();
  }
  return Date.now();
}

function mapDocToGame(snap: QueryDocumentSnapshot<DocumentData>): GameProduct {
  const d = snap.data();
  const rawCode = typeof d.code === 'string' ? normalizeProductCode(d.code) : '';
  return {
    id: snap.id,
    code: rawCode.length >= 2 ? rawCode : deriveFallbackProductCode(snap.id),
    name: String(d.name ?? ''),
    slug: String(d.slug ?? snap.id),
    price: Number(d.price ?? 0),
    category: (d.category as GameCategory) ?? 'outros',
    description: String(d.description ?? ''),
    stock: Number(d.stock ?? 0),
    status: (d.status as GameStatus) ?? 'disponivel',
    platform: 'PlayStation 2',
    releaseYear: typeof d.releaseYear === 'number' ? d.releaseYear : undefined,
    isNewRelease: Boolean(d.isNewRelease),
    isFeatured: Boolean(d.isFeatured),
    isDemo: Boolean(d.isDemo),
    coverImageUrl: String(d.coverImageUrl ?? ''),
    discImageUrl: typeof d.discImageUrl === 'string' && d.discImageUrl.length > 0 ? d.discImageUrl : undefined,
    spineStartRatio: typeof d.spineStartRatio === 'number' ? d.spineStartRatio : 0.474,
    spineEndRatio: typeof d.spineEndRatio === 'number' ? d.spineEndRatio : 0.526,
    createdBy: String(d.createdBy ?? ''),
    createdAtMs: timestampToMs(d.createdAt),
    updatedAtMs: timestampToMs(d.updatedAt),
    isLocalDemo: false,
  };
}

export async function fetchCatalogGames(): Promise<GameProduct[]> {
  try {
    const q = query(
      collection(db, GAMES_COLLECTION),
      where('platform', '==', 'PlayStation 2'),
      limit(100),
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map(mapDocToGame).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, GAMES_COLLECTION);
  }
}

export async function fetchHideLocalDemos(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, SETTINGS_COLLECTION, CATALOG_SETTING_ID));
    if (!snap.exists()) return false;
    return Boolean(snap.data().hideLocalDemos);
  } catch (error) {
    console.warn('Could not read catalog settings:', error);
    return false;
  }
}

export async function setHideLocalDemos(hideLocalDemos: boolean): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Faça login como administrador.');
  const path = `${SETTINGS_COLLECTION}/${CATALOG_SETTING_ID}`;
  try {
    await setDoc(doc(db, SETTINGS_COLLECTION, CATALOG_SETTING_ID), {
      hideLocalDemos,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function isUserAuthorizedAdmin(email?: string | null, emailVerified?: boolean | null): boolean {
  return Boolean(email && emailVerified && email.toLowerCase() === ADMIN_EMAIL.toLowerCase());
}

export async function checkIsAdmin(uid: string, email?: string | null, emailVerified?: boolean | null): Promise<boolean> {
  if (!emailVerified) return false;
  if (isUserAuthorizedAdmin(email, emailVerified)) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists() && snap.data().role === 'admin';
  } catch {
    return false;
  }
}

function buildValidatedPayload(input: GameFormInput, uid: string, isCreate: boolean) {
  const name = input.name.trim().slice(0, 120);
  if (!name) throw new Error('Informe o nome do jogo.');

  const description = input.description.trim().slice(0, 1200);
  if (!description) throw new Error('Informe a descrição do jogo.');

  const coverImageUrl = input.coverImageUrl.trim().slice(0, 2048);
  if (!coverImageUrl) throw new Error('Envie ou informe a URL da imagem completa da embalagem.');

  const price = Math.max(0, Math.min(100000, Number(input.price) || 0));
  const stock = Math.max(0, Math.min(9999, Math.floor(Number(input.stock) || 0)));
  const { spineStartRatio, spineEndRatio } = clampSpineRatios(
    input.spineStartRatio,
    input.spineEndRatio,
  );

  const normalizedCode = normalizeProductCode(input.code || '') || generateProductCode();
  const code = normalizedCode.length >= 2 ? normalizedCode : generateProductCode();

  const payload: Record<string, unknown> = {
    code,
    name,
    slug: slugifyTitle(name),
    price: Number(price.toFixed(2)),
    category: input.category,
    description,
    stock,
    status: input.status,
    platform: 'PlayStation 2',
    isNewRelease: Boolean(input.isNewRelease),
    isFeatured: Boolean(input.isFeatured),
    isDemo: Boolean(input.isDemo),
    coverImageUrl,
    spineStartRatio,
    spineEndRatio,
    updatedAt: serverTimestamp(),
  };

  if (input.discImageUrl.trim()) {
    payload.discImageUrl = input.discImageUrl.trim().slice(0, 2048);
  } else {
    payload.discImageUrl = '';
  }

  if (typeof input.releaseYear === 'number' && input.releaseYear >= 1999 && input.releaseYear <= 2030) {
    payload.releaseYear = Math.floor(input.releaseYear);
  }

  if (isCreate) {
    payload.createdBy = uid;
    payload.createdAt = serverTimestamp();
  }

  return payload;
}

function generateSafeDocId(name: string): string {
  const base = slugifyTitle(name).slice(0, 48);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${base}-${rand}`;
}

export async function createGame(input: GameFormInput): Promise<GameProduct> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('É necessário autenticar-se como administrador.');
  const id = generateSafeDocId(input.name);
  const payload = buildValidatedPayload(input, uid, true);
  const path = `${GAMES_COLLECTION}/${id}`;

  try {
    await setDoc(doc(db, GAMES_COLLECTION, id), payload);
    const now = Date.now();
    return {
      id,
      code: String(payload.code),
      name: String(payload.name),
      slug: String(payload.slug),
      price: Number(payload.price),
      category: payload.category as GameCategory,
      description: String(payload.description),
      stock: Number(payload.stock),
      status: payload.status as GameStatus,
      platform: 'PlayStation 2',
      releaseYear: typeof payload.releaseYear === 'number' ? payload.releaseYear : undefined,
      isNewRelease: Boolean(payload.isNewRelease),
      isFeatured: Boolean(payload.isFeatured),
      isDemo: Boolean(payload.isDemo),
      coverImageUrl: String(payload.coverImageUrl),
      discImageUrl: payload.discImageUrl ? String(payload.discImageUrl) : undefined,
      spineStartRatio: Number(payload.spineStartRatio),
      spineEndRatio: Number(payload.spineEndRatio),
      createdBy: uid,
      createdAtMs: now,
      updatedAtMs: now,
      isLocalDemo: false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateGame(gameId: string, input: GameFormInput): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('É necessário autenticar-se como administrador.');
  const payload = buildValidatedPayload(input, uid, false);
  const path = `${GAMES_COLLECTION}/${gameId}`;

  try {
    await updateDoc(doc(db, GAMES_COLLECTION, gameId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGame(gameId: string): Promise<void> {
  const path = `${GAMES_COLLECTION}/${gameId}`;
  try {
    await deleteDoc(doc(db, GAMES_COLLECTION, gameId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function importDemoGamesToFirestore(): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('É necessário autenticar-se como administrador.');

  try {
    const batch = writeBatch(db);
    for (const demo of LOCAL_DEMO_GAMES) {
      const docRef = doc(db, GAMES_COLLECTION, demo.id);
      batch.set(docRef, {
        code: demo.code,
        name: demo.name,
        slug: demo.slug,
        price: demo.price,
        category: demo.category,
        description: demo.description,
        stock: demo.stock,
        status: demo.status,
        platform: 'PlayStation 2',
        releaseYear: demo.releaseYear ?? 2005,
        isNewRelease: demo.isNewRelease,
        isFeatured: Boolean(demo.isFeatured),
        isDemo: true,
        coverImageUrl: demo.coverImageUrl,
        discImageUrl: demo.discImageUrl ?? '',
        spineStartRatio: demo.spineStartRatio,
        spineEndRatio: demo.spineEndRatio,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const settingRef = doc(db, SETTINGS_COLLECTION, CATALOG_SETTING_ID);
    batch.set(settingRef, {
      hideLocalDemos: false,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, GAMES_COLLECTION);
  }
}

export async function removeAllDemoGamesFromFirestore(existingGames: GameProduct[]): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('É necessário autenticar-se como administrador.');

  try {
    const batch = writeBatch(db);
    for (const game of existingGames) {
      if (game.isDemo && !game.isLocalDemo) {
        batch.delete(doc(db, GAMES_COLLECTION, game.id));
      }
    }
    batch.set(doc(db, SETTINGS_COLLECTION, CATALOG_SETTING_ID), {
      hideLocalDemos: true,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, GAMES_COLLECTION);
  }
}

/**
 * Optimizes and persists uploaded wraparound covers and disc images in Firestore `/media_assets`
 * so uploads work reliably without requiring separate Firebase Storage bucket provisioning.
 */
export async function uploadGameImageToStorage(
  file: File,
  kind: 'covers' | 'discs',
  onProgress?: (percent: number) => void,
): Promise<string> {
  return uploadMediaAssetToFirestore(file, kind, onProgress);
}
