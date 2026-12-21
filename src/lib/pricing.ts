import type { CartItem } from '../types/game';

export const BUNDLE_3_QTY = 3;
export const BUNDLE_3_PRICE = 25;
export const BUNDLE_6_QTY = 6;
export const BUNDLE_6_PRICE = 45;

export interface CartPricingSummary {
  totalUnits: number;
  regularSubtotal: number;
  finalTotal: number;
  discount: number;
  bundlesOf6: number;
  bundlesOf3: number;
  looseUnits: number;
  nextPromoMessage: string | null;
}

/**
 * Computes progressive PS2 bundle pricing:
 * - 6 jogos = R$ 45,00
 * - 3 jogos = R$ 25,00
 * Remaining 1–2 units use the lowest individual prices in the cart.
 * Never exceeds regularSubtotal so customers never pay more than item prices.
 */
export function calculateCartPricing(items: CartItem[]): CartPricingSummary {
  const unitPrices: number[] = [];
  for (const item of items) {
    const qty = Math.max(0, Math.floor(item.quantity));
    for (let i = 0; i < qty; i++) {
      unitPrices.push(item.game.price);
    }
  }

  const totalUnits = unitPrices.length;
  const regularSubtotal = unitPrices.reduce((acc, p) => acc + p, 0);

  if (totalUnits === 0) {
    return {
      totalUnits: 0,
      regularSubtotal: 0,
      finalTotal: 0,
      discount: 0,
      bundlesOf6: 0,
      bundlesOf3: 0,
      looseUnits: 0,
      nextPromoMessage: 'Promoção: 3 jogos por R$ 25,00 · 6 jogos por R$ 45,00',
    };
  }

  // Sort ascending so loose units outside bundles use lowest prices
  const sortedAsc = [...unitPrices].sort((a, b) => a - b);

  const bundlesOf6 = Math.floor(totalUnits / BUNDLE_6_QTY);
  const after6 = totalUnits % BUNDLE_6_QTY;
  const bundlesOf3 = Math.floor(after6 / BUNDLE_3_QTY);
  const looseUnits = after6 % BUNDLE_3_QTY;

  const looseSubtotal = sortedAsc.slice(0, looseUnits).reduce((acc, p) => acc + p, 0);
  const bundlePriceRaw =
    bundlesOf6 * BUNDLE_6_PRICE + bundlesOf3 * BUNDLE_3_PRICE + looseSubtotal;

  const hasBundle = bundlesOf6 > 0 || bundlesOf3 > 0;
  const finalTotal = hasBundle ? Math.min(regularSubtotal, bundlePriceRaw) : regularSubtotal;
  const discount = Math.max(0, Number((regularSubtotal - finalTotal).toFixed(2)));

  let nextPromoMessage: string | null = null;
  if (after6 > 0 && after6 < BUNDLE_3_QTY) {
    const missing = BUNDLE_3_QTY - after6;
    nextPromoMessage = `Adicione mais ${missing} ${missing === 1 ? 'jogo' : 'jogos'} e leve 3 por R$ 25,00`;
  } else if (after6 >= BUNDLE_3_QTY && after6 < BUNDLE_6_QTY) {
    const missing = BUNDLE_6_QTY - after6;
    nextPromoMessage = `Adicione mais ${missing} ${missing === 1 ? 'jogo' : 'jogos'} e leve 6 por R$ 45,00`;
  }

  return {
    totalUnits,
    regularSubtotal: Number(regularSubtotal.toFixed(2)),
    finalTotal: Number(finalTotal.toFixed(2)),
    discount,
    bundlesOf6: discount > 0 ? bundlesOf6 : 0,
    bundlesOf3: discount > 0 ? bundlesOf3 : 0,
    looseUnits: discount > 0 ? looseUnits : totalUnits,
    nextPromoMessage,
  };
}
