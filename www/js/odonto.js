// Odontología: odontograma (formulario 033) con CPOD/ceod e higiene oral simplificada, procedimientos y producción,
// calendario preventivo (flúor barniz, profilaxis, sellantes) y máximo de cartuchos de anestésico local.
// Fuente: MSP Ecuador. Protocolos Odontológicos (Acuerdo Ministerial 4684, 2014), instructivo del formulario 033.
import { listar, guardar, obtener } from './db.js';
import { registrarUso } from './sync.js';
import { esc, toast, hoyISO, fmtFecha, formData, descargar, csv } from './ui.js';
import { sumarDias, sumarMeses, edadMeses } from './clinica.js';
import { urgencias, farmacos, indicesOdo, guia } from './odonto-guia.js';

const TABS = { odontograma: '🦷 Odontograma', proc: '🛠️ Procedimientos', preventivo: '📅 Preventivo', anestesia: '💉 Anestésicos', produccion: '📈 Producción', urgencias: '🚑 Urgencias', farmacos: '💊 Fármacos', indices: '📊 Índices', guia: '📘 Guía rápida' };
const nombre = (p) => `${p.nombres || ''} ${p.apellidos || ''}`.trim();
const copiar = async (t) => { try { await navigator.clipboard.writeText(t); toast('Copiado'); } catch { toast('No se pudo copiar', 'error'); } };
export const FUENTE_ODO = 'MSP Ecuador. Protocolos Odontológicos 2014 (instructivo del formulario 033)';

export async function vistaOdonto(root, ctx, params) {
  const tab = TABS[params.get('tab')] ? params.get('tab') : 'odontograma';
  registrarUso('odonto:' + tab);
  const pid = params.get('paciente');
  const p = pid ? await obtener('pacientes', pid) : null;
  const pacientes = (await listar('pacientes')).sort((a, b) => (a.apellidos || '').localeCompare(b.apellidos || ''));
  const usaPac = ['odontograma', 'proc', 'preventivo'].includes(tab);
  root.innerHTML = `<h1>🦷 Odontología</h1>
    <div class="chips scroll">${Object.entries(TABS).map(([k, v]) => `<a class="chip ${k === tab ? 'on' : ''}" href="#/odonto?tab=${k}${pid ? '&paciente=' + pid : ''}">${v}</a>`).join('')}</div>
    ${usaPac ? `<label class="enf-pac">Paciente<select id="pac"><option value="">— Elige un paciente —</option>${pacientes.map((x) => `<option value="${x.id}" ${x.id === pid ? 'selected' : ''}>${esc(x.apellidos || '')} ${esc(x.nombres || '')}</option>`).join('')}</select></label>` : ''}
    <div id="c"></div>`;
  root.querySelector('#pac')?.addEventListener('change', (e) => { location.hash = `#/odonto?tab=${tab}${e.target.value ? '&paciente=' + e.target.value : ''}`; });
  const c = root.querySelector('#c');
  if (usaPac && !p && tab !== 'preventivo') { c.innerHTML = `<p class="muted">Elige un paciente. ${pacientes.length ? '' : 'Primero regístralo en 👥 Pacientes.'}</p>`; return; }
  await ({ odontograma, proc, preventivo, anestesia, produccion, urgencias, farmacos, indices: indicesOdo, guia })[tab](c, ctx, p, params);
}

// ───────── Odontograma ─────────
const PERM = { sup: [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28], inf: [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38] };
const TEMP = { sup: [55, 54, 53, 52, 51, 61, 62, 63, 64, 65], inf: [85, 84, 83, 82, 81, 71, 72, 73, 74, 75] };
const esTemporal = (n) => Math.floor(n / 10) >= 5;
// Simbología del instructivo 033: azul = tratamiento previo, rojo = patología actual. idx: C/P/O para CPOD; c/e/o para ceod.
export const ESTADOS = {
  sano: { t: 'Sano', s: '', col: '' },
  caries: { t: 'Caries', s: '●', col: 'rojo', perm: 'C', temp: 'c' },
  obturado: { t: 'Obturado', s: '●', col: 'azul', perm: 'O', temp: 'o' },
  ext_ind: { t: 'Extracción indicada', s: '✕', col: 'rojo', perm: 'P', temp: 'e' },
  perdido: { t: 'Perdido por caries', s: '✕', col: 'azul', perm: 'P' },
  perdido_otra: { t: 'Perdido por otra causa', s: 'ⓧ', col: 'azul' },
  endo_req: { t: 'Endodoncia indicada', s: '▲', col: 'rojo', perm: 'C', temp: 'c' },
  endo: { t: 'Endodoncia realizada', s: '▲', col: 'azul', perm: 'O', temp: 'o' },
  corona: { t: 'Corona', s: '◯', col: 'azul', perm: 'O', temp: 'o' },
  sellante_req: { t: 'Sellante indicado', s: '✱', col: 'rojo' },
  sellante: { t: 'Sellante presente', s: '✱', col: 'azul' },
  removible: { t: 'Prótesis removible', s: '(…)', col: 'azul', perm: 'P' },
  total: { t: 'Prótesis total', s: '═', col: 'azul', perm: 'P' },
  no_erup: { t: 'No erupcionado / ausente', s: '—', col: 'gris' },
};
export function indices(dientes) {
  const r = { C: 0, P: 0, O: 0, c: 0, e: 0, o: 0 };
  for (const [n, est] of Object.entries(dientes)) {
    const e = ESTADOS[est]; if (!e) continue;
    if (esTemporal(+n)) { if (e.temp) r[e.temp]++; }
    else if (e.perm && !(est === 'total' && [18, 28, 38, 48].includes(+n))) r[e.perm]++;   // en prótesis total no se cuentan terceros molares
  }
  return { cpod: { C: r.C, P: r.P, O: r.O, total: r.C + r.P + r.O }, ceod: { c: r.c, e: r.e, o: r.o, total: r.c + r.e + r.o } };
}
// Higiene oral simplificada (formulario 033): 6 piezas, placa 0-3, cálculo 0-3, gingivitis 0-1; promedio por columna.
export const IHOS_PIEZAS = [[16, 17, 55], [11, 21, 51], [26, 27, 65], [36, 37, 75], [31, 41, 71], [46, 47, 85]];
export function ihos(filas) {
  const ex = filas.filter((f) => f.pieza && f.placa !== '' && f.placa != null);
  if (!ex.length) return null;
  const prom = (k) => Math.round(100 * ex.reduce((s, f) => s + (+f[k] || 0), 0) / ex.length) / 100;
  const placa = prom('placa'), calculo = prom('calculo'), gingivitis = prom('gingivitis');
  const total = Math.round(100 * (placa + calculo)) / 100;
  return { n: ex.length, placa, calculo, gingivitis, total, nivel: total <= 1.2 ? 'Bueno' : total <= 3 ? 'Regular' : 'Malo' };
}

async function odontograma(c, ctx, p) {
  const hoy = hoyISO();
  const regs = (await listar('registros')).filter((r) => r.paciente_id === p.id && r.tipo === 'odontograma').sort((a, b) => b.fecha.localeCompare(a.fecha));
  const ult = regs[0];
  const meses = p.fecha_nac ? edadMeses(p.fecha_nac, hoy) : 300;
  let dent = meses < 72 ? 'temporal' : meses < 156 ? 'mixta' : 'permanente';
  const dientes = { ...(ult?.datos?.dientes || {}) };
  let sel = null;
  c.innerHTML = `
  <section class="card">
    <div class="tit-fila"><div><b>${esc(nombre(p))}</b><br><small class="muted">${ult ? `Último odontograma: ${fmtFecha(ult.fecha)} (se cargó como base)` : 'Primer odontograma'}</small></div>
      <div class="seg mini-seg" id="dent">${['permanente', 'mixta', 'temporal'].map((d) => `<button type="button" data-d="${d}" class="${d === dent ? 'on' : ''}">${d}</button>`).join('')}</div></div>
    <div id="og" class="og"></div>
    <div id="menu" class="og-menu" hidden></div>
    <div class="og-ley">${Object.entries(ESTADOS).filter(([k]) => k !== 'sano').map(([, e]) => `<span><i class="og-s og-${e.col}">${e.s}</i>${e.t}</span>`).join('')}</div>
    <p class="muted peq">Azul: tratamiento previo · Rojo: patología actual (instructivo 033). Toca una pieza para marcarla.</p>
  </section>
  <section class="card"><h2 class="peq">Índices CPOD / ceod</h2><div id="idx" class="og-idx"></div></section>
  <section class="card"><h2 class="peq">Higiene oral simplificada</h2>
    <div class="tabla-scroll"><table class="tabla og-ihos"><thead><tr><th>Pieza</th><th>Placa 0–3</th><th>Cálculo 0–3</th><th>Gingivitis 0–1</th></tr></thead><tbody>
    ${IHOS_PIEZAS.map((ops, i) => `<tr><td><select name="p${i}"><option value="">—</option>${ops.map((n) => `<option ${ult?.datos?.ihos_filas?.[i]?.pieza == n ? 'selected' : ''}>${n}</option>`).join('')}</select></td>
      ${[['placa', 3], ['calculo', 3], ['gingivitis', 1]].map(([k, mx]) => `<td><select name="${k}${i}"><option value=""></option>${Array.from({ length: mx + 1 }, (_, v) => `<option>${v}</option>`).join('')}</select></td>`).join('')}</tr>`).join('')}
    </tbody></table></div>
    <div id="ih"></div>
    <details class="peq"><summary>Criterios</summary><p>Placa: 0 ausencia · 1 tercio gingival · 2 hasta el tercio medio · 3 toda la superficie. Cálculo: 0 ausencia · 1 supragingival · 2 subgingival · 3 sub y supragingival. Gingivitis: 0 sin sangrado · 1 sangrado. Si la pieza indicada no está, examina la contigua. El total suma los promedios de placa y cálculo (Greene y Vermillion): 0–1,2 bueno · 1,3–3,0 regular · 3,1–6,0 malo.</p></details>
  </section>
  <form id="fg" class="form card">
    <label>Diagnóstico / observaciones<textarea name="obs" rows="2">${esc(ult?.datos?.obs || '')}</textarea></label>
    <div class="dos"><button type="button" class="btn btn-borde" id="copiar">📋 Copiar resumen</button><button class="btn">💾 Guardar odontograma</button></div>
  </form>
  ${regs.length > 1 ? `<section class="bloque"><h2 class="peq">Historial</h2><ul class="lista">${regs.map((r) => `<li class="fila-simple"><span class="num">🦷</span><div><b>${fmtFecha(r.fecha)}</b><span>CPOD ${r.datos?.cpod?.total ?? '—'} · ceod ${r.datos?.ceod?.total ?? '—'}${r.datos?.ihos ? ` · IHOS ${r.datos.ihos.total}` : ''}</span></div></li>`).join('')}</ul></section>` : ''}`;
  const og = c.querySelector('#og'), menu = c.querySelector('#menu'), idx = c.querySelector('#idx'), ih = c.querySelector('#ih');
  if (ult?.datos?.ihos_filas) ult.datos.ihos_filas.forEach((f, i) => { for (const k of ['placa', 'calculo', 'gingivitis']) { const s = c.querySelector(`[name=${k}${i}]`); if (s && f[k] !== undefined) s.value = f[k]; } });
  const diente = (n) => { const e = ESTADOS[dientes[n] || 'sano']; return `<button type="button" class="og-d ${esTemporal(n) ? 'og-t' : ''} ${sel === n ? 'sel' : ''} og-b-${e.col}" data-n="${n}" aria-label="Pieza ${n}: ${e.t}"><small>${n}</small><i class="og-s og-${e.col}">${e.s}</i></button>`; };
  const fila = (arr) => `<div class="og-fila">${arr.map(diente).join('')}</div>`;
  const pintar = () => {
    og.innerHTML = (dent !== 'temporal' ? fila(PERM.sup) : '') + (dent !== 'permanente' ? fila(TEMP.sup) + fila(TEMP.inf) : '') + (dent !== 'temporal' ? fila(PERM.inf) : '');
    const visibles = new Set([...(dent !== 'temporal' ? [...PERM.sup, ...PERM.inf] : []), ...(dent !== 'permanente' ? [...TEMP.sup, ...TEMP.inf] : [])]);
    const ix = indices(Object.fromEntries(Object.entries(dientes).filter(([n]) => visibles.has(+n))));
    idx.innerHTML = `${dent !== 'temporal' ? `<div><b>CPOD ${ix.cpod.total}</b><span>C ${ix.cpod.C} · P ${ix.cpod.P} · O ${ix.cpod.O}</span></div>` : ''}${dent !== 'permanente' ? `<div><b>ceod ${ix.ceod.total}</b><span>c ${ix.ceod.c} · e ${ix.ceod.e} · o ${ix.ceod.o}</span></div>` : ''}`;
    return ix;
  };
  const leerIhos = () => IHOS_PIEZAS.map((_, i) => ({ pieza: c.querySelector(`[name=p${i}]`).value, placa: c.querySelector(`[name=placa${i}]`).value, calculo: c.querySelector(`[name=calculo${i}]`).value, gingivitis: c.querySelector(`[name=gingivitis${i}]`).value }));
  const pintarIh = () => { const r = ihos(leerIhos()); ih.innerHTML = r ? `<p class="og-ihres">Placa ${r.placa} · Cálculo ${r.calculo} · Gingivitis ${r.gingivitis} → <b>IHOS ${r.total} (${r.nivel})</b> · ${r.n} piezas</p>` : ''; return r; };
  c.querySelector('.og-ihos').addEventListener('change', pintarIh);
  og.addEventListener('click', (e) => {
    const b = e.target.closest('[data-n]'); if (!b) return;
    sel = +b.dataset.n; pintar();
    menu.hidden = false;
    menu.innerHTML = `<b>Pieza ${sel}</b><div class="og-ops">${Object.entries(ESTADOS).filter(([k, v]) => !esTemporal(sel) || v.temp || ['sano', 'sellante', 'sellante_req', 'no_erup'].includes(k)).map(([k, v]) => `<button type="button" data-e="${k}" class="${(dientes[sel] || 'sano') === k ? 'on' : ''}"><i class="og-s og-${v.col}">${v.s}</i>${v.t}</button>`).join('')}</div>`;
    menu.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-e]'); if (!b) return;
    if (b.dataset.e === 'sano') delete dientes[sel]; else dientes[sel] = b.dataset.e;
    sel = null; menu.hidden = true; pintar();
  });
  c.querySelector('#dent').addEventListener('click', (e) => { const b = e.target.closest('[data-d]'); if (!b) return; dent = b.dataset.d; c.querySelectorAll('#dent button').forEach((x) => x.classList.toggle('on', x === b)); pintar(); });
  pintar(); pintarIh();
  const resumen = () => {
    const ix = pintar(), r = pintarIh(), obs = c.querySelector('[name=obs]').value.trim();
    const hall = Object.entries(dientes).filter(([, e]) => e !== 'sano').sort((a, b) => a[0] - b[0]).map(([n, e]) => `${n}: ${ESTADOS[e].t}`);
    return { ix, r, obs, txt: `ODONTOGRAMA · ${fmtFecha(hoy)} · ${nombre(p)}\n${dent !== 'temporal' ? `CPOD ${ix.cpod.total} (C ${ix.cpod.C}, P ${ix.cpod.P}, O ${ix.cpod.O})\n` : ''}${dent !== 'permanente' ? `ceod ${ix.ceod.total} (c ${ix.ceod.c}, e ${ix.ceod.e}, o ${ix.ceod.o})\n` : ''}${r ? `Higiene oral simplificada: placa ${r.placa}, cálculo ${r.calculo}, gingivitis ${r.gingivitis}; IHOS ${r.total} (${r.nivel})\n` : ''}Hallazgos: ${hall.join('; ') || 'sin hallazgos'}${obs ? `\nObservaciones: ${obs}` : ''}` };
  };
  c.querySelector('#copiar').onclick = () => copiar(resumen().txt);
  c.querySelector('#fg').onsubmit = async (e) => {
    e.preventDefault();
    const { ix, r, obs, txt } = resumen();
    await guardar('registros', { paciente_id: p.id, tipo: 'odontograma', fecha: hoy, datos: { denticion: dent, dientes, cpod: ix.cpod, ceod: ix.ceod, ihos: r, ihos_filas: leerIhos(), obs, texto: txt } });
    toast('Odontograma guardado en la ficha');
    location.hash = `#/odonto?tab=proc&paciente=${p.id}`;
  };
}

// ───────── Procedimientos (alimentan la producción) ─────────
export const PROCS = {
  primera: { t: 'Primera consulta', n: false }, subsecuente: { t: 'Consulta subsecuente', n: false }, emergencia: { t: 'Emergencia / urgencia', n: false },
  profilaxis: { t: 'Profilaxis', n: false }, fluor_barniz: { t: 'Flúor barniz 5 %', n: false }, fluor_gel: { t: 'Topicación con flúor gel', n: false },
  sellantes: { t: 'Sellantes (piezas)', n: true }, art: { t: 'Restauración / sellante ART (piezas)', n: true }, obturacion: { t: 'Obturaciones (piezas)', n: true },
  exodoncia: { t: 'Exodoncias (piezas)', n: true }, endodoncia: { t: 'Endodoncia / pulpotomía (piezas)', n: true }, destartraje: { t: 'Destartraje', n: false },
  educacion: { t: 'Educación en salud bucal / técnica de cepillado', n: false }, referencia: { t: 'Referencia / interconsulta', n: false },
};
async function proc(c, ctx, p) {
  const hoy = hoyISO();
  const prev = (await listar('registros')).filter((r) => r.paciente_id === p.id && r.tipo === 'odontologia').sort((a, b) => b.fecha.localeCompare(a.fecha));
  c.innerHTML = `
  <form id="f" class="form card">
    <small class="muted">${esc(nombre(p))}</small>
    <label>Fecha<input type="date" name="fecha" value="${hoy}" max="${hoy}"></label>
    <div class="proc-g">${Object.entries(PROCS).map(([k, v]) => `<label class="proc-it"><input type="checkbox" name="${k}" ${k === (prev.length ? 'subsecuente' : 'primera') ? 'checked' : ''}><span>${v.t}</span>${v.n ? `<input type="number" name="n_${k}" min="1" value="1" inputmode="numeric" aria-label="Número de piezas">` : ''}</label>`).join('')}</div>
    <label>Piezas tratadas / observaciones<input name="obs" placeholder="16 O, 26 O, 85 exodoncia"></label>
    <button class="btn btn-grande">Guardar atención</button>
  </form>
  <p><a href="#/odonto?tab=odontograma&paciente=${p.id}">🦷 Ir al odontograma</a> · <a href="#/odonto?tab=preventivo&paciente=${p.id}">📅 Plan preventivo</a></p>
  ${prev.length ? `<section class="bloque"><h2 class="peq">Atenciones anteriores</h2><ul class="lista">${prev.map((r) => `<li class="fila-simple"><span class="num">🦷</span><div><b>${fmtFecha(r.fecha)}</b><span>${esc(resumenProc(r.datos))}</span></div></li>`).join('')}</ul></section>` : ''}`;
  c.querySelector('#f').onsubmit = async (e) => {
    e.preventDefault(); const d = formData(e.target);
    const procs = {};
    for (const [k, v] of Object.entries(PROCS)) if (d[k]) procs[k] = v.n ? Math.max(1, +d['n_' + k] || 1) : 1;
    if (!Object.keys(procs).length) return toast('Marca al menos un procedimiento', 'error');
    await guardar('registros', { paciente_id: p.id, tipo: 'odontologia', fecha: d.fecha || hoy, datos: { procs, obs: d.obs } });
    toast('Atención guardada'); proc(c, ctx, p);
  };
}
export function resumenProc(d = {}) {
  if (!d.procs) return 'Valoración odontológica';
  return Object.entries(d.procs).map(([k, n]) => `${PROCS[k]?.t.replace(' (piezas)', '') || k}${PROCS[k]?.n ? ' ×' + n : ''}`).join(', ') + (d.obs ? ' · ' + d.obs : '');
}

// ───────── Calendario preventivo (Protocolos Odontológicos MSP 2014) ─────────
export function planPreventivo(desde, { riesgo, edadM }) {
  const it = [];
  if (edadM < 60 || riesgo) {
    if (riesgo) {
      for (let i = 0; i < 4; i++) it.push({ f: sumarDias(desde, i * 7), t: `Flúor barniz 5 % · choque, semana ${i + 1}` });
      for (let i = 1; i <= 3; i++) it.push({ f: sumarMeses(sumarDias(desde, 21), i), t: `Flúor barniz 5 % · mensual ${i}/3` });
      const finMens = sumarMeses(sumarDias(desde, 21), 3);
      it.push({ f: sumarMeses(finMens, 3), t: 'Flúor barniz 5 % · a los 3 meses' }, { f: sumarMeses(finMens, 9), t: 'Flúor barniz 5 % · a los 6 meses' }, { f: sumarMeses(finMens, 21), t: 'Flúor barniz 5 % · al año' });
    } else {
      for (let i = 0; i < 4; i++) it.push({ f: sumarMeses(desde, i * 6), t: 'Flúor barniz 5 % · cada 6 meses' });
    }
  }
  for (let i = 0; i < 4; i++) it.push({ f: sumarMeses(desde, i * 6), t: 'Profilaxis y control (cada 6 meses)' + (edadM >= 72 ? ' · revisar sellantes' : '') });
  return it.sort((a, b) => a.f.localeCompare(b.f));
}
async function preventivo(c, ctx, p) {
  const hoy = hoyISO();
  const edadM = p?.fecha_nac ? edadMeses(p.fecha_nac, hoy) : null;
  c.innerHTML = `
  <form id="f" class="form card">
    ${p ? `<small class="muted">${esc(nombre(p))}${edadM != null ? ` · ${Math.floor(edadM / 12)} años ${edadM % 12} meses` : ''}</small>` : `<label>Edad (años)<input name="edad" type="number" min="0" max="99" value="4" inputmode="numeric"></label>`}
    <label class="check"><input type="checkbox" name="riesgo"> Alto riesgo de caries (lesiones de mancha blanca, caries activa, dieta cariogénica, mala higiene)</label>
    <label>Iniciar el<input type="date" name="desde" value="${hoy}"></label>
  </form>
  <div id="r"></div>
  <div class="card peq"><b>Según los Protocolos Odontológicos del MSP</b><ul>
    <li><b>Flúor barniz al 5 %</b> desde la erupción del primer diente hasta los 5 años y en pacientes de alto riesgo. Sin riesgo: cada 6 meses. Alto riesgo, esquema de choque: semanal por un mes, mensual por tres meses, y luego a los 3 meses, a los 6 meses y al año.</li>
    <li>Después del barniz: no comer ni beber por 2 horas, dieta blanda 12 horas y no cepillar en 24 horas.</li>
    <li><b>Profilaxis</b> cada 6 meses. <b>Sellantes</b> de fosas y fisuras con evaluación semestral (fotocurado o técnica ART).</li></ul></div>`;
  const f = c.querySelector('#f'), r = c.querySelector('#r');
  let plan = [], clave = '';
  const calc = () => {
    const d = formData(f);
    const k = JSON.stringify(d); if (k === clave) return; clave = k;
    const em = edadM ?? (+d.edad || 0) * 12;
    plan = planPreventivo(d.desde || hoy, { riesgo: d.riesgo, edadM: em });
    r.innerHTML = `<section class="card"><h2 class="peq">Plan (${plan.length} citas)</h2><ul class="lista">${plan.map((x) => `<li class="fila-simple"><span class="num">📅</span><div><b>${fmtFecha(x.f, true)}</b><span>${esc(x.t)}</span></div></li>`).join('')}</ul>
      ${p ? '<button class="btn" id="agendar">📅 Agendar todas en la agenda</button>' : '<p class="muted">Elige un paciente para agendar las citas.</p>'}</section>`;
    r.querySelector('#agendar')?.addEventListener('click', async () => {
      const existentes = (await listar('citas')).filter((x) => x.paciente_id === p.id && x.tipo === 'odontologia').map((x) => x.fecha.slice(0, 10));
      let n = 0;
      for (const x of plan) { if (existentes.includes(x.f)) continue; await guardar('citas', { paciente_id: p.id, tipo: 'odontologia', fecha: `${x.f}T08:00`, estado: 'pendiente', notas: x.t }); n++; }
      toast(`${n} cita(s) agendada(s)`);
    });
  };
  f.addEventListener('input', calc); f.addEventListener('change', calc); calc();
}

// ───────── Anestésicos locales: máximo de cartuchos ─────────
// Dosis máximas: American Academy of Pediatric Dentistry, "Use of Local Anesthesia for Pediatric Dental Patients" (valores conservadores).
// Epinefrina: máximo 0,2 mg en paciente sano y 0,04 mg en paciente cardiópata (Malamed, Manual de anestesia local).
export const ANESTESICOS = {
  lido: { t: 'Lidocaína 2 % + epinefrina 1:100 000', pct: 2, mgkg: 4.4, max: 300, epi: 1 / 100000 },
  lido80: { t: 'Lidocaína 2 % + epinefrina 1:80 000', pct: 2, mgkg: 4.4, max: 300, epi: 1 / 80000 },
  mepi3: { t: 'Mepivacaína 3 % sin vasoconstrictor', pct: 3, mgkg: 4.4, max: 300, epi: 0 },
  mepi2: { t: 'Mepivacaína 2 % + epinefrina 1:100 000', pct: 2, mgkg: 4.4, max: 300, epi: 1 / 100000 },
  arti: { t: 'Articaína 4 % + epinefrina 1:100 000', pct: 4, mgkg: 7, max: 500, epi: 1 / 100000 },
  arti200: { t: 'Articaína 4 % + epinefrina 1:200 000', pct: 4, mgkg: 7, max: 500, epi: 1 / 200000 },
  prilo: { t: 'Prilocaína 4 % (simple o con felipresina)', pct: 4, mgkg: 8, max: 600, epi: 0 },
};
export function maxCartuchos({ peso, anest, vol = 1.8, cardiaco = false }) {
  const a = ANESTESICOS[anest];
  const mgCart = a.pct * 10 * vol;
  const mgMax = Math.min(peso * a.mgkg, a.max);
  let cart = mgMax / mgCart, limita = 'anestésico';
  if (a.epi) {
    const epiCart = a.epi * 1000 * vol;   // mg de epinefrina por cartucho
    const epiCart_max = (cardiaco ? 0.04 : 0.2) / epiCart;
    if (epiCart_max < cart) { cart = epiCart_max; limita = 'epinefrina'; }
  }
  return { mgCart, mgMax, cartuchos: Math.floor(cart * 10) / 10, limita };
}
function anestesia(c) {
  c.innerHTML = `
  <form id="f" class="form card">
    <div class="dos"><label>Peso (kg)<input name="peso" type="number" step="0.1" min="1" inputmode="decimal" required placeholder="20"></label>
    <label>Volumen del cartucho<select name="vol"><option value="1.8">1,8 mL</option><option value="1.7">1,7 mL</option><option value="2.2">2,2 mL</option></select></label></div>
    <label>Anestésico<select name="anest">${Object.entries(ANESTESICOS).map(([k, v]) => `<option value="${k}">${v.t}</option>`).join('')}</select></label>
    <label class="check"><input type="checkbox" name="cardiaco"> Paciente cardiópata (ASA III–IV): máximo 0,04 mg de epinefrina</label>
    <div id="r" class="res-grande"></div>
  </form>
  <div class="card peq"><b>Ojo</b><ul>
    <li>Protocolos del MSP: en pacientes pediátricos, usar anestésicos <b>sin vasoconstrictor</b>; aguja corta o ultracorta; calentar el cartucho a unos 37 °C y depositar lentamente.</li>
    <li>Es la dosis máxima total por sesión. Usa la menor dosis eficaz y aspira antes de depositar.</li>
    <li>Prilocaína: precaución por metahemoglobinemia (anemia, menores de 6 meses). Articaína: evitar el bloqueo troncular en niños pequeños.</li>
    <li>Valores conservadores de la AAPD; confirma siempre con el inserto del fabricante.</li></ul></div>`;
  const f = c.querySelector('#f'), r = c.querySelector('#r');
  const calc = () => {
    const d = formData(f);
    if (!(+d.peso > 0)) { r.innerHTML = ''; return; }
    const x = maxCartuchos({ peso: +d.peso, anest: d.anest, vol: +d.vol, cardiaco: d.cardiaco });
    const a = ANESTESICOS[d.anest];
    r.innerHTML = `<div><b>${x.cartuchos.toLocaleString('es-EC')}</b> cartuchos como máximo</div>
      <small>${a.mgkg} mg/kg × ${d.peso} kg = ${(a.mgkg * d.peso).toFixed(0)} mg (tope ${a.max} mg) → máximo ${x.mgMax.toFixed(0)} mg · ${x.mgCart.toFixed(0)} mg por cartucho${x.limita === 'epinefrina' ? ' · <b>limitado por la epinefrina</b>' : ''}</small>`;
  };
  f.addEventListener('input', calc); f.addEventListener('change', calc);
}

// ───────── Producción odontológica mensual ─────────
async function produccion(c, ctx) {
  const hoy = hoyISO();
  const [regs, pacientes] = await Promise.all([listar('registros'), listar('pacientes')]);
  const pmap = Object.fromEntries(pacientes.map((p) => [p.id, p]));
  let mes = hoy.slice(0, 7);
  const pintar = () => {
    const delMes = regs.filter((r) => r.fecha.startsWith(mes) && (r.tipo === 'odontologia' || r.tipo === 'odontograma'));
    const at = delMes.filter((r) => r.tipo === 'odontologia');
    const tot = {};
    for (const r of at) for (const [k, n] of Object.entries(r.datos?.procs || {})) tot[k] = (tot[k] || 0) + n;
    const og = delMes.filter((r) => r.tipo === 'odontograma');
    const prom = (arr) => arr.length ? (arr.reduce((s, x) => s + x, 0) / arr.length).toFixed(2) : '—';
    const cpods = og.filter((r) => r.datos?.denticion !== 'temporal').map((r) => r.datos?.cpod?.total ?? 0);
    const ceods = og.filter((r) => r.datos?.denticion !== 'permanente').map((r) => r.datos?.ceod?.total ?? 0);
    const ihs = og.map((r) => r.datos?.ihos?.total).filter((x) => x != null);
    const ninos5 = new Set(at.filter((r) => { const p = pmap[r.paciente_id]; return p?.fecha_nac && edadMeses(p.fecha_nac, r.fecha) < 60; }).map((r) => r.paciente_id)).size;
    const gest = new Set(at.filter((r) => pmap[r.paciente_id]?.grupos?.includes('embarazada')).map((r) => r.paciente_id)).size;
    c.querySelector('#r').innerHTML = `
      <section class="stats">
        <div class="stat"><b>${at.length}</b><span>atenciones</span></div>
        <div class="stat"><b>${new Set(at.map((r) => r.paciente_id)).size}</b><span>pacientes</span></div>
        <div class="stat"><b>${ninos5}</b><span>niños &lt; 5 años</span></div>
        <div class="stat"><b>${gest}</b><span>embarazadas</span></div>
      </section>
      <table class="tabla"><tbody>${Object.entries(PROCS).map(([k, v]) => `<tr><td>${v.t}</td><td><b>${tot[k] || 0}</b></td></tr>`).join('')}</tbody></table>
      <section class="card"><b>Indicadores del mes</b><p>CPOD promedio: <b>${prom(cpods)}</b> (${cpods.length}) · ceod promedio: <b>${prom(ceods)}</b> (${ceods.length}) · IHOS promedio: <b>${prom(ihs)}</b> (${ihs.length})</p></section>`;
    c.querySelector('#csv').onclick = () => descargar(`produccion-odontologica-${mes}.csv`, csv(at.map((r) => ({ fecha: r.fecha, paciente: pmap[r.paciente_id] ? nombre(pmap[r.paciente_id]) : '', cedula: pmap[r.paciente_id]?.cedula || '',
      ...Object.fromEntries(Object.keys(PROCS).map((k) => [k, r.datos?.procs?.[k] || ''])), observaciones: r.datos?.obs || '' }))), 'text/csv;charset=utf-8');
  };
  c.innerHTML = `<div class="tit-fila"><input type="month" id="mes" value="${mes}" max="${hoy.slice(0, 7)}" aria-label="Mes"><button class="btn btn-sm btn-borde" id="csv">⬇️ Excel</button></div><div id="r"></div>
    <p class="muted peq">Se arma con las atenciones guardadas en 🛠️ Procedimientos y los odontogramas del mes.</p>`;
  c.querySelector('#mes').onchange = (e) => { mes = e.target.value; pintar(); };
  pintar();
}
