import { cn } from '@/lib/utils';

export function Slider({ label, value, min, max, step = 1, unit = '', onChange, hint, accent }: {
  label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void; hint?: string; accent?: string;
}) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums text-base font-semibold">{value}{unit}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 w-full"
        style={{ accentColor: accent }}
        aria-label={label}
      />
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

export function Toggle({ label, on, onChange, hint }: { label: string; on: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={cn('flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left text-sm transition', on ? 'border-primary bg-primary/10' : 'hover:bg-muted')}
    >
      <span>
        <span className="font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
      <span className={cn('relative h-5 w-9 shrink-0 rounded-full transition', on ? 'bg-primary' : 'bg-muted-foreground/30')}>
        <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all', on ? 'left-[18px]' : 'left-0.5')} />
      </span>
    </button>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { v: T; l: string }[]; onChange: (v: T) => void; label?: string }) {
  return (
    <div>
      {label && <div className="mb-1 text-sm font-medium">{label}</div>}
      <div className="flex flex-wrap gap-1 rounded-xl bg-muted p-1" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.v}
            type="button"
            role="radio"
            aria-checked={value === o.v}
            onClick={() => onChange(o.v)}
            className={cn('flex-1 rounded-lg px-2 py-1.5 text-xs font-medium transition sm:text-sm', value === o.v ? 'bg-background shadow' : 'text-muted-foreground hover:text-foreground')}
          >
            {o.l}
          </button>
        ))}
      </div>
    </div>
  );
}

export type Tone = 'ok' | 'warn' | 'stop' | 'info';
const toneCls: Record<Tone, string> = {
  ok: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200',
  warn: 'border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200',
  stop: 'border-rose-500/40 bg-rose-500/10 text-rose-900 dark:text-rose-200',
  info: 'border-sky-500/40 bg-sky-500/10 text-sky-900 dark:text-sky-200',
};
export function Verdict({ tone, title, children }: { tone: Tone; title: string; children?: React.ReactNode }) {
  return (
    <div className={cn('rounded-xl border p-3 transition-colors', toneCls[tone])} aria-live="polite">
      <div className="font-semibold">{title}</div>
      {children && <div className="mt-1 text-sm opacity-90">{children}</div>}
    </div>
  );
}
