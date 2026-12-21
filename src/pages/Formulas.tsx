import { useEffect } from 'react';
import { Cite } from '@/components/ui/Cite';
import { TOOLS } from '@/components/tools';
import { useProgress } from '@/store/progress';

interface F { name: string; formula: string; example: string; note?: string }
const GROUPS: { title: string; src: string[]; items: F[] }[] = [
  { title: 'Hemodynamics', src: ['ph-klabunde', 'ph-fowler', 'hf-fincke2004', 'hf-korabathina2012'], items: [
    { name: 'Mean arterial pressure', formula: 'MAP ≈ DBP + (SBP - DBP) / 3', example: '120/80 mmHg: 93 mmHg', note: 'The one-third rule fails at fast heart rates, when systole fills more of the cycle.' },
    { name: 'Cardiac output', formula: 'CO (L/min) = HR x SV; CI = CO / BSA', example: '70 /min x 70 mL: 4.9 L/min' },
    { name: 'Systemic vascular resistance', formula: 'SVR (Wood units) = (MAP - RAP) / CO; x 80 for dyn·s·cm-5', example: 'MAP 93, RAP 5, CO 5: 17.6 WU = 1408 dyn·s·cm-5' },
    { name: 'Pulmonary vascular resistance', formula: 'PVR (Wood units) = (mean PAP - PCWP) / CO', example: 'mPAP 25, PCWP 10, CO 5: 3 WU' },
    { name: 'Fick cardiac output', formula: 'CO = VO2 / [(CaO2 - CvO2) x 10]; CaO2 = 1.34 x Hb x SaO2 + 0.003 x PaO2', example: 'VO2 250 mL/min, CaO2 19, CvO2 14 mL/dL: 5.0 L/min', note: 'An assumed VO2 (125 mL/min/m2) adds error of 10% or more.' },
    { name: 'Cardiac power output', formula: 'CPO (W) = MAP x CO / 451', example: 'MAP 70, CO 4: 0.62 W' },
    { name: 'Pulmonary artery pulsatility index', formula: 'PAPi = (PA systolic - PA diastolic) / RAP', example: '40/20 mmHg, RAP 10: 2.0' },
  ] },
  { title: 'ECG', src: ['eg-vandenberk', 'eg-sagie', 'eg-molloy', 'eg-cornell-thr'], items: [
    { name: 'QTc, Bazett', formula: 'QTc = QT / √RR (RR in seconds)', example: 'QT 400 ms at 75 /min (RR 0.8 s): 447 ms', note: 'Over-corrects at fast rates and under-corrects at slow ones.' },
    { name: 'QTc, Fridericia', formula: 'QTc = QT / RR^(1/3)', example: 'Same beat: 431 ms' },
    { name: 'QTc, Framingham', formula: 'QTc = QT + 154 x (1 - RR)', example: 'Same beat: 431 ms' },
    { name: 'QTc, Hodges', formula: 'QTc = QT + 1.75 x (HR - 60)', example: 'Same beat: 426 ms' },
    { name: 'Sokolow-Lyon', formula: 'S in V1 + R in V5 or V6 ≥ 35 mm', example: 'S V1 14 + R V5 24 mm: 38 mm, LVH' },
    { name: 'Cornell voltage', formula: 'R in aVL + S in V3 > 28 mm (men), > 20 mm (women)', example: 'Woman, R aVL 9 + S V3 13 mm: 22 mm, LVH' },
  ] },
  { title: 'Valves (echo Doppler)', src: ['vl-ase-as2017', 'vl-ase-reg2017'], items: [
    { name: 'Simplified Bernoulli', formula: 'peak gradient (mmHg) = 4 x v2 (v in m/s)', example: 'Vmax 4 m/s: 64 mmHg' },
    { name: 'Continuity equation', formula: 'AVA (cm2) = π x (LVOT d / 2)2 x VTI LVOT / VTI AV', example: 'd 2.0 cm, VTI 20 and 80 cm: 0.79 cm2' },
    { name: 'Dimensionless index', formula: 'DVI = VTI LVOT / VTI AV', example: '20 / 80: 0.25' },
    { name: 'PISA', formula: 'EROA (cm2) = 2π x r2 x aliasing velocity / peak MR velocity; RVol = EROA x VTI MR', example: 'r 1.0 cm, 40 and 500 cm/s, VTI 150 cm: EROA 0.50 cm2, RVol 75 mL' },
  ] },
  { title: 'Children', src: ['pd-flamm1969', 'pd-mosteller1987', 'pd-haycock1978'], items: [
    { name: 'Shunt ratio', formula: 'Qp:Qs = (SaO2 - SvO2) / (SpvO2 - SpaO2)', example: 'Ao 97, mixed venous 70, PV 98, PA 85%: 2.1' },
    { name: 'Mixed venous saturation (Flamm)', formula: 'SvO2 = (3 x SVC + IVC) / 4', example: 'SVC 70, IVC 76%: 71.5%' },
    { name: 'Body surface area (Mosteller)', formula: 'BSA (m2) = √(height cm x weight kg / 3600)', example: '140 cm, 35 kg: 1.17 m2' },
  ] },
  { title: 'Drugs and vessels', src: ['rh-apixaban-label', 'vs-pad2024'], items: [
    { name: 'Creatinine clearance (Cockcroft-Gault)', formula: 'CrCl (mL/min) = (140 - age) x weight (kg) / (72 x creatinine mg/dL); x 0.85 in women', example: 'Man, 80 y, 60 kg, Cr 1.2: 42 mL/min', note: 'DOAC labels use actual body weight.' },
    { name: 'Ankle-brachial index', formula: 'ABI = higher ankle pressure (DP or PT) in that leg / higher brachial pressure', example: 'Ankle 100, arm 140 mmHg: 0.71' },
  ] },
];

const CALCS: string[] = ['qtc-calc', 'axis-wheel', 'shock-profiles', 'cpo-papi', 'doppler-as', 'mitral-pisa', 'doac-dose', 'abi-calc', 'shunt-calc', 'coronary-z'];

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
