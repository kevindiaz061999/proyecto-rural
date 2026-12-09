// Vademécum CNMB: buscador sin internet del Cuadro Nacional de Medicamentos Básicos (12.ª revisión, CONASA 2026).
// Muestra presentación, concentración, quién puede prescribir y en qué nivel de atención está disponible.
import { registrarUso } from './sync.js';
import { esc } from './ui.js';

let CACHE = null;
async function datos() {
  if (CACHE) return CACHE;
  const r = await fetch('/data/cnmb.json');
  CACHE = await r.json();
  return CACHE;
}

export const NIVEL_PRESC = {
  G: 'Médico general o especialista, odontólogo y obstetriz, en cualquier nivel de atención ambulatoria (cada uno en su campo)',
  E: 'Médico especialista en la patología tratada',
  H: 'Nivel hospitalario y hospital del día',
  HE: 'Nivel hospitalario, médico especialista en la patología tratada',
  K: 'Primer nivel, solo en los kits de claves obstétricas y kit púrpura',
  F: 'Continuidad en primer nivel (CS tipo C) tras prescripción inicial de un especialista de II o III nivel',
  '(p)': 'Requiere protocolo',
};
export const VIAS = { I: 'Inhalatoria', 'I/N': 'Inhalatoria / nebulización', IT: 'Intratraqueal', IU: 'Intrauterina', N: 'Nasal', O: 'Oral', 'O/V': 'Oral / vaginal', Oc: 'Ocular', P: 'Parenteral', R: 'Rectal', T: 'Tópica', V: 'Vaginal' };
const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const puedeG = (p) => /(^|[ ,;])G($|[ ,;(])/.test(p);

export async function vistaVademecum(root, ctx, params) {
  registrarUso('vademecum');
  root.innerHTML = `<h1>💊 Vademécum CNMB</h1><p class="muted">Cargando el cuadro básico…</p>`;
  let d;
  try { d = await datos(); } catch { root.innerHTML = '<h1>💊 Vademécum CNMB</h1><p>No se pudo cargar. Abre la app una vez con internet para guardarlo en el celular.</p>'; return; }
  const grupos = d.grupos;
  const gruposSup = Object.entries(grupos).filter(([k]) => k.length === 3).sort((a, b) => a[0].localeCompare(b[0]));
  const carrera = ctx.perfil?.carrera;
  root.innerHTML = `
  <h1>💊 Vademécum CNMB</h1>
  <label class="buscar"><input id="q" type="search" placeholder="Busca por nombre, código ATC o grupo (ej. amoxicilina, J01, antihipertensivos)" value="${esc(params.get('q') || '')}" autocomplete="off"></label>
  <div class="chips scroll" id="fil">
    <button class="chip on" data-f="todos">Todos</button>
    <button class="chip" data-f="n1">Primer nivel</button>
    <button class="chip" data-f="g">Prescripción G${carrera === 'enfermeria' ? '' : ' (tú puedes)'}</button>
  </div>
  <select id="grp" class="vd-grp" aria-label="Grupo terapéutico"><option value="">Todos los grupos terapéuticos</option>${gruposSup.map(([k, v]) => `<option value="${k}">${k} · ${esc(v)}</option>`).join('')}</select>
  <div id="n" class="muted peq"></div>
  <ul id="l" class="lista vd-lista"></ul>
  <details class="card peq"><summary><b>Cómo leer el cuadro</b></summary>
    <ul>${Object.entries(NIVEL_PRESC).map(([k, v]) => `<li><b>${esc(k)}</b>: ${esc(v)}</li>`).join('')}</ul>
    <p>Niveles de atención: I = puesto y centros de salud (primer nivel) · II = hospital básico y general · III = hospitales de especialidad.</p>
    ${carrera === 'enfermeria' ? '<p>El personal de enfermería no prescribe: usa el cuadro para verificar presentaciones y vía al administrar.</p>' : ''}
  </details>
  <p class="fuente">Fuente: ${esc(d.fuente)}. ${d.m.length} presentaciones. Este cuadro no trae dosis: verifica la dosis en la guía de práctica clínica vigente o el inserto.</p>`;
  const q = root.querySelector('#q'), l = root.querySelector('#l'), n = root.querySelector('#n'), grp = root.querySelector('#grp');
  let filtro = ['n1', 'g'].includes(params.get('f')) ? params.get('f') : 'todos';
  root.querySelectorAll('#fil .chip').forEach((x) => x.classList.toggle('on', x.dataset.f === filtro));
  const indice = d.m.map((r) => norm(`${r[0]} ${r[1]} ${grupos[r[0].slice(0, 5)] || ''} ${grupos[r[0].slice(0, 4)] || ''} ${grupos[r[0].slice(0, 3)] || ''}`));
  const pintar = () => {
    const t = norm(q.value.trim()), g = grp.value;
    const res = [];
    d.m.forEach((r, i) => {
      if (g && !r[0].startsWith(g)) return;
      if (filtro === 'n1' && !r[5].includes('1')) return;
      if (filtro === 'g' && !puedeG(r[4])) return;
      if (t && !t.split(/\s+/).every((w) => indice[i].includes(w))) return;
      res.push(r);
    });
    // agrupar por principio activo
    const por = new Map();
    for (const r of res) { const k = r[0] + '|' + r[1]; if (!por.has(k)) por.set(k, []); por.get(k).push(r); }
    n.textContent = `${por.size} principio(s) activo(s) · ${res.length} presentación(es)`;
    const lista = [...por.values()].slice(0, 120);
    l.innerHTML = lista.map((ps) => `<li class="vd-it"><div class="vd-cab"><b>${esc(ps[0][1])}</b><small>${esc(ps[0][0])} · ${esc(grupos[ps[0][0].slice(0, 5)] || grupos[ps[0][0].slice(0, 4)] || '')}</small></div>
      ${ps.map((r) => `<div class="vd-pr"><span>${esc(r[2])}${r[3] ? ' · <b>' + esc(r[3]) + '</b>' : ''}</span>
        <span class="vd-tags"><i class="vd-t ${puedeG(r[4]) ? 'vd-g' : ''}" title="${esc(r[4].split(/[,;]\s*/).map((x) => NIVEL_PRESC[x.replace(/\s*\(p\)/, '')] || x).join(' / '))}">${esc(r[4])}</i>
        <i class="vd-t">${['1', '2', '3'].map((x, j) => r[5].includes(x) ? ['I', 'II', 'III'][j] : '').filter(Boolean).join('·')}</i>
        <i class="vd-t">${esc(VIAS[r[6]] || r[6])}</i></span></div>`).join('')}</li>`).join('')
      + (por.size > 120 ? '<li class="muted">Hay más resultados: escribe más letras para afinar la búsqueda.</li>' : '');
  };
  q.addEventListener('input', pintar); grp.addEventListener('change', pintar);
  root.querySelector('#fil').addEventListener('click', (e) => {
    const b = e.target.closest('[data-f]'); if (!b) return;
    filtro = b.dataset.f; root.querySelectorAll('#fil .chip').forEach((x) => x.classList.toggle('on', x === b)); pintar();
  });
  pintar();
}
