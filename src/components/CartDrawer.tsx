import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  MessageCircle,
  Minus,
  Plus,
  ShoppingCart,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import { getFrontCoverStyle } from '../lib/coverSlicer';
import { useResolvedImageUrl } from '../lib/mediaStore';
import { generateOrderDraft, registerOrder } from '../lib/orderService';
import {
  BUNDLE_3_PRICE,
  BUNDLE_3_QTY,
  BUNDLE_6_PRICE,
  BUNDLE_6_QTY,
  calculateCartPricing,
} from '../lib/pricing';
import { buildWhatsAppOrderUrl } from '../lib/whatsapp';
import {
  deriveFallbackProductCode,
  formatBRL,
  isGameAvailable,
  WHATSAPP_DISPLAY,
  type CartItem,
  type GameProduct,
} from '../types/game';

function CartCoverThumb({ game, small = false }: { game: GameProduct; small?: boolean }) {
  const resolved = useResolvedImageUrl(game.coverImageUrl);
  return (
    <div
      className={`${
        small ? 'w-11' : 'w-14'
      } aspect-[135/190] shrink-0 rounded-[3px] border border-[#233861] bg-[#080E1A] overflow-hidden`}
      style={resolved ? getFrontCoverStyle(resolved, game.spineStartRatio, game.spineEndRatio) : undefined}
      aria-label={game.name}
    />
  );
}

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  catalogGames: GameProduct[];
  onClose: () => void;
  onAddToCart: (game: GameProduct) => void;
  onUpdateQty: (gameId: string, delta: number) => void;
  onRemoveItem: (gameId: string) => void;
  onClearCart: () => void;
}

export function CartDrawer({
  open,
  items,
  catalogGames,
  onClose,
  onAddToCart,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
}: CartDrawerProps) {
  const [orderNonce, setOrderNonce] = useState(0);
  const [lastOrderNumber, setLastOrderNumber] = useState<string | null>(null);
  const [suggestedGameId, setSuggestedGameId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  const cartIdsKey = useMemo(
    () =>
      items
        .map((i) => i.game.id)
        .sort()
        .join(','),
    [items],
  );

  const eligibleSuggestions = useMemo(() => {
    const inCart = new Set(items.map((i) => i.game.id));
    return catalogGames.filter((game) => isGameAvailable(game) && !inCart.has(game.id));
  }, [catalogGames, items]);

  const pickRandomSuggestion = (pool: GameProduct[], excludeId?: string | null) => {
    if (pool.length === 0) return null;
    const candidates =
      pool.length > 1 && excludeId ? pool.filter((g) => g.id !== excludeId) : pool;
    const index = Math.floor(Math.random() * candidates.length);
    return candidates[index]?.id ?? null;
  };

  // Pick a random game whenever drawer opens or the current suggestion is no longer eligible
  useEffect(() => {
    if (!open) return;
    setSuggestedGameId((current) => {
      if (current && eligibleSuggestions.some((g) => g.id === current)) {
        return current;
      }
      return pickRandomSuggestion(eligibleSuggestions, current);
    });
  }, [open, cartIdsKey, eligibleSuggestions]);

  const suggestedGame = useMemo(
    () => eligibleSuggestions.find((g) => g.id === suggestedGameId) ?? eligibleSuggestions[0] ?? null,
    [eligibleSuggestions, suggestedGameId],
  );

  const cartSignature = useMemo(
    () => items.map((i) => `${i.game.id}:${i.quantity}`).join('|'),
    [items],
  );

  // Pre-generate order number synchronously so the WhatsApp <a> link contains it
  // without relying on popup-blocked window.open().
  const orderDraft = useMemo(() => {
    if (!cartSignature) return null;
    return generateOrderDraft();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartSignature, orderNonce]);

  const pricing = calculateCartPricing(items);
  const totalUnits = pricing.totalUnits;

  const progress = useMemo(() => {
    const remainder = totalUnits % BUNDLE_6_QTY;
    const fullSixPacks = Math.floor(totalUnits / BUNDLE_6_QTY);
    const cycleUnits = totalUnits === 0 ? 0 : remainder === 0 ? BUNDLE_6_QTY : remainder;
    const percent = Math.min(100, Math.round((cycleUnits / BUNDLE_6_QTY) * 100));
    const tier3Reached = cycleUnits >= BUNDLE_3_QTY;
    const tier6Reached = cycleUnits >= BUNDLE_6_QTY;

    let label = `Adicione ${BUNDLE_3_QTY} jogos por R$ ${BUNDLE_3_PRICE},00 ou ${BUNDLE_6_QTY} por R$ ${BUNDLE_6_PRICE},00`;
    if (totalUnits > 0 && tier6Reached) {
      label =
        fullSixPacks > 1
          ? `Combo máximo ativo (${fullSixPacks}x 6 jogos por R$ ${BUNDLE_6_PRICE},00 cada)`
          : `Desconto máximo atingido! ${BUNDLE_6_QTY} jogos por R$ ${BUNDLE_6_PRICE},00`;
    } else if (totalUnits > 0 && !tier3Reached) {
      const missing = BUNDLE_3_QTY - cycleUnits;
      label =
        missing === 1
          ? `Falta 1 jogo para levar ${BUNDLE_3_QTY} por R$ ${BUNDLE_3_PRICE},00`
          : `Faltam ${missing} jogos para levar ${BUNDLE_3_QTY} por R$ ${BUNDLE_3_PRICE},00`;
    } else if (totalUnits > 0 && tier3Reached) {
      const missing = BUNDLE_6_QTY - cycleUnits;
      label =
        missing === 1
          ? `Combo 3 ativo! Falta 1 jogo para ${BUNDLE_6_QTY} por R$ ${BUNDLE_6_PRICE},00`
          : `Combo 3 ativo! Faltam ${missing} jogos para ${BUNDLE_6_QTY} por R$ ${BUNDLE_6_PRICE},00`;
    }

    return {
      cycleUnits,
      fullSixPacks,
      percent,
      tier3Reached,
      tier6Reached,
      label,
    };
  }, [totalUnits]);

  const whatsappUrl =
    items.length > 0 && orderDraft
      ? buildWhatsAppOrderUrl(items, orderDraft.orderNumber)
      : '#';

  const handleWhatsAppOrderClick = () => {
    if (items.length === 0 || !orderDraft) return;
    const currentDraft = orderDraft;
    const snapshotItems = items;
    setLastOrderNumber(currentDraft.orderNumber);
    void registerOrder(snapshotItems, 'carrinho', currentDraft).catch((err) => {
      console.error('Falha ao registrar pedido do carrinho:', err);
    });
    // Rotate draft so a subsequent click creates a brand-new order number
    window.setTimeout(() => setOrderNonce((n) => n + 1), 150);
  };

  const handleShuffleSuggestion = () => {
    if (eligibleSuggestions.length <= 1) return;
    setSuggestedGameId((current) => pickRandomSuggestion(eligibleSuggestions, current));
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      style={{ backgroundColor: 'rgba(4, 6, 12, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Carrinho de compras"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md h-full bg-[#0A0E17] border-l border-[#232A3B] flex flex-col">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#232A3B] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#003791]/35 border border-[#2E7CF6]/45 text-[#2E7CF6] flex items-center justify-center shrink-0">
              <ShoppingCart className="w-[18px] h-[18px]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-xl font-semibold text-white leading-tight">
                Seu Carrinho
              </h2>
              <p className="text-xs text-[#98A2B8] mt-0.5 font-mono tabular-nums">
                {totalUnits} {totalUnits === 1 ? 'unidade selecionada' : 'unidades selecionadas'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar carrinho"
            className="w-9 h-9 rounded-lg border border-[#232A3B] bg-[#10141E] text-[#C0C8D8] hover:text-white hover:border-[#2E7CF6] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Progressive Discount Bar */}
        <div className="px-6 py-3.5 border-b border-[#232A3B] bg-[#0D121D]">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <p
              className={`text-xs font-semibold leading-snug transition-colors duration-300 ${
                progress.tier3Reached ? 'text-[#86EFAC]' : 'text-[#FCA5A5]'
              }`}
            >
              {progress.label}
            </p>
            <span
              className={`font-mono tabular-nums text-[11px] font-bold px-2 py-0.5 rounded shrink-0 transition-colors duration-300 ${
                progress.tier3Reached
                  ? 'bg-[#14532D]/70 text-[#86EFAC] border border-[#22C55E]/50'
                  : 'bg-[#7F1D1D]/55 text-[#FCA5A5] border border-[#EF4444]/50'
              }`}
            >
              {progress.cycleUnits}/{BUNDLE_6_QTY}
            </span>
          </div>

          <div className="relative pt-1 pb-1">
            <div
              role="progressbar"
              aria-label="Progresso de desconto do combo"
              aria-valuenow={progress.cycleUnits}
              aria-valuemin={0}
              aria-valuemax={BUNDLE_6_QTY}
              className={`h-3 w-full rounded-full bg-[#161D2C] border overflow-hidden transition-colors duration-300 ${
                progress.tier3Reached ? 'border-[#22C55E]/50' : 'border-[#EF4444]/45'
              }`}
            >
              <div
                className={`h-full rounded-full transition-all duration-500 ease-out ${
                  progress.tier6Reached
                    ? 'bg-gradient-to-r from-[#15803D] via-[#22C55E] to-[#86EFAC] shadow-[0_0_14px_rgba(34,197,94,0.6)]'
                    : progress.tier3Reached
                      ? 'bg-gradient-to-r from-[#16A34A] via-[#22C55E] to-[#4ADE80] shadow-[0_0_10px_rgba(34,197,94,0.45)]'
                      : 'bg-gradient-to-r from-[#B91C1C] via-[#EF4444] to-[#F87171] shadow-[0_0_10px_rgba(239,68,68,0.45)]'
                }`}
                style={{ width: `${progress.percent}%` }}
              />
            </div>

            {/* Milestone dot at 3 games (50%) */}
            <div
              aria-hidden="true"
              className={`absolute top-1/2 -translate-y-1/2 left-1/2 -translate-x-1/2 w-4.5 h-4.5 rounded-full border-2 flex items-center justify-center transition-colors duration-300 ${
                progress.tier3Reached
                  ? 'bg-[#22C55E] border-[#DCFCE7] text-[#052E16]'
                  : 'bg-[#0A0E17] border-[#EF4444] text-transparent'
              }`}
            >
              <Check className="w-2.5 h-2.5 stroke-[3.5]" />
            </div>

            {/* Milestone dot at 6 games (100%) */}
            <div
              aria-hidden="true"
              className={`absolute top-1/2 -translate-y-1/2 right-0 w-4.5 h-4.5 rounded-full border-2 flex items-center justify-center transition-colors duration-300 ${
                progress.tier6Reached
                  ? 'bg-[#22C55E] border-[#DCFCE7] text-[#052E16]'
                  : 'bg-[#0A0E17] border-[#EF4444] text-transparent'
              }`}
            >
              <Check className="w-2.5 h-2.5 stroke-[3.5]" />
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] mt-1.5 font-mono tabular-nums">
            <span className="text-[#98A2B8]">0</span>
            <span
              className={`transition-colors duration-300 ${
                progress.tier3Reached ? 'text-[#4ADE80] font-bold' : 'text-[#FCA5A5]'
              }`}
            >
              3 jogos · R$ {BUNDLE_3_PRICE}
            </span>
            <span
              className={`transition-colors duration-300 ${
                progress.tier6Reached ? 'text-[#4ADE80] font-bold' : 'text-[#FCA5A5]'
              }`}
            >
              6 jogos · R$ {BUNDLE_6_PRICE}
            </span>
          </div>
        </div>

        {/* Items List + Random Game Suggestion */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-10">
              <div className="w-14 h-14 rounded-xl bg-[#10141E] border border-[#232A3B] flex items-center justify-center mb-4 text-[#98A2B8]">
                <ShoppingCart className="w-6 h-6" />
              </div>
              <p className="font-display text-lg font-medium text-white mb-2">
                Seu carrinho está vazio
              </p>
              <p className="text-sm text-[#98A2B8] max-w-xs mb-6 leading-relaxed">
                Explore as caixas físicas e adicione seus títulos favoritos de PlayStation 2.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-lg bg-[#10141E] border border-[#232A3B] hover:border-[#2E7CF6] text-sm font-medium text-white transition-colors cursor-pointer"
              >
                Continuar comprando
              </button>
            </div>
          ) : (
            <>
              <div className="space-y-5">
                {items.map(({ game, quantity }) => {
                  const maxStock = Math.max(1, game.stock);
                  const code = game.code || deriveFallbackProductCode(game.id);
                  return (
                    <div
                      key={game.id}
                      className="flex gap-4 pb-5 border-b border-[#232A3B]/80 last:border-b-0 last:pb-0"
                    >
                      {/* Sliced mini DVD front cover */}
                      <CartCoverThumb game={game} />

                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-sm font-semibold text-white truncate">
                              {game.name}
                            </h3>
                            <p className="text-[11px] text-[#98A2B8] mt-0.5 font-mono tabular-nums">
                              {code} · {formatBRL(game.price)} cada
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(game.id)}
                            aria-label={`Remover ${game.name}`}
                            className="p-1.5 text-[#98A2B8] hover:text-white transition-colors cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-3 mt-3">
                          <div className="inline-flex items-center rounded-lg border border-[#232A3B] bg-[#10141E]">
                            <button
                              type="button"
                              onClick={() => onUpdateQty(game.id, -1)}
                              aria-label={`Diminuir quantidade de ${game.name}`}
                              className="w-8 h-8 flex items-center justify-center text-[#C0C8D8] hover:text-white transition-colors cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-8 text-center text-xs font-mono tabular-nums text-white">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateQty(game.id, 1)}
                              disabled={quantity >= maxStock}
                              aria-label={`Aumentar quantidade de ${game.name}`}
                              className="w-8 h-8 flex items-center justify-center text-[#C0C8D8] hover:text-white disabled:opacity-35 transition-colors cursor-pointer disabled:cursor-not-allowed"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <p className="text-sm font-mono tabular-nums font-semibold text-white">
                            {formatBRL(game.price * quantity)}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Random game suggestion before checkout */}
              {suggestedGame && (
                <div className="mt-6 pt-5 border-t border-[#232A3B]">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <p className="text-xs font-semibold text-[#E8ECF4]">
                      Que tal adicionar também?
                    </p>
                    {eligibleSuggestions.length > 1 && (
                      <button
                        type="button"
                        onClick={handleShuffleSuggestion}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2E7CF6] hover:text-[#6AA2FF] transition-colors cursor-pointer"
                      >
                        <Shuffle className="w-3 h-3" />
                        Outra sugestão
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-3 p-3 rounded-xl border border-[#233861]/80 bg-[#0D1422]">
                    <CartCoverThumb game={suggestedGame} small />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-white truncate">
                        {suggestedGame.name}
                      </p>
                      <p className="text-[11px] text-[#98A2B8] font-mono tabular-nums mt-0.5">
                        {suggestedGame.code || deriveFallbackProductCode(suggestedGame.id)} ·{' '}
                        {formatBRL(suggestedGame.price)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAddToCart(suggestedGame)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#0050C8] hover:bg-[#2E7CF6] text-white text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Adicionar
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Checkout via WhatsApp */}
        {items.length > 0 && (
          <div className="p-6 border-t border-[#232A3B] bg-[#0D121D] space-y-4">
            {lastOrderNumber && (
              <div className="flex items-center justify-center gap-2 text-xs text-[#DCE8FF] bg-[#003791]/30 border border-[#2E7CF6]/45 rounded-lg px-3.5 py-2">
                <Check className="w-3.5 h-3.5 text-[#2E7CF6] shrink-0" />
                <span>
                  Pedido <span className="font-mono font-semibold">#{lastOrderNumber}</span> registrado!
                </span>
              </div>
            )}

            <div className="space-y-1.5 text-xs">
              {pricing.discount > 0 && (
                <>
                  <div className="flex items-center justify-between gap-4 text-[#98A2B8]">
                    <span>Subtotal sem combo</span>
                    <span className="font-mono tabular-nums line-through">
                      {formatBRL(pricing.regularSubtotal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4 text-[#2E7CF6]">
                    <span>
                      {[
                        pricing.bundlesOf6 > 0 ? `${pricing.bundlesOf6}x combo 6 jogos` : '',
                        pricing.bundlesOf3 > 0 ? `${pricing.bundlesOf3}x combo 3 jogos` : '',
                      ]
                        .filter(Boolean)
                        .join(' + ')}
                    </span>
                    <span className="font-mono tabular-nums">
                      -{formatBRL(pricing.discount)}
                    </span>
                  </div>
                </>
              )}

              <div className="flex items-baseline justify-between gap-4 pt-1">
                <span className="text-sm text-[#E8ECF4]">Total do pedido</span>
                <span className="font-mono tabular-nums text-xl font-semibold text-white">
                  {formatBRL(pricing.finalTotal)}
                </span>
              </div>
            </div>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleWhatsAppOrderClick}
              className="w-full flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-lg bg-[#0050C8] hover:bg-[#2E7CF6] text-white text-sm font-semibold tracking-wide transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              FINALIZAR PEDIDO PELO WHATSAPP
            </a>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2.5 rounded-lg border border-[#232A3B] bg-[#10141E] hover:border-[#2E7CF6] text-xs font-medium text-[#E8ECF4] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                Continuar comprando
              </button>
              <button
                type="button"
                onClick={onClearCart}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-[#232A3B] bg-[#10141E] hover:border-[#B91C1C]/75 hover:bg-[#450A0A]/30 text-xs font-medium text-[#C0C8D8] hover:text-[#FECACA] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                Limpar carrinho
              </button>
            </div>

            <p className="text-[11px] text-[#98A2B8] text-center font-mono tabular-nums">
              Atendimento: {WHATSAPP_DISPLAY}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
