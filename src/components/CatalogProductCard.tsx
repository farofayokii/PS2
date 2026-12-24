import { useState } from 'react';
import { Check, Eye, ShoppingCart } from 'lucide-react';
import { getFrontCoverStyle } from '../lib/coverSlicer';
import { useResolvedImageUrl } from '../lib/mediaStore';
import {
  CATEGORY_LABELS,
  formatBRL,
  isGameAvailable,
  type GameProduct,
} from '../types/game';

interface CatalogProductCardProps {
  game: GameProduct;
  index: number;
  onInspect: (game: GameProduct) => void;
  onAddToCart: (game: GameProduct) => void;
}

export function CatalogProductCard({
  game,
  index,
  onInspect,
  onAddToCart,
}: CatalogProductCardProps) {
  const [added, setAdded] = useState(false);
  const resolvedCoverUrl = useResolvedImageUrl(game.coverImageUrl);
  const available = isGameAvailable(game);

  const handleAdd = () => {
    if (!available) return;
    onAddToCart(game);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1200);
  };

  return (
    <article
      className={`flex flex-col h-full rounded-xl border bg-[#0C1018] overflow-hidden transition-colors duration-200 hover:border-[#2E7CF6]/70 ${
        game.isFeatured ? 'border-[#2E7CF6]/55' : 'border-[#232A3B]/85'
      }`}
      style={{ animationDelay: `${Math.min(index * 40, 200)}ms` }}
    >
      {/* Static Lightweight Front Cover Image */}
      <button
        type="button"
        onClick={() => onInspect(game)}
        aria-label={`Ver ${game.name} em 3D`}
        className="relative w-full py-3.5 px-2.5 sm:py-7 sm:px-6 flex items-center justify-center bg-[#090D16] cursor-pointer group focus:outline-none"
      >
        <div className="relative w-full max-w-[138px] sm:max-w-[190px] aspect-[135/190] rounded-[3px] border border-[#223A64]/70 bg-[#070B14] overflow-hidden transition-transform duration-200 group-hover:-translate-y-1">
          {resolvedCoverUrl ? (
            <div
              className={`absolute inset-[2px] rounded-[2px] transition-all duration-200 ${
                !available ? 'grayscale opacity-40 contrast-95' : ''
              }`}
              style={getFrontCoverStyle(
                resolvedCoverUrl,
                game.spineStartRatio ?? 0.474,
                game.spineEndRatio ?? 0.526,
              )}
            />
          ) : (
            <div
              className={`absolute inset-0 flex items-center justify-center p-2 text-center text-[11px] sm:text-xs text-[#98A2B8] ${
                !available ? 'opacity-40' : ''
              }`}
            >
              {game.name}
            </div>
          )}

          {!available && (
            <div
              aria-hidden="true"
              className="absolute inset-0 flex items-center justify-center bg-[#06070B]/55"
            >
              <span className="px-2.5 sm:px-3.5 py-1 sm:py-1.5 border border-[#E8ECF4]/40 bg-[#06070B]/90 text-[10px] sm:text-xs font-display font-semibold tracking-wider uppercase text-white">
                Indisponível
              </span>
            </div>
          )}
        </div>
      </button>

      {/* Clean Product Details (Optimized for 2-column mobile grid) */}
      <div className="flex-1 flex flex-col p-3 sm:p-6 sm:pt-5 border-t border-[#232A3B]/70 min-w-0">
        <div className="flex items-center justify-between gap-1.5 text-[11px] sm:text-xs text-[#98A2B8] mb-1 sm:mb-2 min-w-0">
          <span className="truncate">
            <span className="hidden sm:inline">{game.platform} · </span>
            {CATEGORY_LABELS[game.category]}
          </span>
          {game.isFeatured ? (
            <span className="text-[#2E7CF6] font-medium shrink-0">Destaque</span>
          ) : (
            game.isDemo && (
              <span className="hidden sm:inline text-[#C0C8D8] shrink-0">Exemplo</span>
            )
          )}
        </div>

        <h3 className="font-display text-[13px] sm:text-lg font-semibold text-white tracking-tight leading-snug mb-2 line-clamp-2 min-h-[2.45em] sm:min-h-0">
          <button
            type="button"
            onClick={() => onInspect(game)}
            className="text-left hover:text-[#DCE8FF] transition-colors cursor-pointer"
          >
            {game.name}
          </button>
        </h3>

        <p className="hidden sm:line-clamp-2 text-[13px] text-[#98A2B8] leading-relaxed mb-5">
          {game.description}
        </p>

        <div className="mt-auto space-y-2.5 sm:space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-0.5 sm:gap-3 pt-2.5 sm:pt-3 border-t border-[#232A3B]/60">
            <span className="font-mono tabular-nums text-[15px] sm:text-xl font-semibold text-white">
              {formatBRL(game.price)}
            </span>
            <span className="text-[11px] sm:text-xs text-[#C0C8D8]">
              {available ? `Estoque: ${game.stock}` : 'Indisponível'}
            </span>
          </div>

          <div className="flex flex-col sm:grid sm:grid-cols-[1fr_auto] gap-1.5 sm:gap-2.5">
            <button
              type="button"
              disabled={!available}
              onClick={handleAdd}
              className={`w-full flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 min-h-[38px] sm:min-h-0 py-2 sm:py-2.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap ${
                !available
                  ? 'bg-[#161B28] text-[#98A2B8] cursor-not-allowed'
                  : added
                    ? 'bg-[#003791] text-white cursor-pointer'
                    : 'bg-[#0050C8] hover:bg-[#2E7CF6] text-white cursor-pointer'
              }`}
            >
              {added ? (
                <>
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  Adicionado
                </>
              ) : (
                <>
                  <ShoppingCart className="w-3.5 h-3.5 shrink-0" />
                  {available ? (
                    <>
                      <span className="sm:hidden">Adicionar</span>
                      <span className="hidden sm:inline">Adicionar ao carrinho</span>
                    </>
                  ) : (
                    'Indisponível'
                  )}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onInspect(game)}
              aria-label={`Ver ${game.name} em 3D`}
              className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-2.5 sm:px-3.5 min-h-[34px] sm:min-h-0 py-1.5 sm:py-2.5 rounded-lg border border-[#232A3B] bg-[#10141E] hover:border-[#2E7CF6] text-[#C0C8D8] hover:text-white text-[11px] sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              Ver em 3D
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
