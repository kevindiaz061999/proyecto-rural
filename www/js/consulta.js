// Consulta: plantillas de historia clínica (con autollenado), checklists del curso y ASIS automático
import { listar, obtener, guardar, kv } from './db.js';
import { registrarUso } from './sync.js';
import { esc, toast, hoyISO, fmtFecha, edad, descargar } from './ui.js';
import * as C from './clinica.js';
import { PLANTILLAS, CHECK_PED, CHECK_PED_ROJO, CHECK_PED_MINI, CHECK_PRENATAL } from './contenido.js';
import { ETNIAS, DISPENSARIAL, GRUPOS } from './views.js';
import { elegirCie } from './cie10.js';
import { llenarConDictado, pendientes } from './plantilla-voz.js';
import { sugerirCie } from './dictado.js';
import { vistaPras } from './pras.js';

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
  const base = pl.secciones.map((s) => ({ ...s, texto: rellenar(s.texto, p, regs) }));
  const secs = base.map((s) => ({ ...s }));
  const claveVoz = 'plantillaVoz:' + pl.id + ':' + (pid || 'libre');
  const llegaDeNota = params.get('voz') === '1' ? await kv.get('plantillaVoz:desdeNota') : '';
  if (llegaDeNota) await kv.set('plantillaVoz:desdeNota', '');
  const dictadoPrevio = llegaDeNota || (await kv.get(claveVoz)) || '';
  root.innerHTML = `
  <a href="#/plantillas${pid ? '?paciente=' + pid : ''}" class="volver">← Plantillas</a>
  <h1>${esc(pl.nombre)}</h1>
  <label class="form">Paciente<select id="pac"><option value="">Sin paciente (solo copiar)</option>${pacientes.map((x) => `<option value="${x.id}" ${x.id === pid ? 'selected' : ''}>${esc(nombreP(x))}${x.fecha_nac ? ' · ' + esc(edad(x.fecha_nac)) : ''}</option>`).join('')}</select></label>
  ${pl.tips.map((t) => `<div class="card alerta"><p class="peq">💡 ${esc(t)}</p></div>`).join('')}
  <section class="card voz-plantilla">
    <h2 class="peq">🎙️ Dicta solo lo que cambia</h2>
    <p class="muted peq">Toca el micrófono y di, por ejemplo: <i>“motivo de consulta… signos vitales presión 110 sobre 70… examen físico abdomen doloroso en epigastrio… diagnóstico… plan…”</i>. Lo que no digas se queda como en la plantilla.</p>
    <textarea id="vp-txt" rows="3" placeholder="Dicta o escribe aquí…">${esc(dictadoPrevio)}</textarea>
    <div class="botones"><button class="btn btn-cta" id="vp-llenar">✨ Llenar plantilla</button><button class="btn btn-borde" id="vp-deshacer" hidden>↩ Volver a la plantilla</button></div>
    <div id="vp-res"></div>
  </section>
  <div class="modo-vista" role="tablist"><button type="button" class="on" data-modo="texto">📝 Texto</button><button type="button" data-modo="pras">🗂️ Pestañas del PRAS</button></div>
  <div id="pras-vista" hidden></div>
  <div id="secs-texto">
  ${secs.map((s, i) => `<section class="bloque plantilla-sec"><div class="bloque-tit"><h2 class="peq">${esc(s.titulo)}</h2><button class="btn btn-sm btn-borde" data-copiar="${i}">📋 Copiar</button></div>
    <p class="vp-marca peq" data-marca="${i}" hidden></p>
    <textarea data-sec="${i}" rows="${Math.min(14, Math.max(3, Math.ceil(s.texto.length / 42)))}">${esc(s.texto)}</textarea></section>`).join('')}
  </div>
  <div class="pend-barra" id="pend" hidden><span id="pend-n"></span><button type="button" class="btn btn-sm" id="pend-sig">➡️ Ir al siguiente</button></div>
  <section class="bloque"><h2 class="peq">CIE-10</h2><div class="cie-chips">
    ${pl.cie10.map((c) => `<label class="cie-chip"><input type="checkbox" value="${esc(c.codigo)}" ${pl.cie10.length === 1 || c === pl.cie10[0] ? 'checked' : ''}><span><b>${esc(c.codigo)}</b> ${esc(c.desc)}</span></label>`).join('')}
    </div><button type="button" class="btn btn-sm btn-borde" id="cie-buscar" style="margin-top:.5rem">🔎 Buscar otro diagnóstico CIE-10</button>
    <label class="form">Otros CIE-10 (separados por coma)<input id="cie-otros" placeholder="Ej. N390, O234" autocapitalize="characters"></label></section>
  <div class="botones">
    <button class="btn btn-borde" id="todo">📋 Copiar todo</button>
    ${p ? '<button class="btn" id="guardar">✅ Guardar atención en la ficha</button>' : ''}
  </div>
  ${p ? '<p class="muted peq">Al guardar, la atención queda en el historial del paciente con su CIE-10 y suma a tu producción y al ASIS.</p>' : ''}`;
  root.querySelector('#cie-buscar').onclick = async () => {
    const x = await elegirCie();
    if (!x) return;
    const chips = root.querySelector('.cie-chips');
    chips.insertAdjacentHTML('beforeend', `<label class="cie-chip"><input type="checkbox" value="${esc(x.c)}" checked><span><b>${esc(x.c)}</b> ${esc(x.d)}</span></label>`);
  };
  root.querySelector('#pac').onchange = (e) => ctx.navegar(`#/plantilla?id=${pl.id}${e.target.value ? '&paciente=' + e.target.value : ''}`, true);
  const texto = (i) => root.querySelector(`[data-sec="${i}"]`).value;
  root.querySelectorAll('[data-copiar]').forEach((b) => b.onclick = () => copiar(texto(b.dataset.copiar)));

  // ── Pendientes ("XX", "REFIERE/NIEGA", "(DETALLAR …)") ──
  const areas = () => [...root.querySelectorAll('[data-sec]')];
  const contarPend = () => {
    const n = areas().reduce((a, ta) => a + pendientes(ta.value).length, 0);
    root.querySelector('#pend').hidden = !n;
    root.querySelector('#pend-n').textContent = n === 1 ? 'Queda 1 dato por completar' : `Quedan ${n} datos por completar`;
  };
  let cursor = { a: 0, i: 0 };
  root.querySelector('#pend-sig').onclick = () => {
    if (!root.querySelector('#secs-texto') || root.querySelector('#secs-texto').hidden) root.querySelector('[data-modo="texto"]')?.click();
    const tas = areas();
    for (let paso = 0; paso <= tas.length; paso++) {
      const ai = (cursor.a + paso) % tas.length, ta = tas[ai];
      const desde = paso === 0 ? cursor.i : 0;
      const x = pendientes(ta.value).find((m) => m.i >= desde);
      if (x) {
        ta.focus({ preventScroll: true }); ta.setSelectionRange(x.i, x.i + x.largo);
        ta.scrollIntoView({ block: 'center', behavior: 'smooth' });
        cursor = { a: ai, i: x.i + 1 }; return;
      }
    }
    cursor = { a: 0, i: 0 };
  };
  areas().forEach((ta) => ta.addEventListener('input', contarPend));
  contarPend();

  // ── Vista por pestañas del PRAS ──
  const prasVista = root.querySelector('#pras-vista'), secsTexto = root.querySelector('#secs-texto');
  const idxDe = (re) => secs.findIndex((s) => re.test(s.titulo.toLowerCase()));
  const pintarPras = () => {
    const iM = idxDe(/motivo/), iA = idxDe(/enfermedad actual/), iE = idxDe(/examen/);
    const evos = secs.map((s, i) => [s, i]).filter(([s]) => /evoluci/.test(s.titulo.toLowerCase()));
    vistaPras(prasVista, {
      motivo: iM >= 0 ? texto(iM).trim() : '', actual: iA >= 0 ? texto(iA).trim() : '',
      examen: iE >= 0 ? texto(iE).trim() : '', examenBase: iE >= 0 ? base[iE].texto : '',
      evolucion: evos.map(([s, i]) => (evos.length > 1 ? s.titulo.toUpperCase() + ':\n' : '') + texto(i).trim()).join('\n\n'),
      dictado: !!root.querySelector('#vp-txt').value.trim() && !root.querySelector('#vp-deshacer').hidden,
      cies: [...root.querySelectorAll('.cie-chip input:checked')].map((c) => ({ c: c.value, d: c.parentElement.querySelector('span').textContent.replace(c.value, '').replace(/\(por tu dictado\)/, '').trim() })),
    });
  };
  root.querySelectorAll('[data-modo]').forEach((b) => b.onclick = () => {
    const pras = b.dataset.modo === 'pras';
    root.querySelectorAll('[data-modo]').forEach((x) => x.classList.toggle('on', x === b));
    prasVista.hidden = !pras; secsTexto.hidden = pras;
    if (pras) pintarPras(); else contarPend();
  });
  root.querySelector('.cie-chips').addEventListener('change', () => { if (!prasVista.hidden) pintarPras(); });
  // ── Dictado → plantilla ──
  const vpTxt = root.querySelector('#vp-txt'), vpRes = root.querySelector('#vp-res'), deshacer = root.querySelector('#vp-deshacer');
  vpTxt.addEventListener('input', () => kv.set(claveVoz, vpTxt.value));
  const pintarSecs = (lista, cambios = []) => {
    lista.forEach((s, i) => {
      const ta = root.querySelector(`[data-sec="${i}"]`);
      ta.value = s.texto; ta.rows = Math.min(14, Math.max(3, Math.ceil(s.texto.length / 42)));
      const c = cambios.find((x) => x.titulo === s.titulo), m = root.querySelector(`[data-marca="${i}"]`);
      ta.classList.toggle('dictada', !!c); m.hidden = !c; m.textContent = c ? '🎙️ Con tu dictado: ' + c.que : '';
    });
    cursor = { a: 0, i: 0 }; contarPend();
  };
  const llenar = async () => {
    if (!vpTxt.value.trim()) return toast('Dicta o escribe primero lo que cambia', 'error');
    const r = llenarConDictado(base, vpTxt.value);
    pintarSecs(r.secciones, r.cambios);
    deshacer.hidden = false;
    const sug = r.dx ? await sugerirCie(r.dx) : [];
    const chips = root.querySelector('.cie-chips');
    // con un diagnóstico dictado, el "examen médico general" (Z00–Z02) ya no corresponde: se desmarca
    if (sug.length) chips.querySelectorAll('input:checked').forEach((c) => { if (/^Z0[0-2]/.test(c.value)) c.checked = false; });
    sug.forEach((x, i) => { if (!chips.querySelector(`input[value="${x.c}"]`)) chips.insertAdjacentHTML('beforeend', `<label class="cie-chip sugerido"><input type="checkbox" value="${esc(x.c)}" ${i === 0 ? 'checked' : ''}><span><b>${esc(x.c)}</b> ${esc(x.d)} <small>(por tu dictado)</small></span></label>`); });
    vpRes.innerHTML = `
      ${r.cambios.length ? `<p class="peq">✅ Llené: ${r.cambios.map((c) => `<b>${esc(c.titulo)}</b> (${esc(c.que)})`).join(' · ')}.</p>` : '<p class="peq">No reconocí partes de la nota. Di “motivo de consulta”, “signos vitales”, “examen físico”, “diagnóstico” o “plan”.</p>'}
      ${r.avisos.length ? `<div class="card alerta"><p class="peq">⚠️ Revisa: la plantilla dice ${r.avisos.map((a) => a.frases.map((f) => `“${esc(f.toLowerCase())}”`).join(', ') + ` en <b>${esc(a.titulo)}</b>`).join('; ')}. Cámbialo si no coincide con lo que encontraste.</p></div>` : ''}
      ${sug.length ? '<p class="muted peq">Te agregué CIE-10 sugeridos por tu diagnóstico: revísalos abajo.</p>' : ''}`;
    if (!prasVista.hidden) pintarPras();
    toast('Plantilla llenada con tu dictado');
  };
  root.querySelector('#vp-llenar').onclick = llenar;
  deshacer.onclick = () => { pintarSecs(base); vpRes.innerHTML = ''; deshacer.hidden = true; root.querySelectorAll('.cie-chip.sugerido').forEach((c) => c.remove()); };
  if (llegaDeNota) llenar();
  const cies = () => [...root.querySelectorAll('.cie-chip input:checked')].map((c) => c.value)
    .concat(root.querySelector('#cie-otros').value.split(/[,;\s]+/).map((x) => x.trim().toUpperCase()).filter((x) => /^[A-Z]\d{2,3}[A-Z0-9]?$/.test(x)));
  const notaCompleta = () => secs.map((s, i) => `${s.titulo.toUpperCase()}:\n${texto(i)}`).join('\n\n') + (cies().length ? `\n\nCIE-10: ${cies().join(', ')}` : '');
  root.querySelector('#todo').onclick = () => copiar(notaCompleta());
  root.querySelector('#guardar')?.addEventListener('click', async () => {
    const cie10 = cies();
    if (!cie10.length) return toast('Marca al menos un CIE-10', 'error');
    await guardar('registros', { paciente_id: p.id, tipo: 'consulta', fecha: hoyISO(), datos: { plantilla: pl.nombre, plantilla_id: pl.id, cie10, nota: notaCompleta(), ...(vpTxt.value.trim() ? { origen: 'voz' } : {}) } });
    // Si la plantilla corresponde a un control, también cuenta para el seguimiento
    const extra = { 'control-prenatal': 'control_prenatal', captacion: 'control_prenatal', puerperio: 'control_posparto', 'nino-sano': 'control_nino', 'recien-nacido': 'control_nino', lactante: 'control_nino' }[pl.id];
    const yaHoy = regs.some((r) => r.tipo === extra && r.fecha === hoyISO());
    if (extra && !yaHoy && ((extra === 'control_prenatal' && C.esGestante(p)) || (extra === 'control_posparto' && C.esPuerpera(p)) || (extra === 'control_nino' && C.esNinoPeldi(p)))) {
      await guardar('registros', { paciente_id: p.id, tipo: extra, fecha: hoyISO(), datos: { notas: 'Desde plantilla' } });
    }
    await kv.set(claveVoz, '');
    registrarUso('consulta');
    toast('Atención guardada'); ctx.navegar('#/seguimiento?id=' + p.id);
  });
}

// ───────────── Consulta guiada (checklists del curso convertidos en formulario táctil) ─────────────
// Cada línea del checklist se vuelve una fila: casilla simple, opciones para tocar o un campo corto.
// Al final se arma la nota para la historia clínica con lo que se marcó.
function parsearChecklist(texto, pre = 'i') {
  const grupos = [];
  let g = null, ult = null, n = 0;
  const nuevoGrupo = (t) => { g = { titulo: t, items: [], notas: [] }; grupos.push(g); ult = null; };
  const limpiar = (x) => x.replace(/_{2,}/g, '').replace(/\s+/g, ' ').replace(/[\s:/–-]+$/, '').trim();
  for (const raw of texto.split('\n')) {
    const l = raw.trim();
    if (!l) continue;
    if (/^[☐✅]/.test(l)) {
      if (!g) nuevoGrupo('');
      const cuerpo = l.replace(/^[☐✅]\s*/, '');
      if (cuerpo.includes('☐')) {
        const pre = cuerpo.slice(0, cuerpo.indexOf('☐'));
        if (pre.includes(':')) {
          const ops = cuerpo.slice(cuerpo.indexOf('☐')).split('☐').map(limpiar).filter(Boolean);
          ult = { id: pre + n++, tipo: 'ops', label: limpiar(pre), ops, det: [] };
          g.items.push(ult);
        } else {
          for (const parte of cuerpo.split('☐').map((x) => x.trim()).filter(Boolean)) {
            ult = /_{2,}/.test(parte) ? { id: pre + n++, tipo: 'txt', label: limpiar(parte), det: [] } : { id: pre + n++, tipo: 'chk', label: limpiar(parte), det: [] };
            g.items.push(ult);
          }
        }
      } else if (/_{2,}/.test(cuerpo)) {
        const unidad = (cuerpo.match(/_{2,}\s*([^_\s/]{1,6})\s*$/) || [])[1] || '';
        ult = { id: pre + n++, tipo: 'txt', label: limpiar(cuerpo.replace(/_{2,}\s*[^_\s/]{0,6}\s*$/, '')), unidad, det: [] };
        g.items.push(ult);
      } else {
        ult = { id: pre + n++, tipo: 'chk', label: cuerpo, det: [] };
        g.items.push(ult);
      }
    } else if (/^-\s+/.test(l) && ult) ult.det.push(l.replace(/^-\s+/, ''));
    else if (/^(➡️|🚨|⚠️|🔴|🟢)/.test(l)) (g || (nuevoGrupo(''), g)).notas.push(l);
    else if (l.length < 70 && !/[.;]$/.test(l)) nuevoGrupo(l.replace(/^\d+\)\s*/, ''));
    else (g || (nuevoGrupo(''), g)).notas.push(l);
  }
  return grupos.filter((x) => x.items.length || x.notas.length);
}

const hecho = (it, st) => it.tipo === 'chk' ? !!st[it.id] : it.tipo === 'ops' ? !!(st[it.id] && st[it.id].length) : !!(st[it.id] && String(st[it.id]).trim());
function notaHC(titulo, grupos, rojos, st, p) {
  const out = [];
  out.push(`${titulo.replace(/^[^\wÁÉÍÓÚÑáéíóúñ]+/u, '').toUpperCase()}${p ? ' · ' + nombreP(p).toUpperCase() + (p.fecha_nac ? ', ' + edad(p.fecha_nac).toUpperCase() : '') : ''}`);
  const rj = rojos.filter((it) => st[it.id]);
  if (rj.length) out.push('SIGNOS DE PELIGRO: ' + rj.map((it) => it.label).join('; ').toUpperCase() + '. SE REFIERE.');
  for (const g of grupos) {
    const hs = g.items.filter((it) => hecho(it, st));
    if (!hs.length) continue;
    const txt = hs.map((it) => it.tipo === 'ops' ? `${it.label}: ${st[it.id].join(', ')}` : it.tipo === 'txt' ? `${it.label}: ${st[it.id]}${it.unidad ? ' ' + it.unidad : ''}` : it.label).join('; ');
    out.push((g.titulo ? g.titulo.replace(/\s*\(.*?\)\s*/g, ' ').trim() + ': ' : '') + txt + '.');
  }
  return out.join('\n').toUpperCase();
}

export async function vistaChecklist(root, ctx, params) {
  const pid = params.get('paciente');
  const p = pid ? await obtener('pacientes', pid) : null;
  const tab = params.get('tab') || (p && (C.esGestante(p) || C.esPuerpera(p)) ? 'prenatal' : 'ped');
  let recomendado = null;
  if (p) {
    if (tab === 'prenatal') {
      const fum = C.fumDe(p);
      const s = fum ? C.edadGestacional(fum).semanas : null;
      recomendado = C.esPuerpera(p) ? 'posparto' : s === null ? 'captacion' : (CHECK_PRENATAL.find((x) => x.desde != null && s >= x.desde && s < x.hasta)?.id || 't3');
    } else {
      const m = C.edadMeses(p.fecha_nac);
      const i = CHECK_PED.findIndex((x) => m !== null && m >= x.desde && m < x.hasta);
      recomendado = i >= 0 ? String(i) : null;
    }
  }
  const sel = params.get('s') || recomendado || (tab === 'prenatal' ? 'captacion' : '0');
  const base = `#/checklist?${pid ? 'paciente=' + pid + '&' : ''}`;
  const secciones = tab === 'prenatal' ? CHECK_PRENATAL.map((x) => ({ id: x.id, titulo: x.titulo })) : CHECK_PED.map((x, i) => ({ id: String(i), titulo: x.titulo }));
  const actual = tab === 'prenatal' ? CHECK_PRENATAL.find((x) => x.id === sel) : CHECK_PED[Number(sel)];
  const grupos = actual ? parsearChecklist(actual.texto) : [];
  const rojos = tab === 'ped' ? parsearChecklist(CHECK_PED_ROJO, 'r').flatMap((g) => g.items) : [];
  const todos = grupos.flatMap((g) => g.items);
  const clave = `ck:${pid || 'libre'}:${tab}:${sel}:${hoyISO()}`;
  const st = (await kv.get(clave)) || {};
  registrarUso('checklist:' + tab);
  const corto = (t) => esc(t.replace(/\s*\(.*?\)\s*/g, ' ').replace(/^[^\wÁÉÍÓÚÑáéíóúñ0-9]+/u, '').trim());

  root.innerHTML = `
  ${p ? `<a href="#/seguimiento?id=${p.id}" class="volver">← ${esc(nombreP(p))}</a>` : ''}
  <h1>${tab === 'prenatal' ? '🤰 Consulta prenatal guiada' : '👶 Consulta de niño sano guiada'}</h1>
  ${p ? `<p class="muted">${esc(nombreP(p))}${p.fecha_nac ? ' · ' + esc(edad(p.fecha_nac)) : ''}</p>` : `<div class="seg"><a class="${tab === 'ped' ? 'on' : ''}" href="${base}tab=ped">👶 Niño sano</a><a class="${tab === 'prenatal' ? 'on' : ''}" href="${base}tab=prenatal">🤰 Prenatal</a></div>`}
  <div class="chips-scroll" id="chips">${secciones.map((x) => `<a class="chip ${x.id === sel ? 'on' : ''}" href="${base}tab=${tab}&s=${x.id}">${x.id === recomendado ? '● ' : ''}${corto(x.titulo)}</a>`).join('')}</div>
  <div class="ck-prog"><div class="ck-barra"><i id="barra"></i></div><span id="cuenta"></span></div>
  ${rojos.length ? `<details class="ck-peligro" id="peligro"><summary>🚨 ¿Hay algún signo de peligro? <span id="n-rojo"></span></summary>
    <div class="ck-items">${rojos.map((it) => `<button type="button" class="ck-it" data-id="${it.id}"><span class="ck-box"></span><span class="ck-lbl">${esc(it.label)}</span></button>`).join('')}</div>
    <div id="aviso-rojo"></div></details>` : ''}
  ${grupos.map((g) => `<section class="ck-grupo">${g.titulo ? `<h2 class="ck-tit">${esc(g.titulo)}</h2>` : ''}
    ${g.notas.map((x) => `<p class="ck-nota">${esc(x)}</p>`).join('')}
    <div class="ck-items">${g.items.map((it) => it.tipo === 'chk'
      ? `<div class="ck-fila"><button type="button" class="ck-it" data-id="${it.id}"><span class="ck-box"></span><span class="ck-lbl">${esc(it.label)}</span></button>${it.det.length ? `<button type="button" class="ck-mas" data-det="${it.id}" aria-label="Ver detalle">ⓘ</button>` : ''}</div>
         ${it.det.length ? `<ul class="ck-det" id="det-${it.id}" hidden>${it.det.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>` : ''}`
      : it.tipo === 'ops'
      ? `<div class="ck-op" data-fila="${it.id}"><span class="ck-op-lbl">${esc(it.label)}</span><div class="ck-ops">${it.ops.map((o) => `<button type="button" class="ck-chip" data-op="${it.id}" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div></div>`
      : `<label class="ck-txt" data-fila="${it.id}"><span>${esc(it.label)}</span><span class="ck-txt-in"><input data-txt="${it.id}" value="${esc(st[it.id] || '')}" inputmode="${/peso|talla|pc|temp|°|hb|apgar|semana|edad|fc|fr|ta\b/i.test(it.label + (it.unidad || '')) ? 'decimal' : 'text'}">${it.unidad ? `<small>${esc(it.unidad)}</small>` : ''}</span></label>`).join('')}</div></section>`).join('')}
  <div class="ck-acciones">
    <button class="btn" id="copiar">📋 Copiar nota para la HC</button>
    ${p ? `<button class="btn btn-borde" id="guardar">✅ Guardar control</button>` : ''}
  </div>
  <p class="muted peq">Lo que marques se guarda en este teléfono durante el día. ${tab === 'ped' ? '<button class="btn-link" id="mini">Copiar plantilla corta</button>' : ''} <button class="btn-link" id="limpiar">Empezar de nuevo</button></p>`;

  const guardarSt = () => kv.set(clave, st);
  const pintar = () => {
    root.querySelectorAll('.ck-it').forEach((b) => b.classList.toggle('on', !!st[b.dataset.id]));
    root.querySelectorAll('.ck-chip').forEach((b) => b.classList.toggle('on', (st[b.dataset.op] || []).includes(b.dataset.v)));
    root.querySelectorAll('[data-fila]').forEach((f) => { const it = todos.find((x) => x.id === f.dataset.fila); f.classList.toggle('on', !!it && hecho(it, st)); });
    const n = todos.filter((it) => hecho(it, st)).length;
    root.querySelector('#barra').style.width = (todos.length ? n * 100 / todos.length : 0) + '%';
    root.querySelector('#cuenta').textContent = `${n} de ${todos.length}`;
    const nr = rojos.filter((it) => st[it.id]).length;
    const pel = root.querySelector('#peligro');
    if (pel) {
      pel.classList.toggle('activo', nr > 0);
      root.querySelector('#n-rojo').textContent = nr ? `(${nr})` : '';
      root.querySelector('#aviso-rojo').innerHTML = nr ? `<div class="ck-referir">🔴 Referir de inmediato a emergencia, con formulario 053 y acompañado por personal de salud.</div>` : '';
    }
  };
  root.addEventListener('click', (e) => {
    const it = e.target.closest('.ck-it'), ch = e.target.closest('.ck-chip'), mas = e.target.closest('.ck-mas');
    if (it) { st[it.dataset.id] = !st[it.dataset.id]; if (!st[it.dataset.id]) delete st[it.dataset.id]; }
    else if (ch) { const a = new Set(st[ch.dataset.op] || []); a.has(ch.dataset.v) ? a.delete(ch.dataset.v) : a.add(ch.dataset.v); st[ch.dataset.op] = [...a]; if (!a.size) delete st[ch.dataset.op]; }
    else if (mas) { const d = root.querySelector('#det-' + mas.dataset.det); d.hidden = !d.hidden; return; }
    else return;
    navigator.vibrate?.(8); guardarSt(); pintar();
  });
  root.addEventListener('input', (e) => { const t = e.target.dataset?.txt; if (!t) return; st[t] = e.target.value; if (!st[t]) delete st[t]; guardarSt(); pintar(); });
  root.querySelector('#copiar').onclick = () => {
    if (!todos.some((it) => hecho(it, st)) && !rojos.some((it) => st[it.id])) return toast('Marca primero lo que hiciste', 'error');
    copiar(notaHC(actual.titulo, grupos, rojos, st, p));
  };
  root.querySelector('#mini')?.addEventListener('click', () => copiar(CHECK_PED_MINI.replace(/☐/g, '[ ]')));
  root.querySelector('#limpiar').onclick = async () => { for (const k of Object.keys(st)) delete st[k]; await guardarSt(); root.querySelectorAll('[data-txt]').forEach((x) => { x.value = ''; }); pintar(); };
  root.querySelector('#guardar')?.addEventListener('click', async () => {
    const tipo = tab === 'prenatal' ? (C.esPuerpera(p) ? 'control_posparto' : 'control_prenatal') : 'control_nino';
    const num = (re) => { const it = todos.find((x) => x.tipo === 'txt' && re.test(x.label)); return it && st[it.id] ? parseFloat(String(st[it.id]).replace(',', '.')) || null : null; };
    const datos = { notas: notaHC(actual.titulo, grupos, rojos, st, null) };
    const peso = num(/^peso/i), talla = num(/^talla/i);
    if (peso) datos.peso = peso; if (talla) datos.talla = talla;
    await guardar('registros', { paciente_id: p.id, tipo, fecha: hoyISO(), datos });
    toast('Control guardado en la ficha'); ctx.navegar('#/seguimiento?id=' + p.id);
  });
  root.querySelector('#chips .on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  pintar();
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
