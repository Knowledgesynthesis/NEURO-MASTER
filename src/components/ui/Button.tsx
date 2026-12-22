import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

type Variant = 'primary' | 'ghost' | 'outline' | 'soft';
export function Button({ className, variant = 'primary', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const v: Record<Variant, string> = {
    primary: 'bg-primary text-primary-foreground hover:opacity-90',
    ghost: 'hover:bg-muted',
    outline: 'border hover:bg-muted',
    soft: 'bg-muted hover:bg-muted/70',
  };
  return (
    <button
      type="button"
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50',
        v[variant],
        className,
      )}
      {...p}
    />
  );
}
