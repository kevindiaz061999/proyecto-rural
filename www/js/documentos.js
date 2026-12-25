// Documentos en PDF: receta, certificado médico, referencia (datos del formulario 053) y pedido de exámenes.
// Se llenan con el perfil del profesional y la ficha del paciente; se comparten por WhatsApp o se imprimen.
import { listar, obtener, guardar } from './db.js';
import { registrarUso } from './sync.js';
import { esc, toast, hoyISO, fmtFecha, edad, compartirArchivo, numeroALetras, formData } from './ui.js';
import { elegirCie } from './cie10.js';

const nombreP = (p) => p ? `${p.nombres || ''} ${p.apellidos || ''}`.trim() : '';
const ddmmaaaa = (iso) => iso ? iso.slice(0, 10).split('-').reverse().join('/') : '';
const sumarDias = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

export const DOCS = {
  receta: { icono: '💊', nombre: 'Receta', desc: 'Medicamentos con cantidad en letras e indicaciones' },
  certificado: { icono: '📄', nombre: 'Certificado médico', desc: 'De atención o con días de reposo' },
  referencia: { icono: '🚑', nombre: 'Referencia (053)', desc: 'Datos completos para el formulario 053' },
  examenes: { icono: '🧪', nombre: 'Pedido de exámenes', desc: 'Con perfiles listos: prenatal, ECNT, TB…' },
};

// ───────── Catálogo de exámenes y perfiles ─────────
const EXAMENES = {
  'Hematología': ['Biometría hemática', 'Plaquetas', 'Tiempo de protrombina (TP)', 'Tiempo de tromboplastina (TTP)', 'Grupo sanguíneo y factor Rh', 'Velocidad de sedimentación'],
  'Química sanguínea': ['Glucosa en ayunas', 'Hemoglobina glicosilada (HbA1c)', 'Urea', 'Creatinina', 'Ácido úrico', 'Colesterol total', 'HDL', 'LDL', 'Triglicéridos', 'TGO (AST)', 'TGP (ALT)', 'Bilirrubinas', 'TSH', 'T4 libre'],
  'Orina y heces': ['Elemental y microscópico de orina (EMO)', 'Urocultivo', 'Proteinuria en 24 horas', 'Relación proteína/creatinina en orina', 'Coproparasitario', 'Sangre oculta en heces'],
  'Serología e inmunología': ['VIH (prueba rápida)', 'VDRL / sífilis (prueba rápida)', 'Antígeno de superficie hepatitis B (HBsAg)', 'Toxoplasma IgG / IgM', 'Rubéola IgG', 'Chagas', 'Beta-hCG cuantitativa', 'PCR (proteína C reactiva)'],
  'Microbiología': ['Baciloscopia de esputo (BK) – 1.ª muestra', 'Baciloscopia de esputo (BK) – 2.ª muestra', 'Cultivo de esputo para micobacterias', 'Gota gruesa', 'Prueba rápida para dengue (NS1 / IgM)'],
  'Imagen': ['Ecografía obstétrica', 'Ecografía abdominal', 'Radiografía estándar de tórax', 'Electrocardiograma'],
};
const PERFILES = {
  'Captación prenatal': ['Biometría hemática', 'Grupo sanguíneo y factor Rh', 'Glucosa en ayunas', 'VIH (prueba rápida)', 'VDRL / sífilis (prueba rápida)', 'Antígeno de superficie hepatitis B (HBsAg)', 'Elemental y microscópico de orina (EMO)', 'Urocultivo', 'TSH', 'TGO (AST)', 'TGP (ALT)', 'Chagas', 'Toxoplasma IgG / IgM', 'Ecografía obstétrica'],
  'Control HTA / diabetes': ['Glucosa en ayunas', 'Hemoglobina glicosilada (HbA1c)', 'Creatinina', 'Urea', 'Colesterol total', 'HDL', 'LDL', 'Triglicéridos', 'Elemental y microscópico de orina (EMO)', 'Relación proteína/creatinina en orina', 'Electrocardiograma'],
  'Sintomático respiratorio': ['Baciloscopia de esputo (BK) – 1.ª muestra', 'Baciloscopia de esputo (BK) – 2.ª muestra', 'Cultivo de esputo para micobacterias', 'Radiografía estándar de tórax'],
  'Síndrome febril': ['Biometría hemática', 'Plaquetas', 'Prueba rápida para dengue (NS1 / IgM)', 'Gota gruesa', 'Elemental y microscópico de orina (EMO)', 'PCR (proteína C reactiva)'],
  'Prequirúrgico': ['Biometría hemática', 'Plaquetas', 'Tiempo de protrombina (TP)', 'Tiempo de tromboplastina (TTP)', 'Grupo sanguíneo y factor Rh', 'Glucosa en ayunas', 'Creatinina', 'VIH (prueba rápida)'],
};
const MOTIVOS_053 = { 1: 'Limitada capacidad resolutiva', 2: 'Ausencia temporal del profesional', 3: 'Falta de profesional', 4: 'Saturación de capacidad instalada', 5: 'Otros' };

// ───────── PDF ─────────
let jspdfListo = null;
export function cargarJsPDF() {
  if (window.jspdf) return Promise.resolve(window.jspdf);
  jspdfListo ||= new Promise((ok, mal) => { const s = document.createElement('script'); s.src = '/js/vendor/jspdf.umd.min.js'; s.onload = () => ok(window.jspdf); s.onerror = mal; document.head.appendChild(s); });
  return jspdfListo;
}

// Pequeño "maquetador": escribe texto con saltos automáticos y nuevas páginas
export function hoja(doc, perfil, titulo, formato, reserva = 30) {
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), m = formato === 'a5' ? 12 : 16;
  let y = m;
  const cab = () => {
    doc.setFillColor(0, 61, 143); doc.rect(0, 0, W, 2.2, "F"); doc.setFillColor(245, 130, 32); doc.rect(0, 2.2, W, 0.8, "F");
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(0, 61, 143);
    doc.text((perfil.unidad_salud || 'Establecimiento de salud').toUpperCase(), m, m);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(100, 116, 139);
    doc.text([perfil.distrito && 'Oficina Técnica ' + perfil.distrito, perfil.canton, perfil.provincia && 'Dirección Provincial de Salud de ' + perfil.provincia].filter(Boolean).join(' · ') || ' ', m, m + 4);
    doc.setDrawColor(226, 232, 240); doc.line(m, m + 7, W - m, m + 7);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(formato === 'a5' ? 12 : 14); doc.setTextColor(15, 23, 42);
    doc.text(titulo, W / 2, m + 15, { align: 'center' });
    y = m + 23;
  };
  cab();
  const salto = (h) => { if (y + h > H - m - reserva) { doc.addPage(); cab(); } };
  return {
    doc, W, H, m,
    get y() { return y; }, set y(v) { y = v; },
    texto(t, { tam = 9.5, negrita = false, sangria = 0, color = [15, 23, 42], esp = 1.5 } = {}) {
      doc.setFont('helvetica', negrita ? 'bold' : 'normal'); doc.setFontSize(tam); doc.setTextColor(...color);
      const lineas = doc.splitTextToSize(String(t ?? ''), W - 2 * m - sangria);
      for (const l of lineas) { salto(tam * 0.45); doc.text(l, m + sangria, y); y += tam * 0.42 + esp; }
    },
    par(etq, val, x2) {   // etiqueta: valor en una línea
      salto(6);
      doc.setFontSize(8.5); doc.setFont('helvetica', 'bold'); doc.setTextColor(100, 116, 139); doc.text(etq.toUpperCase(), m + (x2 || 0), y);
      doc.setFont('helvetica', 'normal'); doc.setTextColor(15, 23, 42); doc.setFontSize(9.5);
      doc.text(doc.splitTextToSize(String(val || '—'), (x2 ? W - m - x2 : W / 2) - 4)[0], m + (x2 || 0), y + 4.5);
    },
    seccion(t) { salto(10); y += 2; doc.setFillColor(241, 245, 249); doc.rect(m, y - 4, W - 2 * m, 6.5, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(0, 61, 143); doc.text(t.toUpperCase(), m + 2, y); y += 6; },
    espacio(h = 3) { y += h; },
    saltar(h) { salto(h); },
    firma() {
      const yf = Math.max(y + 18, H - m - 22);
      if (yf > H - m - 8) { doc.addPage(); cab(); }
      const yy = Math.min(Math.max(y + 18, H - m - 22), H - m - 14);
      doc.setDrawColor(100, 116, 139); doc.line(W / 2 - 35, yy, W / 2 + 35, yy);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(15, 23, 42); doc.text(perfil.nombre || 'Profesional de salud', W / 2, yy + 4.5, { align: 'center' });
      doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(71, 85, 105);
      const prof = { medicina: 'Médico/a', enfermeria: 'Enfermero/a', odontologia: 'Odontólogo/a' }[perfil.carrera] || 'Profesional de salud';
      doc.text([`${prof} de salud rural${perfil.cedula ? ' · C.I. ' + perfil.cedula : ''}`, perfil.registro_profesional ? 'Registro: ' + perfil.registro_profesional : ''].filter(Boolean), W / 2, yy + 8.5, { align: 'center' });
    },
  };
}

function datosPaciente(H, p, d) {
  H.par('Paciente', nombreP(p) || d.paciente_nombre); H.par('Cédula', p?.cedula || d.paciente_cedula, H.W / 2 - H.m + 6); H.espacio(9);
  H.par('Edad', p?.fecha_nac ? edad(p.fecha_nac) : d.paciente_edad); H.par('Fecha', ddmmaaaa(d.fecha), H.W / 2 - H.m + 6); H.espacio(9);
}

async function generarPDF(tipo, perfil, p, d) {
  const { jsPDF } = await cargarJsPDF();
  const formato = tipo === 'receta' ? 'a5' : 'a4';
  const doc = new jsPDF({ unit: 'mm', format: formato });
  const titulos = { receta: 'RECETA MÉDICA', certificado: 'CERTIFICADO MÉDICO', referencia: 'REFERENCIA · DATOS PARA EL FORMULARIO 053', examenes: 'SOLICITUD DE EXÁMENES' };
  const H = hoja(doc, perfil, titulos[tipo], formato);
  datosPaciente(H, p, d);
  if (d.cie) { H.par('Diagnóstico (CIE-10)', d.cie); H.espacio(9); }

  if (tipo === 'receta') {
    H.seccion('Rp.');
    d.meds.forEach((x, i) => {
      H.texto(`${i + 1}. ${x.nombre}${x.presentacion ? ' · ' + x.presentacion : ''}`, { negrita: true, tam: 10 });
      if (x.cantidad) H.texto(`# ${x.cantidad} (${numeroALetras(x.cantidad)})`, { sangria: 4, tam: 9 });
      H.espacio(1);
    });
    H.seccion('Indicaciones');
    d.meds.forEach((x, i) => { if (x.indicacion) H.texto(`${i + 1}. ${x.nombre}: ${x.indicacion}`, { tam: 9.5 }); });
    if (d.indicaciones) { H.espacio(1); H.texto(d.indicaciones, { tam: 9.5 }); }
    if (d.alarma) { H.espacio(1); H.texto('Signos de alarma: ' + d.alarma, { tam: 9, color: [185, 28, 28] }); }
    if (d.proxima) { H.espacio(1); H.texto('Próximo control: ' + ddmmaaaa(d.proxima), { tam: 9, negrita: true }); }
  }

  if (tipo === 'certificado') {
    H.espacio(4);
    const lugar = perfil.unidad_salud || 'este establecimiento de salud';
    let t = `Certifico que ${nombreP(p) || d.paciente_nombre}${(p?.cedula || d.paciente_cedula) ? ', con cédula de identidad N.º ' + (p?.cedula || d.paciente_cedula) : ''}, fue atendido/a en ${lugar} el día ${ddmmaaaa(d.fecha)}${d.hora ? ' a las ' + d.hora : ''}`;
    t += d.cie ? `, con diagnóstico de ${d.cie}.` : '.';
    if (d.tipo_cert === 'reposo' && Number(d.dias) > 0) {
      t += ` Por tal motivo requiere reposo de ${d.dias} (${numeroALetras(d.dias)}) ${Number(d.dias) === 1 ? 'día' : 'días'}, desde el ${ddmmaaaa(d.desde)} hasta el ${ddmmaaaa(sumarDias(d.desde, Number(d.dias) - 1))}.`;
    }
    if (d.observacion) t += ' ' + d.observacion;
    H.texto(t, { tam: 11, esp: 2.4 });
    H.espacio(4);
    H.texto('Es todo cuanto puedo certificar en honor a la verdad, autorizando al interesado/a hacer uso del presente certificado como estime conveniente.', { tam: 11, esp: 2.4 });
    H.espacio(4);
    H.texto(`${perfil.canton || ''}${perfil.canton ? ', ' : ''}${fmtFecha(d.fecha)}`, { tam: 10, color: [71, 85, 105] });
  }

  if (tipo === 'referencia') {
    H.seccion('1. Datos de la referencia');
    H.par('Establecimiento al que se refiere', d.destino); H.espacio(9);
    H.par('Servicio', d.servicio); H.par('Especialidad', d.especialidad, H.W / 2 - H.m + 6); H.espacio(9);
    H.par('Motivo de la referencia', `${d.motivo}. ${MOTIVOS_053[d.motivo] || ''}${d.motivo_otro ? ': ' + d.motivo_otro : ''}`); H.espacio(9);
    if (d.prioridad) { H.par('Prioridad', d.prioridad); H.espacio(9); }
    H.seccion('2. Resumen del cuadro clínico'); H.texto(d.cuadro);
    H.seccion('3. Hallazgos relevantes de exámenes y procedimientos diagnósticos'); H.texto(d.hallazgos || 'Ninguno.');
    if (d.signos) { H.seccion('Signos vitales al referir'); H.texto(d.signos); }
    H.seccion('4. Diagnóstico'); H.texto(`${d.cie || '—'} · ${d.dx_tipo === 'def' ? 'Definitivo' : 'Presuntivo'}`);
    if (d.tratamiento) { H.seccion('Tratamiento administrado'); H.texto(d.tratamiento); }
    H.espacio(2);
    H.texto('Transcribe estos datos al formulario 053 oficial (SNS-MSP / HCU-form.053).', { tam: 8, color: [100, 116, 139] });
  }

  if (tipo === 'examenes') {
    for (const [g, xs] of Object.entries(EXAMENES)) {
      const sel = xs.filter((x) => d.examenes.includes(x));
      if (!sel.length) continue;
      H.seccion(g);
      sel.forEach((x) => H.texto('☑  ' + x.replace('☑', ''), { tam: 10 }));
    }
    const otros = d.examenes.filter((x) => !Object.values(EXAMENES).flat().includes(x));
    if (otros.length) { H.seccion('Otros'); otros.forEach((x) => H.texto('•  ' + x, { tam: 10 })); }
    if (d.observacion) { H.seccion('Observaciones'); H.texto(d.observacion); }
  }
  H.firma();
  return doc.output('blob');
}

// ───────── Vistas ─────────
export async function vistaDocumentos(root, ctx, params) {
  const pid = params.get('paciente') || '';
  root.innerHTML = `<h1>🖨️ Documentos</h1>
    <p class="muted">Se llenan con tu perfil y la ficha del paciente. Salen en PDF para enviar por WhatsApp o imprimir.</p>
    ${!ctx.perfil.unidad_salud ? `<div class="card alerta"><p class="peq">Completa tu unidad de salud y tu registro en <a href="#/perfil">Mi perfil</a> para que salgan en los documentos.</p></div>` : ''}
    <div class="doc-grid">${Object.entries(DOCS).map(([k, v]) => `<a class="card doc-card" href="#/doc?t=${k}${pid ? '&paciente=' + pid : ''}"><span>${v.icono}</span><b>${v.nombre}</b><small>${v.desc}</small></a>`).join('')}</div>`;
}

const filaMed = (x = {}) => `<div class="med-fila card">
  <label>Medicamento (genérico, concentración y forma)<input name="m_nombre" required placeholder="Ej.: Paracetamol 500 mg tableta" value="${esc(x.nombre || '')}"></label>
  <div class="dos"><label>Presentación<input name="m_presentacion" placeholder="Ej.: caja" value="${esc(x.presentacion || '')}"></label><label>Cantidad<input name="m_cantidad" type="number" inputmode="numeric" min="1" value="${esc(x.cantidad || '')}"></label></div>
  <label>Indicación<input name="m_indicacion" placeholder="Ej.: 1 tableta VO cada 8 horas por 3 días" value="${esc(x.indicacion || '')}"></label>
  <button type="button" class="btn-link peligro" data-quitar>Quitar</button></div>`;

export async function vistaDoc(root, ctx, params) {
  const tipo = params.get('t');
  const info = DOCS[tipo];
  if (!info) return ctx.navegar('#/documentos', true);
  registrarUso('doc:' + tipo);
  const pid = params.get('paciente') || '';
  const pacientes = (await listar('pacientes')).filter((x) => !x.deleted).sort((a, b) => nombreP(a).localeCompare(nombreP(b)));
  const p = pid ? await obtener('pacientes', pid) : null;
  const hoy = hoyISO();
  const campos = {
    receta: `<div id="meds">${filaMed()}</div><button type="button" class="btn btn-sm btn-borde" id="mas-med">＋ Otro medicamento</button>
      <label>Indicaciones no farmacológicas<textarea name="indicaciones" rows="2" placeholder="Dieta, hidratación, reposo…"></textarea></label>
      <label>Signos de alarma<textarea name="alarma" rows="2" placeholder="Fiebre que no cede, dificultad para respirar…"></textarea></label>
      <label>Próximo control<input name="proxima" type="date"></label>`,
    certificado: `<div class="seg" id="tc"><a class="on" data-v="atencion">Atención</a><a data-v="reposo">Con reposo</a></div><input type="hidden" name="tipo_cert" value="atencion">
      <label>Hora de atención<input name="hora" type="time"></label>
      <div class="dos" id="rep" hidden><label>Días de reposo<input name="dias" type="number" min="1" inputmode="numeric"></label><label>Desde<input name="desde" type="date" value="${hoy}"></label></div>
      <label>Observación (opcional)<input name="observacion" placeholder="Ej.: Puede reintegrarse a sus actividades con restricciones…"></label>`,
    referencia: `<label>Establecimiento al que se refiere<input name="destino" required placeholder="Ej.: Hospital General Docente de Riobamba"></label>
      <div class="dos"><label>Servicio<input name="servicio" placeholder="Ej.: Emergencia"></label><label>Especialidad<input name="especialidad" placeholder="Ej.: Ginecología"></label></div>
      <label>Motivo<select name="motivo">${Object.entries(MOTIVOS_053).map(([k, v]) => `<option value="${k}">${k}. ${v}</option>`).join('')}</select></label>
      <label>Si es "Otros", especifica<input name="motivo_otro"></label>
      <label>Prioridad<select name="prioridad"><option value="">—</option><option>Emergencia</option><option>Urgente</option><option>Prioritaria</option><option>No prioritaria</option></select></label>
      <label>Resumen del cuadro clínico<textarea name="cuadro" rows="5" required></textarea></label>
      <label>Hallazgos relevantes de exámenes y procedimientos<textarea name="hallazgos" rows="3"></textarea></label>
      <label>Signos vitales al referir<input name="signos" placeholder="PA 150/100, FC 98, FR 20, T 36,8, SatO₂ 95 %"></label>
      <label>Tratamiento administrado<textarea name="tratamiento" rows="2"></textarea></label>
      <div class="seg" id="dx"><a class="on" data-v="pres">Presuntivo</a><a data-v="def">Definitivo</a></div><input type="hidden" name="dx_tipo" value="pres">`,
    examenes: `<div class="chips-scroll">${Object.keys(PERFILES).map((k) => `<button type="button" class="chip" data-perfil="${esc(k)}">${esc(k)}</button>`).join('')}</div>
      ${Object.entries(EXAMENES).map(([g, xs]) => `<section class="ck-grupo"><h2 class="ck-tit">${esc(g)}</h2><div class="ck-items">${xs.map((x) => `<button type="button" class="ck-it" data-ex="${esc(x)}"><span class="ck-box"></span><span class="ck-lbl">${esc(x)}</span></button>`).join('')}</div></section>`).join('')}
      <label>Otros exámenes (separados por coma)<input name="otros"></label>
      <label>Observaciones<input name="observacion" placeholder="Ej.: En ayunas de 8 horas"></label>`,
  }[tipo];
  root.innerHTML = `<a href="#/documentos${pid ? '?paciente=' + pid : ''}" class="volver">← Documentos</a>
    <h1>${info.icono} ${info.nombre}</h1>
    <form id="fd" class="form" novalidate>
      <label>Paciente<select name="paciente_id"><option value="">Escribir datos a mano</option>${pacientes.map((x) => `<option value="${x.id}" ${x.id === pid ? 'selected' : ''}>${esc(nombreP(x))}</option>`).join('')}</select></label>
      <div id="manual" ${p ? 'hidden' : ''}><label>Nombre del paciente<input name="paciente_nombre"></label><div class="dos"><label>Cédula<input name="paciente_cedula" inputmode="numeric" maxlength="10"></label><label>Edad<input name="paciente_edad" placeholder="Ej.: 34 años"></label></div></div>
      <label>Fecha<input name="fecha" type="date" value="${hoy}"></label>
      <label>Diagnóstico CIE-10<span class="cie-in"><input name="cie" placeholder="Toca 🔎 para buscar"><button type="button" class="btn btn-sm btn-borde" id="buscar-cie">🔎</button></span></label>
      ${campos}
      <button class="btn btn-grande" type="submit">📄 Generar PDF</button>
    </form>`;
  const f = root.querySelector('#fd');
  f.paciente_id.onchange = (e) => ctx.navegar(`#/doc?t=${tipo}${e.target.value ? '&paciente=' + e.target.value : ''}`, true);
  root.querySelector('#buscar-cie').onclick = async () => { const x = await elegirCie(); if (x) f.cie.value = `${x.c} ${x.d}`; };
  const seg = (id, campo, alCambiar) => root.querySelectorAll(`#${id} a`).forEach((a) => a.onclick = () => {
    root.querySelectorAll(`#${id} a`).forEach((b) => b.classList.toggle('on', b === a)); f[campo].value = a.dataset.v; alCambiar?.(a.dataset.v);
  });
  if (tipo === 'certificado') seg('tc', 'tipo_cert', (v) => { root.querySelector('#rep').hidden = v !== 'reposo'; });
  if (tipo === 'referencia') seg('dx', 'dx_tipo');
  if (tipo === 'receta') {
    root.querySelector('#mas-med').onclick = () => root.querySelector('#meds').insertAdjacentHTML('beforeend', filaMed());
    root.querySelector('#meds').onclick = (e) => { if (e.target.closest('[data-quitar]') && root.querySelectorAll('.med-fila').length > 1) e.target.closest('.med-fila').remove(); };
  }
  const exSel = new Set();
  if (tipo === 'examenes') {
    const pintar = () => root.querySelectorAll('[data-ex]').forEach((b) => b.classList.toggle('on', exSel.has(b.dataset.ex)));
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ex]'), pf = e.target.closest('[data-perfil]');
      if (b) { exSel.has(b.dataset.ex) ? exSel.delete(b.dataset.ex) : exSel.add(b.dataset.ex); pintar(); }
      if (pf) { PERFILES[pf.dataset.perfil].forEach((x) => exSel.add(x)); pintar(); toast(`Perfil "${pf.dataset.perfil}" agregado`); }
    });
  }
  f.onsubmit = async (e) => {
    e.preventDefault();
    const d = formData(f);
    if (!p && !d.paciente_nombre) return toast('Escribe el nombre del paciente', 'error');
    if (tipo === 'receta') {
      d.meds = [...root.querySelectorAll('.med-fila')].map((r) => ({ nombre: r.querySelector('[name=m_nombre]').value.trim(), presentacion: r.querySelector('[name=m_presentacion]').value.trim(), cantidad: r.querySelector('[name=m_cantidad]').value, indicacion: r.querySelector('[name=m_indicacion]').value.trim() })).filter((x) => x.nombre);
      if (!d.meds.length) return toast('Agrega al menos un medicamento', 'error');
    }
    if (tipo === 'certificado' && d.tipo_cert === 'reposo' && !(Number(d.dias) > 0)) return toast('Indica los días de reposo', 'error');
    if (tipo === 'referencia' && (!d.destino || !d.cuadro)) return toast('Completa el establecimiento y el cuadro clínico', 'error');
    if (tipo === 'examenes') {
      d.examenes = [...exSel, ...(d.otros || '').split(',').map((x) => x.trim()).filter(Boolean)];
      if (!d.examenes.length) return toast('Marca al menos un examen', 'error');
    }
    try {
      const blob = await generarPDF(tipo, ctx.perfil, p, d);
      const quien = (nombreP(p) || d.paciente_nombre || 'paciente').replace(/[^\wáéíóúñÁÉÍÓÚÑ]+/g, '_');
      await compartirArchivo(`${info.nombre.replace(/[^\wáéíóú]+/gi, '_')}_${quien}_${d.fecha}.pdf`, blob);
      if (p) {
        const resumen = tipo === 'receta' ? d.meds.map((x) => x.nombre).join(', ') : tipo === 'certificado' ? (d.tipo_cert === 'reposo' ? `Reposo ${d.dias} días` : 'Certificado de atención')
          : tipo === 'referencia' ? `Referido a ${d.destino}` : `${d.examenes.length} exámenes`;
        await guardar('registros', { paciente_id: p.id, tipo: 'documento', fecha: d.fecha || hoy, datos: { documento: tipo, resumen, cie: d.cie || '' } });
      }
      toast('PDF listo');
    } catch (err) { toast('No se pudo generar el PDF: ' + (err?.message || err), 'error'); }
  };
}
