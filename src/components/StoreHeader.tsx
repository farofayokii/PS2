import { useEffect, useState } from 'react';
import { Menu, Search, ShoppingCart, X } from 'lucide-react';

export type ActiveRoute = 'store' | 'admin';

interface StoreHeaderProps {
  route: ActiveRoute;
  cartCount: number;
  cartBumpKey: number;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onOpenCart: () => void;
  onNavigateRoute: (route: ActiveRoute, sectionId?: string) => void;
}

export function StoreHeader({
  route,
  cartCount,
  cartBumpKey,
  searchQuery,
  onSearchChange,
  onOpenCart,
  onNavigateRoute,
}: StoreHeaderProps) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleNav = (sectionId: string) => {
    setMobileMenuOpen(false);
    onNavigateRoute('store', sectionId);
  };

  return (
    <header
      className={`fixed top-0 inset-x-0 z-40 transition-all duration-300 ${
        scrolled || route === 'admin'
          ? 'bg-[#06070B]/92 backdrop-blur-md border-b border-[#232A3B]'
          : 'bg-gradient-to-b from-[#06070B]/90 via-[#06070B]/45 to-transparent border-b border-transparent'
      }`}
    >
      <div className="max-w-[1320px] mx-auto px-3.5 sm:px-8 h-14 sm:h-[72px] flex items-center justify-between gap-3 sm:gap-6 lg:gap-8">
        {/* Zone 1: Single-line Brand Wordmark with subtle PS2 cobalt vertical accent bars */}
        <button
          type="button"
          onClick={() => handleNav('inicio')}
          aria-label="[OSG] Old School Games"
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 cursor-pointer group"
        >
          <span
            aria-hidden="true"
            className="flex items-center gap-[3px] h-5"
          >
            <span className="w-[3px] h-full bg-[#2E7CF6] rounded-[1px]" />
            <span className="w-[2px] h-3/4 bg-[#0050C8] rounded-[1px]" />
            <span className="w-[2px] h-full bg-[#C0C8D8]/80 rounded-[1px]" />
          </span>
          <span className="font-display text-base sm:text-lg font-bold tracking-[0.04em] text-white group-hover:text-[#DCE8FF] transition-colors">
            <span className="text-[#2E7CF6] group-hover:text-[#6AA2FF] transition-colors">
              [OSG]
            </span>
            <span className="hidden sm:inline"> Old School Games</span>
          </span>
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Navegação principal"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#C0C8D8]"
        >
          <button
            type="button"
            onClick={() => handleNav('inicio')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer relative py-1 after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-0 hover:after:w-full after:h-[1px] after:bg-[#2E7CF6] after:transition-all"
          >
            Início
          </button>
          <button
            type="button"
            onClick={() => handleNav('catalogo')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer relative py-1 after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-0 hover:after:w-full after:h-[1px] after:bg-[#2E7CF6] after:transition-all"
          >
            Catálogo
          </button>
          <button
            type="button"
            onClick={() => handleNav('lancamentos')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer relative py-1 after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-0 hover:after:w-full after:h-[1px] after:bg-[#2E7CF6] after:transition-all"
          >
            Lançamentos
          </button>
          <button
            type="button"
            onClick={() => handleNav('contato')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer relative py-1 after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-0 hover:after:w-full after:h-[1px] after:bg-[#2E7CF6] after:transition-all"
          >
            Contato
          </button>
        </nav>

        {/* Zone 3: Search, Cart, Admin (clean single-line utility cluster) */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {route === 'store' && (
            <div className="hidden lg:flex items-center relative">
              <Search className="w-4 h-4 text-[#98A2B8] absolute left-3 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  onSearchChange(e.target.value);
                  if (e.target.value.trim().length > 0) {
                    const cat = document.getElementById('catalogo');
                    if (cat && window.scrollY < 160) {
                      cat.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                  }
                }}
                placeholder="Buscar jogo..."
                aria-label="Pesquisar jogos de PlayStation 2"
                className="w-48 xl:w-56 pl-9 pr-3 py-1.5 rounded-lg bg-[#10141E]/90 border border-[#232A3B] text-xs text-white placeholder:text-[#98A2B8] focus:border-[#2E7CF6] transition-colors outline-none"
              />
            </div>
          )}

          {route === 'store' && (
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Abrir busca"
              className="lg:hidden w-10 h-10 rounded-lg text-[#C0C8D8] hover:text-white hover:bg-[#10141E] flex items-center justify-center transition-colors cursor-pointer"
            >
              {searchOpen ? <X className="w-4 h-4" /> : <Search className="w-4 h-4" />}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenCart}
            aria-label={`Abrir carrinho (${cartCount} ${cartCount === 1 ? 'item' : 'itens'})`}
            className={`relative flex items-center gap-2 px-3 sm:px-3.5 py-2 rounded-lg border text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              cartCount > 0
                ? 'bg-[#003791]/45 border-[#2E7CF6]/80 hover:bg-[#0050C8]/65'
                : 'bg-[#10141E] border-[#2E7CF6]/45 hover:border-[#2E7CF6]'
            }`}
          >
            <ShoppingCart className="w-[18px] h-[18px] text-[#E8ECF4]" />
            <span className="hidden sm:inline">Carrinho</span>
            <span
              key={cartBumpKey}
              className={`font-mono tabular-nums text-[11px] font-bold min-w-[20px] h-5 px-1.5 rounded-full flex items-center justify-center ${
                cartCount > 0
                  ? 'bg-[#2E7CF6] text-white animate-cart-bump'
                  : 'bg-[#1C2436] text-[#C0C8D8]'
              }`}
            >
              {cartCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Menu"
            className="md:hidden w-10 h-10 rounded-lg text-[#C0C8D8] hover:text-white hover:bg-[#10141E] flex items-center justify-center transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile expandable search */}
      {searchOpen && route === 'store' && (
        <div className="lg:hidden px-5 pb-3 pt-1 bg-[#06070B]/95 border-b border-[#232A3B]">
          <div className="relative">
            <Search className="w-4 h-4 text-[#98A2B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              autoFocus
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Pesquisar jogos de PS2..."
              aria-label="Pesquisar jogos de PlayStation 2"
              className="w-full pl-9 pr-4 py-2.5 rounded-lg bg-[#10141E] border border-[#232A3B] text-sm text-white placeholder:text-[#98A2B8] focus:border-[#2E7CF6] outline-none"
            />
          </div>
        </div>
      )}

      {/* Mobile navigation dropdown */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-[#06070B]/98 border-b border-[#232A3B] px-5 py-4 space-y-1">
          {[
            { id: 'inicio', label: 'Início' },
            { id: 'catalogo', label: 'Catálogo' },
            { id: 'lancamentos', label: 'Lançamentos' },
            { id: 'contato', label: 'Contato' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium text-[#E8ECF4] hover:bg-[#10141E] transition-colors cursor-pointer"
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </header>
  );
}
