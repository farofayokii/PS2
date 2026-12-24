import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { getFrontCoverStyle } from '../lib/coverSlicer';
import { useResolvedImageUrl } from '../lib/mediaStore';
import {
  CATEGORY_LABELS,
  formatBRL,
  isGameAvailable,
  type GameProduct,
} from '../types/game';

interface FloatingSearchProps {
  games: GameProduct[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onInspectGame: (game: GameProduct) => void;
  onViewAllResults: () => void;
}

function normalizeForSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function SearchSuggestionThumb({ game }: { game: GameProduct }) {
  const resolvedUrl = useResolvedImageUrl(game.coverImageUrl);
  const available = isGameAvailable(game);

  return (
    <div
      className={`w-9 aspect-[135/190] shrink-0 rounded-[2px] border border-[#233861] bg-[#06070B] overflow-hidden ${
        available ? '' : 'grayscale opacity-45'
      }`}
      style={
        resolvedUrl
          ? getFrontCoverStyle(
              resolvedUrl,
              game.spineStartRatio ?? 0.474,
              game.spineEndRatio ?? 0.526,
            )
          : undefined
      }
    />
  );
}

export function FloatingSearch({
  games,
  searchQuery,
  onSearchChange,
  onInspectGame,
  onViewAllResults,
}: FloatingSearchProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      window.requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const searchMatches = useMemo(() => {
    const q = normalizeForSearch(searchQuery.trim());
    if (!q) return { items: [] as GameProduct[], total: 0 };

    const ranked: { game: GameProduct; rank: number }[] = [];
    for (const game of games) {
      const nameNorm = normalizeForSearch(game.name);
      const codeNorm = normalizeForSearch(game.code || '');
      const catNorm = normalizeForSearch(CATEGORY_LABELS[game.category] || '');

      let rank = -1;
      if (nameNorm.startsWith(q)) {
        rank = 0;
      } else if (nameNorm.split(/\s+/).some((w) => w.startsWith(q))) {
        rank = 1;
      } else if (nameNorm.includes(q)) {
        rank = 2;
      } else if (codeNorm.includes(q) || catNorm.includes(q)) {
        rank = 3;
      }

      if (rank >= 0) {
        ranked.push({ game, rank });
      }
    }

    ranked.sort(
      (a, b) =>
        a.rank - b.rank ||
        Number(isGameAvailable(b.game)) - Number(isGameAvailable(a.game)) ||
        Number(Boolean(b.game.isFeatured)) - Number(Boolean(a.game.isFeatured)) ||
        a.game.name.localeCompare(b.game.name, 'pt-BR'),
    );

    return {
      items: ranked.slice(0, 6).map((r) => r.game),
      total: ranked.length,
    };
  }, [games, searchQuery]);

  const hasQuery = searchQuery.trim().length > 0;

  const handleSelectSuggestion = (game: GameProduct) => {
    setOpen(false);
    onInspectGame(game);
  };

  const handleSubmit = () => {
    setOpen(false);
    onViewAllResults();
  };

  return (
    <div
      ref={containerRef}
      className="fixed bottom-5 right-5 sm:bottom-6 sm:right-6 z-40 flex flex-col items-end gap-2.5"
    >
      {open && (
        <>
          {/* Live suggestions expanding upward above the search input */}
          {hasQuery && (
            <div
              role="listbox"
              aria-label="Sugestões de jogos"
              className="w-[calc(100vw-2.5rem)] sm:w-[360px] max-h-[55vh] sm:max-h-[380px] rounded-xl border border-[#232A3B] bg-[#0B0F18]/98 backdrop-blur-md shadow-2xl overflow-hidden flex flex-col"
            >
              {searchMatches.items.length === 0 ? (
                <div className="px-4 py-5 text-center text-xs text-[#98A2B8]">
                  Nenhum jogo encontrado para &ldquo;{searchQuery.trim()}&rdquo;.
                </div>
              ) : (
                <>
                  <div className="divide-y divide-[#232A3B]/65 overflow-y-auto">
                    {searchMatches.items.map((game) => {
                      const available = isGameAvailable(game);
                      return (
                        <button
                          key={`fsug-${game.id}`}
                          type="button"
                          role="option"
                          aria-selected="false"
                          onClick={() => handleSelectSuggestion(game)}
                          className="w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-[#141B2B] transition-colors cursor-pointer"
                        >
                          <SearchSuggestionThumb game={game} />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs sm:text-sm font-medium text-white truncate">
                              {game.name}
                            </p>
                            <p className="text-[11px] text-[#98A2B8] truncate mt-0.5">
                              {CATEGORY_LABELS[game.category]}
                              {game.code ? ` · ${game.code}` : ''}
                              {!available ? ' · Indisponível' : ''}
                            </p>
                          </div>
                          <span
                            className={`font-mono tabular-nums text-xs font-semibold shrink-0 ${
                              available ? 'text-[#DCE8FF]' : 'text-[#98A2B8]'
                            }`}
                          >
                            {formatBRL(game.price)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {searchMatches.total > 0 && (
                    <button
                      type="button"
                      onClick={handleSubmit}
                      className="w-full px-3 py-2.5 border-t border-[#232A3B] bg-[#0D1320] hover:bg-[#141F35] text-xs font-medium text-[#2E7CF6] hover:text-white transition-colors cursor-pointer text-center shrink-0"
                    >
                      {searchMatches.total === 1
                        ? 'Ver no catálogo (1 jogo)'
                        : `Ver todos no catálogo (${searchMatches.total} jogos)`}
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {/* Floating input bar */}
          <div className="w-[calc(100vw-2.5rem)] sm:w-[360px] flex items-center gap-2 rounded-full border border-[#2E7CF6]/70 bg-[#0B0F18]/96 backdrop-blur-md pl-4 pr-1.5 py-1.5 shadow-[0_10px_32px_rgba(0,0,0,0.6)]">
            <Search className="w-4 h-4 text-[#2E7CF6] shrink-0 pointer-events-none" />
            <input
              ref={inputRef}
              type="text"
              role="combobox"
              aria-expanded={hasQuery}
              aria-autocomplete="list"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && hasQuery) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder="Buscar jogo de PS2..."
              aria-label="Pesquisar jogos de PlayStation 2"
              className="flex-1 min-w-0 bg-transparent text-sm text-white placeholder:text-[#98A2B8] outline-none py-1"
            />
            {hasQuery && (
              <button
                type="button"
                onClick={() => {
                  onSearchChange('');
                  inputRef.current?.focus();
                }}
                aria-label="Limpar busca"
                className="w-7 h-7 rounded-full flex items-center justify-center text-[#98A2B8] hover:text-white hover:bg-[#161E2F] transition-colors cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fechar busca"
              className="w-10 h-10 rounded-full bg-[#0050C8] hover:bg-[#2E7CF6] text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </>
      )}

      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Buscar jogos"
          className="relative w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-[#0050C8] hover:bg-[#2E7CF6] border border-[#6AA2FF]/45 text-white shadow-[0_8px_28px_rgba(0,80,200,0.48)] flex items-center justify-center transition-all hover:scale-105 active:scale-95 cursor-pointer"
        >
          <Search className="w-5 h-5 sm:w-[22px] sm:h-[22px]" />
          {hasQuery && (
            <span
              aria-hidden="true"
              className="absolute top-2.5 right-2.5 w-2.5 h-2.5 rounded-full bg-[#22C55E] ring-2 ring-[#0050C8]"
            />
          )}
        </button>
      )}
    </div>
  );
}
