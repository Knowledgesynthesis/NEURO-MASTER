import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useProgress } from '@/store/progress';
import { topicMastery } from '@/lib/mastery';
import { PILLARS, PILLAR_ORDER as ORDER, TOPICS } from '@/content/topics';
import { QUESTIONS } from '@/content/questions';
import { CASES } from '@/content/cases';
import { Card } from '@/components/ui/Card';
import { Ring } from '@/components/ui/Ring';
import { TopicIcon } from '@/components/ui/TopicIcon';

const CHANGED: string[] = [
  '2026 AHA/ASA acute ischemic stroke guideline (January 2026): tenecteplase 0.25 mg/kg equals alteplase, imaging-selected lysis reaches 9 h, thrombectomy covers large cores (ASPECTS 3-5), and SBP below 140 after thrombectomy is now harmful.',
  '2026 AHA/ASA intracerebral hemorrhage guideline (December 2026): SBP 130-140 mmHg within 30-60 min; andexanet left the US market in December 2025, so 4-factor PCC reverses factor Xa inhibitors.',
  '2025 ILAE seizure classification: focal seizures are described by preserved or impaired consciousness; AES 2016 timing and ESETT doses drive the status epilepticus clock.',
  '2024 McDonald criteria (Lancet Neurology 2025): the optic nerve is a fifth region, dissemination in time is no longer required, and the central vein sign, rim lesions and kappa free light chains can support the diagnosis.',
  'Myasthenia gravis: FcRn blockers (efgartigimod, rozanolixizumab, nipocalimab) and complement inhibitors join the ladder; the 2023 EAN/PNS guideline sets GBS treatment.',
  'Meningitis and encephalitis: NICE NG240 (2024) on imaging before LP and antibiotic durations; 2024 Canadian consensus on autoimmune encephalitis treatment.',
  "Alzheimer's Association 2024 criteria define Alzheimer disease by biomarkers; lecanemab and donanemab come with eligibility rules and MRI monitoring for ARIA.",
  'Headache and neurocritical care: AHS 2025 emergency migraine guideline, CGRP therapies first-line (AHS 2024), the 2023 AAN/AAP/CNS/SCCM brain death guideline, and ERC-ESICM 2025 post-arrest prognostication.',
  'Children: high-dose nusinersen (2026), intrathecal onasemnogene (2025), narrowed Elevidys use, and the PECARN head and cervical spine rules built into the tools.',
];

export default function Home() {
  const p = useProgress();
  const ms = TOPICS.map((t) => ({ t, v: topicMastery(t.id, p) }));
  const overall = ms.reduce((a, m) => a + m.v, 0) / ms.length;
  const right = Object.entries(p.answers).filter(([, v]) => v).length;
  const next = ms.find((m) => m.v < 0.7)?.t ?? TOPICS[0];

  return (
    <div className="space-y-6">
      <Card className="relative overflow-hidden p-5 sm:p-7">
        <div className="absolute -right-12 -top-12 h-52 w-52 rounded-full bg-primary/10" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <h1 className="text-3xl font-bold tracking-tight">Neuro Master</h1>
            <p className="mt-2 max-w-xl text-muted-foreground">Neurology from localization to the bedside: localize lesions on the neuraxis, cord and visual pathway, score NIHSS and ASPECTS, run the status epilepticus clock, generate EEGs and nerve conduction traces, read CSF, drive the Monro-Kellie curve and the levodopa window, and work through stroke, bleeds, seizures, MS, neuromuscular disease, infection, dementia, headache, coma and child neurology. Every number links to its source.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to={`/learn/${next.id}`} className="inline-flex items-center gap-1 rounded-xl bg-primary px-4 py-2 font-medium text-primary-foreground">{overall > 0 ? 'Continue' : 'Start'}: {next.name} <ArrowRight className="h-4 w-4" /></Link>
              <Link to="/practice" className="inline-flex items-center gap-1 rounded-xl border px-4 py-2 font-medium">Quiz me</Link>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Ring value={overall} size={96} stroke={9} label={`Mastery ${Math.round(overall * 100)}%`} />
            <div className="text-sm text-muted-foreground"><div className="font-semibold text-foreground">Mastery</div>{right}/{QUESTIONS.length} questions<br />{Object.values(p.cases).filter(Boolean).length}/{CASES.length} cases</div>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {ORDER.map((pid) => {
          const pl = PILLARS[pid];
          return (
            <Card key={pid} className="min-w-0 p-4">
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="font-semibold" style={{ color: `hsl(${pl.hue} 60% 42%)` }}>{pl.name}</h2>
                <span className="text-xs text-muted-foreground">{pl.blurb}</span>
              </div>
              <div className="grid grid-cols-1 gap-1">
                {ms.filter((m) => m.t.pillar === pid).map(({ t, v }) => (
                  <Link key={t.id} to={`/learn/${t.id}`} className="flex min-w-0 items-center gap-3 rounded-xl p-1.5 hover:bg-muted">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: `hsl(${t.hue} 70% 50% / .15)` }}><TopicIcon name={t.icon} className="h-5 w-5" style={{ color: `hsl(${t.hue} 65% 40%)` }} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{t.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{t.oneLiner}</span>
                    </span>
                    <Ring value={v} size={34} stroke={4} color={`hsl(${t.hue} 65% 45%)`} label={`${t.name} ${Math.round(v * 100)}%`} />
                  </Link>
                ))}
              </div>
            </Card>
          );
        })}
      </div>

      <Card className="p-4">
        <h2 className="mb-3 font-semibold">What changed lately</h2>
        <ul className="grid gap-2 text-sm md:grid-cols-2">{CHANGED.map((c) => <li key={c} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />{c}</li>)}</ul>
        <Link to="/sources" className="mt-3 inline-flex items-center gap-1 text-sm text-primary">Sources and what was checked <ArrowRight className="h-3 w-3" /></Link>
      </Card>
    </div>
  );
}
