import type { ReactNode } from 'react';

export type Scale = (v: number) => number;

/**
 * SVG chart frame with axes, grid and labels. Children receive the x and y scale functions.
 * Responsive: viewBox + w-full. Colors follow the theme through currentColor.
 */
export function Plot({ w = 360, h = 240, x, y, xLabel, yLabel, xTicks, yTicks, title, children, pad = { l: 44, r: 12, t: 14, b: 36 } }: {
  w?: number; h?: number; x: [number, number]; y: [number, number]; xLabel?: string; yLabel?: string;
  xTicks?: number[]; yTicks?: number[]; title?: string; children: (sx: Scale, sy: Scale) => ReactNode;
  pad?: { l: number; r: number; t: number; b: number };
}) {
  const sx: Scale = (v) => pad.l + ((v - x[0]) / (x[1] - x[0])) * (w - pad.l - pad.r);
  const sy: Scale = (v) => h - pad.b - ((v - y[0]) / (y[1] - y[0])) * (h - pad.t - pad.b);
  const fmt = (v: number) => (Math.abs(v) >= 100 || Number.isInteger(v) ? String(v) : v.toFixed(1));
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" role="img" aria-label={title ?? `${yLabel ?? ''} against ${xLabel ?? ''}`}>
      {title && <title>{title}</title>}
      <g className="text-muted-foreground" fontSize={10}>
        {(yTicks ?? []).map((v) => (
          <g key={`y${v}`}>
            <line x1={pad.l} x2={w - pad.r} y1={sy(v)} y2={sy(v)} stroke="currentColor" strokeOpacity={0.15} />
            <text x={pad.l - 4} y={sy(v) + 3} textAnchor="end" fill="currentColor">{fmt(v)}</text>
          </g>
        ))}
        {(xTicks ?? []).map((v) => (
          <g key={`x${v}`}>
            <line x1={sx(v)} x2={sx(v)} y1={pad.t} y2={h - pad.b} stroke="currentColor" strokeOpacity={0.15} />
            <text x={sx(v)} y={h - pad.b + 12} textAnchor="middle" fill="currentColor">{fmt(v)}</text>
          </g>
        ))}
        <line x1={pad.l} x2={w - pad.r} y1={h - pad.b} y2={h - pad.b} stroke="currentColor" strokeOpacity={0.6} />
        <line x1={pad.l} x2={pad.l} y1={pad.t} y2={h - pad.b} stroke="currentColor" strokeOpacity={0.6} />
        {xLabel && <text x={(pad.l + w - pad.r) / 2} y={h - 6} textAnchor="middle" fill="currentColor">{xLabel}</text>}
        {yLabel && <text x={12} y={(pad.t + h - pad.b) / 2} textAnchor="middle" fill="currentColor" transform={`rotate(-90 12 ${(pad.t + h - pad.b) / 2})`}>{yLabel}</text>}
      </g>
      {children(sx, sy)}
    </svg>
  );
}
