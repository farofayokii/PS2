import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Disc3,
  FolderOpen,
  MessageCircle,
  RotateCcw,
  ShoppingCart,
  X,
} from 'lucide-react';
import { generateOrderDraft, registerOrder } from '../lib/orderService';
import { buildWhatsAppSingleProductOrderUrl } from '../lib/whatsapp';
import {
  CATEGORY_LABELS,
  deriveFallbackProductCode,
  formatBRL,
  isGameAvailable,
  type GameProduct,
} from '../types/game';
import { PS2CaseViewer3D, type ViewerStageMode } from './PS2CaseViewer3D';

interface ProductInspectionModalProps {
  game: GameProduct | null;
  onClose: () => void;
  onAddToCart: (game: GameProduct) => void;
}

const CASE_ONLY_MODES: { id: ViewerStageMode; label: string }[] = [
  { id: 'front', label: 'Frente' },
  { id: 'spine', label: 'Lateral' },
  { id: 'back', label: 'Costas' },
];

const DISC_MODES: { id: ViewerStageMode; label: string }[] = [
  { id: 'open', label: 'Abrir caixa' },
  { id: 'disc', label: 'Disco 360°' },
];

export function ProductInspectionModal({
  game,
  onClose,
  onAddToCart,
}: ProductInspectionModalProps) {
  const [mode, setMode] = useState<ViewerStageMode>('front');
  const [justAdded, setJustAdded] = useState(false);
  const [closing, setClosing] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [orderNonce, setOrderNonce] = useState(0);
  const [lastOrderNumber, setLastOrderNumber] = useState<string | null>(null);
  const mouseDownOnBackdropRef = useRef(false);

  const hasDiscArt = Boolean(game?.discImageUrl && game.discImageUrl.trim().length > 0);
  const visibleModes = hasDiscArt ? [...CASE_ONLY_MODES, ...DISC_MODES] : CASE_ONLY_MODES;

  const orderDraft = useMemo(() => {
    if (!game) return null;
    return generateOrderDraft();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game?.id, orderNonce]);

  useEffect(() => {
    if (game) {
      setMode('front');
      setJustAdded(false);
      setClosing(false);
      setHasInteracted(false);
      setLastOrderNumber(null);
    }
  }, [game]);

  useEffect(() => {
    if (!game) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleSmoothClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  });

  if (!game) return null;

  const available = isGameAvailable(game);
  const productCode = game.code || deriveFallbackProductCode(game.id);
  const whatsappOrderUrl =
    available && orderDraft
      ? buildWhatsAppSingleProductOrderUrl(game, orderDraft.orderNumber)
      : '#';

  const handleSmoothClose = () => {
    setMode('front');
    setClosing(true);
    window.setTimeout(() => {
      setClosing(false);
      onClose();
    }, 220);
  };

  const handleAdd = () => {
    if (!available) return;
    onAddToCart(game);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1400);
  };

  const handleDirectWhatsAppOrder = () => {
    if (!available || !orderDraft) return;
    const currentDraft = orderDraft;
    setLastOrderNumber(currentDraft.orderNumber);
    void registerOrder([{ game, quantity: 1 }], 'produto', currentDraft).catch((err) => {
      console.error('Falha ao registrar pedido direto:', err);
    });
    window.setTimeout(() => setOrderNonce((n) => n + 1), 150);
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-6 transition-opacity duration-200 ${
        closing ? 'opacity-0' : 'opacity-100'
      }`}
      style={{ backgroundColor: 'rgba(4, 6, 12, 0.92)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="ps2-modal-title"
      onMouseDown={(e) => {
        mouseDownOnBackdropRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        const startedOutside = mouseDownOnBackdropRef.current;
        mouseDownOnBackdropRef.current = false;
        if (startedOutside && e.target === e.currentTarget) handleSmoothClose();
      }}
    >
      <div
        className={`relative w-full max-w-[1220px] h-full sm:h-[min(86vh,740px)] bg-[#0A0E17] border border-[#232A3B] sm:rounded-xl overflow-hidden flex flex-col lg:flex-row transition-transform duration-300 ${
          closing ? 'scale-95 translate-y-2' : 'scale-100 translate-y-0'
        }`}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={handleSmoothClose}
          aria-label="Fechar apresentação 3D"
          className="absolute top-4 right-4 z-30 w-10 h-10 rounded-lg bg-[#10141E]/95 border border-[#232A3B] text-[#E8ECF4] hover:border-[#2E7CF6] hover:text-white flex items-center justify-center transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Left / Top — Dedicated 3D Inspection Stage */}
        <div
          className="relative w-full lg:w-[62%] h-[46vh] min-h-[290px] lg:h-full shrink-0 overflow-hidden"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(0, 55, 145, 0.24) 0%, rgba(10, 14, 23, 0.96) 68%, #06080F 100%)',
          }}
        >
          <PS2CaseViewer3D
            game={game}
            mode={mode}
            onInteract={() => setHasInteracted(true)}
          />

          {/* Prominent drag hint with arrows (softly dims after user starts dragging) */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute bottom-16 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#0B101C]/90 border border-[#2A3F66]/80 text-[11px] sm:text-xs font-medium text-[#E8ECF4] whitespace-nowrap transition-opacity duration-300 ${
              hasInteracted ? 'opacity-35' : 'opacity-100'
            }`}
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#2E7CF6] shrink-0" />
            <span>{mode === 'disc' ? 'Arraste para girar o disco' : 'Arraste para visualizar'}</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#2E7CF6] shrink-0" />
          </div>

          {/* Unified Compact Bottom Dock inside 3D stage */}
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 max-w-[94%]">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0D121D]/95 border border-[#232A3B] overflow-x-auto">
              {visibleModes.map((item) => {
                const active = mode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setMode(item.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0050C8] text-white'
                        : 'text-[#98A2B8] hover:text-white hover:bg-[#161B28]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right / Bottom — Contiguous Product Purchase Panel */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 lg:p-10 flex flex-col justify-between bg-[#0D121C] border-t lg:border-t-0 lg:border-l border-[#232A3B]">
          <div>
            {/* Clean unboxed metadata row */}
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#98A2B8] mb-3 pr-10">
              <span className="font-mono text-[#C0C8D8]">{productCode}</span>
              <span aria-hidden="true">·</span>
              <span>{game.platform}</span>
              <span aria-hidden="true">·</span>
              <span>{CATEGORY_LABELS[game.category]}</span>
              {game.isDemo && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#C0C8D8]">Exemplo de demonstração</span>
                </>
              )}
            </div>

            <h2
              id="ps2-modal-title"
              className="font-display text-2xl sm:text-3xl font-semibold text-white tracking-tight text-balance mb-4"
            >
              {game.name}
            </h2>

            <div className="flex items-baseline justify-between gap-4 pb-6 border-b border-[#232A3B]">
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-white">
                {formatBRL(game.price)}
              </p>
              <p className={`text-xs font-medium ${available ? 'text-[#C0C8D8]' : 'text-[#98A2B8]'}`}>
                {available
                  ? `Em estoque · ${game.stock} ${game.stock === 1 ? 'unidade' : 'unidades'}`
                  : 'Indisponível'}
              </p>
            </div>

            <p className="text-sm sm:text-[15px] text-[#C0C8D8] leading-relaxed mt-6 mb-7">
              {game.description}
            </p>

            {/* Interactive disc showcase shortcuts (shown only when disc/inside art is uploaded) */}
            {hasDiscArt && (
              <div className="grid grid-cols-2 gap-3 mb-8">
                <button
                  type="button"
                  onClick={() => setMode(mode === 'open' ? 'front' : 'open')}
                  className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'open'
                      ? 'border-[#2E7CF6] bg-[#003791]/35 text-white'
                      : 'border-[#232A3B] bg-[#10141E] text-[#C0C8D8] hover:border-[#3A4A6B] hover:text-white'
                  }`}
                >
                  {mode === 'open' ? <RotateCcw className="w-3.5 h-3.5" /> : <FolderOpen className="w-3.5 h-3.5" />}
                  {mode === 'open' ? 'Fechar caixa' : 'Abrir caixa'}
                </button>
                <button
                  type="button"
                  onClick={() => setMode(mode === 'disc' ? 'open' : 'disc')}
                  className={`flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    mode === 'disc'
                      ? 'border-[#2E7CF6] bg-[#003791]/35 text-white'
                      : 'border-[#232A3B] bg-[#10141E] text-[#C0C8D8] hover:border-[#3A4A6B] hover:text-white'
                  }`}
                >
                  <Disc3 className="w-3.5 h-3.5" />
                  {mode === 'disc' ? 'Voltar à caixa' : 'Inspecionar disco'}
                </button>
              </div>
            )}

            {/* Physical media specs */}
            <div className="space-y-2.5 text-xs border-t border-[#232A3B] pt-5">
              <div className="flex items-center justify-between gap-4">
                <span className="text-[#98A2B8]">Código</span>
                <span className="text-[#E8ECF4] font-mono">{productCode}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-[#98A2B8]">Formato</span>
                <span className="text-[#E8ECF4]">Mídia física em caixa DVD</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-[#98A2B8]">Plataforma</span>
                <span className="text-[#E8ECF4]">PlayStation 2</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-[#98A2B8]">Pedido</span>
                <span className="text-[#E8ECF4]">Direto pelo WhatsApp</span>
              </div>
            </div>
          </div>

          <div className="pt-6 mt-6 border-t border-[#232A3B] space-y-2.5">
            {lastOrderNumber && (
              <div className="flex items-center justify-center gap-2 text-xs text-[#DCE8FF] bg-[#003791]/30 border border-[#2E7CF6]/45 rounded-lg px-3 py-2">
                <Check className="w-3.5 h-3.5 text-[#2E7CF6] shrink-0" />
                <span>
                  Pedido <span className="font-mono font-semibold">#{lastOrderNumber}</span> registrado!
                </span>
              </div>
            )}

            <button
              type="button"
              disabled={!available}
              onClick={handleAdd}
              className={`w-full flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-lg text-sm font-semibold transition-all duration-200 whitespace-nowrap ${
                !available
                  ? 'bg-[#161B28] text-[#98A2B8] cursor-not-allowed'
                  : justAdded
                    ? 'bg-[#003791] text-white cursor-pointer'
                    : 'bg-[#0050C8] hover:bg-[#2E7CF6] text-white cursor-pointer'
              }`}
            >
              {justAdded ? (
                <>
                  <Check className="w-4 h-4" />
                  Adicionado ao carrinho
                </>
              ) : (
                <>
                  <ShoppingCart className="w-4 h-4" />
                  {available ? 'Adicionar ao carrinho' : 'Indisponível no momento'}
                </>
              )}
            </button>

            {available && (
              <a
                href={whatsappOrderUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleDirectWhatsAppOrder}
                className="w-full flex items-center justify-center gap-2 px-6 py-3 rounded-lg border border-[#232A3B] bg-[#10141E] hover:border-[#2E7CF6] text-[#E8ECF4] hover:text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 text-[#2E7CF6] shrink-0" />
                Pedir este jogo no WhatsApp
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
