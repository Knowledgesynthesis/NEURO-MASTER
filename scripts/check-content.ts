// Content integrity check, run before every build. Exits non-zero on any failure.
import fs from 'fs';
import path from 'path';
import { SOURCES, NOT_CONFIRMED } from '@/content/sources';
import { TOPICS, PILLARS } from '@/content/topics';
import { QUESTIONS } from '@/content/questions';
import { CASES } from '@/content/cases';
import { FLASHCARDS } from '@/content/flashcards';
import * as M from '@/lib/clinical';

const errs: string[] = [];
const fail = (m: string) => errs.push(m);
const ids = new Set<string>();
for (const s of SOURCES) {
  if (ids.has(s.id)) fail(`duplicate source ${s.id}`);
  ids.add(s.id);
  if (!/^https:\/\/[^\s]+$/.test(s.url)) fail(`source ${s.id} url not https`);
  if (s.year < 1900 || s.year > 2027) fail(`source ${s.id} year ${s.year}`);
}
const used = new Set<string>();
const refs = (where: string, list: string[] | undefined, required = true) => {
  if (required && !(list ?? []).length) fail(`${where}: no source`);
  (list ?? []).forEach((id) => { used.add(id); if (!ids.has(id)) fail(`${where}: unknown source ${id}`); });
};
if (!NOT_CONFIRMED.length) fail('NOT_CONFIRMED is empty');

const topicIds = new Set<string>();
const pillarIds = new Set(Object.keys(PILLARS));
const toolDir = path.resolve('src/components/tools');
const toolKeys = new Set<string>();
for (const f of fs.readdirSync(toolDir).filter((f) => f.endsWith('.tsx'))) {
  for (const m of fs.readFileSync(path.join(toolDir, f), 'utf8').matchAll(/^\s*'([a-z0-9-]+)': \(\) => </gm)) {
    if (toolKeys.has(m[1])) fail(`duplicate tool key ${m[1]}`);
    toolKeys.add(m[1]);
  }
}
if (toolKeys.size < 40) fail(`only ${toolKeys.size} tool keys parsed`);
const usedTools = new Set<string>();
for (const t of TOPICS) {
  if (topicIds.has(t.id)) fail(`duplicate topic ${t.id}`);
  topicIds.add(t.id);
  if (!pillarIds.has(t.pillar)) fail(`topic ${t.id} unknown pillar`);
  for (const k of t.tools) { usedTools.add(k); if (!toolKeys.has(k)) fail(`topic ${t.id} unknown tool ${k}`); }
  if (!t.tools.length) fail(`topic ${t.id} has no tools`);
  if (!t.facts.length || !t.traps.length || !t.bigIdeas.length) fail(`topic ${t.id} missing facts, traps or ideas`);
  t.facts.forEach((f, i) => refs(`topic ${t.id} fact ${i + 1}`, f.src));
}

const qIds = new Set<string>();
const perTopic: Record<string, number> = {};
for (const q of QUESTIONS) {
  if (qIds.has(q.id)) fail(`duplicate question ${q.id}`);
  qIds.add(q.id);
  refs(`question ${q.id}`, q.src);
  if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.choices.length) fail(`question ${q.id} answer out of range`);
  if (new Set(q.choices).size !== q.choices.length) fail(`question ${q.id} duplicate choices`);
  if (q.choices.length < 3) fail(`question ${q.id} fewer than 3 choices`);
  if (!topicIds.has(q.topic)) fail(`question ${q.id} unknown topic ${q.topic}`);
  if (q.why.length < 40) fail(`question ${q.id} explanation too short`);
  perTopic[q.topic] = (perTopic[q.topic] ?? 0) + 1;
}
for (const t of TOPICS) if ((perTopic[t.id] ?? 0) < 4) fail(`topic ${t.id} has ${perTopic[t.id] ?? 0} questions (<4)`);

const cIds = new Set<string>();
for (const c of CASES) {
  if (cIds.has(c.id)) fail(`duplicate case ${c.id}`);
  cIds.add(c.id);
  refs(`case ${c.id}`, c.src);
  if (!topicIds.has(c.topic)) fail(`case ${c.id} unknown topic ${c.topic}`);
  c.steps.forEach((s, i) => { const n = s.choices.filter((x) => x.correct).length; if (n !== 1) fail(`case ${c.id} step ${i + 1} has ${n} correct choices`); });
}
const fIds = new Set<string>();
for (const f of FLASHCARDS) {
  if (fIds.has(f.id)) fail(`duplicate flashcard ${f.id}`);
  fIds.add(f.id);
  if (!topicIds.has(f.topic)) fail(`flashcard ${f.id} unknown topic ${f.topic}`);
}

// Source ids written inline in components and pages
const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.tsx') ? [path.join(d, e.name)] : []));
for (const f of [...walk('src/components'), ...walk('src/pages')]) {
  const txt = fs.readFileSync(f, 'utf8');
  for (const m of txt.matchAll(/(?:src=\{|src: |ids=\{)\[([^\]]*)\]/g)) {
    const list = [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]);
    refs(path.relative('src', f), list, false);
  }
}
for (const k of toolKeys) if (!usedTools.has(k)) fail(`tool ${k} not placed on any topic`);
const unused = SOURCES.filter((s) => !used.has(s.id)).map((s) => s.id);

// Math spot checks against hand-worked numbers (src/lib/clinical.ts)
const near = (name: string, got: number, want: number, tol: number) => { if (!(Math.abs(got - want) <= tol)) fail(`${name}: got ${got}, want ${want}`); };
for (const [name, got, want, tol] of M.SELF_TESTS) near(name, got, want, tol);
if (M.SELF_TESTS.length < 15) fail('fewer than 15 clinical math self-tests');

if (errs.length) {
  console.error(`Content check failed (${errs.length}):\n- ${errs.join('\n- ')}`);
  process.exit(1);
}
console.log(`Content OK: ${SOURCES.length} sources (${unused.length} listed but not cited inline), ${TOPICS.length} topics, ${toolKeys.size} tools, ${QUESTIONS.length} questions, ${CASES.length} cases, ${FLASHCARDS.length} flashcards.`);
if (unused.length) console.log(`Not cited anywhere: ${unused.join(', ')}`);
