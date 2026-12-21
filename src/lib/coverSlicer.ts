import type { CSSProperties } from 'react';

export interface SliceRect {
  start: number;
  end: number;
}

/**
 * Computes exact CSS background-image styles that extract a horizontal slice [start, end]
 * from a single full unfolded PS2 DVD wraparound cover image without cropping distortion
 * or requiring canvas/CORS pixel readback.
 */
export function getCoverSliceStyle(
  imageUrl: string,
  slice: SliceRect,
  spineStartRatio = 0.474,
  spineEndRatio = 0.526,
): CSSProperties {
  const safeStart = Math.max(0, Math.min(0.95, slice.start));
  const safeEnd = Math.max(safeStart + 0.01, Math.min(1, slice.end));
  const widthFrac = safeEnd - safeStart;
  const denom = 1 - widthFrac;
  const posX = denom > 0.0001 ? (safeStart / denom) * 100 : 0;

  void spineStartRatio;
  void spineEndRatio;

  return {
    backgroundImage: `url("${imageUrl.replace(/"/g, '%22')}")`,
    backgroundSize: `${(100 / widthFrac).toFixed(4)}% 100%`,
    backgroundPosition: `${posX.toFixed(4)}% 50%`,
    backgroundRepeat: 'no-repeat',
  };
}

export function getFrontCoverStyle(
  imageUrl: string,
  spineStartRatio = 0.474,
  spineEndRatio = 0.526,
): CSSProperties {
  return getCoverSliceStyle(
    imageUrl,
    { start: spineEndRatio, end: 1 },
    spineStartRatio,
    spineEndRatio,
  );
}

export function getSpineStyle(
  imageUrl: string,
  spineStartRatio = 0.474,
  spineEndRatio = 0.526,
): CSSProperties {
  return getCoverSliceStyle(
    imageUrl,
    { start: spineStartRatio, end: spineEndRatio },
    spineStartRatio,
    spineEndRatio,
  );
}

export function getBackCoverStyle(
  imageUrl: string,
  spineStartRatio = 0.474,
  spineEndRatio = 0.526,
): CSSProperties {
  return getCoverSliceStyle(
    imageUrl,
    { start: 0, end: spineStartRatio },
    spineStartRatio,
    spineEndRatio,
  );
}

export function clampSpineRatios(
  start: number,
  end: number,
): { spineStartRatio: number; spineEndRatio: number } {
  const s = Math.max(0.3, Math.min(0.55, Number.isFinite(start) ? start : 0.474));
  const e = Math.max(0.45, Math.min(0.7, Number.isFinite(end) ? end : 0.526));
  if (s >= e - 0.015) {
    return { spineStartRatio: 0.474, spineEndRatio: 0.526 };
  }
  return {
    spineStartRatio: Number(s.toFixed(3)),
    spineEndRatio: Number(e.toFixed(3)),
  };
}
