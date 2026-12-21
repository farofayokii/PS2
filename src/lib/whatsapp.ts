import {
  deriveFallbackProductCode,
  formatBRL,
  WHATSAPP_NUMBER,
  type CartItem,
  type GameProduct,
} from '../types/game';
import { BUNDLE_3_PRICE, BUNDLE_6_PRICE, calculateCartPricing } from './pricing';

export function buildWhatsAppOrderMessage(items: CartItem[], orderNumber?: string): string {
  const pricing = calculateCartPricing(items);

  const lines = items.map((item) => {
    const code = item.game.code || deriveFallbackProductCode(item.game.id);
    const subtotal = formatBRL(item.game.price * item.quantity);
    return `[${code}] ${item.game.name} — ${subtotal}\nQuantidade: ${item.quantity}`;
  });

  const promoLines: string[] = [];
  if (pricing.bundlesOf6 > 0) {
    promoLines.push(
      `Combo 6 jogos (${pricing.bundlesOf6}x) — ${formatBRL(pricing.bundlesOf6 * BUNDLE_6_PRICE)}`,
    );
  }
  if (pricing.bundlesOf3 > 0) {
    promoLines.push(
      `Combo 3 jogos (${pricing.bundlesOf3}x) — ${formatBRL(pricing.bundlesOf3 * BUNDLE_3_PRICE)}`,
    );
  }

  const summaryBlock =
    pricing.discount > 0
      ? `\n${promoLines.join('\n')}\nDesconto do combo: -${formatBRL(pricing.discount)}`
      : '';

  const headerLine = orderNumber
    ? `Olá! Gostaria de fazer um pedido:\nPedido: #${orderNumber}`
    : 'Olá! Gostaria de fazer um pedido:';

  return `${headerLine}\n\n${lines.join('\n\n')}\n\n--------------------${summaryBlock}\nTotal: ${formatBRL(pricing.finalTotal)}\n\nGostaria de finalizar meu pedido!`;
}

export function buildWhatsAppOrderUrl(items: CartItem[], orderNumber?: string): string {
  const message = buildWhatsAppOrderMessage(items, orderNumber);
  return `https://api.whatsapp.com/send?phone=${WHATSAPP_NUMBER}&text=${encodeURIComponent(message)}`;
}

export function buildWhatsAppSingleProductOrderUrl(
  game: GameProduct,
  orderNumber?: string,
): string {
  return buildWhatsAppOrderUrl([{ game, quantity: 1 }], orderNumber);
}

export function buildWhatsAppContactUrl(customMessage?: string): string {
  const text =
    customMessage ||
    'Olá! Gostaria de tirar uma dúvida sobre os jogos físicos de PlayStation 2 da loja.';
  return `https://api.whatsapp.com/send?phone=${WHATSAPP_NUMBER}&text=${encodeURIComponent(text)}`;
}
