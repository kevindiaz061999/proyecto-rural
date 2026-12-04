// Genera los SQL de carga del banco de preguntas y simulacros a partir de data-src/*.json
// Uso: node scripts/build-seed.mjs  → supabase/seed/*.sql (trozos < 700 KB)
import fs from 'node:fs';

const OUT = 'supabase/seed';
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) fs.unlinkSync(`${OUT}/${f}`);

const q = (s) => (s == null ? 'null' : `'${String(s).replace(/'/g, "''")}'`);
const arr = (a) => `array[${a.map(q).join(',')}]::text[]`;
const LIMIT = 700_000;
let chunk = [], size = 0, n = 0;
const flush = () => {
  if (!chunk.length) return;
  n++;
  fs.writeFileSync(`${OUT}/${String(n).padStart(2, '0')}.sql`, chunk.join('\n') + '\n');
  chunk = []; size = 0;
};
const push = (sql) => { if (size + sql.length > LIMIT) flush(); chunk.push(sql); size += sql.length; };

for (const career of ['med', 'enf', 'odo']) {
  const d = JSON.parse(fs.readFileSync(`data-src/${career}.json`, 'utf8'));
  for (const [id, x] of Object.entries(d.q)) {
    push(`insert into public.questions (id, career, component, stem, options, answer, feedback, no_shuffle, source) values (${q(id)}, ${q(career)}, ${q(x.c)}, ${q(x.t)}, ${q(JSON.stringify(x.a))}::jsonb, ${x.k}, ${q(x.f)}, ${x.ns ? 'true' : 'false'}, 'banco-2026') on conflict (id) do nothing;`);
  }
  d.gen.forEach((s, i) => {
    push(`insert into public.simulacros (slug, career, kind, name, time_seconds, hard, question_ids, sort) values (${q(`${career}-gen-${i + 1}`)}, ${q(career)}, 'general', ${q(`Simulacro General ${i + 1}`)}, ${s.time}, ${s.hard ? 'true' : 'false'}, ${arr(s.ids)}, ${i + 1}) on conflict (slug) do nothing;`);
  });
  d.mini.forEach((s, i) => {
    push(`insert into public.simulacros (slug, career, kind, name, component, time_seconds, question_ids, sort) values (${q(`${career}-mini-${i + 1}`)}, ${q(career)}, 'mini', ${q(s.name)}, ${q(s.comp)}, ${s.time}, ${arr(s.ids)}, ${i + 1}) on conflict (slug) do nothing;`);
  });
}
// Psicología y Psicología Clínica: borradores redactados con IA, pendientes de revisión docente
const { PSI, PSC } = await import('../data-src/psicologia-ia.mjs');
for (const [career, list] of [['psi', PSI], ['psc', PSC]]) {
  list.forEach(([comp, stem, opts, k, just, tip], i) => {
    const id = `${career.toUpperCase()}-${String(i + 1).padStart(4, '0')}`;
    const fb = `<p><b>✅ Justificación:</b> ${just}</p><p><b>💡 Tip MEDUCATORS:</b> ${tip}</p><p><small><b>Fuente:</b> MEDUCATORS · borrador IA, pendiente de revisión docente</small></p>`;
    push(`insert into public.questions (id, career, component, stem, options, answer, feedback, status, source) values (${q(id)}, ${q(career)}, ${q(comp)}, ${q(`<p>${stem}</p>`)}, ${q(JSON.stringify(opts))}::jsonb, ${k}, ${q(fb)}, 'draft', 'ia-borrador') on conflict (id) do nothing;`);
  });
}
flush();
console.log(`${n} archivos en ${OUT}`);
