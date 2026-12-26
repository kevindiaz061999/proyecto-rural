// Enfermería: tablas de consulta, cálculos (bomba de infusión, dosis por presentación, conversiones),
// procedimientos con lista de chequeo y práctica con ejercicios que cambian en cada ronda.
// Fuentes: ISO 10555-5 (colores de catéteres); CLSI GP41 (orden de llenado de tubos); BTS 2017 (oxigenoterapia);
// CDC 2007 (precauciones de aislamiento); Joint Commission International (Metas Internacionales de Seguridad del Paciente);
// OMS 2009 (higiene de manos); CDC 2009 (prevención de infección urinaria asociada a sonda); MSP Ecuador, Manual de vacunación.
import { esc, formData, toast } from './ui.js';

const sub = (params, def, op) => (op[params?.get('u')] ? params.get('u') : def);
const chips = (tab, op, act) => `<div class="chips scroll og-sub">${Object.entries(op).map(([k, v]) => `<a class="chip ${k === act ? 'on' : ''}" href="#/enfermeria?tab=${tab}&u=${k}">${v}</a>`).join('')}</div>`;
const fuente = (t) => `<p class="muted peq">Fuente: ${t}</p>`;
const n1 = (x) => (Math.round(x * 10) / 10).toLocaleString('es-EC');
const fmt = (x, d = 2) => x.toLocaleString('es-EC', { maximumFractionDigits: d });
const tabla = (cab, filas, cls = '') => `<div class="tabla-scroll"><table class="tabla og-tabla ${cls}"><thead><tr>${cab.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${filas.map((f) => `<tr>${f.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

// ───────────────────────── TABLAS ─────────────────────────
const TAB = { cateter: 'Catéteres', vias: 'Vías de inyección', tubos: 'Tubos de laboratorio', oxigeno: 'Oxigenoterapia', aislamiento: 'Aislamiento', metas: 'Seguridad del paciente' };
export function tablas(c, ctx, p, params) {
  const u = sub(params, 'cateter', TAB);
  c.innerHTML = chips('tablas', TAB, u) + '<div id="u"></div>';
  c.querySelector('#u').innerHTML = TABLAS[u]();
}

export const CATETERES = [
  ['14 G', '#f97316', 'Naranja', '≈ 270', 'Trauma, reposición rápida de volumen'],
  ['16 G', '#9ca3af', 'Gris', '≈ 200', 'Trauma, cirugía mayor, transfusión rápida'],
  ['18 G', '#16a34a', 'Verde', '≈ 100', 'Transfusión, cirugía, volumen'],
  ['20 G', '#ec4899', 'Rosado', '≈ 60', 'La mayoría de adultos: soluciones, transfusión'],
  ['22 G', '#2563eb', 'Azul', '≈ 35', 'Venas pequeñas, niños, adultos mayores'],
  ['24 G', '#facc15', 'Amarillo', '≈ 20', 'Lactantes, niños, venas frágiles'],
  ['26 G', '#7c3aed', 'Violeta', '≈ 15', 'Recién nacidos'],
];
const TABLAS = {
  cateter: () => `<div class="card">${tabla(['Calibre', 'Color', 'Flujo (mL/min)', 'Uso'], CATETERES.map(([g, hex, col, fl, uso]) => [`<b>${g}</b>`, `<span class="eg-color" style="--c:${hex}"></span>${col}`, fl, uso]))}
    <p class="peq">A menor número de G, mayor calibre y más flujo. Usa el calibre más pequeño que sirva para lo que necesitas. El flujo es aproximado y cambia según la marca y el largo.</p></div>
    ${fuente('Norma ISO 10555-5 (código de colores de catéteres intravenosos periféricos); fichas técnicas de fabricantes.')}`,
  vias: () => `<div class="card">${tabla(['Vía', 'Ángulo', 'Aguja', 'Volumen habitual', 'Ejemplos'], [
      ['<b>Intradérmica</b>', '10-15°', '26-27 G, 3/8"-1/2", bisel hacia arriba', 'Hasta 0,1 mL', 'BCG, PPD, pruebas de alergia'],
      ['<b>Subcutánea</b>', '45° (90° con aguja corta o pliegue grueso)', '25-27 G, 3/8"-5/8"', 'Hasta 1 mL', 'Insulina, heparina, SRP, fiebre amarilla'],
      ['<b>Intramuscular</b>', '90°', '21-23 G, 1"-1 1/2" en adultos; 23-25 G, 5/8"-1" en niños', 'Deltoides 0,5-1 mL · Ventroglútea 1-3 mL · Vasto lateral: lactantes hasta 1 mL', 'Pentavalente, neumococo, penicilina benzatínica'],
      ['<b>Intravenosa</b>', '15-30° para canalizar', 'Según catéter', 'Según indicación', 'Soluciones, antibióticos'],
    ])}
    <p class="peq"><b>Sitios IM:</b> menores de 1 año, vasto lateral del muslo; desde que camina bien y en adultos, deltoides o ventroglútea. Evita el glúteo (dorsoglúteo) por riesgo de lesión del nervio ciático.</p>
    <p class="peq">Para cada vacuna, revisa la vía, la aguja y el sitio en <a href="#/inmuno">Fichas técnicas de vacunas</a>.</p></div>
    ${fuente('MSP Ecuador, Manual de vacunación; guías de técnica de inyección en enfermería.')}`,
  tubos: () => `<div class="card">${tabla(['Orden', 'Tapa', 'Aditivo', 'Inversiones', 'Para qué'], [
      ['1', '<span class="eg-color" style="--c:#475569"></span>Frascos de hemocultivo', 'Medio de cultivo', '8-10', 'Hemocultivos (siempre primero)'],
      ['2', '<span class="eg-color" style="--c:#7dd3fc"></span>Celeste', 'Citrato de sodio', '3-4', 'Coagulación: TP, TTP. Llénalo hasta la marca'],
      ['3', '<span class="eg-color" style="--c:#dc2626"></span>Rojo o amarillo', 'Activador de coágulo (con o sin gel)', '5', 'Química, serología (suero)'],
      ['4', '<span class="eg-color" style="--c:#16a34a"></span>Verde', 'Heparina', '8-10', 'Química en plasma'],
      ['5', '<span class="eg-color" style="--c:#a855f7"></span>Lila', 'EDTA', '8-10', 'Biometría hemática, HbA1c, grupo y factor'],
      ['6', '<span class="eg-color" style="--c:#6b7280"></span>Gris', 'Fluoruro / oxalato', '8-10', 'Glucosa, lactato'],
    ])}
    <p class="peq">Invierte el tubo suavemente (no lo agites). Si usas mariposa y el primer tubo es celeste, descarta antes un tubo sin aditivo para purgar el aire de la línea.</p></div>
    ${fuente('CLSI GP41, Collection of Diagnostic Venous Blood Specimens (orden de extracción).')}`,
  oxigeno: () => `<div class="card">${tabla(['Dispositivo', 'Flujo', 'FiO₂ aproximada', 'Cuándo'], [
      ['<b>Cánula nasal</b>', '1-6 L/min', '24-44 % (≈ +4 % por cada litro)', 'Hipoxemia leve, paciente estable'],
      ['<b>Mascarilla simple</b>', '5-10 L/min (nunca menos de 5)', '40-60 %', 'Hipoxemia moderada'],
      ['<b>Mascarilla Venturi</b>', 'El que indica cada válvula de color', '24-60 % (fija)', 'Cuando necesitas una FiO₂ exacta (EPOC)'],
      ['<b>Mascarilla con reservorio</b>', '10-15 L/min, con la bolsa siempre inflada', '60-90 %', 'Hipoxemia grave, mientras se refiere'],
    ])}
    <p class="peq"><b>Meta de saturación:</b> 94-98 % en la mayoría de pacientes; 88-92 % si hay riesgo de retener CO₂ (EPOC, obesidad grave, enfermedad neuromuscular). En zonas de altura, la saturación normal de base es más baja: compara con lo esperado para la altitud.</p>
    <p class="peq">Con más de 4 L/min por cánula, humidifica. Revisa la piel de orejas y nariz.</p></div>
    ${fuente('British Thoracic Society (BTS), guía de uso de oxígeno en adultos, 2017.')}`,
  aislamiento: () => `<div class="eg-ais">
    <div class="card eg-std"><b>Precauciones estándar — con TODOS los pacientes</b><p class="peq">Higiene de manos en los 5 momentos; guantes, bata, mascarilla y protección ocular según el riesgo de salpicadura; higiene respiratoria; manejo seguro de cortopunzantes; limpieza del equipo y del ambiente.</p></div>
    <div class="card eg-cont"><b>Contacto</b><p class="peq"><b>Qué usar:</b> bata y guantes al entrar; equipo exclusivo (termómetro, tensiómetro); habitación individual o con pacientes con la misma infección.</p><p class="peq"><b>Ejemplos:</b> diarrea infecciosa en paciente con pañal o incontinente, <i>C. difficile</i>, bacterias multirresistentes, escabiosis, pediculosis, heridas con mucha secreción.</p></div>
    <div class="card eg-gotas"><b>Gotas</b><p class="peq"><b>Qué usar:</b> mascarilla quirúrgica al entrar; habitación individual o separación de más de 1 metro; el paciente usa mascarilla quirúrgica al trasladarse.</p><p class="peq"><b>Ejemplos:</b> influenza, tos ferina, meningitis por meningococo (hasta 24 horas de antibiótico), parotiditis, rubéola, difteria faríngea.</p></div>
    <div class="card eg-aer"><b>Aerosoles (vía aérea)</b><p class="peq"><b>Qué usar:</b> respirador N95 bien ajustado; habitación individual con la puerta cerrada y buena ventilación; el paciente usa mascarilla quirúrgica al trasladarse.</p><p class="peq"><b>Ejemplos:</b> tuberculosis pulmonar o laríngea, sarampión, varicela y herpes zóster diseminado (más contacto).</p></div></div>
    ${fuente('CDC, Guideline for Isolation Precautions: Preventing Transmission of Infectious Agents in Healthcare Settings, 2007.')}`,
  metas: () => `<div class="card"><ol class="eg-metas">
    <li><b>Identificar correctamente al paciente.</b> Con al menos dos datos (nombre completo y fecha de nacimiento o cédula), nunca por el número de cama.</li>
    <li><b>Mejorar la comunicación efectiva.</b> Órdenes verbales o por teléfono: escribir, leer en voz alta y confirmar.</li>
    <li><b>Mejorar la seguridad de los medicamentos de alto riesgo.</b> Electrolitos concentrados (cloruro de potasio), insulina, heparina, opioides: guardarlos separados y verificar con otra persona.</li>
    <li><b>Garantizar el lugar, el procedimiento y el paciente correctos.</b> Marcar el sitio y hacer la pausa de verificación antes del procedimiento.</li>
    <li><b>Reducir el riesgo de infecciones asociadas a la atención.</b> Higiene de manos en los 5 momentos.</li>
    <li><b>Reducir el riesgo de daño por caídas.</b> Valorar el riesgo (Downton, Morse), barandales, timbre a mano, piso seco.</li></ol>
    <p class="peq">Valora el riesgo de caídas en <a href="#/escalas?q=enfermer">Escalas de enfermería</a>.</p></div>
    ${fuente('Joint Commission International, Metas Internacionales de Seguridad del Paciente.')}`,
};

// ───────────────────────── CÁLCULOS ─────────────────────────
const CAL = { bomba: 'Bomba de infusión', dosis: 'Dosis por presentación', conv: 'Conversiones' };
export function calculos(c, ctx, p, params) {
  const u = sub(params, 'bomba', CAL);
  c.innerHTML = chips('calc', CAL, u) + '<div id="u"></div>' +
    `<p class="peq">También: <a href="#/calc?c=goteo">Goteo IV</a> · <a href="#/escala?id=diluciones">Diluciones</a> · <a href="#/escala?id=balance">Balance hídrico</a> · <a href="#/escala?id=dosis">Dosis pediátricas</a></p>`;
  ({ bomba, dosis, conv })[u](c.querySelector('#u'));
}

// mL/h = dosis (mcg/kg/min) × peso × 60 / concentración (mcg/mL)
export function bombaMlh({ dosis, peso, mg, ml, unidad = 'mcgkgmin' }) {
  const conc = (mg * 1000) / ml;   // mcg/mL
  const mcgMin = unidad === 'mcgkgmin' ? dosis * peso : unidad === 'mcgmin' ? dosis : unidad === 'mgh' ? (dosis * 1000) / 60 : dosis * peso * 1000 / 60;   // mgkgh
  return { conc, mlh: (mcgMin * 60) / conc };
}
export function bombaDosis({ mlh, peso, mg, ml }) { const conc = (mg * 1000) / ml; return (mlh * conc) / 60 / peso; }

function bomba(c) {
  c.innerHTML = `<form id="f" class="form card">
    <div class="dos"><label>Medicamento en la mezcla (mg)<input name="mg" type="number" step="any" inputmode="decimal" placeholder="Ej. 4"></label><label>Volumen total (mL)<input name="ml" type="number" step="any" inputmode="decimal" placeholder="Ej. 250"></label></div>
    <div class="dos"><label>Dosis indicada<input name="dosis" type="number" step="any" inputmode="decimal" placeholder="Ej. 0,1"></label>
    <label>Unidad<select name="unidad"><option value="mcgkgmin">mcg/kg/min</option><option value="mcgmin">mcg/min</option><option value="mgkgh">mg/kg/h</option><option value="mgh">mg/h</option></select></label></div>
    <label>Peso (kg)<input name="peso" type="number" step="any" inputmode="decimal"></label>
    <div id="r"></div>
    <hr><label>Al revés: ¿qué dosis lleva a esta velocidad? (mL/h)<input name="mlh" type="number" step="any" inputmode="decimal"></label><div id="r2"></div>
  </form>
  <div class="card peq"><b>Antes de programar la bomba</b><ul><li>Verifica el cálculo con otra persona: son medicamentos de alto riesgo.</li><li>Rotula la mezcla con medicamento, dosis, concentración, hora y tu nombre.</li><li>Usa una vía exclusiva y no pases bolos por esa línea.</li></ul></div>`;
  const f = c.querySelector('#f'), r = c.querySelector('#r'), r2 = c.querySelector('#r2');
  f.oninput = f.onchange = () => {
    const d = formData(f), mg = +d.mg, ml = +d.ml, peso = +d.peso, dosis = +d.dosis;
    const pideP = d.unidad.includes('kg');
    r.innerHTML = mg > 0 && ml > 0 && dosis > 0 && (!pideP || peso > 0)
      ? (() => { const x = bombaMlh({ dosis, peso, mg, ml, unidad: d.unidad }); return `<div class="res-grande"><div><b>${n1(x.mlh)} mL/h</b></div><small>Concentración: ${n1(x.conc)} mcg/mL (${fmt(mg / ml, 3)} mg/mL)</small></div>`; })() : '';
    r2.innerHTML = +d.mlh > 0 && mg > 0 && ml > 0 && peso > 0 ? `<p class="peq"><b>${fmt(bombaDosis({ mlh: +d.mlh, peso, mg, ml }), 3)} mcg/kg/min</b> a ${n1(+d.mlh)} mL/h</p>` : '';
  };
}

export const dosisMl = (indicada, mgPres, mlPres) => (indicada * mlPres) / mgPres;
function dosis(c) {
  c.innerHTML = `<form id="f" class="form card">
    <label>Dosis indicada (mg)<input name="ind" type="number" step="any" inputmode="decimal" placeholder="Ej. 750"></label>
    <div class="dos"><label>La presentación trae (mg)<input name="mg" type="number" step="any" inputmode="decimal" placeholder="Ej. 1000"></label><label>en (mL)<input name="ml" type="number" step="any" inputmode="decimal" placeholder="Ej. 10"></label></div>
    <div id="r"></div></form>
    <div class="card peq"><b>Regla de tres</b><p>mL a administrar = dosis indicada × mL de la presentación ÷ mg de la presentación.</p><p>Para tabletas: tabletas = dosis indicada ÷ mg por tableta. Parte solo las tabletas ranuradas.</p></div>`;
  const f = c.querySelector('#f'), r = c.querySelector('#r');
  f.oninput = () => {
    const d = formData(f);
    if (!(+d.ind > 0 && +d.mg > 0 && +d.ml > 0)) { r.innerHTML = ''; return; }
    const x = dosisMl(+d.ind, +d.mg, +d.ml);
    r.innerHTML = `<div class="res-grande"><div><b>${n1(x)} mL</b></div><small>${n1(+d.ind)} mg × ${n1(+d.ml)} mL ÷ ${n1(+d.mg)} mg${+d.ind > +d.mg ? ' · <b>Ojo:</b> necesitas más de una ampolla o frasco' : ''}</small></div>`;
  };
}

function conv(c) {
  c.innerHTML = `<form id="f" class="form card">
    <label>Masa<input name="masa" type="number" step="any" inputmode="decimal" placeholder="Cantidad"></label>
    <label>Unidad<select name="um"><option value="g">g</option><option value="mg" selected>mg</option><option value="mcg">mcg</option></select></label><div id="rm"></div>
    <hr><div class="dos"><label>Insulina (UI)<input name="ui" type="number" step="any" inputmode="decimal"></label><label>Concentración<select name="u"><option value="100">U-100 (100 UI/mL)</option></select></label></div><div id="ru"></div>
    <hr><label>Solución al … %<input name="pct" type="number" step="any" inputmode="decimal" placeholder="Ej. 10 (dextrosa 10 %)"></label><label>Volumen (mL)<input name="vol" type="number" step="any" inputmode="decimal" placeholder="Ej. 500"></label><div id="rp"></div>
  </form>
  <div class="card peq"><ul><li>1 g = 1 000 mg · 1 mg = 1 000 mcg.</li><li>Una solución al X % tiene X gramos en 100 mL (dextrosa al 10 % = 10 g en 100 mL).</li><li>1:1 000 = 1 mg/mL (adrenalina en ampolla) · 1:10 000 = 0,1 mg/mL.</li><li>Insulina U-100: 1 mL = 100 UI; en jeringa de insulina de 1 mL, cada rayita suele ser 1 o 2 UI.</li></ul></div>`;
  const f = c.querySelector('#f');
  f.oninput = f.onchange = () => {
    const d = formData(f), m = +d.masa;
    const mg = d.um === 'g' ? m * 1000 : d.um === 'mcg' ? m / 1000 : m;
    c.querySelector('#rm').innerHTML = m > 0 ? `<p class="peq"><b>${fmt(mg / 1000, 6)} g · ${fmt(mg, 6)} mg · ${fmt(mg * 1000, 3)} mcg</b></p>` : '';
    c.querySelector('#ru').innerHTML = +d.ui > 0 ? `<p class="peq"><b>${(+d.ui / 100).toLocaleString('es-EC')} mL</b> de insulina U-100</p>` : '';
    c.querySelector('#rp').innerHTML = +d.pct > 0 && +d.vol > 0 ? `<p class="peq"><b>${n1((+d.pct * +d.vol) / 100)} g</b> en ${n1(+d.vol)} mL (${n1(+d.pct * 10)} mg/mL)</p>` : '';
  };
}

// ───────────────────────── PROCEDIMIENTOS ─────────────────────────
export const PROCEDIMIENTOS = {
  manos: { t: 'Higiene de manos', intro: 'Los 5 momentos: antes de tocar al paciente; antes de una tarea limpia o aséptica; después del riesgo de exposición a fluidos; después de tocar al paciente; después de tocar su entorno.',
    pasos: ['Retira anillos, reloj y pulseras; uñas cortas y sin esmalte.', 'Con alcohol gel: frota 20-30 segundos hasta que se seque. Con agua y jabón: 40-60 segundos (cuando las manos están visiblemente sucias o después de atender diarrea).', 'Palma con palma.', 'Palma derecha sobre el dorso izquierdo con los dedos entrelazados, y al revés.', 'Palma con palma con los dedos entrelazados.', 'Dorso de los dedos contra la palma opuesta, con los dedos unidos.', 'Pulgar izquierdo atrapado en la palma derecha con movimiento de rotación, y al revés.', 'Yemas de los dedos contra la palma opuesta, con movimiento de rotación.', 'Si usaste agua: enjuaga, seca con toalla de un solo uso y cierra el grifo con la misma toalla.'],
    fuente: 'OMS, Directrices sobre higiene de las manos en la atención de la salud, 2009.' },
  correctos: { t: 'Los 10 correctos de la medicación', intro: 'Verifícalos cada vez, antes de preparar y antes de administrar.',
    pasos: ['Paciente correcto (dos identificadores).', 'Medicamento correcto (compara la orden con la etiqueta tres veces).', 'Dosis correcta (verifica el cálculo; doble chequeo en alto riesgo).', 'Vía correcta.', 'Hora correcta.', 'Registro correcto: anota inmediatamente después de administrar, nunca antes.', 'Verificar alergias e interacciones.', 'Verificar la fecha de caducidad y el aspecto.', 'Educar al paciente: qué recibe, para qué y qué efectos esperar.', 'Respetar el derecho del paciente a rechazar el medicamento (y registrarlo).'],
    fuente: 'Docencia de enfermería: derechos o "correctos" de la administración de medicamentos.' },
  foley: { t: 'Sonda vesical permanente (Foley)', intro: 'Solo con indicación clara (retención, control estricto de diuresis en paciente grave). Retírala apenas deje de ser necesaria.',
    pasos: ['Verifica la indicación, identifica al paciente, explica el procedimiento y cuida su privacidad.', 'Prepara el material: sonda (adultos 14-16 Fr), bolsa colectora cerrada, jeringa con agua estéril, lubricante, campo y guantes estériles, gasas, antiséptico.', 'Higiene de manos y aseo genital con agua y jabón.', 'Posición: mujer en decúbito dorsal con rodillas flexionadas; hombre en decúbito dorsal con piernas extendidas.', 'Guantes estériles y campo estéril. Conecta la sonda a la bolsa colectora.', 'Limpia el meato con antiséptico, de adelante hacia atrás (mujer) o en círculos desde el meato (hombre).', 'Lubrica la sonda e introdúcela con técnica estéril hasta que salga orina; en el hombre avanza 2-3 cm más.', 'Infla el balón con el volumen de agua estéril que indica la sonda (no con aire ni suero). Si hay dolor al inflar, desinfla y avanza más.', 'Tracciona suavemente hasta sentir resistencia. En el hombre regresa el prepucio a su lugar.', 'Fija la sonda al muslo; deja la bolsa por debajo de la vejiga y sin tocar el piso.', 'Registra fecha, calibre, volumen del balón, cantidad y características de la orina.'],
    fuente: 'CDC, Guideline for Prevention of Catheter-Associated Urinary Tract Infections, 2009.' },
  glucemia: { t: 'Glucemia capilar', intro: 'Revisa que el glucómetro y las tiras sean compatibles y no estén caducadas.',
    pasos: ['Higiene de manos; que el paciente se lave las manos con agua tibia y las seque (el alcohol o restos de comida alteran el resultado).', 'Elige el costado de la yema del dedo (anular o medio); rota los sitios.', 'Punciona con lanceta de un solo uso.', 'Descarta la primera gota si la indicación local lo pide; no aprietes con fuerza el dedo.', 'Aplica la gota en la tira y espera el resultado.', 'Presiona con algodón seco; desecha la lanceta en el guardián.', 'Registra valor, hora y relación con la comida. Avisa si es menor de 70 o mayor de 250 mg/dL o según la indicación.'],
    fuente: 'Recomendaciones de fabricantes y guías de autocontrol glucémico.' },
};
export function procedimientos(c, ctx, p, params) {
  const op = Object.fromEntries(Object.entries(PROCEDIMIENTOS).map(([k, v]) => [k, v.t]));
  const u = sub(params, 'manos', op), P = PROCEDIMIENTOS[u];
  c.innerHTML = chips('proc', op, u) + `<div class="card"><p class="peq">${esc(P.intro)}</p>
    <div class="eg-avance"><span id="cnt">0 de ${P.pasos.length}</span><button type="button" class="btn-link" id="rei">Reiniciar</button></div>
    <ul class="eg-pasos">${P.pasos.map((s, i) => `<li><label><input type="checkbox" data-i="${i}"><span>${esc(s)}</span></label></li>`).join('')}</ul></div>${fuente(P.fuente)}`;
  const cnt = c.querySelector('#cnt');
  const act = () => { const n = c.querySelectorAll('.eg-pasos input:checked').length; cnt.textContent = `${n} de ${P.pasos.length}`; if (n === P.pasos.length) toast('Procedimiento completo ✅'); };
  c.querySelectorAll('.eg-pasos input').forEach((x) => x.onchange = act);
  c.querySelector('#rei').onclick = () => { c.querySelectorAll('.eg-pasos input').forEach((x) => (x.checked = false)); act(); };
}

// ───────────────────────── PRÁCTICA ─────────────────────────
const azar = (a) => a[Math.floor(Math.random() * a.length)];
// Genera un ejercicio numérico con 4 opciones (una correcta)
export function ejercicio(tipo = azar(['goteo', 'micro', 'dosis', 'insulina', 'bomba', 'pct'])) {
  let q, ok, u, expl;
  if (tipo === 'goteo') { const v = azar([500, 1000, 1500]), h = azar([4, 6, 8, 12]); ok = Math.round((v * 20) / (h * 60)); u = 'gotas/min'; q = `Debes pasar ${v} mL en ${h} horas con macrogotero (20 gotas/mL). ¿Cuántas gotas por minuto?`; expl = `${v} × 20 ÷ (${h} × 60) = ${ok}`; }
  if (tipo === 'micro') { const v = azar([100, 250, 500]), h = azar([4, 5, 10, 12, 24]); ok = Math.round(v / h); u = 'microgotas/min'; q = `${v} mL en ${h} horas con microgotero (60 microgotas/mL). ¿Cuántas microgotas por minuto?`; expl = `Con microgotero, microgotas/min = mL/h: ${v} ÷ ${h} = ${ok}`; }
  if (tipo === 'dosis') { const [mg, ml] = azar([[1000, 10], [500, 5], [80, 2], [600, 4], [250, 5]]), f = azar([0.25, 0.5, 0.75, 1.5]); const ind = mg * f; ok = Math.round(((ind * ml) / mg) * 10) / 10; u = 'mL'; q = `Indicación: ${fmt(ind)} mg. La ampolla trae ${mg} mg en ${ml} mL. ¿Cuántos mL administras?`; expl = `${fmt(ind)} × ${ml} ÷ ${mg} = ${fmt(ok)}`; }
  if (tipo === 'insulina') { const ui = azar([6, 8, 10, 12, 15, 20, 25, 30]); ok = ui / 100; u = 'mL'; q = `Debes administrar ${ui} UI de insulina U-100. ¿Cuántos mL son?`; expl = `U-100 = 100 UI/mL → ${ui} ÷ 100 = ${fmt(ok)}`; }
  if (tipo === 'bomba') { const peso = azar([50, 60, 70, 80]), dos = azar([0.05, 0.1, 0.2]), [mg, ml] = azar([[4, 250], [8, 250], [4, 100]]); const conc = (mg * 1000) / ml; ok = Math.round(((dos * peso * 60) / conc) * 10) / 10; u = 'mL/h'; q = `Noradrenalina ${mg} mg en ${ml} mL. Paciente de ${peso} kg, dosis ${String(dos).replace('.', ',')} mcg/kg/min. ¿A cuántos mL/h programas la bomba?`; expl = `Concentración ${n1(conc)} mcg/mL → ${String(dos).replace('.', ',')} × ${peso} × 60 ÷ ${n1(conc)} = ${n1(ok)}`; }
  if (tipo === 'pct') { const pct = azar([5, 10, 50]), vol = azar([50, 100, 250, 500]); ok = (pct * vol) / 100; u = 'g'; q = `¿Cuántos gramos de dextrosa hay en ${vol} mL de dextrosa al ${pct} %?`; expl = `${pct} g en 100 mL → ${pct} × ${vol} ÷ 100 = ${n1(ok)}`; }
  const dec = Number.isInteger(ok) ? 0 : ok < 1 ? 2 : 1, red = (x) => Math.round(x * 10 ** dec) / 10 ** dec;
  const set = new Set([ok]);
  const factores = [0.5, 2, 1.5, 0.75, 1.25, 3, 0.1, 10, 0.8, 1.2];
  for (let k = 0; set.size < 4 && k < 200; k++) { const x = red(ok * azar(factores)); if (x > 0 && x !== ok) set.add(x); }
  for (let k = 1; set.size < 4; k++) set.add(red(ok + k * 10 ** -dec));
  const opciones = [...set].sort(() => Math.random() - 0.5);
  return { tipo, q, ok, u, expl, opciones };
}
export function practica(c) {
  const TOTAL = 10;
  let i = 0, aciertos = 0, actual = null;
  const nueva = () => {
    if (i >= TOTAL) {
      c.innerHTML = `<div class="card eg-fin"><b>${aciertos} de ${TOTAL}</b><p>${aciertos >= 9 ? '¡Excelente! Dominas los cálculos.' : aciertos >= 7 ? 'Muy bien. Repasa los que fallaste.' : 'Sigue practicando: revisa las fórmulas en Cálculos.'}</p><button class="btn btn-cta" id="otra">Otra ronda</button></div>`;
      c.querySelector('#otra').onclick = () => { i = 0; aciertos = 0; nueva(); };
      return;
    }
    actual = ejercicio();
    c.innerHTML = `<div class="card"><div class="eg-avance"><span>Pregunta ${i + 1} de ${TOTAL}</span><span>Aciertos: ${aciertos}</span></div>
      <p class="eg-q">${esc(actual.q)}</p>
      <div class="eg-ops">${actual.opciones.map((o) => `<button type="button" class="eg-op" data-v="${o}">${fmt(o)} ${esc(actual.u)}</button>`).join('')}</div><div id="fb"></div></div>
      <p class="peq muted">Ejercicios de goteo, dosis por presentación, insulina, bomba de infusión y soluciones. Cambian en cada ronda.</p>`;
    c.querySelectorAll('.eg-op').forEach((b) => b.onclick = () => {
      const bien = +b.dataset.v === actual.ok;
      if (bien) aciertos++;
      c.querySelectorAll('.eg-op').forEach((x) => { x.disabled = true; if (+x.dataset.v === actual.ok) x.classList.add('ok'); });
      if (!bien) b.classList.add('mal');
      c.querySelector('#fb').innerHTML = `<p class="peq ${bien ? 'eg-bien' : 'eg-malt'}"><b>${bien ? 'Correcto.' : 'Incorrecto.'}</b> ${esc(actual.expl)} ${esc(actual.u)}.</p><button class="btn btn-cta" id="sig">${i + 1 < TOTAL ? 'Siguiente' : 'Ver resultado'}</button>`;
      c.querySelector('#sig').onclick = () => { i++; nueva(); };
    });
  };
  nueva();
}
