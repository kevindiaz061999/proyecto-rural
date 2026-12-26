// Enfermería: notas SOAPIE, kárdex de medicación (órdenes + horario de administración) y Proceso de Atención de Enfermería (PAE).
import { listar, guardar, obtener } from './db.js';
import { registrarUso } from './sync.js';
import { esc, toast, hoyISO, fmtFecha, formData } from './ui.js';
import { tablas, calculos, procedimientos, practica } from './enf-guia.js';

const TABS = { soapie: '📝 Nota SOAPIE', kardex: '💊 Kárdex', pae: '🧠 PAE', tablas: '📋 Tablas', calc: '🧮 Cálculos', proc: '✅ Procedimientos', practica: '🎯 Práctica' };
const SIN_PACIENTE = ['pae', 'tablas', 'calc', 'proc', 'practica'];
const nombre = (p) => `${p.nombres || ''} ${p.apellidos || ''}`.trim();
const copiar = async (t) => { try { await navigator.clipboard.writeText(t); toast('Copiado'); } catch { toast('No se pudo copiar', 'error'); } };

export async function vistaEnfermeria(root, ctx, params) {
  const tab = TABS[params.get('tab')] ? params.get('tab') : 'soapie';
  registrarUso('enfermeria:' + tab);
  const pid = params.get('paciente');
  const p = pid ? await obtener('pacientes', pid) : null;
  const pacientes = (await listar('pacientes')).sort((a, b) => (a.apellidos || '').localeCompare(b.apellidos || ''));
  root.innerHTML = `<h1>🩹 Enfermería</h1>
    <div class="chips scroll">${Object.entries(TABS).map(([k, v]) => `<a class="chip ${k === tab ? 'on' : ''}" href="#/enfermeria?tab=${k}${pid ? '&paciente=' + pid : ''}">${v}</a>`).join('')}</div>
    ${['tablas', 'calc', 'proc', 'practica'].includes(tab) ? '<span hidden>' : ''}<label class="enf-pac">Paciente<select id="pac"><option value="">— Elige un paciente —</option>${pacientes.map((x) => `<option value="${x.id}" ${x.id === pid ? 'selected' : ''}>${esc(x.apellidos || '')} ${esc(x.nombres || '')}</option>`).join('')}</select></label>${['tablas', 'calc', 'proc', 'practica'].includes(tab) ? '</span>' : ''}
    <div id="c"></div>`;
  root.querySelector('#pac').addEventListener('change', (e) => { location.hash = `#/enfermeria?tab=${tab}${e.target.value ? '&paciente=' + e.target.value : ''}`; });
  const c = root.querySelector('#c');
  if (!p && !SIN_PACIENTE.includes(tab)) { c.innerHTML = `<p class="muted">Elige un paciente para ${tab === 'kardex' ? 'ver su kárdex' : 'escribir la nota'}. ${pacientes.length ? '' : 'Primero registra pacientes en 👥 Pacientes.'}</p>`; return; }
  await ({ soapie, kardex, pae, tablas, calc: calculos, proc: procedimientos, practica })[tab](c, ctx, p, params);
}

// ───────── SOAPIE ─────────
const SOAPIE = [
  ['s', 'S · Subjetivo', 'Lo que refiere el paciente o familiar, entre comillas: “me duele la cabeza desde ayer”.'],
  ['o', 'O · Objetivo', 'Lo que observas y mides: signos vitales, examen físico, resultados.'],
  ['a', 'A · Análisis (diagnóstico de enfermería)', 'Problema + relacionado con (r/c) + manifestado por (m/p).'],
  ['p', 'P · Planificación', 'Objetivo / resultado esperado y en qué tiempo.'],
  ['i', 'I · Intervenciones', 'Lo que hiciste: cuidados, educación, administración de medicación, coordinación.'],
  ['e', 'E · Evaluación', 'Respuesta del paciente a las intervenciones; ¿se cumplió el objetivo?'],
];
async function soapie(c, ctx, p) {
  const hoy = hoyISO();
  const prev = (await listar('registros')).filter((r) => r.paciente_id === p.id && r.tipo === 'soapie').sort((a, b) => (b.fecha + b.created_at).localeCompare(a.fecha + a.created_at));
  c.innerHTML = `
  <form id="f" class="form card">
    <small class="muted">${esc(nombre(p))}</small>
    <div class="dos"><label>Fecha<input type="date" name="fecha" value="${hoy}" max="${hoy}"></label><label>Hora<input type="time" name="hora" value="${new Date().toTimeString().slice(0, 5)}"></label></div>
    <fieldset class="sv"><legend>Signos vitales (se agregan a la O)</legend>
      <div class="sv-g">
        <label>PA<input name="pa" placeholder="120/80"></label><label>FC<input name="fc" type="number" inputmode="numeric"></label>
        <label>FR<input name="fr" type="number" inputmode="numeric"></label><label>T °C<input name="t" type="number" step="0.1" inputmode="decimal"></label>
        <label>SatO₂ %<input name="sat" type="number" inputmode="numeric"></label><label>Dolor 0–10<input name="eva" type="number" min="0" max="10" inputmode="numeric"></label>
      </div></fieldset>
    ${SOAPIE.map(([k, t, ph]) => `<label>${t}<textarea name="${k}" rows="${k === 'i' ? 4 : 2}" placeholder="${esc(ph)}"></textarea></label>`).join('')}
    <div class="dos"><button type="button" class="btn btn-borde" id="copiar">📋 Copiar</button><button class="btn">💾 Guardar en la ficha</button></div>
  </form>
  ${prev.length ? `<section class="bloque"><h2 class="peq">Notas anteriores</h2>${prev.slice(0, 10).map((r) => `<details class="card"><summary><b>${fmtFecha(r.fecha)}</b> ${esc(r.datos?.hora || '')} · ${esc((r.datos?.a || r.datos?.s || '').slice(0, 60))}</summary><pre class="nota-pre">${esc(r.datos?.texto || '')}</pre><button class="btn btn-sm btn-borde" data-copy="${r.id}">📋 Copiar</button></details>`).join('')}</section>` : ''}`;
  const f = c.querySelector('#f');
  const texto = () => {
    const d = formData(f);
    const sv = [d.pa && `PA ${d.pa} mmHg`, d.fc && `FC ${d.fc} lpm`, d.fr && `FR ${d.fr} rpm`, d.t && `T ${d.t} °C`, d.sat && `SatO2 ${d.sat} %`, d.eva !== '' && d.eva != null && `dolor EVA ${d.eva}/10`].filter(Boolean).join(', ');
    const o = [sv && `Signos vitales: ${sv}.`, d.o].filter(Boolean).join(' ');
    return { d, o, txt: `NOTA DE ENFERMERÍA (SOAPIE) · ${fmtFecha(d.fecha)} ${d.hora}\nPaciente: ${nombre(p)}\n` +
      SOAPIE.map(([k, t]) => `${t.split(' · ')[0]}: ${(k === 'o' ? o : d[k]) || '—'}`).join('\n') };
  };
  c.querySelector('#copiar').onclick = () => copiar(texto().txt);
  c.querySelectorAll('[data-copy]').forEach((b) => b.onclick = () => copiar(prev.find((r) => r.id === b.dataset.copy)?.datos?.texto || ''));
  f.onsubmit = async (e) => {
    e.preventDefault();
    const { d, o, txt } = texto();
    if (!SOAPIE.some(([k]) => d[k]) && !o) return toast('La nota está vacía', 'error');
    await guardar('registros', { paciente_id: p.id, tipo: 'soapie', fecha: d.fecha, datos: { hora: d.hora, s: d.s, o, a: d.a, p: d.p, i: d.i, e: d.e, texto: txt } });
    toast('Nota guardada en la ficha');
    location.hash = `#/seguimiento?id=${p.id}`;
  };
}

// ───────── Kárdex ─────────
const VIAS = ['VO', 'IV', 'IM', 'SC', 'ID', 'SL', 'Inhalada', 'Tópica', 'Rectal', 'Oftálmica', 'Ótica', 'Nasal', 'Vaginal'];
const FRECS = { 4: 'Cada 4 h', 6: 'Cada 6 h', 8: 'Cada 8 h', 12: 'Cada 12 h', 24: 'Cada 24 h (QD)', 0: 'Dosis única / PRN' };
export function horarios(inicioHora, cada) {
  if (!cada) return [inicioHora];
  const [h, m] = inicioHora.split(':').map(Number);
  const out = [];
  for (let k = 0; k < 24 / cada; k++) { const hh = (h + k * cada) % 24; out.push(`${String(hh).padStart(2, '0')}:${String(m).padStart(2, '0')}`); }
  return out.sort();
}
async function kardex(c, ctx, p) {
  const hoy = hoyISO();
  const regs = (await listar('registros')).filter((r) => r.paciente_id === p.id);
  const ordenes = regs.filter((r) => r.tipo === 'kardex').sort((a, b) => b.fecha.localeCompare(a.fecha));
  const fin = (o) => o.datos.dias ? new Date(new Date(o.fecha + 'T00:00').getTime() + o.datos.dias * 864e5).toISOString().slice(0, 10) : null;
  const activas = ordenes.filter((o) => !o.datos.suspendida && o.fecha <= hoy && (!fin(o) || fin(o) > hoy));
  const adm = regs.filter((r) => r.tipo === 'kardex_adm' && r.fecha === hoy);
  const dado = (o, h) => adm.find((a) => a.datos.orden === o.id && a.datos.hora === h);
  const ahora = new Date().toTimeString().slice(0, 5);
  const slots = activas.flatMap((o) => horarios(o.datos.inicio || '08:00', +o.datos.cada).map((h) => ({ o, h }))).sort((a, b) => a.h.localeCompare(b.h));
  c.innerHTML = `
  <section class="card">
    <div class="tit-fila"><h2>Hoy · ${fmtFecha(hoy)}</h2><small class="muted">${esc(nombre(p))}</small></div>
    ${slots.length ? `<ul class="kx-lista">${slots.map(({ o, h }) => { const a = dado(o, h); const tarde = !a && h < ahora;
      return `<li class="kx ${a ? 'kx-ok' : tarde ? 'kx-tarde' : ''}"><span class="kx-h">${h}</span><div><b>${esc(o.datos.med)}</b> ${esc(o.datos.dosis || '')} · ${esc(o.datos.via || '')}<small>${esc(FRECS[o.datos.cada] || '')}${a ? ` · ✓ ${esc(a.datos.hora_real || '')}${a.datos.obs ? ' · ' + esc(a.datos.obs) : ''}` : tarde ? ' · pendiente' : ''}</small></div>
        ${a ? '<span>✅</span>' : `<button class="btn btn-sm" data-dar="${o.id}" data-h="${h}">Administrar</button>`}</li>`; }).join('')}</ul>`
      : '<p class="muted">No hay medicación activa. Agrega una orden abajo.</p>'}
  </section>
  <details class="card" ${activas.length ? '' : 'open'}><summary><b>＋ Nueva orden de medicación</b></summary>
    <form id="fo" class="form">
      <label>Medicamento y concentración<input name="med" required placeholder="Paracetamol 500 mg tableta"></label>
      <div class="dos"><label>Dosis<input name="dosis" placeholder="1 g"></label><label>Vía<select name="via">${VIAS.map((v) => `<option>${v}</option>`).join('')}</select></label></div>
      <div class="dos"><label>Frecuencia<select name="cada">${Object.entries(FRECS).map(([k, v]) => `<option value="${k}" ${k === '8' ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label>Primera dosis (hora)<input type="time" name="inicio" value="08:00"></label></div>
      <div class="dos"><label>Desde<input type="date" name="fecha" value="${hoy}"></label><label>Días (vacío = indefinido)<input name="dias" type="number" min="1" inputmode="numeric"></label></div>
      <label>Indicación / observaciones<input name="obs" placeholder="Dolor, fiebre > 38 °C…"></label>
      <button class="btn">Agregar al kárdex</button>
    </form></details>
  ${ordenes.length ? `<section class="bloque"><h2 class="peq">Órdenes</h2><ul class="lista">${ordenes.map((o) => { const act = activas.includes(o);
    return `<li class="card kx-orden ${act ? '' : 'kx-inactiva'}"><div><b>${esc(o.datos.med)}</b> ${esc(o.datos.dosis || '')} ${esc(o.datos.via || '')} · ${esc(FRECS[o.datos.cada] || '')}<br>
      <small class="muted">Desde ${fmtFecha(o.fecha)}${o.datos.dias ? ` · ${o.datos.dias} días (hasta ${fmtFecha(fin(o))})` : ''}${o.datos.suspendida ? ' · SUSPENDIDA' : !act ? ' · terminada' : ''}${o.datos.obs ? ' · ' + esc(o.datos.obs) : ''}</small></div>
      ${act ? `<button class="btn btn-sm btn-borde" data-susp="${o.id}">Suspender</button>` : ''}</li>`; }).join('')}</ul></section>` : ''}
  <details class="card"><summary><b>✔️ Los 10 correctos antes de administrar</b></summary><ol class="peq">
    <li>Paciente correcto (dos identificadores)</li><li>Medicamento correcto</li><li>Dosis correcta</li><li>Vía correcta</li><li>Hora correcta</li>
    <li>Registro correcto (después de administrar)</li><li>Educación al paciente</li><li>Verificar alergias e interacciones</li><li>Fecha de caducidad</li><li>Derecho a rechazar / consentimiento</li></ol></details>`;

  c.querySelector('#fo').onsubmit = async (e) => {
    e.preventDefault(); const d = formData(e.target);
    await guardar('registros', { paciente_id: p.id, tipo: 'kardex', fecha: d.fecha || hoy, datos: { med: d.med, dosis: d.dosis, via: d.via, cada: +d.cada, inicio: d.inicio, dias: +d.dias || null, obs: d.obs } });
    toast('Orden agregada'); kardex(c, ctx, p);
  };
  c.querySelectorAll('[data-susp]').forEach((b) => b.onclick = async () => {
    if (!confirm('¿Suspender esta orden?')) return;
    const o = ordenes.find((x) => x.id === b.dataset.susp);
    await guardar('registros', { id: o.id, datos: { ...o.datos, suspendida: hoy } });
    kardex(c, ctx, p);
  });
  c.querySelectorAll('[data-dar]').forEach((b) => b.onclick = async () => {
    const o = ordenes.find((x) => x.id === b.dataset.dar);
    const obs = prompt(`Administrar ${o.datos.med} ${o.datos.dosis || ''} (${b.dataset.h}).\nObservación (opcional; escribe "NO" + motivo si no se administró):`, '');
    if (obs === null) return;
    await guardar('registros', { paciente_id: p.id, tipo: 'kardex_adm', fecha: hoy, datos: { orden: o.id, med: o.datos.med, dosis: o.datos.dosis, via: o.datos.via, hora: b.dataset.h, hora_real: new Date().toTimeString().slice(0, 5), obs: obs.trim() } });
    toast('Administración registrada'); kardex(c, ctx, p);
  });
}

// ───────── PAE ─────────
// Valoración por los 11 patrones funcionales de Marjory Gordon. El diagnóstico se redacta en formato PES (problema r/c etiología m/p signos).
export const PATRONES = [
  ['percepcion', 'Percepción y manejo de la salud', 'Hábitos, vacunas, adherencia, consumo de tabaco/alcohol'],
  ['nutricional', 'Nutricional-metabólico', 'Ingesta, peso, piel, mucosas, hidratación'],
  ['eliminacion', 'Eliminación', 'Diuresis, deposiciones, sudoración'],
  ['actividad', 'Actividad-ejercicio', 'Movilidad, autocuidado, respiración, circulación'],
  ['sueno', 'Sueño-descanso', 'Horas, calidad, ayudas para dormir'],
  ['cognitivo', 'Cognitivo-perceptivo', 'Conciencia, orientación, dolor, sentidos'],
  ['autopercepcion', 'Autopercepción-autoconcepto', 'Imagen corporal, ánimo, ansiedad'],
  ['rol', 'Rol-relaciones', 'Familia, red de apoyo, trabajo, violencia'],
  ['sexualidad', 'Sexualidad-reproducción', 'Ciclo, embarazo, anticoncepción'],
  ['estres', 'Adaptación-tolerancia al estrés', 'Afrontamiento, cambios recientes'],
  ['valores', 'Valores-creencias', 'Creencias que influyen en el cuidado'],
];
async function pae(c, ctx, p) {
  const hoy = hoyISO();
  const prev = p ? (await listar('registros')).filter((r) => r.paciente_id === p.id && r.tipo === 'pae').sort((a, b) => b.fecha.localeCompare(a.fecha)) : [];
  c.innerHTML = `
  <form id="f" class="form">
    <section class="card"><h2>1. Valoración por patrones funcionales</h2><p class="muted">Llena solo los patrones alterados.</p>
      ${PATRONES.map(([k, t, ph]) => `<details class="pae-pat"><summary>${t}</summary><textarea name="v_${k}" rows="2" placeholder="${esc(ph)}"></textarea><label class="check"><input type="checkbox" name="alt_${k}"> Patrón alterado</label></details>`).join('')}
    </section>
    <section class="card" id="dxs"><h2>2. Diagnósticos de enfermería (formato PES)</h2>
      <p class="muted">Usa la etiqueta diagnóstica de tu NANDA-I vigente. Ej.: <i>Dolor agudo r/c agentes lesivos biológicos m/p EVA 7/10 y facies de dolor.</i></p>
      <div id="dxl"></div><button type="button" class="btn btn-sm btn-borde" id="masdx">＋ Otro diagnóstico</button>
    </section>
    <section class="card"><h2>5. Evaluación general</h2><textarea name="evaluacion" rows="3" placeholder="¿Se alcanzaron los resultados? ¿Qué se modifica?"></textarea></section>
    <div class="dos"><button type="button" class="btn btn-borde" id="copiar">📋 Copiar</button><button class="btn">💾 ${p ? 'Guardar en la ficha' : 'Elige paciente para guardar'}</button></div>
  </form>
  ${prev.length ? `<section class="bloque"><h2 class="peq">PAE anteriores</h2>${prev.map((r) => `<details class="card"><summary><b>${fmtFecha(r.fecha)}</b> · ${esc((r.datos?.dx?.[0]?.problema || '').slice(0, 60))}</summary><pre class="nota-pre">${esc(r.datos?.texto || '')}</pre></details>`).join('')}</section>` : ''}`;
  const dxl = c.querySelector('#dxl');
  const addDx = () => {
    const i = dxl.children.length;
    dxl.insertAdjacentHTML('beforeend', `<div class="pae-dx"><b>Diagnóstico ${i + 1}</b>
      <label>Problema (etiqueta NANDA)<input name="dx${i}_p"></label>
      <div class="dos"><label>r/c (relacionado con)<input name="dx${i}_r"></label><label>m/p (manifestado por)<input name="dx${i}_m"></label></div>
      <label>3. Resultado esperado (NOC) y plazo<textarea name="dx${i}_noc" rows="2" placeholder="El paciente referirá dolor ≤ 3/10 en 2 horas"></textarea></label>
      <label>4. Intervenciones (NIC) y actividades<textarea name="dx${i}_nic" rows="3" placeholder="Manejo del dolor: valorar EVA cada 2 h; administrar analgesia prescrita; medidas de confort…"></textarea></label></div>`);
  };
  addDx();
  c.querySelector('#masdx').onclick = addDx;
  const f = c.querySelector('#f');
  const armar = () => {
    const d = formData(f);
    const dx = [...dxl.children].map((_, i) => ({ problema: d[`dx${i}_p`], rc: d[`dx${i}_r`], mp: d[`dx${i}_m`], noc: d[`dx${i}_noc`], nic: d[`dx${i}_nic`] })).filter((x) => x.problema);
    const val = PATRONES.filter(([k]) => d['v_' + k] || d['alt_' + k]).map(([k, t]) => `- ${t}${d['alt_' + k] ? ' (ALTERADO)' : ''}: ${d['v_' + k] || ''}`);
    const txt = `PROCESO DE ATENCIÓN DE ENFERMERÍA · ${fmtFecha(hoy)}${p ? `\nPaciente: ${nombre(p)}` : ''}\n\n1. VALORACIÓN (patrones funcionales)\n${val.join('\n') || '—'}\n\n` +
      dx.map((x, i) => `DIAGNÓSTICO ${i + 1}: ${x.problema}${x.rc ? ' r/c ' + x.rc : ''}${x.mp ? ' m/p ' + x.mp : ''}\n  Resultado esperado (NOC): ${x.noc || '—'}\n  Intervenciones (NIC): ${x.nic || '—'}`).join('\n\n') +
      `\n\n5. EVALUACIÓN: ${d.evaluacion || '—'}`;
    return { d, dx, txt };
  };
  c.querySelector('#copiar').onclick = () => copiar(armar().txt);
  f.onsubmit = async (e) => {
    e.preventDefault();
    if (!p) return toast('Elige un paciente arriba para guardar', 'error');
    const { d, dx, txt } = armar();
    if (!dx.length) return toast('Escribe al menos un diagnóstico', 'error');
    await guardar('registros', { paciente_id: p.id, tipo: 'pae', fecha: hoy, datos: { dx, evaluacion: d.evaluacion, texto: txt } });
    toast('PAE guardado en la ficha');
    location.hash = `#/seguimiento?id=${p.id}`;
  };
}
