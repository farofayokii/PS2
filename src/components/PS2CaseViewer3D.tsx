import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { getBackCoverStyle, getFrontCoverStyle, getSpineStyle } from '../lib/coverSlicer';
import { useResolvedImageUrl } from '../lib/mediaStore';
import type { GameProduct } from '../types/game';

export type ViewerStageMode = 'front' | 'spine' | 'back' | 'open' | 'disc';

interface PS2CaseViewer3DProps {
  game: GameProduct;
  mode: ViewerStageMode;
  onInteract?: () => void;
  onFallbackToCss?: () => void;
}

/**
 * Lightweight, zero-WebGL, zero-reflection CSS 3D PlayStation 2 DVD keep-case & disc simulator.
 * Keeps full interactivity (front, spine, back, hinged open cover, sliding optical disc, 360° drag/touch)
 * while remaining instantaneous and smooth on desktop and mobile devices.
 */
export function PS2CaseViewer3D({ game, mode, onInteract }: PS2CaseViewer3DProps) {
  const coverUrl = useResolvedImageUrl(game.coverImageUrl);
  const discUrl = useResolvedImageUrl(game.discImageUrl);

  const spineStart = game.spineStartRatio ?? 0.474;
  const spineEnd = game.spineEndRatio ?? 0.526;

  // User drag rotation offsets (reset cleanly when changing camera preset)
  const [dragOffset, setDragOffset] = useState({ rx: 0, ry: 0 });
  const [discDrag, setDiscDrag] = useState({ rx: 0, ry: 0 });
  const [dragging, setDragging] = useState(false);
  const lastPosRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setDragOffset({ rx: 0, ry: 0 });
    setDiscDrag({ rx: 0, ry: 0 });
  }, [mode, game.id]);

  // Responsive mobile scale so the DVD case never clips on narrow screens
  const [mobileScale, setMobileScale] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 0.72 : 1,
  );

  useEffect(() => {
    const onResize = () => {
      setMobileScale(window.innerWidth < 640 ? 0.72 : 1);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Preset camera angles (clean, no glossy reflections, pure compositor transforms)
  const CASE_W = 240;
  const CASE_H = 338;
  const CASE_D = 26;
  const HALF_D = CASE_D / 2;

  const isOpen = mode === 'open' || mode === 'disc';
  const isDiscFocus = mode === 'disc';

  let baseRx = 0;
  let baseRy = -14;
  let translateX = 0;
  let scale = 1;

  if (mode === 'front') {
    baseRx = 2;
    baseRy = -16;
  } else if (mode === 'spine') {
    baseRx = 0;
    baseRy = 90;
    scale = 1.04;
  } else if (mode === 'back') {
    baseRx = 2;
    baseRy = 180;
  } else if (mode === 'open') {
    baseRx = 4;
    baseRy = -6;
    translateX = 36;
    scale = 0.94;
  } else if (mode === 'disc') {
    baseRx = 0;
    baseRy = 0;
    translateX = 0;
    scale = 0.82;
  }

  const responsiveScale = scale * mobileScale;
  const responsiveTranslateX = translateX * mobileScale;

  const finalCaseRx = Math.max(-35, Math.min(35, baseRx + (isDiscFocus ? 0 : dragOffset.rx)));
  const finalCaseRy = baseRy + (isDiscFocus ? 0 : dragOffset.ry);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    setDragging(true);
    lastPosRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
    onInteract?.();
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging || !lastPosRef.current) return;
    const dx = e.clientX - lastPosRef.current.x;
    const dy = e.clientY - lastPosRef.current.y;
    lastPosRef.current = { x: e.clientX, y: e.clientY };

    if (isDiscFocus) {
      setDiscDrag((prev) => ({
        rx: prev.rx - dy * 0.65,
        ry: prev.ry + dx * 0.75,
      }));
    } else {
      setDragOffset((prev) => ({
        rx: Math.max(-35, Math.min(35, prev.rx - dy * 0.45)),
        ry: prev.ry + dx * 0.65,
      }));
    }
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    setDragging(false);
    lastPosRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const transitionStyle = dragging
    ? 'none'
    : 'transform 460ms cubic-bezier(0.16, 1, 0.3, 1), opacity 320ms ease';

  const frontStyle = coverUrl ? getFrontCoverStyle(coverUrl, spineStart, spineEnd) : undefined;
  const spineStyle = coverUrl ? getSpineStyle(coverUrl, spineStart, spineEnd) : undefined;
  const backStyle = coverUrl ? getBackCoverStyle(coverUrl, spineStart, spineEnd) : undefined;

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className="w-full h-full flex items-center justify-center overflow-hidden cursor-grab active:cursor-grabbing select-none touch-none"
      style={{ perspective: '1300px' }}
      aria-label={`Visualizador 3D leve de ${game.name}. Arraste para girar.`}
    >
      {/* 3D DVD Case Assembly (hidden subtly backward when inspecting disc solo) */}
      <div
        className="relative"
        style={{
          width: `${CASE_W}px`,
          height: `${CASE_H}px`,
          transformStyle: 'preserve-3d',
          opacity: isDiscFocus ? 0.16 : 1,
          transition: transitionStyle,
          transform: `translateX(${isDiscFocus ? -120 * mobileScale : responsiveTranslateX}px) translateZ(${isDiscFocus ? -220 : 0}px) scale(${responsiveScale}) rotateX(${finalCaseRx}deg) rotateY(${finalCaseRy}deg)`,
        }}
      >
        {/* Back Cover + Inner Disc Tray */}
        <div
          className="absolute inset-0 rounded-[3px] bg-[#071326] border border-[#1E355E]"
          style={{
            transform: `translateZ(${-HALF_D}px)`,
            transformStyle: 'preserve-3d',
          }}
        >
          {/* Back cover printed artwork (outside) */}
          <div
            className="absolute inset-[2px] rounded-[2px] bg-[#0A0F1A] overflow-hidden"
            style={{
              ...backStyle,
              transform: 'rotateY(180deg) translateZ(1px)',
              backfaceVisibility: 'hidden',
            }}
          />

          {/* Inner tray disc cradle (visible when open) */}
          <div
            className="absolute inset-[6px] rounded-[2px] bg-[#060E1D] border border-[#172C52] flex items-center justify-center"
            style={{ backfaceVisibility: 'hidden' }}
          >
            <div className="w-[186px] h-[186px] rounded-full border border-[#1C3869] bg-[#040A16] flex items-center justify-center">
              <div className="w-[44px] h-[44px] rounded-full border-2 border-[#23457F] bg-[#0A1833] flex items-center justify-center">
                <div className="w-[18px] h-[18px] rounded-full bg-[#030710] border border-[#1B335E]" />
              </div>
            </div>
          </div>
        </div>

        {/* Left Spine Face (exact center slice of wraparound image) */}
        <div
          className="absolute inset-y-0 bg-[#050A14] border-y border-l border-[#213B66]"
          style={{
            width: `${CASE_D}px`,
            left: `${-HALF_D}px`,
            transform: 'rotateY(-90deg)',
          }}
        >
          <div className="absolute inset-y-[2px] inset-x-0" style={spineStyle} />
        </div>

        {/* Right Opening Edge */}
        <div
          className="absolute inset-y-0 bg-[#08152B] border-y border-r border-[#1F3A68]"
          style={{
            width: `${CASE_D}px`,
            left: `${CASE_W - HALF_D}px`,
            transform: 'rotateY(90deg)',
          }}
        >
          <div className="absolute left-1/2 -translate-x-1/2 top-1/2 -translate-y-1/2 w-[10px] h-[42px] rounded-[2px] bg-[#030711] border border-[#244172]" />
        </div>

        {/* Top & Bottom Amaray blue plastic edges */}
        <div
          className="absolute inset-x-0 bg-[#0A1B38] border-x border-[#1E355E]"
          style={{
            height: `${CASE_D}px`,
            top: `${-HALF_D}px`,
            transform: 'rotateX(90deg)',
          }}
        />
        <div
          className="absolute inset-x-0 bg-[#071226] border-x border-[#1E355E]"
          style={{
            height: `${CASE_D}px`,
            top: `${CASE_H - HALF_D}px`,
            transform: 'rotateX(-90deg)',
          }}
        />

        {/* Hinged Front Door (opens cleanly from spine edge!) */}
        <div
          className="absolute inset-0"
          style={{
            transformOrigin: 'left center',
            transformStyle: 'preserve-3d',
            transition: 'transform 520ms cubic-bezier(0.16, 1, 0.3, 1)',
            transform: `translateZ(${HALF_D}px) rotateY(${isOpen ? -138 : 0}deg)`,
          }}
        >
          {/* Outside Front Cover */}
          <div
            className="absolute inset-0 rounded-[3px] border border-[#223A64] bg-[#080E1A] overflow-hidden"
            style={{ backfaceVisibility: 'hidden' }}
          >
            <div className="absolute inset-[3px] rounded-[2px] bg-[#0A0F1A]" style={frontStyle} />
          </div>

          {/* Inside Front Door (with iconic PS2 memory card slot detail) */}
          <div
            className="absolute inset-0 rounded-[3px] border border-[#172C52] bg-[#060E1D] flex flex-col items-center justify-start pt-10 px-6"
            style={{
              transform: 'rotateY(180deg)',
              backfaceVisibility: 'hidden',
            }}
          >
            <div className="w-24 h-16 rounded-[3px] border border-[#1E3B6E] bg-[#040914] flex flex-col items-center justify-end pb-2">
              <div className="w-16 h-1.5 rounded bg-[#1A3564]" />
            </div>
            <span className="mt-2.5 text-[10px] tracking-wider uppercase text-[#4E6FA3]">
              Memory Card
            </span>
          </div>
        </div>

        {/* Sliding Optical Disc (nested inside tray when closed, slides out when open) */}
        {!isDiscFocus && (
          <div
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            style={{
              width: '188px',
              height: '188px',
              transition: 'transform 540ms cubic-bezier(0.16, 1, 0.3, 1), opacity 280ms ease',
              opacity: isOpen ? 1 : 0,
              transform: isOpen
                ? 'translate3d(88px, 0px, 76px) scale(1)'
                : 'translate3d(0px, 0px, -6px) scale(0.96)',
              transformStyle: 'preserve-3d',
            }}
          >
            <OpticalDisc discUrl={discUrl} title={game.name} size={188} />
          </div>
        )}
      </div>

      {/* Standalone Interactive 360° Disc Spotlight */}
      {isDiscFocus && (
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{ perspective: '1100px' }}
        >
          <div
            style={{
              width: '252px',
              height: '252px',
              transformStyle: 'preserve-3d',
              transition: transitionStyle,
              transform: `rotateX(${discDrag.rx}deg) rotateY(${discDrag.ry}deg)`,
            }}
          >
            <OpticalDisc discUrl={discUrl} title={game.name} size={252} />
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Clean, lightweight two-sided optical DVD disc (matte silver reverse side, zero heavy reflections).
 */
function OpticalDisc({
  discUrl,
  title,
  size,
}: {
  discUrl: string;
  title: string;
  size: number;
}) {
  return (
    <div
      className="relative rounded-full"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        transformStyle: 'preserve-3d',
      }}
    >
      {/* Front Artwork Face */}
      <div
        className="absolute inset-0 rounded-full border border-[#3E5C8F] overflow-hidden flex items-center justify-center"
        style={{
          backfaceVisibility: 'hidden',
          background: discUrl
            ? '#080E1A'
            : 'radial-gradient(circle, #0D2A5C 0%, #163E82 32%, #AEB8C9 33%, #D8DFE9 68%, #003791 69%, #071936 100%)',
        }}
      >
        {discUrl ? (
          <img
            src={discUrl}
            alt={`Disco de ${title}`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="px-6 text-center -mt-20">
            <p className="font-display text-xs font-bold tracking-wider uppercase text-white line-clamp-1">
              {title}
            </p>
          </div>
        )}

        {/* Transparent center clamping ring + spindle hole */}
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/35 bg-[#060911]/85 flex items-center justify-center"
          style={{ width: `${Math.round(size * 0.3)}px`, height: `${Math.round(size * 0.3)}px` }}
        >
          <div
            className="rounded-full bg-[#06070B] border border-[#233861]"
            style={{ width: `${Math.round(size * 0.14)}px`, height: `${Math.round(size * 0.14)}px` }}
          />
        </div>
      </div>

      {/* Reverse Side (Clean matte silver — no GPU-heavy reflections) */}
      <div
        className="absolute inset-0 rounded-full border border-[#7D8AA3] flex items-center justify-center"
        style={{
          transform: 'rotateY(180deg)',
          backfaceVisibility: 'hidden',
          background:
            'radial-gradient(circle, #5D677A 0%, #99A4B8 28%, #C4CCD9 55%, #8F9BB0 88%, #5D677A 100%)',
        }}
      >
        <div
          className="rounded-full border border-[#536078] bg-[#060911]/80 flex items-center justify-center"
          style={{ width: `${Math.round(size * 0.3)}px`, height: `${Math.round(size * 0.3)}px` }}
        >
          <div
            className="rounded-full bg-[#06070B] border border-[#233861]"
            style={{ width: `${Math.round(size * 0.14)}px`, height: `${Math.round(size * 0.14)}px` }}
          />
        </div>
      </div>
    </div>
  );
}
