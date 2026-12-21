import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Topic accent color from hue, readable in light and dark. */
export const hsl = (h: number, s = 70, l = 50, a = 1) => `hsl(${h} ${s}% ${l}% / ${a})`;
