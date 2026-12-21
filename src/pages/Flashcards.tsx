import { useMemo, useState } from 'react';
import { Check, RotateCcw, Shuffle, X } from 'lucide-react';
import { FLASHCARDS } from '@/content/flashcards';
import { PILLARS, PILLAR_ORDER, TOPIC } from '@/content/topics';
import type { Pillar } from '@/content/types';
import { useProgress } from '@/store/progress';
import { Button } from '@/components/ui/Button';
import { FactBody } from '@/components/ui/FactCard';
import { cn } from '@/lib/utils';

const DECKS: { id: 'all' | Pillar; name: string }[] = [
  { id: 'all', name: 'All' },
  ...PILLAR_ORDER.map((p) => ({ id: p, name: PILLARS[p].name })),
];

export default function Flashcards() {
  const known = useProgress((s) => s.known);
  const setKnown = useProgress((s) => s.setKnown);
  const [deckId, setDeckId] = useState<'all' | Pillar>('all');
  const [onlyUnknown, setOnlyUnknown] = useState(false);
  const [seed, setSeed] = useState(0);
  const deck = useMemo(() => {
    const d = FLASHCARDS.filter((c) => (deckId === 'all' || TOPIC[c.topic]?.pillar === deckId) && (!onlyUnknown || !known[c.id]));
    if (!seed) return d;
    const b = [...d];
    for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
    return b;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onlyUnknown, seed, deckId]);
  const [i, setI] = useState(0);
  const [flip, setFlip] = useState(false);
  const c = deck[Math.min(i, deck.length - 1)];
  const t = c ? TOPIC[c.topic] : undefined;
  const knownCount = FLASHCARDS.filter((x) => known[x.id]).length;

  const go = (k: boolean) => {
    if (!c) return;
    setKnown(c.id, k);
    setFlip(false);
    setI((x) => (x + 1) % Math.max(1, deck.length));
  };
  const restart = () => { setI(0); setFlip(false); };

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-2xl font-bold">Flashcards</h1>
      <p className="text-muted-foreground">Answer out loud, then flip. {knownCount}/{FLASHCARDS.length} marked known.</p>
      <div className="my-3 flex flex-wrap gap-1">
        {DECKS.map((d) => (
          <button key={d.id} type="button" aria-pressed={deckId === d.id} onClick={() => { setDeckId(d.id); restart(); }} className={cn('rounded-full border px-3 py-1 text-xs', deckId === d.id ? 'border-primary bg-primary/10 font-semibold' : 'hover:bg-muted')}>{d.name}</button>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => { setSeed((s) => s + 1); restart(); }}><Shuffle className="h-4 w-4" /> Shuffle</Button>
        <Button variant={onlyUnknown ? 'primary' : 'outline'} onClick={() => { setOnlyUnknown(!onlyUnknown); restart(); }}>Only ones I don't know</Button>
      </div>
      {!c || !t ? (
        <div className="rounded-2xl border p-8 text-center">All known. <button className="font-medium text-primary" onClick={() => setOnlyUnknown(false)}>Show all</button></div>
      ) : (
        <>
          <div className="[perspective:1200px]">
            <button type="button" onClick={() => setFlip(!flip)} aria-label={flip ? 'Show question' : 'Show answer'} className="relative h-80 w-full transition-transform duration-500 [transform-style:preserve-3d]" style={{ transform: flip ? 'rotateY(180deg)' : undefined }}>
              <div aria-hidden={flip} className="absolute inset-0 flex flex-col items-center justify-center rounded-3xl border-2 bg-card p-6 [backface-visibility:hidden]" style={{ borderColor: `hsl(${t.hue} 65% 50%)` }}>
                <div className="text-xs font-semibold uppercase tracking-wide" style={{ color: `hsl(${t.hue} 65% 42%)` }}>{t.name}</div>
                <div className="mt-3 text-center text-xl font-bold leading-snug sm:text-2xl">{c.front}</div>
                <div className="mt-6 text-sm text-muted-foreground">Tap to flip</div>
              </div>
              <div aria-hidden={!flip} className="absolute inset-0 flex flex-col justify-center overflow-auto rounded-3xl border-2 bg-card p-5 text-left [backface-visibility:hidden] [transform:rotateY(180deg)]" style={{ borderColor: `hsl(${t.hue} 65% 50%)` }}>
                <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{c.front}</div>
                <FactBody body={c.back} />
              </div>
            </button>
          </div>
          <div className="mt-4 flex items-center justify-between">
            <span className="text-sm tabular-nums text-muted-foreground">{Math.min(i, deck.length - 1) + 1} / {deck.length}</span>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => go(false)} className={cn(known[c.id] === false && 'border-rose-500')}><X className="h-4 w-4 text-rose-500" /> Again</Button>
              <Button onClick={() => go(true)}><Check className="h-4 w-4" /> Knew it</Button>
            </div>
          </div>
          <button className="mt-6 inline-flex items-center gap-1 text-xs text-muted-foreground" onClick={() => FLASHCARDS.forEach((x) => setKnown(x.id, false))}><RotateCcw className="h-3 w-3" /> Reset card progress</button>
        </>
      )}
    </div>
  );
}
