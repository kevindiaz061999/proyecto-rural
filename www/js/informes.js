// Informes del rural: mensual, trimestral (desde la fecha de inicio del rural) y final.
// Suma lo que ya está registrado en la app (citas, bitácora, pacientes, registros, turnos, cadena de frío)
// y deja secciones de texto para logros, dificultades y recomendaciones. Sale en PDF, CSV o texto.
import { listar, kv } from './db.js';
import { registrarUso } from './sync.js';
import { esc, toast, hoyISO, fmtFecha, descargar, csv, MESES_LARGO, compartirArchivo } from './ui.js';
import { TIPOS_REGISTRO, VACUNAS, VACUNAS_OTRAS, VACUNAS_GESTANTE, sumarDias, sumarMeses } from './clinica.js';
import { TIPOS_CITA, TIPOS_BITACORA, GRUPOS } from './views.js';
import { CARRERAS } from './catalog.js';
import { PROCS } from './odonto.js';
import { horasTurno } from './turnos.js';
import { descripcionCie } from './cie10.js';
import { cargarJsPDF, hoja } from './documentos.js';

const TIPOS = { mensual: 'Mensual', trimestral: 'Trimestral', final: 'Final' };
const DOCS = { receta: 'Recetas', certificado: 'Certificados', referencia: 'Referencias (053)', examenes: 'Pedidos de exámenes' };
const RANGO_FRIO = [2, 8];   // +2 a +8 °C, igual que la hoja de cadena de frío
const NOMBRE_VAC = Object.fromEntries([...VACUNAS, ...VACUNAS_OTRAS, ...VACUNAS_GESTANTE].map((v) => [v.id, v.nombre]));
const finDeMes = (mes) => { const [y, m] = mes.split('-').map(Number); return `${mes}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`; };
const r1 = (n) => Math.round(n * 10) / 10;

// ───────── Periodos ─────────
// Trimestres contados desde el inicio del rural; sin fecha de inicio, trimestres del año calendario.
export function trimestres(perfil, hoy = hoyISO()) {
  const ini = perfil?.fecha_inicio;
  if (!ini) {
    const y = +hoy.slice(0, 4);
    return [0, 1, 2, 3].map((i) => ({ n: i + 1, desde: `${y}-${String(i * 3 + 1).padStart(2, '0')}-01`, hasta: finDeMes(`${y}-${String(i * 3 + 3).padStart(2, '0')}`) }));
  }
  const fin = perfil.fecha_fin || sumarDias(sumarMeses(ini, 12), -1);
  const out = [];
  for (let n = 1, d = ini; d <= fin && n <= 8; n++) {
    const h = sumarDias(sumarMeses(ini, n * 3), -1);
    out.push({ n, desde: d, hasta: h < fin ? h : fin });
    d = sumarMeses(ini, n * 3);
  }
  return out;
}
export function periodo(tipo, params, perfil, hoy = hoyISO()) {
  if (tipo === 'trimestral') {
    const ts = trimestres(perfil, hoy);
    const actual = ts.find((t) => t.desde <= hoy && hoy <= t.hasta) || ts[ts.length - 1];
    const n = Math.min(Math.max(+params.get('tri') || actual.n, 1), ts.length);
    const t = ts[n - 1];
    return { ...t, clave: `tri${n}-${t.desde}`, titulo: `${n}.º trimestre`, sub: `${fmtFecha(t.desde)} al ${fmtFecha(t.hasta)}`, total: ts.length };
  }
  if (tipo === 'final') {
    const desde = perfil?.fecha_inicio || `${hoy.slice(0, 4)}-01-01`;
    const hasta = perfil?.fecha_fin || hoy;
    return { desde, hasta, clave: `final-${desde}`, titulo: 'Informe final del rural', sub: `${fmtFecha(desde)} al ${fmtFecha(hasta)}` };
  }
  const mes = /^\d{4}-\d{2}$/.test(params.get('mes') || '') ? params.get('mes') : hoy.slice(0, 7);
  const [y, m] = mes.split('-').map(Number);
  return { desde: `${mes}-01`, hasta: finDeMes(mes), mes, clave: `mes-${mes}`, titulo: `${MESES_LARGO[m - 1][0].toUpperCase() + MESES_LARGO[m - 1].slice(1)} ${y}`, sub: '' };
}

// ───────── Cálculo ─────────
const contar = (arr, f, cant = () => 1) => arr.reduce((o, x) => { const k = f(x); if (k != null && k !== '') o[k] = (o[k] || 0) + cant(x); return o; }, {});
const orden = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]);
const codigosCie = (r) => {
  if (r.tipo === 'consulta') return r.datos?.cie10 || [];
  if (r.tipo === 'documento' && r.datos?.cie) return String(r.datos.cie).toUpperCase().match(/\b[A-Z]\d{2}(?:\.?[0-9A-Z])?\b/g) || [];
  return [];
};

export function resumen({ desde, hasta }, { pacientes = [], citas = [], registros = [], bitacora = [], turnos = [], frio = [] }) {
  const en = (f) => f && f.slice(0, 10) >= desde && f.slice(0, 10) <= hasta;
  const vivos = (a) => a.filter((x) => !x.deleted);
  const C = vivos(citas).filter((c) => en(c.fecha));
  const R = vivos(registros).filter((r) => en(r.fecha));
  const B = vivos(bitacora).filter((b) => en(b.fecha));
  const T = vivos(turnos).filter((t) => en(t.fecha));
  const F = vivos(frio).filter((f) => en(f.fecha));
  const P = vivos(pacientes);
  const pmap = Object.fromEntries(P.map((p) => [p.id, p]));

  const cumplidas = C.filter((c) => c.estado === 'cumplido').length, noAs = C.filter((c) => c.estado === 'no_asistio').length;
  const atendidos = new Set([...R.map((r) => r.paciente_id), ...C.filter((c) => c.estado === 'cumplido').map((c) => c.paciente_id)].filter((id) => pmap[id]));
  const grupos = {};
  for (const id of atendidos) for (const g of pmap[id].grupos || []) grupos[g] = (grupos[g] || 0) + 1;

  // Un mismo diagnóstico del mismo paciente en el mismo día cuenta una vez (atención + receta)
  const cieUnicos = [...new Set(R.flatMap((r) => codigosCie(r).map((c) => `${r.paciente_id}|${r.fecha.slice(0, 10)}|${c.replace('.', '')}`)))];
  const cie = contar(cieUnicos, (k) => k.split('|')[2]);
  const aiepi = R.filter((r) => r.tipo === 'aiepi');
  const odg = R.filter((r) => r.tipo === 'odontograma');
  const prom = (k) => { const v = odg.map((r) => r.datos?.[k]).filter((x) => typeof x === 'number'); return v.length ? r1(v.reduce((a, b) => a + b, 0) / v.length) : null; };
  const procs = {};
  for (const r of R.filter((x) => x.tipo === 'odontologia')) for (const [k, n] of Object.entries(r.datos?.procs || {})) procs[k] = (procs[k] || 0) + n;
  const fuera = (t) => t != null && t !== '' && (Number(t) < RANGO_FRIO[0] || Number(t) > RANGO_FRIO[1]);

  return {
    citas: { total: C.length, cumplidas, noAs, pendientes: C.filter((c) => c.estado === 'pendiente').length, asistencia: cumplidas + noAs ? Math.round((cumplidas / (cumplidas + noAs)) * 100) : null, porTipo: contar(C, (c) => c.tipo) },
    pacientesNuevos: P.filter((p) => en(p.created_at)).length,
    atendidos: atendidos.size,
    grupos,
    bitacora: contar(B, (b) => b.tipo, (b) => +b.cantidad || 1),
    turnos: { n: T.filter((t) => horasTurno(t) > 0).length, guardias: T.filter((t) => t.tipo === 'guardia').length, extramural: T.filter((t) => t.tipo === 'extramural' || t.tipo === 'brigada').length, horas: r1(T.reduce((s, t) => s + horasTurno(t), 0)) },
    registros: contar(R, (r) => r.tipo),
    morbilidad: orden(cie).slice(0, 10),
    aiepi: { n: aiepi.length, clasif: orden(contar(aiepi.flatMap((r) => r.datos?.clasificaciones || []), (x) => x.t)).slice(0, 8) },
    documentos: contar(R.filter((r) => r.tipo === 'documento'), (r) => r.datos?.documento),
    vacunas: orden(contar(R.filter((r) => r.tipo === 'vacuna'), (r) => r.datos?.vacuna)),
    enfermeria: { soapie: R.filter((r) => r.tipo === 'soapie').length, ordenes: R.filter((r) => r.tipo === 'kardex').length, administradas: R.filter((r) => r.tipo === 'kardex_adm').length, pae: R.filter((r) => r.tipo === 'pae').length },
    frio: { lecturas: F.length, dias: new Set(F.map((f) => f.fecha)).size, fuera: F.filter((f) => fuera(f.temp) || fuera(f.minima) || fuera(f.maxima)).length },
    odonto: { procs: orden(procs), odontogramas: odg.length, cpod: prom('cpod'), ceod: prom('ceod'), ihos: prom('ihos') },
  };
}

// Qué secciones lleva el informe según la carrera (admin ve todas)
const SECCIONES = {
  medicina: ['morbilidad', 'aiepi', 'cronicos', 'documentos', 'vacunas'],
  enfermeria: ['vacunas', 'frio', 'enfermeria', 'aiepi', 'morbilidad'],
  odontologia: ['odonto', 'documentos'],
};
const seccionesDe = (carrera) => SECCIONES[carrera] || ['morbilidad', 'aiepi', 'cronicos', 'documentos', 'vacunas', 'frio', 'enfermeria', 'odonto'];

// Tablas del informe como [título, filas[[etiqueta, valor]], nota]; se usan en pantalla, PDF y CSV
export async function tablas(s, carrera) {
  const out = [];
  const add = (titulo, filas, nota = '') => out.push({ titulo, filas: filas.filter((f) => f[1] !== null && f[1] !== undefined), nota });
  add('Actividad general', [
    ['Citas programadas', s.citas.total], ['Citas cumplidas', s.citas.cumplidas], ['No asistieron', s.citas.noAs],
    ['Asistencia', s.citas.asistencia != null ? s.citas.asistencia + ' %' : '—'], ['Pacientes atendidos (distintos)', s.atendidos], ['Pacientes nuevos registrados', s.pacientesNuevos],
  ]);
  if (Object.keys(s.citas.porTipo).length) add('Citas por tipo', orden(s.citas.porTipo).map(([k, n]) => [TIPOS_CITA[k] || k, n]));
  if (Object.keys(s.grupos).length) add('Pacientes atendidos por grupo prioritario', orden(s.grupos).map(([k, n]) => [GRUPOS[k] || k, n]), 'Un paciente puede estar en más de un grupo.');
  if (Object.keys(s.bitacora).length) add('Bitácora', orden(s.bitacora).map(([k, n]) => [TIPOS_BITACORA[k] || k, n]));
  if (s.turnos.n || s.turnos.extramural) add('Turnos y guardias', [['Turnos con horario', s.turnos.n], ['Guardias', s.turnos.guardias], ['Salidas extramurales / brigadas', s.turnos.extramural], ['Horas registradas', s.turnos.horas]]);

  for (const sec of seccionesDe(carrera)) {
    if (sec === 'morbilidad') {
      const filas = [];
      for (const [c, n] of s.morbilidad) { const d = await descripcionCie(c).catch(() => ''); filas.push([`${c.length > 3 ? c.slice(0, 3) + '.' + c.slice(3) : c}${d ? ' · ' + d : ''}`, n]); }
      add('Morbilidad: diagnósticos más frecuentes (CIE-10)', filas.length ? filas : [['Sin diagnósticos CIE-10 guardados en el periodo', '—']], 'Cuenta los CIE-10 guardados en atenciones con plantilla y en documentos.');
    }
    if (sec === 'aiepi' && s.aiepi.n) add('AIEPI', [['Consultas AIEPI', s.aiepi.n], ...s.aiepi.clasif.map(([t, n]) => ['· ' + t, n])]);
    if (sec === 'cronicos') {
      const f = [['Controles HTA / DM', s.registros.control_cronico], ['Riesgo cardiovascular (HEARTS)', s.registros.riesgo_cv], ['Planificación familiar', s.registros.planificacion], ['Dosis TB observadas', s.registros.tb_dosis], ['Controles prenatales', s.registros.control_prenatal], ['Controles de puerperio', s.registros.control_posparto], ['Controles de niño sano', s.registros.control_nino]].filter((x) => x[1]);
      if (f.length) add('Programas y controles', f);
    }
    if (sec === 'documentos' && Object.keys(s.documentos).length) add('Documentos emitidos', orden(s.documentos).map(([k, n]) => [DOCS[k] || k, n]));
    if (sec === 'vacunas') add('Vacunas aplicadas (dosis)', s.vacunas.length ? s.vacunas.map(([k, n]) => [NOMBRE_VAC[k] || k, n]) : [['Sin vacunas registradas en el periodo', '—']]);
    if (sec === 'frio') add('Cadena de frío', [['Lecturas registradas', s.frio.lecturas], ['Días con registro', s.frio.dias], ['Lecturas fuera de +2 a +8 °C', s.frio.fuera]]);
    if (sec === 'enfermeria') add('Cuidado de enfermería', [['Notas SOAPIE', s.enfermeria.soapie], ['Órdenes en kárdex', s.enfermeria.ordenes], ['Administraciones registradas', s.enfermeria.administradas], ['Procesos de atención (PAE)', s.enfermeria.pae]]);
    if (sec === 'odonto') {
      add('Procedimientos odontológicos', s.odonto.procs.length ? s.odonto.procs.map(([k, n]) => [(PROCS[k]?.t || k).replace(' (piezas)', '') + (PROCS[k]?.n ? ' (piezas)' : ''), n]) : [['Sin procedimientos en el periodo', '—']]);
      add('Índices (promedio de odontogramas del periodo)', [['Odontogramas', s.odonto.odontogramas], ['CPOD', s.odonto.cpod ?? '—'], ['ceod', s.odonto.ceod ?? '—'], ['IHOS', s.odonto.ihos ?? '—']]);
    }
  }
  const otros = orden(s.registros).filter(([k]) => !['vacuna', 'consulta', 'documento', 'odontologia', 'odontograma', 'soapie', 'kardex', 'kardex_adm', 'pae', 'aiepi'].includes(k));
  if (otros.length) add('Otros registros clínicos', otros.map(([k, n]) => [TIPOS_REGISTRO[k]?.nombre || k, n]));
  return out;
}

const NARRATIVA = [
  ['actividades', 'Actividades comunitarias y de promoción', 'Charlas, ferias, visitas domiciliarias, brigadas, coordinación con la comunidad…'],
  ['logros', 'Logros del periodo', 'Metas cumplidas, coberturas alcanzadas, mejoras en el establecimiento…'],
  ['dificultades', 'Dificultades encontradas', 'Insumos, transporte, conectividad, acceso de la población…'],
  ['recomendaciones', 'Recomendaciones', 'Qué propones para el siguiente periodo o para el siguiente rural…'],
];

// ───────── Vista ─────────
export async function vistaInformes(root, ctx, params) {
  registrarUso('informes');
  const perfil = ctx.perfil || {};
  const tipo = TIPOS[params.get('tipo')] ? params.get('tipo') : 'mensual';
  const per = periodo(tipo, params, perfil);
  const [pacientes, citas, registros, bitacora, turnos, frio] = await Promise.all(['pacientes', 'citas', 'registros', 'bitacora', 'turnos', 'frio'].map((t) => listar(t)));
  const s = resumen(per, { pacientes, citas, registros, bitacora, turnos, frio });
  const tbs = await tablas(s, perfil.carrera);
  const claveTxt = `informe:${per.clave}`;
  const txt = (await kv.get(claveTxt)) || {};
  const ir = (q) => ctx.navegar('#/informes?' + q, true);

  let nav = '';
  if (tipo === 'mensual') {
    const [y, m] = per.mes.split('-').map(Number);
    const otro = (n) => { const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
    nav = `<div class="mes-nav"><button class="nav" data-q="tipo=mensual&mes=${otro(-1)}" aria-label="Mes anterior">‹</button><b>${esc(per.titulo)}</b><button class="nav" data-q="tipo=mensual&mes=${otro(1)}" aria-label="Mes siguiente">›</button></div>`;
  } else if (tipo === 'trimestral') {
    nav = `<div class="chips">${Array.from({ length: per.total }, (_, i) => `<button class="chip ${per.n === i + 1 ? 'on' : ''}" data-q="tipo=trimestral&tri=${i + 1}">${i + 1}.º trimestre</button>`).join('')}</div><p class="muted">${esc(per.sub)}${perfil.fecha_inicio ? '' : ' · Sin fecha de inicio del rural: se usan trimestres del año.'}</p>`;
  } else {
    nav = `<p class="muted">${esc(per.sub)}${perfil.fecha_inicio ? '' : ' · Agrega las fechas de tu rural en Mi perfil.'}</p>`;
  }

  root.innerHTML = `
  <h1>Informes del rural</h1>
  <nav class="tabs">${Object.entries(TIPOS).map(([k, v]) => `<a href="#/informes?tipo=${k}" class="${k === tipo ? 'on' : ''}">${v}</a>`).join('')}</nav>
  ${nav}
  <section class="stats">
    <div class="stat"><b>${s.atendidos}</b><span>pacientes atendidos</span></div>
    <div class="stat"><b>${s.citas.cumplidas}</b><span>citas cumplidas</span></div>
    <div class="stat"><b>${s.citas.asistencia ?? '—'}${s.citas.asistencia != null ? '%' : ''}</b><span>asistencia</span></div>
    <div class="stat"><b>${s.pacientesNuevos}</b><span>pacientes nuevos</span></div>
  </section>
  ${tbs.map((t) => `<section class="bloque"><h2 class="peq">${esc(t.titulo)}</h2>
    <table class="tabla inf-tabla"><tbody>${t.filas.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</tbody></table>
    ${t.nota ? `<p class="muted peq">${esc(t.nota)}</p>` : ''}</section>`).join('')}
  <section class="bloque"><h2 class="peq">Tu análisis</h2>
    <div class="form card" id="narr">${NARRATIVA.map(([k, t, ph]) => `<label>${t}<textarea name="${k}" rows="3" placeholder="${esc(ph)}">${esc(txt[k] || '')}</textarea></label>`).join('')}
    <p class="muted peq" id="guardado">Se guarda solo en este dispositivo mientras escribes.</p></div>
  </section>
  <div class="inf-acciones">
    <button class="btn btn-grande btn-cta" id="pdf">Descargar informe en PDF</button>
    <div class="dos"><button class="btn btn-borde" id="csv">Excel (CSV)</button><button class="btn btn-borde" id="copiar">Copiar texto</button></div>
  </div>
  <p class="muted peq">El informe resume lo que registraste en Rural360. Revisa las cifras con tus registros oficiales (PRAS, RDACAA, partes diarios) y adáptalo al formato que pida tu Oficina Técnica o tu universidad.</p>`;

  root.querySelectorAll('[data-q]').forEach((b) => b.onclick = () => ir(b.dataset.q));
  let t0;
  root.querySelector('#narr').addEventListener('input', () => {
    clearTimeout(t0);
    t0 = setTimeout(async () => {
      const d = Object.fromEntries(NARRATIVA.map(([k]) => [k, root.querySelector(`[name=${k}]`).value]));
      await kv.set(claveTxt, d); Object.assign(txt, d);
      root.querySelector('#guardado').textContent = 'Guardado ✓';
    }, 400);
  });
  const leerTxt = () => Object.fromEntries(NARRATIVA.map(([k]) => [k, root.querySelector(`[name=${k}]`).value.trim()]));
  const nombreArch = `informe-${tipo}-${per.mes || per.desde}`;
  const titulo = tipo === 'mensual' ? `INFORME MENSUAL DE ACTIVIDADES · ${per.titulo.toUpperCase()}` : tipo === 'trimestral' ? `INFORME TRIMESTRAL DE ACTIVIDADES · ${per.titulo.toUpperCase()}` : 'INFORME FINAL DEL AÑO DE SALUD RURAL';

  root.querySelector('#copiar').onclick = async () => {
    const t = texto({ titulo, per, perfil, tbs, narr: leerTxt() });
    try { await navigator.clipboard.writeText(t); toast('Informe copiado'); } catch { descargar(nombreArch + '.txt', t, 'text/plain;charset=utf-8'); }
  };
  root.querySelector('#csv').onclick = () => {
    const filas = tbs.flatMap((t) => t.filas.map(([a, b]) => ({ seccion: t.titulo, indicador: a, valor: b })));
    for (const [k, t] of NARRATIVA) { const v = leerTxt()[k]; if (v) filas.push({ seccion: t, indicador: '', valor: v }); }
    descargar(nombreArch + '.csv', csv(filas), 'text/csv;charset=utf-8');
  };
  root.querySelector('#pdf').onclick = async (e) => {
    const b = e.currentTarget; b.disabled = true; b.textContent = 'Generando…';
    try {
      const blob = await pdf({ titulo, per, perfil, tbs, narr: leerTxt() });
      await compartirArchivo(nombreArch + '.pdf', blob);
      registrarUso('informe:' + tipo);
      toast('PDF listo');
    } catch (err) { toast('No se pudo generar el PDF: ' + (err?.message || err), 'error'); }
    b.disabled = false; b.textContent = 'Descargar informe en PDF';
  };
}

function encabezado(perfil) {
  return [
    ['Profesional', perfil.nombre], ['Carrera', CARRERAS[perfil.carrera]?.nombre],
    ['Establecimiento', perfil.unidad_salud], ['Oficina Técnica', perfil.distrito], ['Dirección Provincial', perfil.provincia],
  ].filter((x) => x[1]);
}

export function texto({ titulo, per, perfil, tbs, narr }) {
  const l = [titulo, per.sub || `${fmtFecha(per.desde)} al ${fmtFecha(per.hasta)}`, ''];
  for (const [a, b] of encabezado(perfil)) l.push(`${a}: ${b}`);
  for (const t of tbs) { l.push('', t.titulo.toUpperCase()); for (const [a, b] of t.filas) l.push(`- ${a}: ${b}`); }
  for (const [k, t] of NARRATIVA) if (narr[k]) l.push('', t.toUpperCase(), narr[k]);
  return l.join('\n');
}

async function pdf({ titulo, per, perfil, tbs, narr }) {
  const { jsPDF } = await cargarJsPDF();
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const H = hoja(doc, perfil, titulo, 'a4');
  H.texto(`Periodo: ${fmtFecha(per.desde)} al ${fmtFecha(per.hasta)}`, { tam: 9.5, color: [63, 72, 80] });
  H.espacio(2);
  const enc = encabezado(perfil);
  for (let i = 0; i < enc.length; i += 2) {
    H.par(enc[i][0], enc[i][1]);
    if (enc[i + 1]) H.par(enc[i + 1][0], enc[i + 1][1], H.W / 2 - H.m + 6);
    H.espacio(9);
  }
  for (const t of tbs) {
    H.seccion(t.titulo);
    t.filas.forEach(([a, b], i) => {
      const lineas = doc.splitTextToSize(String(a), H.W - 2 * H.m - 30);
      const alto = lineas.length * 4.2 + 1.6;
      H.saltar(alto);
      if (i % 2 === 0) { doc.setFillColor(248, 249, 255); doc.rect(H.m, H.y - 3.6, H.W - 2 * H.m, alto, 'F'); }
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(11, 28, 48);
      doc.text(lineas, H.m + 2, H.y);
      doc.setFont('helvetica', 'bold'); doc.text(String(b), H.W - H.m - 2, H.y, { align: 'right' });
      H.y += alto;
    });
    if (t.nota) H.texto(t.nota, { tam: 7.5, color: [111, 120, 129] });
    H.espacio(1);
  }
  for (const [k, t] of NARRATIVA) if (narr[k]) { H.seccion(t); H.texto(narr[k], { tam: 9.5 }); }
  H.espacio(2);
  H.texto('Resumen generado con Rural360 · Meducators a partir de los registros de la aplicación.', { tam: 7, color: [111, 120, 129] });
  H.firma();
  return doc.output('blob');
}
