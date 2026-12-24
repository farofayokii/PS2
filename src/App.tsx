import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { ArrowRight, ChevronDown, ChevronUp, MessageCircle, Search, SlidersHorizontal } from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { CartDrawer } from './components/CartDrawer';
import { CatalogProductCard } from './components/CatalogProductCard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FloatingSearch } from './components/FloatingSearch';
import { ProductInspectionModal } from './components/ProductInspectionModal';
import { StoreHeader, type ActiveRoute } from './components/StoreHeader';
import { HERO_BANNER_IMAGE, LOCAL_DEMO_GAMES } from './lib/demoData';
import { auth, testConnection } from './lib/firebase';
import {
  checkIsAdmin,
  fetchCatalogGames,
  fetchHideLocalDemos,
} from './lib/gameService';
import { buildWhatsAppContactUrl } from './lib/whatsapp';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  WHATSAPP_DISPLAY,
  isGameAvailable,
  type CartItem,
  type GameCategory,
  type GameProduct,
  type SortOption,
} from './types/game';

const CART_STORAGE_KEY = 'acervo_ps2_cart_v1';

function loadInitialCart(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CartItem =>
        item &&
        typeof item === 'object' &&
        item.game &&
        typeof item.game.id === 'string' &&
        typeof item.game.price === 'number' &&
        typeof item.quantity === 'number' &&
        item.quantity > 0,
    );
  } catch {
    return [];
  }
}

function StorefrontApp() {
  const [route, setRoute] = useState<ActiveRoute>(() =>
    window.location.hash === '#admin' ? 'admin' : 'store',
  );
  const [dbGames, setDbGames] = useState<GameProduct[]>([]);
  const [hideLocalDemos, setHideLocalDemos] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');

  // Auth state (custom server gate token lives ONLY in React memory)
  const [gateToken, setGateToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  // Filters & search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'todos' | GameCategory>('todos');
  const [sortBy, setSortBy] = useState<SortOption>('recentes');

  // 3D Inspection Modal
  const [inspectedGame, setInspectedGame] = useState<GameProduct | null>(null);

  // Persistent shopping cart
  const [cartItems, setCartItems] = useState<CartItem[]>(loadInitialCart);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartBumpKey, setCartBumpKey] = useState(0);
  const [showAllReleases, setShowAllReleases] = useState(false);

  // Persist cart to localStorage on every update
  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
    } catch {
      // ignore storage quota failures
    }
  }, [cartItems]);

  // Boot Firestore connection check & auth listener
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        const ok = await checkIsAdmin(
          currentUser.uid,
          currentUser.email,
          currentUser.emailVerified,
        );
        setIsAdmin(ok);
      } else {
        setIsAdmin(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const refreshCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError('');
    try {
      const [gamesList, hideFlag] = await Promise.all([
        fetchCatalogGames(),
        fetchHideLocalDemos(),
      ]);
      setDbGames(gamesList);
      setHideLocalDemos(hideFlag);
    } catch (err) {
      console.error(err);
      setCatalogError(
        'Não foi possível sincronizar o catálogo com o banco de dados no momento.',
      );
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshCatalog();
  }, [refreshCatalog]);

  // Hash route sync for #admin
  useEffect(() => {
    const onHash = () => {
      if (window.location.hash === '#admin') {
        setRoute('admin');
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const usingLocalDemos = dbGames.length === 0 && !hideLocalDemos;
  const activeGames = useMemo(
    () => (dbGames.length > 0 ? dbGames : usingLocalDemos ? LOCAL_DEMO_GAMES : []),
    [dbGames, usingLocalDemos],
  );

  // Filter + Sort
  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = activeGames.filter((game) => {
      const matchesCat =
        selectedCategory === 'todos' || game.category === selectedCategory;
      const matchesSearch =
        !q ||
        game.name.toLowerCase().includes(q) ||
        game.code.toLowerCase().includes(q) ||
        game.description.toLowerCase().includes(q) ||
        CATEGORY_LABELS[game.category].toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });

    const sorted = [...list];
    const byAvailability = (a: GameProduct, b: GameProduct) =>
      Number(isGameAvailable(b)) - Number(isGameAvailable(a));
    const byFeatured = (a: GameProduct, b: GameProduct) =>
      Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured));

    switch (sortBy) {
      case 'preco-asc':
        sorted.sort((a, b) => byAvailability(a, b) || byFeatured(a, b) || a.price - b.price);
        break;
      case 'preco-desc':
        sorted.sort((a, b) => byAvailability(a, b) || byFeatured(a, b) || b.price - a.price);
        break;
      case 'nome-asc':
        sorted.sort(
          (a, b) =>
            byAvailability(a, b) || byFeatured(a, b) || a.name.localeCompare(b.name, 'pt-BR'),
        );
        break;
      case 'lancamentos':
        sorted.sort(
          (a, b) =>
            byAvailability(a, b) ||
            byFeatured(a, b) ||
            Number(b.isNewRelease) - Number(a.isNewRelease) ||
            (b.releaseYear ?? 0) - (a.releaseYear ?? 0),
        );
        break;
      case 'recentes':
      default:
        sorted.sort(
          (a, b) => byAvailability(a, b) || byFeatured(a, b) || b.updatedAtMs - a.updatedAtMs,
        );
        break;
    }
    return sorted;
  }, [activeGames, searchQuery, selectedCategory, sortBy]);

  const releaseGames = useMemo(
    () =>
      activeGames
        .filter((g) => g.isNewRelease)
        .sort(
          (a, b) =>
            Number(isGameAvailable(b)) - Number(isGameAvailable(a)) ||
            Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured)) ||
            b.updatedAtMs - a.updatedAtMs,
        ),
    [activeGames],
  );

  const visibleReleases = useMemo(
    () => (showAllReleases ? releaseGames : releaseGames.slice(0, 3)),
    [releaseGames, showAllReleases],
  );

  const cartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems],
  );

  const handleAddToCart = (game: GameProduct) => {
    if (game.status !== 'disponivel' || game.stock <= 0) return;
    setCartItems((prev) => {
      const idx = prev.findIndex((i) => i.game.id === game.id);
      if (idx >= 0) {
        const next = [...prev];
        const newQty = Math.min(game.stock, next[idx].quantity + 1);
        next[idx] = { game, quantity: newQty };
        return next;
      }
      return [...prev, { game, quantity: 1 }];
    });
    setCartBumpKey((k) => k + 1);
  };

  const handleUpdateQty = (gameId: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((item) => {
          if (item.game.id !== gameId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          return {
            ...item,
            quantity: Math.min(Math.max(1, item.game.stock), nextQty),
          };
        })
        .filter((i): i is CartItem => i !== null),
    );
  };

  const handleRemoveFromCart = (gameId: string) => {
    setCartItems((prev) => prev.filter((item) => item.game.id !== gameId));
  };

  const handleNavigateRoute = (nextRoute: ActiveRoute, sectionId?: string) => {
    setRoute(nextRoute);
    if (nextRoute === 'admin') {
      window.location.hash = 'admin';
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (window.location.hash === '#admin') {
      window.history.replaceState(null, '', window.location.pathname);
    }
    if (sectionId) {
      window.requestAnimationFrame(() => {
        const el = document.getElementById(sectionId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col text-[#E8ECF4]">
      <StoreHeader
        route={route}
        cartCount={cartCount}
        cartBumpKey={cartBumpKey}
        onOpenCart={() => setCartOpen(true)}
        onNavigateRoute={handleNavigateRoute}
      />

      {route === 'admin' ? (
        <AdminPanel
          gateToken={gateToken}
          onGateVerified={(token) => setGateToken(token)}
          onGateReset={() => setGateToken(null)}
          user={user}
          authReady={authReady}
          isAdmin={isAdmin}
          games={activeGames}
          usingLocalDemos={usingLocalDemos}
          onRefreshCatalog={refreshCatalog}
          onBackToStore={() => handleNavigateRoute('store', 'inicio')}
        />
      ) : (
        <main className="flex-1">
          {/* 1. HERO BANNER — PS2 Campaign Aesthetic */}
          <section
            id="inicio"
            className="relative min-h-[64vh] sm:min-h-[80vh] lg:min-h-[86vh] flex items-center overflow-hidden pt-16 sm:pt-20"
          >
            {/* Studio background photograph */}
            <img
              src={HERO_BANNER_IMAGE}
              alt="Console PlayStation 2 e caixas físicas translúcidas azuis sob iluminação de estúdio"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover object-[72%_center] select-none pointer-events-none"
            />
            {/* Measured dark contrast scrim ensuring WCAG AA readability */}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#06070B] via-[#06070B]/88 to-[#06070B]/25"
            />
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#06070B] to-transparent"
            />

            <div className="relative z-10 max-w-[1320px] w-full mx-auto px-4 sm:px-8 py-12 sm:py-24">
              <div className="max-w-2xl">
                <p className="text-[11px] sm:text-sm font-medium tracking-[0.14em] uppercase text-[#2E7CF6] mb-3.5 sm:mb-5">
                  PlayStation 2 · Coleção Física
                </p>

                <h1 className="font-display text-[clamp(1.95rem,5vw,4.25rem)] font-bold text-white leading-[1.06] tracking-tight text-balance mb-4 sm:mb-6">
                  UMA GERAÇÃO INTEIRA DE CLÁSSICOS.
                </h1>

                <p className="text-sm sm:text-lg text-[#C0C8D8] leading-relaxed max-w-xl mb-7 sm:mb-10">
                  Reviva os melhores jogos da história do PlayStation 2.
                </p>

                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => handleNavigateRoute('store', 'catalogo')}
                    className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-lg bg-[#0050C8] hover:bg-[#2E7CF6] text-white text-sm font-semibold tracking-wide transition-colors cursor-pointer whitespace-nowrap"
                  >
                    EXPLORAR CATÁLOGO
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* 2. LANÇAMENTOS (EM DESTAQUE LOGO ABAIXO DO HERO) */}
          {releaseGames.length > 0 && (
            <section
              id="lancamentos"
              className="scroll-mt-16 border-y border-[#2E7CF6]/25 bg-[#090D16]"
            >
              <div className="max-w-[1320px] mx-auto px-3.5 sm:px-8 py-12 sm:py-16">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6 sm:mb-8">
                  <div>
                    <p className="text-[11px] sm:text-xs font-medium tracking-[0.14em] uppercase text-[#2E7CF6] mb-1.5">
                      Novidades
                    </p>
                    <h2 className="font-display text-2xl sm:text-4xl font-semibold text-white tracking-tight">
                      Lançamentos
                    </h2>
                    <p className="text-sm text-[#98A2B8] mt-1.5">
                      Recém-chegados ao acervo prontos para adicionar ao seu combo.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-7">
                  {visibleReleases.map((game, idx) => (
                    <div
                      key={`release-${game.id}`}
                      className={!showAllReleases && idx === 2 ? 'hidden lg:block h-full' : 'h-full'}
                    >
                      <CatalogProductCard
                        game={game}
                        index={idx}
                        onInspect={setInspectedGame}
                        onAddToCart={handleAddToCart}
                      />
                    </div>
                  ))}
                </div>

                {releaseGames.length > 2 && (
                  <div
                    className={`mt-7 sm:mt-9 flex justify-center ${
                      releaseGames.length === 3 ? 'lg:hidden' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setShowAllReleases((prev) => !prev)}
                      className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg border border-[#2E7CF6]/60 bg-[#0D121C] hover:bg-[#003791]/40 text-sm font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {showAllReleases ? (
                        <>
                          Ver menos
                          <ChevronUp className="w-4 h-4" />
                        </>
                      ) : (
                        <>
                          Ver mais
                          <ChevronDown className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* 3. CATÁLOGO */}
          <section
            id="catalogo"
            className="scroll-mt-16 max-w-[1320px] mx-auto px-3.5 sm:px-8 py-14 sm:py-24"
          >
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 sm:gap-6 mb-7 sm:mb-10">
              <div>
                <h2 className="font-display text-2xl sm:text-4xl font-semibold text-white tracking-tight mb-2">
                  Catálogo
                </h2>
                <p className="text-sm sm:text-[15px] text-[#98A2B8] max-w-xl">
                  Combo promocional: leve <span className="text-[#E8ECF4] font-medium">3 jogos por R$ 25,00</span> ou <span className="text-[#E8ECF4] font-medium">6 jogos por R$ 45,00</span>. Clique em qualquer capa para visualizar.
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <SlidersHorizontal className="w-4 h-4 text-[#98A2B8] hidden sm:block" />
                <label htmlFor="sort-select" className="sr-only">
                  Ordenar jogos
                </label>
                <select
                  id="sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="px-3.5 py-2.5 rounded-lg bg-[#0D121C] border border-[#232A3B] text-xs font-medium text-[#E8ECF4] focus:border-[#2E7CF6] outline-none cursor-pointer"
                >
                  <option value="recentes">Ordenar: Destaques</option>
                  <option value="preco-asc">Menor preço</option>
                  <option value="preco-desc">Maior preço</option>
                  <option value="nome-asc">Nome (A–Z)</option>
                  <option value="lancamentos">Lançamentos</option>
                </select>
              </div>
            </div>

            {/* Category Filter Tabs (interactive buttons allowed & clean) */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-8 border-b border-[#232A3B]">
              <button
                type="button"
                onClick={() => setSelectedCategory('todos')}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedCategory === 'todos'
                    ? 'bg-[#0050C8] text-white'
                    : 'text-[#98A2B8] hover:text-white hover:bg-[#10141E]'
                }`}
              >
                Todos
              </button>
              {CATEGORY_ORDER.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-[#0050C8] text-white'
                      : 'text-[#98A2B8] hover:text-white hover:bg-[#10141E]'
                  }`}
                >
                  {CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>

            {/* Removable Demo Mode Clarity Line */}
            {usingLocalDemos && !catalogLoading && (
              <div className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3 px-4 rounded-lg border border-[#232A3B] bg-[#0D121C] text-xs text-[#C0C8D8]">
                <span>
                  Exibindo 4 exemplos de demonstração para apresentação da loja. Você pode editá-los ou removê-los pelo painel administrativo.
                </span>
                <button
                  type="button"
                  onClick={() => handleNavigateRoute('admin')}
                  className="text-[#2E7CF6] hover:text-white font-medium whitespace-nowrap cursor-pointer text-left sm:text-right"
                >
                  Gerenciar no painel
                </button>
              </div>
            )}

            {catalogError && (
              <div className="mb-8 rounded-lg border border-[#B91C1C]/60 bg-[#450A0A]/35 px-4 py-3 text-sm text-[#FECACA]">
                {catalogError}
              </div>
            )}

            {catalogLoading ? (
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-7">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-[340px] sm:h-[460px] rounded-xl border border-[#232A3B]/60 bg-[#0C1018] animate-pulse"
                  />
                ))}
              </div>
            ) : filteredGames.length === 0 ? (
              <div className="py-20 text-center border border-[#232A3B] rounded-xl bg-[#0C1018]/60 px-6">
                <Search className="w-7 h-7 text-[#98A2B8] mx-auto mb-3" />
                <h3 className="font-display text-xl font-medium text-white mb-2">
                  Nenhum jogo encontrado
                </h3>
                <p className="text-sm text-[#98A2B8] max-w-md mx-auto mb-6">
                  {activeGames.length === 0
                    ? 'O catálogo está pronto para receber seus jogos físicos de PlayStation 2.'
                    : 'Tente ajustar o termo pesquisado ou selecionar outra categoria.'}
                </p>
                {searchQuery || selectedCategory !== 'todos' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('todos');
                    }}
                    className="px-5 py-2.5 rounded-lg border border-[#232A3B] bg-[#10141E] hover:border-[#2E7CF6] text-xs font-medium text-white cursor-pointer"
                  >
                    Limpar filtros
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleNavigateRoute('admin')}
                    className="px-5 py-2.5 rounded-lg bg-[#0050C8] hover:bg-[#2E7CF6] text-xs font-semibold text-white cursor-pointer"
                  >
                    Acessar painel administrativo
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-7 xl:gap-8">
                {filteredGames.map((game, idx) => (
                  <CatalogProductCard
                    key={game.id}
                    game={game}
                    index={idx}
                    onInspect={setInspectedGame}
                    onAddToCart={handleAddToCart}
                  />
                ))}
              </div>
            )}
          </section>
        </main>
      )}

      {/* 4. CONTATO & RODAPÉ */}
      <footer
        id="contato"
        className="scroll-mt-20 border-t border-[#232A3B] bg-[#06070B]"
      >
        <div className="max-w-[1320px] mx-auto px-5 sm:px-8 py-14 sm:py-16">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-8 pb-10 border-b border-[#232A3B]/70">
            <div className="max-w-lg">
              <p className="font-display text-xl font-semibold text-white mb-2">
                [OSG] Old School Games
              </p>
              <p className="text-sm text-[#98A2B8] leading-relaxed">
                Especializada exclusivamente em jogos físicos de PlayStation 2. Atendimento direto, confirmação de estoque em tempo real e fechamento seguro pelo WhatsApp.
              </p>
            </div>

            <a
              href={buildWhatsAppContactUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-lg bg-[#0050C8] hover:bg-[#2E7CF6] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-4 h-4" />
              Falar no WhatsApp · {WHATSAPP_DISPLAY}
            </a>
          </div>

          <div className="pt-8 pb-6 sm:pb-2 pr-16 sm:pr-20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#98A2B8]">
            <p>© {new Date().getFullYear()} [OSG] Old School Games. Todos os direitos reservados.</p>
            <div className="flex items-center gap-6">
              <button
                type="button"
                onClick={() => handleNavigateRoute('store', 'catalogo')}
                className="hover:text-white transition-colors cursor-pointer"
              >
                Catálogo
              </button>
              <button
                type="button"
                onClick={() => handleNavigateRoute('admin')}
                aria-label="Acesso"
                className="p-2 -m-2 flex items-center justify-center cursor-pointer group"
              >
                <span className="block w-2.5 h-2.5 rounded-full bg-[#3A4357]/80 group-hover:bg-[#2E7CF6] transition-colors" />
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* Floating bottom-right search button with live suggestions */}
      {route === 'store' && (
        <FloatingSearch
          games={activeGames}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onInspectGame={setInspectedGame}
          onViewAllResults={() => handleNavigateRoute('store', 'catalogo')}
        />
      )}

      {/* 3D Product Inspection Modal (Three.js DVD Case + Disc 360°) */}
      <ProductInspectionModal
        game={inspectedGame}
        onClose={() => setInspectedGame(null)}
        onAddToCart={handleAddToCart}
      />

      {/* Slide-over Persistent Shopping Cart */}
      <CartDrawer
        open={cartOpen}
        items={cartItems}
        catalogGames={activeGames}
        onClose={() => setCartOpen(false)}
        onAddToCart={handleAddToCart}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveFromCart}
        onClearCart={() => setCartItems([])}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StorefrontApp />
    </ErrorBoundary>
  );
}
