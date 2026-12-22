import type { Scale } from '@/components/ui/Plot';

/** Polyline path from points through the scales. */
export function pathOf(pts: [number, number][], sx: Scale, sy: Scale) {
  return pts.map(([a, b], i) => `${i ? 'L' : 'M'}${sx(a).toFixed(1)},${sy(b).toFixed(1)}`).join(' ');
}
