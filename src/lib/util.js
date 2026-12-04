export function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function fmtTime(s) {
  s = Math.max(0, Math.floor(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return (h ? h + ':' : '') + String(m).padStart(2, '0') + ':' + String(x).padStart(2, '0');
}

export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('es-EC', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
export const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('es-EC', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');

export const titleCase = (s) => s.trim().toLowerCase().replace(/(^|\s)\S/g, (m) => m.toUpperCase());

// Calcula la nota de un intento
export function grade(state, questions) {
  let ok = 0;
  const comps = {};
  state.ids.forEach((id) => {
    const q = questions[id];
    if (!q) return;
    const c = (comps[q.component] = comps[q.component] || { ok: 0, n: 0 });
    c.n++;
    if (state.ans[id] === q.answer) { ok++; c.ok++; }
  });
  const total = state.ids.length;
  return { correct: ok, total, score: Math.round((ok / total) * 1000) / 100, by_component: comps };
}

export function toCSV(rows, cols) {
  const esc = (v) => {
    const s = v == null ? '' : String(v);
    return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return '﻿' + [cols.map((c) => c.label).join(','), ...rows.map((r) => cols.map((c) => esc(typeof c.get === 'function' ? c.get(r) : r[c.key])).join(','))].join('\n');
}

export function download(name, text, type = 'text/csv;charset=utf-8') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Número de WhatsApp en formato internacional de Ecuador
export function waNumber(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('0')) d = '593' + d.slice(1);
  else if (d.length === 9) d = '593' + d;
  return d;
}

export function monthsUntil(date) {
  const now = new Date();
  const days = Math.ceil((date - now) / 86400000);
  return days;
}
