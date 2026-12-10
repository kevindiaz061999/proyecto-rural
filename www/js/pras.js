// Vista "como en el PRAS": la nota armada se reparte en las mismas pestañas y casillas del PRAS
// (Motivo de consulta · Signos vitales · Revisión de órganos · Examen físico regional · Diagnóstico ·
//  Tratamiento · Evolución), con un botón de copiar en cada casilla.
// En el examen físico, cada región que no cambiaste queda como "sin patología": en el PRAS solo
// marcas esa casilla y pegas texto únicamente en las regiones con hallazgos.
import { esc, toast } from './ui.js';

const sinTildes = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export async function copiar(t, aviso = 'Copiado: pégalo en el PRAS') {
  try { await navigator.clipboard.writeText(t); }
  catch { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); }
  toast(aviso);
}

// Las casillas de la pestaña "Signos vitales" del PRAS, en su orden
export const CAMPOS_SV = [
  ['pas', 'Presión arterial sistólica', 'mmHg'], ['pad', 'Presión arterial diastólica', 'mmHg'], ['t', 'Temperatura', '°C'],
  ['fr', 'Frecuencia respiratoria', 'resp/min'], ['fc', 'Frecuencia cardíaca', 'lat/min'], ['sat', 'Saturación de oxígeno', '%'],
  ['peso', 'Peso', 'kg'], ['talla', 'Talla/estatura', 'cm'], ['pabd', 'Perímetro abdominal', 'cm'], ['pc', 'Perímetro cefálico', 'cm'],
  ['glu', 'Glucosa capilar', 'mg/dl'], ['hb', 'Valor de hemoglobina', 'g/dl'],
];
export function leerVitales(texto) {
  const T = texto.toLocaleUpperCase('es-EC');
  const n = (re) => T.match(re)?.[1]?.replace(',', '.');
  const v = {};
  const pa = T.match(/(?:PRESIÓN ARTERIAL|TENSIÓN ARTERIAL|\bTA)\s*:?\s*(\d{2,3})\s*\/\s*(\d{2,3})/);
  if (pa) { v.pas = pa[1]; v.pad = pa[2]; }
  v.t = n(/TEMPERATURA\s*:?\s*(\d{2}(?:[.,]\d)?)/);
  v.fr = n(/FRECUENCIA RESPIRATORIA\s*:?\s*(\d{1,2})/);
  v.fc = n(/FRECUENCIA CARDÍACA(?! FETAL)\s*:?\s*(\d{2,3})/);
  v.sat = n(/SATURACIÓN(?: DE)? (?:O2|OXÍGENO)\s*:?\s*(\d{2,3})/);
  v.peso = n(/\bPESO\s*:?\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*KG/);
  const tm = T.match(/\bTALLA\s*:?\s*(\d(?:[.,]\d{1,2})?|\d{2,3}(?:[.,]\d)?)\s*(M|CM)\b/);
  if (tm) { const x = Number(tm[1].replace(',', '.')); v.talla = String(tm[2] === 'M' || x < 3 ? Math.round(x * 100) : x); }
  v.pabd = n(/PERÍMETRO ABDOMINAL\s*:?\s*(\d{2,3}(?:[.,]\d)?)/);
  v.pc = n(/PERÍMETRO CEFÁLICO\s*:?\s*(\d{2}(?:[.,]\d)?)/);
  v.glu = n(/(?:GLUCEMIA(?: CAPILAR)?|GLUCOSA CAPILAR)\s*:?\s*(\d{2,3})/);
  v.hb = n(/HEMOGLOBINA\s*:?\s*(\d{1,2}(?:[.,]\d)?)/);
  for (const k in v) if (!v[k]) delete v[k];
  return v;
}

// Examen físico: bloques "REGIÓN: texto". Los que siguen igual que la plantilla = sin patología.
export function regionesExamen(texto, textoBase = '') {
  const base = {};
  for (const b of textoBase.split(/\n\s*\n/)) { const m = b.match(/^([^:\n]{2,40}):\s*([\s\S]*)$/); if (m) base[m[1].trim()] = m[2].trim(); }
  const out = [];
  for (const b of texto.split(/\n\s*\n/)) {
    const m = b.trim().match(/^([^:\n]{2,40}):\s*([\s\S]*)$/);
    if (!m) { if (b.trim()) out.push({ region: 'GENERAL', texto: b.trim(), cambio: true }); continue; }
    const region = m[1].trim();
    if (/^SIGNOS VITALES$/i.test(region)) continue;
    out.push({ region, texto: m[2].trim(), cambio: base[region] === undefined || base[region] !== m[2].trim() });
  }
  return out;
}

// Revisión de órganos: sistemas del PRAS sugeridos "con patología" según las regiones con hallazgos
export const SISTEMAS = ['Órganos de los Sentidos', 'Respiratorio', 'Cardio Vascular', 'Digestivo', 'Genital', 'Urinario', 'Esquelético', 'Muscular', 'Nervioso', 'Endocrino', 'Hemo Linfático', 'Tegumentario (Piel y Faneras)'];
// Hallazgos anormales por sistema (se ignora lo negado: "sin soplos", "no doloroso"…)
const PATOLOGIA = [
  ['Tegumentario (Piel y Faneras)', /palid|icteri|exantem|erupci|petequi|cianosi|lesion|eritem|prurit|herida|ulcer|absceso|celulitis|deshidrat/],
  ['Órganos de los Sentidos', /conjuntiv.*(hiperem|eritem|inyect)|secreci|otorrea|timpan.*(abomb|eritem|hiperem|perfor)|rinorrea|congesti|epistaxis|disminucion de (la )?agudeza/],
  ['Respiratorio', /faring.*(eritem|hiperem|congest)|amigdal.*(hipertrof|exudad|eritem|purul)|exudad|crepit|sibil|roncus|estertor|tiraje|retraccion|disminu.*murmullo|murmullo.*disminu|abolid|matidez|tos|polipnea|taquipnea|aleteo/],
  ['Cardio Vascular', /soplo|arritm|galope|taquicard|bradicard|edema|ingurgit|varic|pulsos? (disminu|ausent|debil)/],
  ['Digestivo', /dolor|doloros|distendid|defensa|murphy \(?\+|positivo|blumberg|mcburney|rebote|hepatomegal|esplenomegal|masa|ruidos hidroaereos (aument|disminu|ausent)|caries|placa|gingiv/],
  ['Genital', /leucorrea|flujo|secreci.*vagin|sangrado|lesion.*(vulv|cervi|genit)|altura uterina (no acorde|mayor|menor)|fcf (ausent|\d{3,})|mastalg|masa.*mama|nodulo/],
  ['Urinario', /puno ?percusion (\+|positiv)|disuria|globo vesical|hematuria/],
  ['Esquelético', /deformid|limitaci|crepitaci.*articul|dolor.*(articul|columna|lumbar|rodilla|hombro)|fractur|esguince|escoliosis/],
  ['Muscular', /contractur|atrofia|fuerza (muscular )?[0-4]\/5|espasmo/],
  ['Nervioso', /focalidad|glasgow (1[0-4]|[3-9])\b|rigidez de nuca|kernig|brudzinski|confus|somnolient|desorient|paresia|plejia|hiperreflex|convulsi/],
  ['Endocrino', /bocio|tiroides (aument|palpable)|nodulo tiroid|acantosis/],
  ['Hemo Linfático', /adenopat|adenomegal|ganglio.*(palpable|aument|doloros)|linfaden/],
];
// Qué sistemas puede afectar cada región del examen
const REG_SIS = [
  [/piel/, ['Tegumentario (Piel y Faneras)']], [/ojo|oido/, ['Órganos de los Sentidos']], [/nariz/, ['Órganos de los Sentidos', 'Respiratorio']],
  [/boca|faringe/, ['Respiratorio', 'Digestivo']], [/cuello/, ['Hemo Linfático', 'Endocrino']], [/torax|pulmon|corazon/, ['Respiratorio', 'Cardio Vascular']],
  [/mama/, ['Genital']], [/abdomen/, ['Digestivo', 'Genital']], [/genit|urinar/, ['Genital', 'Urinario']],
  [/extremidad|miembro|columna/, ['Cardio Vascular', 'Esquelético', 'Muscular']], [/neuro/, ['Nervioso']],
];
export function sistemasConPatologia(regiones) {
  const s = new Set();
  for (const r of regiones.filter((x) => x.cambio)) {
    const reg = sinTildes(r.region);
    const posibles = REG_SIS.find(([re]) => re.test(reg))?.[1] || (/general|otros/.test(reg) ? SISTEMAS : []);
    const t = sinTildes(r.texto).replace(/\b(sin|no|niega|ausencia de|negativ[oa])\b[^,.;]*/g, ' ');
    for (const [sis, re] of PATOLOGIA) if (posibles.includes(sis) && re.test(t)) s.add(sis);
  }
  return SISTEMAS.filter((x) => s.has(x));
}

// Tratamiento: el plan se reparte en Prescripción médica · Órdenes médicas · Tratamiento no farmacológico
const ES_FARMACO = /\d+\s*(MG|G|ML|MCG|UI|GOTAS|%)\b|\b(TABLETAS?|CÁPSULAS?|JARABE|AMPOLLAS?|SUSPENSIÓN|ÓVULOS?|CREMA|UNGÜENTO|SOBRES?)\b|CADA \d+ HORAS|VÍA ORAL|\b(QD|BID|TID)\b|SUPLEMENTACIÓN|ÁCIDO FÓLICO|HIERRO|PARACETAMOL|AMOXICILINA|IBUPROFENO|OMEPRAZOL|ALBENDAZOL|METRONIDAZOL|NITROFURANTOÍNA|LORATADINA|SALES DE REHIDRATACIÓN|ZINC/;
const ES_ORDEN = /PEDIDO|SOLICIT|BIOMETR|HEMOGRAMA|\bEMO\b|ELEMENTAL Y MICROSCÓPICO|UROCULTIVO|ECOGRAF|\bECO\b|\bRX\b|RADIOGRAF|EXÁMENES? DE LABORATORIO|QUÍMICA SANGUÍNEA|GLUCOSA EN AYUNAS|PERFIL LIPÍDICO|BHCG|B-HCG|COPROPARASITARIO|PAPANICOLAOU|CITOLOGÍA|VDRL|VIH|TOXOPLASMA|TSH|INTERCONSULTA|REFERENCIA|SE REFIERE|ELECTROCARDIOGRAMA/;
export function repartirPlan(texto) {
  const T = texto.toLocaleUpperCase('es-EC');
  const frases = T.split(/(?<=\.)\s+|\n+|;\s*|,\s+(?=[A-ZÁÉÍÓÚÑ]{4,}(?:\s+[A-ZÁÉÍÓÚÑ]+)?\s+\d)/).map((s) => s.replace(/^(PLAN|INDICACIONES|TRATAMIENTO)\s*:\s*/, '').trim()).filter((s) => s.length > 2 && !/^IMPRESIÓN DIAGNÓSTICA/.test(s));
  const r = { farmaco: [], ordenes: [], noFarmaco: [] };
  for (const f of frases) (ES_ORDEN.test(f) ? r.ordenes : ES_FARMACO.test(f) ? r.farmaco : r.noFarmaco).push(f.replace(/\.$/, ''));
  return r;
}

const caja = (id, titulo, texto, extra = '') => `<div class="pras-caja">
  <div class="pras-caja-tit"><b>${esc(titulo)}</b>${extra}${texto ? `<button type="button" class="btn btn-sm btn-borde" data-pc="${id}">📋 Copiar</button>` : ''}</div>
  ${texto ? `<p class="pras-txt" data-pt="${id}">${esc(texto)}</p>` : '<p class="muted peq">— nada que pegar aquí —</p>'}</div>`;

/**
 * datos: { motivo, actual, examen, examenBase, evolucion, cies:[{c,d}], esPrimera }
 * Devuelve el HTML de las pestañas y una función para conectar los botones.
 */
export function vistaPras(cont, d) {
  const sv = leerVitales([d.examen, d.actual, d.evolucion].join('\n'));
  const regiones = regionesExamen(d.examen, d.examenBase);
  const conPat = regiones.filter((r) => r.cambio), sinPat = regiones.filter((r) => !r.cambio);
  const sistemas = sistemasConPatologia(regiones);
  const plan = repartirPlan((d.evolucion.match(/(?:^|\n)\s*(?:PLAN|INDICACIONES)\s*:[\s\S]*$/)?.[0] || ''));
  const imc = sv.peso && sv.talla ? (sv.peso / (sv.talla / 100) ** 2).toFixed(1) : '';
  // Evolución armada: lo que pasó en esta consulta, en el orden en que se suele escribir
  const MAYUS = (x) => x.toLocaleUpperCase('es-EC').trim().replace(/\.+$/, '');
  const svTxt = [sv.pas && `PA ${sv.pas}/${sv.pad} MMHG`, sv.fc && `FC ${sv.fc} LPM`, sv.fr && `FR ${sv.fr} RPM`, sv.t && `T ${sv.t} °C`, sv.sat && `SATO2 ${sv.sat}%`, sv.peso && `PESO ${sv.peso} KG`, sv.talla && `TALLA ${sv.talla} CM`, imc && `IMC ${imc} KG/M²`].filter(Boolean).join(', ');
  const dxTxt = d.cies.map((x) => `${MAYUS(x.d)} (${x.c})`).join(', ');
  const planTxt = [plan.farmaco.join(', '), plan.ordenes.join(', '), plan.noFarmaco.join('. ')].filter(Boolean).join('. ');
  const hayDictado = conPat.length || planTxt || d.dictado;
  const evoDictado = hayDictado ? [
    d.actual && MAYUS(d.actual),
    svTxt && `SIGNOS VITALES: ${svTxt}`,
    conPat.length && `AL EXAMEN FÍSICO: ${conPat.map((r) => `${r.region}: ${MAYUS(r.texto)}`).join('; ')}`,
    sinPat.length && conPat.length && 'RESTO DEL EXAMEN FÍSICO SIN ALTERACIONES',
    dxTxt && `IMPRESIÓN DIAGNÓSTICA: ${dxTxt}`,
    planTxt && `PLAN: ${MAYUS(planTxt)}`,
  ].filter(Boolean).join('. ') + '.' : '';
  const textos = {};
  let n = 0; const T = (t) => { const id = 'p' + n++; textos[id] = t; return id; };
  const TABS = [
    ['motivo', 'Motivo de consulta', `
      ${caja(T(d.motivo), 'Motivo de la consulta', d.motivo)}
      ${caja(T(d.actual), 'Enfermedad o problema actual', d.actual)}`],
    ['antecedentes', 'Antecedentes', `<p class="peq">En el PRAS los antecedentes se eligen de la lista (Alergias, Diabetes, Hábitos…). Lo que dijiste está en la enfermedad actual:</p>
      ${caja(T(d.actual.match(/(APP|APF|APQX|ALERGIAS|AGO|ANTECEDENTES)[^]*$/)?.[0] || ''), 'Para revisar', d.actual.match(/(APP|APF|APQX|ALERGIAS|AGO|ANTECEDENTES)[^]*$/)?.[0] || '')}`],
    ['sv', 'Signos vitales', `<div class="pras-sv">${CAMPOS_SV.filter(([k]) => sv[k] || ['pas', 'pad', 't', 'fr', 'fc', 'sat', 'peso', 'talla'].includes(k)).map(([k, nom, u]) => `
      <button type="button" class="pras-campo ${sv[k] ? '' : 'falta'}" ${sv[k] ? `data-pc="${T(sv[k])}"` : 'disabled'}><span>${esc(nom)}</span><b>${sv[k] ? esc(sv[k]) : '—'}</b><small>${esc(u)}</small></button>`).join('')}</div>
      <p class="muted peq">Toca un valor para copiarlo. El PRAS calcula solo la presión arterial media${imc ? ` y el IMC (te dará ${imc})` : ' y el IMC'}.</p>`],
    ['organos', 'Revisión de órganos', `
      ${sistemas.length ? `<p class="peq">Marca <b>CP</b> (con patología) en: ${sistemas.map((s) => `<span class="pras-tag cp">${esc(s)}</span>`).join(' ')}</p><p class="peq">Los demás, <b>SP</b>.</p>` : '<p class="peq">No dictaste hallazgos: marca <b>“Revisión sin patología”</b>.</p>'}
      <p class="muted peq">Sugerido por las regiones del examen que cambiaste. La revisión de órganos es lo que el paciente refiere: confírmalo con él.</p>`],
    ['examen', 'Examen físico regional', `
      ${conPat.length ? `<p class="peq">Agrega estas regiones en el muñeco del PRAS y pega la descripción:</p>${conPat.map((r) => caja(T(r.texto), r.region, r.texto, '<span class="pras-tag cp">con hallazgos</span>')).join('')}` : ''}
      ${sinPat.length ? `<div class="pras-caja"><div class="pras-caja-tit"><b>Sin patología</b><button type="button" class="btn btn-sm btn-borde" data-pc="${T(sinPat.map((r) => `${r.region}: ${r.texto}`).join('\n'))}">📋 Copiar</button></div>
        <p class="peq">${sinPat.map((r) => `<span class="pras-tag sp">${esc(r.region.toLowerCase())}</span>`).join(' ')}</p>
        <p class="muted peq">En cada una puedes marcar “Examen sin patología”, o pegar el texto normal si tu tutor lo pide.</p></div>` : ''}
      ${caja(T(d.examen), 'O todo junto (si lo pegas en general)', d.examen ? 'Examen completo, con signos vitales' : '')}`],
    ['dx', 'Diagnóstico', d.cies.length ? d.cies.map((x) => `<div class="pras-caja"><div class="pras-caja-tit"><b>${esc(x.c)}</b><button type="button" class="btn btn-sm btn-borde" data-pc="${T(x.c)}">📋 Código</button></div><p class="peq">${esc(x.d)}</p></div>`).join('') + '<p class="muted peq">En el PRAS escribe el código y presiona Enter para buscarlo.</p>' : '<p class="peq">Marca al menos un CIE-10 abajo.</p>'],
    ['tto', 'Tratamiento', `
      ${caja(T(plan.farmaco.join('\n')), '💊 Prescripción médica', plan.farmaco.join('\n'))}
      ${caja(T(plan.ordenes.join('\n')), '🧪 Órdenes médicas (laboratorio, imagen, solicitudes)', plan.ordenes.join('\n'))}
      ${caja(T(plan.noFarmaco.join('. ')), '🥗 Tratamiento no farmacológico', plan.noFarmaco.join('. '))}
      <p class="muted peq">En el PRAS los fármacos y exámenes se eligen de la lista: esto es tu guía de qué buscar.</p>`],
    ['evo', 'Evolución', (evoDictado ? caja(T(evoDictado), '✨ Evolución con tu dictado', evoDictado, '<span class="pras-tag sp">recomendada</span>') : '') + caja(T(d.evolucion), evoDictado ? 'Evolución de la plantilla (completa)' : 'Evolución', d.evolucion)],
  ];
  cont.innerHTML = `<div class="pras-tabs" role="tablist">${TABS.map(([k, nom], i) => `<button type="button" role="tab" class="pras-tab ${i === 0 ? 'on' : ''}" data-tab="${k}">${esc(nom)}${k === 'examen' && conPat.length ? ` <i>${conPat.length}</i>` : ''}</button>`).join('')}</div>
    ${TABS.map(([k, , html], i) => `<div class="pras-panel" data-panel="${k}" ${i === 0 ? '' : 'hidden'}>${html}</div>`).join('')}`;
  cont.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => {
    cont.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('on', x === b));
    cont.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== b.dataset.tab; });
    b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  });
  cont.querySelectorAll('[data-pc]').forEach((b) => b.onclick = () => { copiar(textos[b.dataset.pc]); b.classList.add('copiado'); });
  return { sv, regiones, sistemas, plan };
}
