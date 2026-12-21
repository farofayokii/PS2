import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import {
  deriveFallbackProductCode,
  formatBRL,
  normalizeProductCode,
  type CartItem,
  type OrderItemSnapshot,
  type OrderRecord,
  type OrderSource,
  type OrderStatus,
} from '../types/game';
import { db, handleFirestoreError, OperationType } from './firebase';
import { calculateCartPricing } from './pricing';

const ORDERS_COLLECTION = 'orders';
const ORDER_STATUS_LIST: OrderStatus[] = [
  'novo',
  'em_atendimento',
  'concluido',
  'cancelado',
];

function timestampToMs(value: unknown): number {
  if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof value.toMillis === 'function'
  ) {
    return value.toMillis();
  }
  return Date.now();
}

export function generateOrderNumber(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `PED-${y}${m}${d}-${suffix}`;
}

export function generateOrderDraft(): { orderId: string; orderNumber: string } {
  const orderNumber = generateOrderNumber();
  const orderId = orderNumber.toLowerCase();
  return { orderId, orderNumber };
}

function buildOrderItems(items: CartItem[]): OrderItemSnapshot[] {
  return items.slice(0, 50).map(({ game, quantity }) => {
    const safeQty = Math.max(1, Math.min(999, Math.floor(Number(quantity) || 1)));
    const safePrice = Math.max(0, Math.min(100000, Number(game.price) || 0));
    const code = normalizeProductCode(game.code || '') || deriveFallbackProductCode(game.id);
    return {
      gameId: String(game.id).slice(0, 128),
      code: code.length >= 2 ? code : deriveFallbackProductCode(game.id),
      name: String(game.name || 'Jogo PS2').trim().slice(0, 120) || 'Jogo PS2',
      price: Number(safePrice.toFixed(2)),
      quantity: safeQty,
      subtotal: Number((safePrice * safeQty).toFixed(2)),
    };
  });
}

function buildItemsSummary(snapshots: OrderItemSnapshot[]): string {
  return snapshots
    .map((item) => `[${item.code}] ${item.name} (${item.quantity}x ${formatBRL(item.price)})`)
    .join(' | ')
    .slice(0, 2000);
}

export async function registerOrder(
  items: CartItem[],
  source: OrderSource,
  draft?: { orderId: string; orderNumber: string },
): Promise<{ orderId: string; orderNumber: string }> {
  if (items.length === 0) {
    throw new Error('Nenhum item informado para registrar o pedido.');
  }
  const resolved = draft ?? generateOrderDraft();
  const snapshots = buildOrderItems(items);
  const pricing = calculateCartPricing(items);
  const regularSubtotal = Number(Math.max(0, Math.min(1000000, pricing.regularSubtotal)).toFixed(2));
  const finalTotal = Number(
    Math.max(0, Math.min(regularSubtotal, pricing.finalTotal)).toFixed(2),
  );
  const discount = Number(Math.max(0, regularSubtotal - finalTotal).toFixed(2));
  const totalUnits = Math.max(
    1,
    Math.min(500, snapshots.reduce((sum, s) => sum + s.quantity, 0)),
  );

  const payload = {
    orderNumber: resolved.orderNumber,
    status: 'novo' as OrderStatus,
    source,
    items: snapshots,
    itemsSummary: buildItemsSummary(snapshots),
    totalUnits,
    regularSubtotal,
    discount,
    finalTotal,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const path = `${ORDERS_COLLECTION}/${resolved.orderId}`;
  try {
    await setDoc(doc(db, ORDERS_COLLECTION, resolved.orderId), payload);
    return resolved;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

function mapDocToOrder(snap: QueryDocumentSnapshot<DocumentData>): OrderRecord {
  const d = snap.data();
  const rawItems = Array.isArray(d.items) ? d.items : [];
  const items: OrderItemSnapshot[] = rawItems.map((entry) => {
    const it = entry && typeof entry === 'object' ? (entry as Record<string, unknown>) : {};
    return {
      gameId: String(it.gameId ?? ''),
      code: String(it.code ?? 'PS2-000'),
      name: String(it.name ?? 'Jogo PS2'),
      price: Number(it.price ?? 0),
      quantity: Number(it.quantity ?? 1),
      subtotal: Number(it.subtotal ?? 0),
    };
  });

  const statusRaw = String(d.status ?? 'novo') as OrderStatus;
  const status: OrderStatus = ORDER_STATUS_LIST.includes(statusRaw) ? statusRaw : 'novo';
  const source: OrderSource = d.source === 'produto' ? 'produto' : 'carrinho';

  return {
    id: snap.id,
    orderNumber: String(d.orderNumber ?? snap.id.toUpperCase()),
    status,
    source,
    items,
    itemsSummary: String(d.itemsSummary ?? ''),
    totalUnits: Number(d.totalUnits ?? 1),
    regularSubtotal: Number(d.regularSubtotal ?? 0),
    discount: Number(d.discount ?? 0),
    finalTotal: Number(d.finalTotal ?? 0),
    createdAtMs: timestampToMs(d.createdAt),
    updatedAtMs: timestampToMs(d.updatedAt),
  };
}

export async function fetchOrders(): Promise<OrderRecord[]> {
  try {
    const q = query(
      collection(db, ORDERS_COLLECTION),
      where('status', 'in', ORDER_STATUS_LIST),
      limit(200),
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map(mapDocToOrder).sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, ORDERS_COLLECTION);
  }
}

export async function updateOrderStatus(orderId: string, status: OrderStatus): Promise<void> {
  const path = `${ORDERS_COLLECTION}/${orderId}`;
  try {
    await updateDoc(doc(db, ORDERS_COLLECTION, orderId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteOrder(orderId: string): Promise<void> {
  const path = `${ORDERS_COLLECTION}/${orderId}`;
  try {
    await deleteDoc(doc(db, ORDERS_COLLECTION, orderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
