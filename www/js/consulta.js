// Consulta: plantillas de historia clínica (con autollenado), checklists del curso y ASIS automático
import { listar, obtener, guardar } from './db.js';
import { registrarUso } from './sync.js';
import { esc, toast, hoyISO, fmtFecha, edad, descargar } from './ui.js';
import * as C from './clinica.js';
import { PLANTILLAS, CHECK_PED, CHECK_PED_ROJO, CHECK_PED_MINI, CHECK_PRENATAL } from './contenido.js';
import { ETNIAS, DISPENSARIAL, GRUPOS } from './views.js';

const nombreP = (p) => p ? `${p.nombres || ''} ${p.apellidos || ''}`.trim() : '';
const vacio = (icono, texto, accion = '') => `<div class="vacio"><div class="vacio-ico">${icono}</div><p>${texto}</p>${accion}</div>`;
const CATS = { obstetricia: '🤰 Obstetricia', ginecologia: '🌸 Ginecología y planificación', pediatria: '👶 Pediatría', general: '🩺 Medicina general', domicilio: '🏠 Visita domiciliaria' };
const ddmmaaaa = (iso) => iso ? iso.slice(0, 10).split('-').reverse().join('/') : '';

async function copiar(texto) {
  try { await navigator.clipboard.writeText(texto); }
  catch { const t = document.createElement('textarea'); t.value = texto; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove(); }
  toast('Copiado: pégalo en el PRAS');
}

// ───────────── Autollenado de los "XX" con datos del paciente ─────────────
function rellenar(texto, p, regs) {
  if (!p) return texto;
  const hoy = hoyISO();
  const anios = C.edadAnios(p.fecha_nac);
  const meses = C.edadMeses(p.fecha_nac);
  const dias = C.edadDias(p.fecha_nac);
  const fum = C.fumDe(p);
  const eg = fum ? C.edadGestacional(fum) : null;
  const ult = (t) => regs.filter((r) => r.tipo === t).sort((a, b) => b.fecha.localeCompare(a.fecha))[0]?.datos || {};
  const vit = { ...ult('control_nino'), ...ult('control_posparto'), ...ult('control_prenatal') };
  let t = texto;
  if (p.sexo) t = t.replace(/PACIENTE (MASCULINO\/FEMENINA|FEMENINA\/MASCULINO)/g, p.sexo === 'F' ? 'PACIENTE FEMENINA' : 'PACIENTE MASCULINO');
  if (anios !== null) {
    const edadTxt = meses < 24 ? `${meses} ${meses === 1 ? 'MES' : 'MESES'}` : `${anios} AÑOS`;
    t = t.replace(/XX MESES\/AÑOS/g, edadTxt).replace(/DE XX AÑOS/g, `DE ${anios} AÑOS`).replace(/LACTANTE DE XX MESES/g, `LACTANTE DE ${meses} MESES`)
      .replace(/ESCOLAR DE XX AÑOS|ADOLESCENTE DE XX AÑOS|ADULTO MAYOR DE XX AÑOS/g, (m) => m.replace('XX', anios))
      .replace(/PACIENTE DE XX AÑOS/g, `PACIENTE DE ${anios} AÑOS`);
    if (dias !== null && dias <= 60) t = t.replace(/XX DÍAS DE VIDA/g, `${dias} DÍAS DE VIDA`);
  }
  if (eg) {
    const fpp = p.datos?.fpp_eco || C.fppDesdeFum(fum);
    t = t.replace(/FUM \d{2}\/\d{2}\/\d{4} CURSANDO EMBARAZO DE [\d.,]+ SG CON FPP: ?\d{2}\/\d{2}\/\d{4}/g, `FUM ${ddmmaaaa(p.datos?.fum || fum)} CURSANDO EMBARAZO DE ${eg.semanas}.${eg.resto} SG CON FPP: ${ddmmaaaa(fpp)}`)
      .replace(/AMENORREA ?DE XX DÍAS\/SEMANAS/g, `AMENORREA DE ${eg.semanas} SEMANAS`)
      .replace(/GESTANTE DE XX SEMANAS/g, `GESTANTE DE ${eg.semanas}.${eg.resto} SEMANAS`)
      .replace(/FUM XX\/XX\/XXXX/g, `FUM ${ddmmaaaa(p.datos?.fum || fum)}`);
  }
  const d = p.datos || {};
  if (d.gestas != null) t = t.replace(/G X P X A X C X/g, `G${d.gestas} P${d.partos ?? 0} A${d.abortos ?? 0} C${d.cesareas ?? 0}`);
  if (d.parto?.fecha) t = t.replace(/CURSANDO XX DÍA POSPARTO/g, `CURSANDO ${C.difDias(d.parto.fecha, hoy)} DÍA POSPARTO`).replace(/EN EL XX DÍA POSPARTO/g, `EN EL ${C.difDias(d.parto.fecha, hoy)} DÍA POSPARTO`)
    .replace(/\(EUTÓCICO VAGINAL, CESÁRIA TRANSVERSAL\)/g, d.parto.tipo === 'cesarea' ? 'CESÁREA' : 'EUTÓCICO VAGINAL');
  if (vit.pas) t = t.replace(/PRESIÓN ARTERIAL XXX\/XX MMHG/g, `PRESIÓN ARTERIAL ${vit.pas}/${vit.pad || 'XX'} MMHG`);
  if (vit.peso) t = t.replace(/PESO XX KG/g, `PESO ${vit.peso} KG`);
  if (vit.talla) t = t.replace(/TALLA XX CM/g, `TALLA ${vit.talla} CM`);
  if (vit.pc) t = t.replace(/PERÍMETRO CEFÁLICO XX CM/g, `PERÍMETRO CEFÁLICO ${vit.pc} CM`);
  if (vit.temp) t = t.replace(/TEMPERATURA XX\.X °C/g, `TEMPERATURA ${vit.temp} °C`);
  return t;
}

// ───────────── Lista de plantillas ─────────────
export async function vistaPlantillas(root, ctx, params) {
  const pid = params.get('paciente') || '';
  root.innerHTML = `
  <h1>📝 Plantillas de historia clínica</h1>
  <p class="muted">Del curso RURAL. ${pid ? 'Se llenarán con los datos del paciente.' : 'Elige un paciente dentro de la plantilla para llenar los "XX" solos.'}</p>
  <input id="q" class="buscar" type="search" placeholder="Buscar plantilla…">
  <div id="lista"></div>`;
  const pintar = () => {
    const q = root.querySelector('#q').value.toLowerCase();
    root.querySelector('#lista').innerHTML = Object.entries(CATS).map(([c, nom]) => {
      const its = PLANTILLAS.filter((x) => x.cat === c && (!q || (x.nombre + ' ' + x.cie10.map((z) => z.codigo + ' ' + z.desc).join(' ')).toLowerCase().includes(q)));
      return its.length ? `<section class="bloque"><h2 class="peq">${nom}</h2><div class="herrs">${its.map((x) => `<a class="herr listo" href="#/plantilla?id=${x.id}${pid ? '&paciente=' + pid : ''}"><b>${esc(x.nombre)}</b><span>${x.cie10.map((z) => z.codigo).join(' · ')}</span></a>`).join('')}</div></section>` : '';
    }).join('') || vacio('🔎', 'No hay plantillas con ese nombre.');
  };
  root.querySelector('#q').oninput = pintar; pintar();
}

export async function vistaPlantilla(root, ctx, params) {
  const pl = PLANTILLAS.find((x) => x.id === params.get('id'));
  if (!pl) return ctx.navegar('#/plantillas', true);
  const pacientes = (await listar('pacientes')).sort((a, b) => nombreP(a).localeCompare(nombreP(b)));
  const pid = params.get('paciente') || '';
  const p = pid ? await obtener('pacientes', pid) : null;
  const regs = p ? (await listar('registros')).filter((r) => r.paciente_id === p.id) : [];
  registrarUso('plantilla:' + pl.id);
  const secs = pl.secciones.map((s) => ({ ...s, texto: rellenar(s.texto, p, regs) }));
  root.innerHTML = `
  <a href="#/plantillas${pid ? '?paciente=' + pid : ''}" class="volver">← Plantillas</a>
  <h1>${esc(pl.nombre)}</h1>
  <label class="form">Paciente<select id="pac"><option value="">Sin paciente (solo copiar)</option>${pacientes.map((x) => `<option value="${x.id}" ${x.id === pid ? 'selected' : ''}>${esc(nombreP(x))}${x.fecha_nac ? ' · ' + esc(edad(x.fecha_nac)) : ''}</option>`).join('')}</select></label>
  ${pl.tips.map((t) => `<div class="card alerta"><p class="peq">💡 ${esc(t)}</p></div>`).join('')}
  ${secs.map((s, i) => `<section class="bloque plantilla-sec"><div class="bloque-tit"><h2 class="peq">${esc(s.titulo)}</h2><button class="btn btn-sm btn-borde" data-copiar="${i}">📋 Copiar</button></div>
    <textarea data-sec="${i}" rows="${Math.min(14, Math.max(3, Math.ceil(s.texto.length / 42)))}">${esc(s.texto)}</textarea></section>`).join('')}
  <section class="bloque"><h2 class="peq">CIE-10</h2><div class="cie-chips">
    ${pl.cie10.map((c) => `<label class="cie-chip"><input type="checkbox" value="${esc(c.codigo)}" ${pl.cie10.length === 1 || c === pl.cie10[0] ? 'checked' : ''}><span><b>${esc(c.codigo)}</b> ${esc(c.desc)}</span></label>`).join('')}
    </div><label class="form">Otros CIE-10 (separados por coma)<input id="cie-otros" placeholder="Ej. N390, O234" autocapitalize="characters"></label></section>
  <div class="botones">
    <button class="btn btn-borde" id="todo">📋 Copiar todo</button>
    ${p ? '<button class="btn" id="guardar">✅ Guardar atención en la ficha</button>' : ''}
  </div>
  ${p ? '<p class="muted peq">Al guardar, la atención queda en el historial del paciente con su CIE-10 y suma a tu producción y al ASIS.</p>' : ''}`;
  root.querySelector('#pac').onchange = (e) => ctx.navegar(`#/plantilla?id=${pl.id}${e.target.value ? '&paciente=' + e.target.value : ''}`, true);
  const texto = (i) => root.querySelector(`[data-sec="${i}"]`).value;
  root.querySelectorAll('[data-copiar]').forEach((b) => b.onclick = () => copiar(texto(b.dataset.copiar)));
  const cies = () => [...root.querySelectorAll('.cie-chip input:checked')].map((c) => c.value)
    .concat(root.querySelector('#cie-otros').value.split(/[,;\s]+/).map((x) => x.trim().toUpperCase()).filter((x) => /^[A-Z]\d{2,3}[A-Z0-9]?$/.test(x)));
  root.querySelector('#todo').onclick = () => copiar(secs.map((s, i) => `${s.titulo.toUpperCase()}:\n${texto(i)}`).join('\n\n') + (cies().length ? `\n\nCIE-10: ${cies().join(', ')}` : ''));
  root.querySelector('#guardar')?.addEventListener('click', async () => {
    const cie10 = cies();
    if (!cie10.length) return toast('Marca al menos un CIE-10', 'error');
    await guardar('registros', { paciente_id: p.id, tipo: 'consulta', fecha: hoyISO(), datos: { plantilla: pl.nombre, plantilla_id: pl.id, cie10 } });
    // Si la plantilla corresponde a un control, también cuenta para el seguimiento
    const extra = { 'control-prenatal': 'control_prenatal', captacion: 'control_prenatal', puerperio: 'control_posparto', 'nino-sano': 'control_nino', 'recien-nacido': 'control_nino', lactante: 'control_nino' }[pl.id];
    const yaHoy = regs.some((r) => r.tipo === extra && r.fecha === hoyISO());
    if (extra && !yaHoy && ((extra === 'control_prenatal' && C.esGestante(p)) || (extra === 'control_posparto' && C.esPuerpera(p)) || (extra === 'control_nino' && C.esNinoPeldi(p)))) {
      await guardar('registros', { paciente_id: p.id, tipo: extra, fecha: hoyISO(), datos: { notas: 'Desde plantilla' } });
    }
    registrarUso('consulta');
    toast('Atención guardada'); ctx.navegar('#/seguimiento?id=' + p.id);
  });
}

// ───────────── Checklists del curso ─────────────
function htmlChecklist(texto) {
  return texto.split('\n').map((l) => {
    const t = esc(l);
    if (/^\d+\)|^[A-ZÁÉÍÓÚ][^☐✅]*$/.test(l) && !l.startsWith('-') && l.length < 60 && !l.includes('☐')) return `<h3 class="ck-sub">${t}</h3>`;
    if (l.includes('☐')) return `<p class="ck-linea">${t.replace(/☐/g, '<input type="checkbox">')}</p>`;
    if (l.startsWith('✅') || l.startsWith('🚨') || l.startsWith('🔴') || l.startsWith('🟢')) return `<p class="ck-linea ck-clave"><label><input type="checkbox"> ${t.replace(/^✅\s*/, '')}</label></p>`;
    if (/^-\s+/.test(l)) return `<p class="ck-bullet">${t.replace(/^-\s+/, '')}</p>`;
    if (/^\d+\.\s/.test(l)) return `<p class="ck-bullet">${t}</p>`;
    return `<p class="ck-linea">${t}</p>`;
  }).join('');
}

export async function vistaChecklist(root, ctx, params) {
  const pid = params.get('paciente');
  const p = pid ? await obtener('pacientes', pid) : null;
  let tab = params.get('tab') || (p && (C.esGestante(p) || C.esPuerpera(p)) ? 'prenatal' : 'ped');
  let sel = params.get('s');
  if (!sel && p) {
    if (tab === 'prenatal') {
      const fum = C.fumDe(p);
      const s = fum ? C.edadGestacional(fum).semanas : null;
      sel = C.esPuerpera(p) ? 'posparto' : s === null ? 'captacion' : (CHECK_PRENATAL.find((x) => x.desde != null && s >= x.desde && s < x.hasta)?.id || 't3');
    } else {
      const m = C.edadMeses(p.fecha_nac);
      const i = CHECK_PED.findIndex((x) => m !== null && m >= x.desde && m < x.hasta);
      sel = String(i >= 0 ? i : 0);
    }
  }
  sel = sel || (tab === 'prenatal' ? 'captacion' : '0');
  const base = `#/checklist?${pid ? 'paciente=' + pid + '&' : ''}`;
  const secciones = tab === 'prenatal' ? CHECK_PRENATAL.map((x) => ({ id: x.id, titulo: x.titulo })) : CHECK_PED.map((x, i) => ({ id: String(i), titulo: x.titulo }));
  const actual = tab === 'prenatal' ? CHECK_PRENATAL.find((x) => x.id === sel) : CHECK_PED[Number(sel)];
  registrarUso('checklist:' + tab);
  root.innerHTML = `
  ${p ? `<a href="#/seguimiento?id=${p.id}" class="volver">← ${esc(nombreP(p))}</a>` : ''}
  <h1>📋 Checklist de consulta</h1>
  <div class="tabs"><a class="${tab === 'ped' ? 'on' : ''}" href="${base}tab=ped">👶 Niño sano</a><a class="${tab === 'prenatal' ? 'on' : ''}" href="${base}tab=prenatal">🤰 Control prenatal</a></div>
  <label class="form"><select id="sec">${secciones.map((x) => `<option value="${x.id}" ${x.id === sel ? 'selected' : ''}>${esc(x.titulo)}</option>`).join('')}</select></label>
  ${tab === 'ped' ? `<details class="card ck-rojo"><summary>🔴 ROJO: referir / emergencia (cualquier edad)</summary>${htmlChecklist(CHECK_PED_ROJO)}</details>` : ''}
  <section class="card checklist">${actual ? htmlChecklist(actual.texto) : ''}</section>
  ${tab === 'ped' ? `<section class="bloque"><div class="bloque-tit"><h2 class="peq">Plantilla MINI para la historia</h2><button class="btn btn-sm btn-borde" id="mini">📋 Copiar</button></div><pre class="ck-mini">${esc(CHECK_PED_MINI)}</pre></section>` : ''}
  ${tab === 'prenatal' && p ? `<a class="btn btn-borde" href="#/seguimiento?id=${p.id}">Ver plan de la gestante</a>` : ''}`;
  root.querySelector('#sec').onchange = (e) => ctx.navegar(`${base}tab=${tab}&s=${e.target.value}`, true);
  root.querySelector('#mini')?.addEventListener('click', () => copiar(CHECK_PED_MINI.replace(/☐/g, '[ ]')));
}

// ───────────── ASIS automático con las fichas del estudiante ─────────────
const GRUPOS_ASIS = [['0-23 meses', (m) => m < 24], ['2-9 años', (m) => m >= 24 && m < 120], ['10-19 años', (m) => m >= 120 && m < 240], ['20-64 años', (m) => m >= 240 && m < 780], ['> 65 años', (m) => m >= 780]];
const PIRAMIDE = [['< 1', 0, 1], ['1-4', 1, 5], ['5-9', 5, 10], ['10-14', 10, 15], ['15-19', 15, 20], ['20-34', 20, 35], ['35-49', 35, 50], ['50-64', 50, 65], ['65 y más', 65, 200]];
const pct = (n, t) => t ? (n * 100 / t).toFixed(1) + ' %' : '0 %';

function tablaHTML(titulo, cab, filas, fuente, nota = '') {
  return `<section class="bloque asis-tabla"><h2 class="peq">${esc(titulo)}</h2><div class="tabla-scroll"><table class="tabla"><thead><tr>${cab.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
    <tbody>${filas.map((f, i) => `<tr class="${i === filas.length - 1 && f[0] === 'TOTAL' ? 'total' : ''}">${f.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    ${nota ? `<p class="peq t-rojo">⚠️ ${esc(nota)}</p>` : ''}${fuente ? `<p class="muted peq">${esc(fuente)}</p>` : ''}</section>`;
}

export async function vistaAsis(root, ctx, params) {
  const [pacientes, registros] = await Promise.all([listar('pacientes'), listar('registros')]);
  const hoy = hoyISO();
  const anio = Number(params.get('anio') || hoy.slice(0, 4));
  const desde = params.get('desde') || `${anio}-01-01`, hasta = params.get('hasta') || hoy;
  const pf = ctx.perfil;
  const fuente = `Fuente: fichas de Rural360 · Elaborado por: ${pf.nombre || ''}${pf.unidad_salud ? ' · ' + pf.unidad_salud : ''}`;
  const conEdad = pacientes.filter((p) => p.fecha_nac);
  const meses = (p) => C.edadMeses(p.fecha_nac, hoy);
  const tablas = [];

  // 1. Pirámide poblacional
  const pir = PIRAMIDE.map(([et, a, b]) => {
    const g = conEdad.filter((p) => { const y = meses(p) / 12; return y >= a && y < b; });
    const h = g.filter((p) => p.sexo === 'M').length, m = g.filter((p) => p.sexo === 'F').length;
    return [et, h, m, g.length, pct(g.length, conEdad.length)];
  });
  pir.push(['TOTAL', pir.reduce((n, f) => n + f[1], 0), pir.reduce((n, f) => n + f[2], 0), conEdad.length, '100 %']);
  const sinSexo = conEdad.filter((p) => p.sexo !== 'M' && p.sexo !== 'F').length;
  tablas.push({ t: 'Pirámide poblacional (pacientes registrados)', cab: ['Edad (años)', 'Hombres', 'Mujeres', 'Total', '%'], filas: pir, nota: sinSexo ? `${sinSexo} paciente(s) sin sexo registrado: cuentan en el total pero no en Hombres/Mujeres. Complétalo en su ficha.` : '' });

  // 2. Grupos dispensariales por edades (+ embarazadas)
  const disp = Object.keys(DISPENSARIAL).map((g) => [`Grupo ${g}`, ...GRUPOS_ASIS.map(([, f]) => conEdad.filter((p) => p.datos?.dispensarial === g && f(meses(p))).length),
    pacientes.filter((p) => p.datos?.dispensarial === g && C.esGestante(p)).length]);
  disp.push(['Sin clasificar', ...GRUPOS_ASIS.map(([, f]) => conEdad.filter((p) => !p.datos?.dispensarial && f(meses(p))).length), pacientes.filter((p) => !p.datos?.dispensarial && C.esGestante(p)).length]);
  disp.push(['TOTAL', ...GRUPOS_ASIS.map((_, i) => disp.reduce((n, f) => n + f[i + 1], 0)), disp.reduce((n, f) => n + f[GRUPOS_ASIS.length + 1], 0)]);
  tablas.push({ t: 'Grupos dispensariales por edades', cab: ['Grupo', ...GRUPOS_ASIS.map(([e]) => e), 'Embarazadas'], filas: disp });

  // 3. Dispensariales por autoidentificación étnica
  const etn = [...ETNIAS, ''].map((e) => [e || 'Sin dato', ...Object.keys(DISPENSARIAL).map((g) => pacientes.filter((p) => (p.datos?.etnia || '') === e && p.datos?.dispensarial === g).length), pacientes.filter((p) => (p.datos?.etnia || '') === e).length])
    .filter((f) => f[f.length - 1] > 0);
  etn.push(['TOTAL', ...Object.keys(DISPENSARIAL).map((g) => pacientes.filter((p) => p.datos?.dispensarial === g).length), pacientes.length]);
  tablas.push({ t: 'Grupos dispensariales por autoidentificación étnica', cab: ['Etnia', ...Object.keys(DISPENSARIAL).map((g) => 'Grupo ' + g), 'Total'], filas: etn });

  // 4. Población según componente de intervención
  const mujeres = conEdad.filter((p) => p.sexo === 'F');
  const entre = (a, b) => mujeres.filter((p) => { const y = meses(p) / 12; return y >= a && y < b + 1; }).length;
  tablas.push({ t: 'Población según componente de intervención', cab: ['Embarazadas', 'DOC uterino 35-64', 'DOC mamario 25-64', 'MEF 10-49', 'MEF 10-14', 'MEF 15-19'],
    filas: [[pacientes.filter(C.esGestante).length, entre(35, 64), entre(25, 64), entre(10, 49), entre(10, 14), entre(15, 19)]] });

  // 5. Grupos prioritarios
  tablas.push({ t: 'Grupos prioritarios', cab: ['Grupo', 'Pacientes'], filas: Object.entries(GRUPOS).map(([k, v]) => [v, pacientes.filter((p) => p.grupos?.includes(k)).length]).filter((f) => f[1]) });

  // 6. Morbilidad (10 primeras causas) por sexo y por etnia, según atenciones guardadas con CIE-10
  const pmap = Object.fromEntries(pacientes.map((p) => [p.id, p]));
  const cons = registros.filter((r) => r.tipo === 'consulta' && r.fecha >= desde && r.fecha <= hasta);
  const conteo = {};
  for (const r of cons) for (const c of r.datos?.cie10 || []) {
    const p = pmap[r.paciente_id]; if (!p) continue;
    const o = (conteo[c] ||= { c, F: 0, M: 0, total: 0, etnia: {} });
    o[p.sexo === 'M' ? 'M' : 'F']++; o.total++;
    const e = p.datos?.etnia || 'Sin dato'; o.etnia[e] = (o.etnia[e] || 0) + 1;
  }
  const top = Object.values(conteo).sort((a, b) => b.total - a.total).slice(0, 10);
  const totF = top.reduce((n, x) => n + x.F, 0), totM = top.reduce((n, x) => n + x.M, 0), tot = totF + totM;
  const descCie = (c) => PLANTILLAS.flatMap((x) => x.cie10).find((z) => z.codigo === c)?.desc || '';
  if (top.length) {
    const f = top.map((x) => [x.c, descCie(x.c), x.F, pct(x.F, totF), x.M, pct(x.M, totM), x.total, pct(x.total, tot)]);
    f.push(['TOTAL', '', totF, '100 %', totM, '100 %', tot, '100 %']);
    tablas.push({ t: `Perfil de morbilidad por sexo (${fmtFecha(desde)} – ${fmtFecha(hasta)})`, cab: ['CIE-10', 'Diagnóstico', 'Mujeres', '%', 'Hombres', '%', 'Total', '%'], filas: f });
    const etnias = [...new Set(top.flatMap((x) => Object.keys(x.etnia)))];
    tablas.push({ t: 'Perfil de morbilidad por autoidentificación étnica', cab: ['CIE-10', ...etnias, 'Total'], filas: top.map((x) => [x.c, ...etnias.map((e) => x.etnia[e] || 0), x.total]) });
  }

  // Análisis automático (borrador para editar)
  const g2 = GRUPOS_ASIS.map(([e, f]) => [e, conEdad.filter((p) => f(meses(p))).length]).sort((a, b) => b[1] - a[1]);
  const dispMax = Object.keys(DISPENSARIAL).map((g) => [g, pacientes.filter((p) => p.datos?.dispensarial === g).length]).sort((a, b) => b[1] - a[1])[0];
  const analisis = [
    conEdad.length ? `De ${conEdad.length} pacientes registrados con fecha de nacimiento, el grupo etario más numeroso corresponde a ${g2[0][0]} con ${g2[0][1]} personas (${pct(g2[0][1], conEdad.length)}), seguido de ${g2[1][0]} (${g2[1][1]}).` : '',
    dispMax?.[1] ? `En la dispensarización predomina el Grupo ${dispMax[0]} (${DISPENSARIAL[dispMax[0]].split('· ')[1].toLowerCase()}) con ${dispMax[1]} pacientes (${pct(dispMax[1], pacientes.length)}).` : '',
    top.length ? `En el periodo analizado se registraron ${tot} diagnósticos en las 10 primeras causas. La causa más frecuente fue ${top[0].c}${descCie(top[0].c) ? ' (' + descCie(top[0].c).toLowerCase() + ')' : ''} con ${top[0].total} casos (${pct(top[0].total, tot)}), ${top[0].F >= top[0].M ? 'más frecuente en mujeres' : 'más frecuente en hombres'} (${top[0].F} mujeres y ${top[0].M} hombres).` : '',
  ].filter(Boolean).join(' ');

  root.innerHTML = `
  <h1>📊 ASIS automático</h1>
  <p class="muted">Tablas del Análisis Situacional Integral de Salud armadas con <b>tus</b> fichas y atenciones en Rural360. Sirven como base: completa con los datos de estadística del establecimiento (PRAS, matriz de dispensarización).</p>
  <form id="fp" class="form dos"><label>Desde<input name="desde" type="date" value="${desde}"></label><label>Hasta<input name="hasta" type="date" value="${hasta}"></label></form>
  ${pacientes.some((p) => !p.datos?.dispensarial || !p.datos?.etnia) ? `<div class="card alerta"><p class="peq">${pacientes.filter((p) => !p.datos?.dispensarial).length} paciente(s) sin grupo dispensarial y ${pacientes.filter((p) => !p.datos?.etnia).length} sin autoidentificación étnica. Complétalos en la ficha para que las tablas salgan completas.</p></div>` : ''}
  ${!cons.length ? `<div class="card alerta"><p class="peq">Aún no hay atenciones con CIE-10 en este periodo. Usa <a href="#/plantillas">📝 Plantillas</a> → "Guardar atención" para que se arme el perfil de morbilidad.</p></div>` : ''}
  ${tablas.map((x) => tablaHTML(x.t, x.cab, x.filas, fuente, x.nota)).join('')}
  ${analisis ? `<section class="bloque"><div class="bloque-tit"><h2 class="peq">Análisis (borrador)</h2><button class="btn btn-sm btn-borde" id="cp-an">📋 Copiar</button></div><textarea id="an" rows="6">${esc(analisis)}</textarea></section>` : ''}
  <button class="btn btn-grande" id="exp">⬇️ Exportar tablas a Excel</button>`;
  const f = root.querySelector('#fp');
  f.onchange = () => ctx.navegar(`#/asis?desde=${f.desde.value}&hasta=${f.hasta.value}`, true);
  root.querySelector('#cp-an')?.addEventListener('click', () => copiar(root.querySelector('#an').value));
  root.querySelector('#exp').onclick = () => {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const txt = '﻿' + tablas.map((x) => [q(x.t), x.cab.map(q).join(';'), ...x.filas.map((r) => r.map(q).join(';')), q(fuente), ''].join('\n')).join('\n');
    descargar(`ASIS-${hoy}.csv`, txt, 'text/csv;charset=utf-8');
    registrarUso('asis-export');
  };
  registrarUso('asis');
}
