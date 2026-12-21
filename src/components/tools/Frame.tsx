import type { ReactNode } from 'react';
import { Card } from '@/components/ui/Card';
import { Cite } from '@/components/ui/Cite';
import { useProgress } from '@/store/progress';

/** Card wrapper for an interactive tool. Marks the tool as used on first interaction. */
export function Frame({ id, title, sub, src, children }: { id: string; title: string; sub?: string; src?: string[]; children: ReactNode }) {
  const use = useProgress((s) => s.use);
  return (
    <Card className="p-4 sm:p-5" onPointerDownCapture={() => use(id)} onKeyDownCapture={() => use(id)}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-lg font-semibold">{title}</h3>
          {sub && <p className="text-sm text-muted-foreground">{sub}</p>}
        </div>
        <Cite ids={src} />
      </div>
      {children}
    </Card>
  );
}

/** A labeled number, large. */
export function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: string }) {
  return (
    <div className="rounded-xl bg-muted/60 px-3 py-2">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-xl font-bold tabular-nums" style={{ color: tone }}>{value}</div>
    </div>
  );
}
