import { useEffect } from 'react';
import { Cite } from '@/components/ui/Cite';
import { TOOLS } from '@/components/tools';
import { useProgress } from '@/store/progress';

interface F { name: string; formula: string; example: string; note?: string }
const GROUPS: { title: string; src: string[]; items: F[] }[] = [
  { title: 'Acute ischemic stroke', src: ['sk-tpa-label', 'sk-tnk-label', 'sk-aha2026', 'sk-barber2000', 'sk-defuse3', 'sk-nascet1991'], items: [
    { name: 'Alteplase', formula: '0.9 mg/kg (max 90 mg): 10% IV bolus over 1 min, the rest over 60 min', example: '70 kg: 63 mg total, 6.3 mg bolus, 56.7 mg infusion', note: 'Weight at or above 100 kg gets the 90 mg cap.' },
    { name: 'Tenecteplase', formula: '0.25 mg/kg single IV bolus (max 25 mg)', example: '80 kg: 20 mg', note: 'The US label doses by weight bands that approximate 0.25 mg/kg.' },
    { name: 'ASPECTS', formula: '10 - 1 for each of 10 MCA regions with early ischemic change (C, L, IC, I, M1-M6)', example: 'Insula and M2 hypodense: 8' },
    { name: 'CT perfusion mismatch', formula: 'ratio = Tmax > 6 s volume / core (rCBF < 30%) volume; mismatch = difference', example: 'Core 20 mL, Tmax 90 mL: ratio 4.5, mismatch 70 mL', note: 'DEFUSE 3 target: core < 70 mL, ratio ≥ 1.8, mismatch ≥ 15 mL.' },
    { name: 'NASCET stenosis', formula: '% = (1 - narrowest lumen / normal distal ICA) x 100', example: '1.5 mm residual, 6 mm distal ICA: 75%' },
  ] },
  { title: 'Hemorrhage', src: ['bl-kothari', 'bl-kcentra', 'bl-ncs2016', 'bl-tcd-table'], items: [
    { name: 'Hematoma volume (ABC/2)', formula: 'V (mL) = A x B x C / 2; C = slices with blood x slice thickness (cm)', example: 'A 4, B 3, C 2 cm: 12 mL', note: 'Count a slice as half when its bleed area is 25-75% of the largest slice.' },
    { name: '4-factor PCC for warfarin', formula: 'INR 2 to <4: 25 units/kg (max 2500); 4-6: 35 units/kg (max 3500); >6: 50 units/kg (max 5000)', example: 'INR 3, 80 kg: 2000 units, with vitamin K 10 mg IV' },
    { name: 'Protamine for heparin', formula: '1 mg per 100 units of UFH given in the previous 2-3 h; max single dose 50 mg', example: '1000 units/h infusion: 2500 units in 2.5 h, 25 mg' },
    { name: 'Lindegaard ratio', formula: 'mean MCA velocity / mean extracranial ICA velocity', example: '180 / 45 cm/s: 4.0 (vasospasm; > 6 severe)' },
  ] },
  { title: 'Seizures', src: ['sz-aes2016', 'sz-esett2019'], items: [
    { name: 'Lorazepam IV', formula: '0.1 mg/kg, max 4 mg per dose; may repeat once', example: '70 kg: 4 mg' },
    { name: 'Levetiracetam IV load', formula: '60 mg/kg, max 4500 mg', example: '50 kg: 3000 mg' },
    { name: 'Fosphenytoin IV load', formula: '20 mg PE/kg, max 1500 mg PE; rate up to 150 mg PE/min', example: '60 kg: 1200 mg PE over at least 8 min' },
    { name: 'Valproate IV load', formula: '40 mg/kg, max 3000 mg', example: '60 kg: 2400 mg' },
  ] },
  { title: 'Intracranial pressure', src: ['cc-btf2016', 'cc-sibicc2019', 'cc-ncs-edema2020'], items: [
    { name: 'Cerebral perfusion pressure', formula: 'CPP = MAP - ICP', example: 'MAP 80, ICP 25 mmHg: 55 mmHg (below the 60-70 target)', note: 'Severe TBI in adults: treat ICP above 22 mmHg.' },
    { name: 'Mannitol', formula: '0.25-1 g/kg IV bolus', example: '70 kg at 1 g/kg: 70 g (350 mL of 20%)' },
    { name: 'Osmolar gap', formula: 'measured osmolality - (2 x Na + glucose/18 + BUN/2.8)', example: 'Measured 320; Na 145, glucose 90, BUN 14: 320 - 300 = 20 mOsm/kg', note: 'A gap of 20 is a common stop point for mannitol, not an evidence-based one.' },
  ] },
  { title: 'Nerve, muscle and CSF', src: ['nm-mallik2005', 'nm-cidp2021', 'nm-statpearls-mg', 'in-spanos1989', 'in-nigrovic2007'], items: [
    { name: 'Motor conduction velocity', formula: 'CV (m/s) = distance (mm) / (proximal latency - distal latency) (ms)', example: '250 mm, 8.0 and 3.5 ms: 55.6 m/s' },
    { name: 'Conduction block', formula: 'drop = (1 - proximal CMAP / distal CMAP) x 100', example: '6 mV distal, 3.6 mV proximal: 40% (≥ 30% counts in CIDP criteria)' },
    { name: 'Repetitive stimulation decrement', formula: '% = (1st - 4th or 5th CMAP) / 1st x 100 at 2-3 Hz', example: '8.0 to 6.4 mV: 20% (≥ 10% abnormal)' },
    { name: 'CSF:serum glucose ratio', formula: 'CSF glucose / serum glucose', example: '30 / 100 mg/dL: 0.30 (≤ 0.4 suggests bacterial meningitis)' },
    { name: 'Traumatic tap correction', formula: 'corrected WBC = CSF WBC - CSF RBC / 500', example: '40 WBC, 10,000 RBC/mm3: 20 WBC/mm3' },
  ] },
];

const CALCS: string[] = ['nihss', 'abc2', 'reversal', 'benzo-dose', 'osmo-dose', 'csf-interpreter', 'acyclovir-dose', 'ncs-trace'];

export default function Formulas() {
  const visit = useProgress((s) => s.visit);
  useEffect(() => visit('formulas'), [visit]);
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Formulas</h1>
        <p className="mt-1 text-muted-foreground">The bedside formulas, each with a worked example. Calculators sit at the bottom.</p>
      </div>
      {GROUPS.map((g) => (
        <section key={g.title}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">{g.title}</h2><Cite ids={g.src} /></div>
          <div className="overflow-hidden rounded-2xl border">
            {g.items.map((f) => (
              <div key={f.name} className="grid gap-1 border-b p-3 last:border-b-0 sm:grid-cols-[11rem_1fr]">
                <div className="text-sm font-semibold">{f.name}</div>
                <div className="space-y-0.5 text-sm">
                  <code className="block rounded bg-muted px-2 py-1 font-mono text-[13px]">{f.formula}</code>
                  <div className="text-muted-foreground">e.g. {f.example}</div>
                  {f.note && <div className="text-xs text-muted-foreground">{f.note}</div>}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Calculators</h2>
        {CALCS.map((k) => <div key={k}>{TOOLS[k]?.()}</div>)}
      </section>
    </div>
  );
}
