import { NOT_CONFIRMED, SOURCES } from '@/content/sources';
import { useProgress } from '@/store/progress';
import { Button } from '@/components/ui/Button';

export default function Sources() {
  const reset = useProgress((s) => s.reset);
  // the same paper can be cited by several sections under different ids; list it once
  const byUrl = new Map<string, (typeof SOURCES)[number]>();
  for (const s of SOURCES) {
    const prev = byUrl.get(s.url);
    if (!prev || (prev.note && !s.note)) byUrl.set(s.url, s);
  }
  const sorted = [...byUrl.values()].sort((a, b) => b.year - a.year || a.label.localeCompare(b.label));
  const partial = sorted.filter((s) => s.note).length;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Sources and how they were checked</h1>
        <p className="mt-1 text-muted-foreground">Criteria, thresholds, doses and formulas were checked in December 2026 against the guideline, consensus statement, trial or FDA label they come from (AHA/ASA, AAN, ESO, ILAE, AES, EAN/PNS, IDSA, NICE, ICHD-3, MDS, the Alzheimer's Association, Brain Trauma Foundation, AAP, the McDonald, IPND and MOGAD criteria, and FDA labels). Every fact links to its source. An asterisk marks one of the {partial} sources read only as an abstract, summary or secondary quote.</p>
      </div>
      <section className="rounded-2xl border border-amber-500/40 bg-amber-500/5 p-4">
        <h2 className="font-semibold">Not confirmed in full text</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{NOT_CONFIRMED.map((x) => <li key={x}>{x}</li>)}</ul>
      </section>
      <section>
        <h2 className="mb-2 font-semibold">{sorted.length} sources</h2>
        <ul className="divide-y rounded-2xl border">
          {sorted.map((s) => (
            <li key={s.id} className="flex items-start gap-3 p-3 text-sm">
              <span className="w-12 shrink-0 font-semibold tabular-nums text-muted-foreground">{s.year}</span>
              <span className="min-w-0 flex-1">
                <a href={s.url} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">{s.label}</a>
                {s.note && <span className="block text-xs text-muted-foreground">* {s.note}</span>}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className="rounded-2xl border p-4 text-sm">
        <h2 className="font-semibold">Your progress</h2>
        <p className="mt-1 text-muted-foreground">Saved in this browser only. Works offline after the first visit.</p>
        <Button variant="outline" className="mt-3" onClick={() => { if (confirm('Clear all progress?')) reset(); }}>Reset progress</Button>
      </section>
    </div>
  );
}
