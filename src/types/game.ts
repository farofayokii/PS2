export type GameCategory =
  | 'acao'
  | 'aventura'
  | 'corrida'
  | 'esportes'
  | 'luta'
  | 'terror'
  | 'rpg'
  | 'tiro'
  | 'outros';

export type GameStatus = 'disponivel' | 'indisponivel';

export type OrderStatus = 'novo' | 'em_atendimento' | 'concluido' | 'cancelado';

export type OrderSource = 'carrinho' | 'produto';

export interface GameProduct {
  id: string;
  code: string;
  name: string;
  slug: string;
  price: number;
  category: GameCategory;
  description: string;
  stock: number;
  status: GameStatus;
  platform: 'PlayStation 2';
  releaseYear?: number;
  isNewRelease: boolean;
  isFeatured: boolean;
  isDemo: boolean;
  coverImageUrl: string;
  discImageUrl?: string;
  spineStartRatio: number;
  spineEndRatio: number;
  createdBy: string;
  createdAtMs: number;
  updatedAtMs: number;
  isLocalDemo?: boolean;
}

export interface GameFormInput {
  code: string;
  name: string;
  price: number;
  category: GameCategory;
  description: string;
  stock: number;
  status: GameStatus;
  releaseYear?: number;
  isNewRelease: boolean;
  isFeatured: boolean;
  isDemo: boolean;
  coverImageUrl: string;
  discImageUrl: string;
  spineStartRatio: number;
  spineEndRatio: number;
}

export interface CartItem {
  game: GameProduct;
  quantity: number;
}

export interface OrderItemSnapshot {
  gameId: string;
  code: string;
  name: string;
  price: number;
  quantity: number;
  subtotal: number;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  source: OrderSource;
  items: OrderItemSnapshot[];
  itemsSummary: string;
  totalUnits: number;
  regularSubtotal: number;
  discount: number;
  finalTotal: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export type SortOption = 'recentes' | 'preco-asc' | 'preco-desc' | 'nome-asc' | 'lancamentos';

export const CATEGORY_LABELS: Record<GameCategory, string> = {
  acao: 'Ação',
  aventura: 'Aventura',
  corrida: 'Corrida',
  esportes: 'Esportes',
  luta: 'Luta',
  terror: 'Terror',
  rpg: 'RPG',
  tiro: 'Tiro',
  outros: 'Outros',
};

export const CATEGORY_ORDER: GameCategory[] = [
  'acao',
  'aventura',
  'corrida',
  'esportes',
  'luta',
  'terror',
  'rpg',
  'tiro',
  'outros',
];

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  novo: 'Novo',
  em_atendimento: 'Em atendimento',
  concluido: 'Concluído',
  cancelado: 'Cancelado',
};

export const ORDER_STATUS_ORDER: OrderStatus[] = [
  'novo',
  'em_atendimento',
  'concluido',
  'cancelado',
];

export const ADMIN_EMAIL = 'kakashigabriel2013@gmail.com';
export const WHATSAPP_NUMBER = '5544988010187';
export const WHATSAPP_DISPLAY = '+55 44 98801-0187';

export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function slugifyTitle(value: string): string {
  const clean = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
  return clean || 'jogo-ps2';
}

export function normalizeProductCode(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24);
}

export function deriveFallbackProductCode(docId: string): string {
  const cleaned = docId
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(-5);
  return `PS2-${cleaned || '0000'}`.slice(0, 24);
}

export function generateProductCode(): string {
  const bytes = new Uint8Array(3);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    bytes[0] = Math.floor(Math.random() * 256);
    bytes[1] = Math.floor(Math.random() * 256);
    bytes[2] = Math.floor(Math.random() * 256);
  }
  const num = ((bytes[0] << 16) | (bytes[1] << 8) | bytes[2]) % 9000 + 1000;
  return `PS2-${num}`;
}

export function isGameAvailable(game: GameProduct): boolean {
  return game.status === 'disponivel' && game.stock > 0;
}
