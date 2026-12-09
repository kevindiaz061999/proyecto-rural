// Crecimiento OMS 0–5 años: puntaje z, clasificación nutricional y curvas con los controles del niño.
// Tablas LMS diarias de los Patrones de Crecimiento Infantil de la OMS (www.who.int/tools/child-growth-standards).
import { listar, obtener } from './db.js';
import { registrarUso } from './sync.js';
import { esc, hoyISO, fmtFecha, edad } from './ui.js';
import * as C from './clinica.js';

let TABLAS = null;
export async function cargarOMS() {
  if (!TABLAS) TABLAS = await (await fetch('/data/oms.json')).json();
  return TABLAS;
}

export const INDICADORES = {
  wfa: { nombre: 'Peso para la edad', corto: 'P/E', unidad: 'kg', eje: 'edad' },
  lhfa: { nombre: 'Longitud/talla para la edad', corto: 'T/E', unidad: 'cm', eje: 'edad' },
  wfl: { nombre: 'Peso para la longitud/talla', corto: 'P/T', unidad: 'kg', eje: 'talla' },
  bfa: { nombre: 'IMC para la edad', corto: 'IMC/E', unidad: 'kg/m²', eje: 'edad' },
  hcfa: { nombre: 'Perímetro cefálico para la edad', corto: 'PC/E', unidad: 'cm', eje: 'edad' },
};

// LMS en el punto x (día de vida o cm de longitud/talla)
function lmsEn(t, x) {
  const i = Math.round((x - t.start) / t.step);
  if (i < 0 || i >= t.lms.length) return null;
  return t.lms[i];
}
const valorZ = ([L, M, S], z) => M * Math.pow(1 + L * S * z, 1 / L);

// Puntaje z según la OMS (con el ajuste para |z| > 3 en los indicadores de peso)
export function puntajeZ(tablas, ind, sexo, x, y) {
  const s = sexo === 'M' ? 'm' : 'f';
  let t = tablas[ind]?.[s];
  if (ind === 'wfl' && x >= 65 && x > 110) t = tablas.wfh[s];        // > 110 cm usa la tabla de talla
  if (!t || y == null || x == null) return null;
  const lms = lmsEn(t, x);
  if (!lms) return null;
  const [L, M, S] = lms;
  let z = L === 0 ? Math.log(y / M) / S : (Math.pow(y / M, L) - 1) / (L * S);
  if (ind !== 'lhfa' && ind !== 'hcfa') {
    if (z > 3) { const sd3 = valorZ(lms, 3), sd23 = sd3 - valorZ(lms, 2); z = 3 + (y - sd3) / sd23; }
    else if (z < -3) { const sd3 = valorZ(lms, -3), sd23 = valorZ(lms, -2) - sd3; z = -3 + (y - sd3) / sd23; }
  }
  return Math.round(z * 100) / 100;
}

// Percentil a partir de z (aproximación de la normal estándar)
export function percentil(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp(-z * z / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  const r = z > 0 ? 1 - p : p;
  return Math.max(0.1, Math.min(99.9, Math.round(r * 1000) / 10));
}

// Clasificación (OMS / MSP Ecuador, menores de 5 años)
export function clasificar(ind, z) {
  if (z == null) return null;
  const r = (txt, c) => ({ txt, c });
  if (ind === 'wfa') return z < -3 ? r('Bajo peso severo', 'rojo') : z < -2 ? r('Bajo peso', 'naranja') : z > 1 ? r('Revisar con P/T o IMC', 'amarillo') : r('Normal', 'verde');
  if (ind === 'lhfa') return z < -3 ? r('Baja talla severa (desnutrición crónica severa)', 'rojo') : z < -2 ? r('Baja talla (desnutrición crónica)', 'naranja') : z > 3 ? r('Muy alto para la edad', 'amarillo') : r('Normal', 'verde');
  if (ind === 'hcfa') return z < -2 ? r('Microcefalia: referir', 'rojo') : z > 2 ? r('Macrocefalia: referir', 'rojo') : r('Normal', 'verde');
  // P/T e IMC/E
  return z < -3 ? r('Emaciación severa (desnutrición aguda severa)', 'rojo') : z < -2 ? r('Emaciado (desnutrición aguda moderada)', 'naranja')
    : z > 3 ? r('Obesidad', 'rojo') : z > 2 ? r('Sobrepeso', 'naranja') : z > 1 ? r('Posible riesgo de sobrepeso', 'amarillo') : r('Normal', 'verde');
}

// Todas las mediciones de un niño (nacimiento + controles)
export function mediciones(p, regs) {
  const out = [];
  if (p.datos?.peso_nacer) out.push({ fecha: p.fecha_nac, peso: p.datos.peso_nacer / 1000, talla: null, pc: null });
  for (const r of regs.filter((x) => x.tipo === 'control_nino' && !x.deleted).sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    const d = r.datos || {};
    const n = (v) => v == null || v === '' ? null : Number(v);
    if (n(d.peso) || n(d.talla) || n(d.pc)) out.push({ fecha: r.fecha, peso: n(d.peso), talla: n(d.talla), pc: n(d.pc) });
  }
  return out;
}

export function evaluar(tablas, sexo, fechaNac, m) {
  const dias = C.difDias(fechaNac, m.fecha);
  const imc = m.peso && m.talla ? m.peso / Math.pow(m.talla / 100, 2) : null;
  const res = {};
  if (m.peso) res.wfa = puntajeZ(tablas, 'wfa', sexo, dias, m.peso);
  if (m.talla) res.lhfa = puntajeZ(tablas, 'lhfa', sexo, dias, m.talla);
  if (m.peso && m.talla) res.wfl = puntajeZ(tablas, dias < 731 ? 'wfl' : 'wfh', sexo, Math.round(m.talla * 10) / 10, m.peso);
  if (imc) res.bfa = puntajeZ(tablas, 'bfa', sexo, dias, imc);
  if (m.pc) res.hcfa = puntajeZ(tablas, 'hcfa', sexo, dias, m.pc);
  return { dias, imc, z: res };
}

// ───────── Gráfica SVG ─────────
function grafica(tablas, ind, sexo, puntos, fechaNac) {
  const s = sexo === 'M' ? 'm' : 'f';
  const porTalla = ind === 'wfl';
  const W = 340, H = 240, pl = 34, pr = 10, pt = 10, pb = 28;
  let xs;
  if (porTalla) xs = { min: 45, max: 110, paso: 0.5 };
  else {
    const maxDias = Math.max(365, ...puntos.map((p) => p.x)) ;
    const fin = maxDias <= 365 ? 365 : maxDias <= 731 ? 731 : 1856;
    xs = { min: 0, max: fin, paso: fin / 120 };
  }
  const t = porTalla ? tablas.wfl[s] : tablas[ind][s];
  const curvas = [-3, -2, 0, 2, 3].map((z) => {
    const pts = [];
    for (let x = xs.min; x <= xs.max; x += xs.paso) { const l = lmsEn(t, porTalla ? Math.round(x * 10) / 10 : Math.round(x)); if (l) pts.push([x, valorZ(l, z)]); }
    return { z, pts };
  });
  const ys = curvas.flatMap((c) => c.pts.map((p) => p[1])).concat(puntos.map((p) => p.y));
  const ymin = Math.floor(Math.min(...ys) * 0.95), ymax = Math.ceil(Math.max(...ys) * 1.02);
  const X = (x) => pl + (x - xs.min) / (xs.max - xs.min) * (W - pl - pr);
  const Y = (y) => pt + (1 - (y - ymin) / (ymax - ymin)) * (H - pt - pb);
  const color = { '-3': '#dc2626', '-2': '#f97316', '0': '#16a34a', '2': '#f97316', '3': '#dc2626' };
  const ticksX = porTalla ? [50, 60, 70, 80, 90, 100, 110] : (xs.max <= 365 ? [0, 2, 4, 6, 8, 10, 12].map((m) => [m * 30.4375, m + 'm']) : xs.max <= 731 ? [0, 3, 6, 9, 12, 15, 18, 21, 24].map((m) => [m * 30.4375, m + 'm']) : [0, 1, 2, 3, 4, 5].map((a) => [a * 365.25, a + 'a']));
  const pasoY = (ymax - ymin) > 40 ? 10 : (ymax - ymin) > 15 ? 5 : (ymax - ymin) > 6 ? 2 : 1;
  const ticksY = []; for (let y = Math.ceil(ymin / pasoY) * pasoY; y <= ymax; y += pasoY) ticksY.push(y);
  return `<svg viewBox="0 0 ${W} ${H}" class="curva" role="img" aria-label="${esc(INDICADORES[ind].nombre)}">
    ${ticksY.map((y) => `<line x1="${pl}" x2="${W - pr}" y1="${Y(y)}" y2="${Y(y)}" stroke="#eef2f7"/><text x="${pl - 4}" y="${Y(y) + 3}" text-anchor="end" font-size="9" fill="#94a3b8">${y}</text>`).join('')}
    ${ticksX.map((tk) => { const [x, l] = Array.isArray(tk) ? tk : [tk, tk]; return `<text x="${X(x)}" y="${H - 10}" text-anchor="middle" font-size="9" fill="#94a3b8">${l}</text>`; }).join('')}
    ${curvas.map((c) => `<polyline fill="none" stroke="${color[c.z]}" stroke-width="${c.z === 0 ? 1.6 : 1.1}" ${Math.abs(c.z) === 3 ? 'stroke-dasharray="4 3"' : ''} points="${c.pts.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ')}"/>
      <text x="${W - pr - 2}" y="${Y(c.pts[c.pts.length - 1][1]) - 2}" text-anchor="end" font-size="8" fill="${color[c.z]}">${c.z > 0 ? '+' : ''}${c.z}</text>`).join('')}
    ${puntos.length > 1 ? `<polyline fill="none" stroke="#003D8F" stroke-width="1.6" points="${puntos.map((p) => `${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ')}"/>` : ''}
    ${puntos.map((p) => `<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="3.6" fill="#003D8F" stroke="#fff" stroke-width="1.5"><title>${esc(p.t)}</title></circle>`).join('')}
  </svg>`;
}

const chipZ = (ind, z) => {
  const c = clasificar(ind, z);
  return `<div class="z-it z-${c.c}"><span>${INDICADORES[ind].corto}</span><b>${z > 0 ? '+' : ''}${z.toFixed(1)}</b><small>${esc(c.txt)}</small></div>`;
};

// Resumen para la ficha de seguimiento (última medición)
export async function resumenCrecimiento(p, regs) {
  if (!p.fecha_nac || !p.sexo || C.edadMeses(p.fecha_nac) >= 60) return '';
  const ms = mediciones(p, regs).filter((m) => m.fecha > p.fecha_nac || m.talla);
  const ult = ms[ms.length - 1];
  if (!ult) return `<a class="card crec-card" href="#/crecimiento?id=${p.id}"><b>📈 Curvas de crecimiento OMS</b><span>Registra un control con peso y talla para ver su estado nutricional.</span></a>`;
  const tablas = await cargarOMS();
  const ev = evaluar(tablas, p.sexo, p.fecha_nac, ult);
  const orden = ['wfl', 'lhfa', 'wfa', 'hcfa'].filter((k) => ev.z[k] != null);
  return `<a class="card crec-card" href="#/crecimiento?id=${p.id}"><b>📈 Estado nutricional · ${fmtFecha(ult.fecha)}</b>
    <div class="z-fila">${orden.map((k) => chipZ(k, ev.z[k])).join('')}</div><span>Ver curvas OMS ›</span></a>`;
}

export async function vistaCrecimiento(root, ctx, params) {
  const tablas = await cargarOMS();
  registrarUso('crecimiento');
  const id = params.get('id');
  const p = id ? await obtener('pacientes', id) : null;
  if (p) {
    const regs = (await listar('registros')).filter((r) => r.paciente_id === p.id);
    const ms = mediciones(p, regs);
    const ind = params.get('i') || 'wfa';
    if (!p.sexo || !p.fecha_nac) {
      root.innerHTML = `<a href="#/seguimiento?id=${p.id}" class="volver">← ${esc(p.nombres || '')}</a><h1>📈 Curvas de crecimiento</h1>
        <div class="vacio"><p>Falta el sexo o la fecha de nacimiento en la ficha.</p><a class="btn btn-sm" href="#/paciente-nuevo?id=${p.id}">Completar ficha</a></div>`;
      return;
    }
    const evs = ms.map((m) => ({ m, ev: evaluar(tablas, p.sexo, p.fecha_nac, m) }));
    const ult = evs[evs.length - 1];
    const campo = { wfa: 'peso', lhfa: 'talla', hcfa: 'pc' };
    const puntos = evs.filter(({ m }) => ind === 'wfl' ? m.peso && m.talla : ind === 'bfa' ? m.peso && m.talla : m[campo[ind]])
      .map(({ m, ev }) => ind === 'wfl' ? { x: m.talla, y: m.peso, t: `${fmtFecha(m.fecha)} · ${m.peso} kg / ${m.talla} cm` }
        : ind === 'bfa' ? { x: ev.dias, y: ev.imc, t: `${fmtFecha(m.fecha)} · IMC ${ev.imc.toFixed(1)}` }
        : { x: ev.dias, y: m[campo[ind]], t: `${fmtFecha(m.fecha)} · ${m[campo[ind]]} ${INDICADORES[ind].unidad}` });
    root.innerHTML = `
      <a href="#/seguimiento?id=${p.id}" class="volver">← ${esc(`${p.nombres || ''} ${p.apellidos || ''}`.trim())}</a>
      <h1>📈 Crecimiento</h1>
      <p class="muted">${esc(`${p.nombres || ''} ${p.apellidos || ''}`.trim())} · ${p.sexo === 'M' ? 'niño' : 'niña'} · ${esc(edad(p.fecha_nac))}</p>
      ${ult ? `<div class="z-fila grande">${['wfl', 'lhfa', 'wfa', 'bfa', 'hcfa'].filter((k) => ult.ev.z[k] != null).map((k) => chipZ(k, ult.ev.z[k])).join('')}</div>
        <p class="muted peq">Última medición: ${fmtFecha(ult.m.fecha)}${ult.m.peso ? ` · ${ult.m.peso} kg` : ''}${ult.m.talla ? ` · ${ult.m.talla} cm` : ''}${ult.m.pc ? ` · PC ${ult.m.pc} cm` : ''}</p>` : '<div class="card alerta"><p class="peq">Aún no hay controles con peso o talla. Regístralos desde el seguimiento.</p></div>'}
      <div class="chips-scroll">${Object.entries(INDICADORES).map(([k, v]) => `<a class="chip ${k === ind ? 'on' : ''}" href="#/crecimiento?id=${p.id}&i=${k}">${v.corto}</a>`).join('')}</div>
      <section class="card"><h2 class="peq" style="margin-top:0">${INDICADORES[ind].nombre}</h2>${grafica(tablas, ind, p.sexo, puntos, p.fecha_nac)}
        <p class="muted peq">Líneas: verde = mediana · naranja = ±2 DE · rojo = ±3 DE. Puntos: controles registrados.</p></section>
      ${evs.length ? `<section class="bloque"><h2 class="peq">Controles</h2><div class="tabla-scroll"><table class="tabla crec-tabla"><tr><th>Fecha</th><th>Edad</th><th>Peso</th><th>Talla</th><th>P/E</th><th>T/E</th><th>P/T</th></tr>
        ${evs.slice().reverse().map(({ m, ev }) => `<tr><td>${fmtFecha(m.fecha)}</td><td>${ev.dias < 61 ? ev.dias + ' d' : Math.floor(ev.dias / 30.4375) + ' m'}</td><td>${m.peso ?? '—'}</td><td>${m.talla ?? '—'}</td>
          ${['wfa', 'lhfa', 'wfl'].map((k) => `<td class="z-${ev.z[k] != null ? clasificar(k, ev.z[k]).c : ''}">${ev.z[k] != null ? ev.z[k].toFixed(1) : '—'}</td>`).join('')}</tr>`).join('')}</table></div></section>` : ''}`;
    return;
  }
  // Calculadora libre
  root.innerHTML = `<h1>📈 Estado nutricional (OMS)</h1>
    <p class="muted">Menores de 5 años. Para guardar la curva, regístralo como control en la ficha del niño.</p>
    <form id="fz" class="form" onsubmit="return false">
      <div class="seg" id="sx"><a class="on" data-s="M">👦 Niño</a><a data-s="F">👧 Niña</a></div>
      <div class="dos"><label>Fecha de nacimiento<input name="nac" type="date"></label><label>Fecha de medición<input name="fecha" type="date" value="${hoyISO()}"></label></div>
      <div class="dos"><label>Peso (kg)<input name="peso" type="number" step="0.01" inputmode="decimal"></label><label>Longitud/talla (cm)<input name="talla" type="number" step="0.1" inputmode="decimal"></label></div>
      <label>Perímetro cefálico (cm)<input name="pc" type="number" step="0.1" inputmode="decimal"></label>
    </form><div id="res"></div>
    <p class="muted peq">Menores de 2 años: longitud acostado. Desde los 2 años: talla de pie. Fuente: Patrones de Crecimiento Infantil de la OMS.</p>`;
  let sexo = 'M';
  const f = root.querySelector('#fz'), res = root.querySelector('#res');
  root.querySelectorAll('#sx a').forEach((a) => a.onclick = () => { sexo = a.dataset.s; root.querySelectorAll('#sx a').forEach((b) => b.classList.toggle('on', b === a)); calc(); });
  const calc = () => {
    const n = (k) => f[k].value ? Number(f[k].value) : null;
    if (!f.nac.value) { res.innerHTML = ''; return; }
    const dias = C.difDias(f.nac.value, f.fecha.value || hoyISO());
    if (dias < 0 || dias > 1856) { res.innerHTML = '<div class="card alerta"><p class="peq">La edad debe estar entre 0 y 5 años.</p></div>'; return; }
    const ev = evaluar(tablas, sexo, f.nac.value, { fecha: f.fecha.value || hoyISO(), peso: n('peso'), talla: n('talla'), pc: n('pc') });
    const ks = ['wfl', 'lhfa', 'wfa', 'bfa', 'hcfa'].filter((k) => ev.z[k] != null);
    res.innerHTML = ks.length ? `<div class="card resultado"><p class="muted peq">Edad: ${dias < 61 ? dias + ' días' : Math.floor(dias / 30.4375) + ' meses'}${ev.imc ? ` · IMC ${ev.imc.toFixed(1)}` : ''}</p>
      ${ks.map((k) => { const c = clasificar(k, ev.z[k]); return `<div class="z-linea z-${c.c}"><div><b>${INDICADORES[k].nombre}</b><span>${esc(c.txt)}</span></div><div class="z-num">${ev.z[k] > 0 ? '+' : ''}${ev.z[k].toFixed(2)}<small>p${percentil(ev.z[k])}</small></div></div>`; }).join('')}</div>` : '';
  };
  f.addEventListener('input', calc);
}
