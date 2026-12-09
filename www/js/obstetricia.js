// Score MAMÁ y Claves Obstétricas — Protocolo MSP Ecuador 2025 (Acuerdo Ministerial 00042-2025).
// Valores tomados del documento oficial; la app es apoyo y no reemplaza al protocolo ni al juicio clínico.
import { esc } from './ui.js';
import { registrarUso } from './sync.js';

const FUENTE = 'Protocolo Score MAMÁ y Claves Obstétricas 2025 · MSP Ecuador';

// Cada parámetro: devuelve 0–3 a partir del valor, o null si está vacío
const num = (v) => (v === '' || v == null ? null : Number(String(v).replace(',', '.')));
export const SCORE = {
  temp: (t) => t == null ? null : t < 35 ? 3 : t < 36 ? 1 : t < 37.5 ? 0 : t < 38.3 ? 1 : t < 39 ? 2 : 3,
  tas: (v) => v == null ? null : v <= 70 ? 3 : v <= 79 ? 2 : v <= 89 ? 1 : v <= 139 ? 0 : v <= 149 ? 1 : v <= 159 ? 2 : 3,
  tad: (v) => v == null ? null : v <= 49 ? 1 : v <= 89 ? 0 : v <= 99 ? 1 : v <= 109 ? 2 : 3,
  fc: (v) => v == null ? null : v <= 40 ? 3 : v <= 49 ? 2 : v <= 99 ? 0 : v <= 109 ? 1 : v <= 129 ? 2 : 3,
  fr: (v) => v == null ? null : v <= 10 ? 3 : v <= 20 ? 0 : v <= 24 ? 1 : v <= 29 ? 2 : 3,
  sat: (v) => v == null ? null : v <= 88 ? 3 : v <= 90 ? 2 : v <= 93 ? 1 : 0,
};
const O2 = { aire: ['Aire ambiente', 0], canula: ['Catéter nasal', 2], mascara: ['Máscara o superior', 3] };
const CONC = { alerta: ['Alerta', 0], voz: ['Responde a la voz', 1], dolor: ['Responde al dolor', 2], no: ['No responde', 3] };
const ORINA = { nc: ['No cuantificable (sin sonda / ambulatoria) o > 30 mL/h', 0], d30: ['11–30 mL/h', 2], d10: ['≤ 10 mL/h', 3] };

export function calcularScore(d) {
  const p = {
    temp: SCORE.temp(num(d.temp)), tas: SCORE.tas(num(d.tas)), tad: SCORE.tad(num(d.tad)),
    fc: SCORE.fc(num(d.fc)), fr: SCORE.fr(num(d.fr)), sat: SCORE.sat(num(d.sat)),
    o2: O2[d.o2]?.[1] ?? 0, conc: CONC[d.conc]?.[1] ?? 0, orina: ORINA[d.orina]?.[1] ?? 0,
  };
  const vals = Object.values(p).filter((x) => x != null);
  const total = vals.reduce((a, b) => a + b, 0);
  const algun3 = vals.some((x) => x === 3);
  const nivel = total >= 5 || algun3 ? 'rojo' : total >= 2 ? 'amarillo' : total === 1 ? 'uno' : 'cero';
  const ic = num(d.fc) && num(d.tas) ? num(d.fc) / num(d.tas) : null;
  return { p, total, algun3, nivel, ic, completos: ['temp', 'tas', 'tad', 'fc', 'fr', 'sat'].every((k) => p[k] != null) };
}

// Pasos para puesto de salud, centro de salud tipo A y B y atención prehospitalaria (primer nivel)
const PASOS = {
  cero: { t: 'Score 0', c: 'verde', pasos: ['Evaluar y analizar factores de riesgo, bienestar materno-fetal y signos de alarma.'] },
  uno: { t: 'Score 1 · Evalúe y analice factores de riesgo', c: 'amarillo', pasos: [
    'Aplique Score MAMÁ cada 4 horas y registre.', 'Evalúe signos vitales y signos de alarma materna.', 'Evalúe factores de riesgo.',
    'Pruebas de bienestar fetal básicas (estetoscopio, doppler fetal o campana de Pinard).',
    'Considere exámenes complementarios y/o interconsulta con especialista.',
    'Si la puntuación se revierte, envíe a casa y haga seguimiento (agende cita).',
    'Si la reevaluación cae fuera del horario de atención, refiera a una unidad de mayor capacidad resolutiva.'] },
  amarillo: { t: 'Score 2–4 · Trate y refiera según el caso', c: 'naranja', pasos: [
    'Aplique Score MAMÁ cada 60 minutos y registre.', 'Evalúe signos vitales y signos de alarma materna.', 'Realice un diagnóstico primario basado en el cuadro clínico.',
    'Pruebas de bienestar fetal básicas (estetoscopio, doppler fetal o campana de Pinard).',
    'Aliste, active y aplique CLAVE AZUL, ROJA o AMARILLA según el caso.',
    'Elabore la referencia (formulario 053) al nivel de mayor capacidad resolutiva.',
    'Refiera a la paciente acompañada de un profesional de salud.',
    'Active la cadena de llamadas: administrador técnico → responsable de la Oficina Técnica o de la Dirección Provincial de Salud.', 'Realice el seguimiento del caso.'] },
  rojo: { t: 'Score ≥ 5 o cualquier parámetro en 3 · Trate y refiera', c: 'rojo', pasos: [
    'Aplique Score MAMÁ cada 30 minutos y registre.', 'Evalúe signos vitales y signos de alarma materna.',
    'Pruebas de bienestar fetal básicas (estetoscopio, doppler fetal o campana de Pinard).',
    'Aliste, active y aplique CLAVE AZUL, ROJA o AMARILLA según el caso.',
    'Elabore la referencia (formulario 053) al nivel de mayor capacidad resolutiva según la emergencia obstétrica.',
    'Refiera a la paciente acompañada de un profesional de salud.',
    'Active la cadena de llamadas: administrador técnico → responsable de la Oficina Técnica o de la Dirección Provincial de Salud.', 'Realice el seguimiento del caso.'] },
};

const opciones = (obj, sel) => Object.entries(obj).map(([k, [n, pts]]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(n)} (${pts})</option>`).join('');

export function vistaScoreMama(root) {
  registrarUso('score-mama');
  root.innerHTML = `<a href="#/claves" class="volver">← Claves obstétricas</a>
  <h1>🚨 Score MAMÁ 2025</h1>
  <p class="muted peq">Gestantes y puérperas. Cada atención, y luego según la puntuación. En la labor de parto los signos vitales pueden alterarse.</p>
  <form id="fs" class="form" onsubmit="return false">
    <div class="dos"><label>TA sistólica (mmHg)<input name="tas" type="number" inputmode="numeric"></label><label>TA diastólica (mmHg)<input name="tad" type="number" inputmode="numeric"></label></div>
    <div class="dos"><label>Frecuencia cardiaca (lpm)<input name="fc" type="number" inputmode="numeric"></label><label>Frecuencia respiratoria (rpm)<input name="fr" type="number" inputmode="numeric"></label></div>
    <div class="dos"><label>Temperatura axilar (°C)<input name="temp" type="number" step="0.1" inputmode="decimal"></label><label>Saturación O₂ (%)<input name="sat" type="number" inputmode="numeric"></label></div>
    <label>Oxigenoterapia<select name="o2">${opciones(O2, 'aire')}</select></label>
    <label>Nivel de consciencia<select name="conc">${opciones(CONC, 'alerta')}</select></label>
    <label>Gasto urinario<select name="orina">${opciones(ORINA, 'nc')}</select></label>
  </form>
  <div id="res"></div>
  <details class="card"><summary>Tabla oficial de puntuación</summary>
    <div class="tabla-scroll"><table class="tabla sm-tabla"><tr><th></th><th>3</th><th>2</th><th>1</th><th>0</th><th>1</th><th>2</th><th>3</th></tr>
    <tr><td>Temperatura</td><td>&lt;35</td><td></td><td>35–35,9</td><td>36–37,4</td><td>37,5–38,2</td><td>38,3–38,9</td><td>≥39</td></tr>
    <tr><td>TA sistólica</td><td>≤70</td><td>71–79</td><td>80–89</td><td>90–139</td><td>140–149</td><td>150–159</td><td>≥160</td></tr>
    <tr><td>TA diastólica</td><td></td><td></td><td>≤49</td><td>50–89</td><td>90–99</td><td>100–109</td><td>≥110</td></tr>
    <tr><td>FC</td><td>≤40</td><td>41–49</td><td></td><td>50–99</td><td>100–109</td><td>110–129</td><td>≥130</td></tr>
    <tr><td>FR</td><td>≤10</td><td></td><td></td><td>11–20</td><td>21–24</td><td>25–29</td><td>≥30</td></tr>
    <tr><td>Sat O₂</td><td>≤88</td><td>89–90</td><td>91–93</td><td>≥94</td><td></td><td></td><td></td></tr>
    <tr><td>Oxigenoterapia</td><td>Máscara o superior</td><td>Catéter nasal</td><td></td><td>Aire ambiente</td><td></td><td></td><td></td></tr>
    <tr><td>Consciencia</td><td></td><td></td><td></td><td>Alerta</td><td>Voz</td><td>Dolor</td><td>No responde</td></tr>
    <tr><td>Gasto urinario (mL/h)</td><td>≤10</td><td>≤30</td><td></td><td>No cuantificable</td><td></td><td></td><td></td></tr></table></div>
    <p class="muted peq">La proteinuria ya no forma parte del Score MAMÁ 2025; se añadieron oxigenoterapia y gasto urinario.</p>
  </details>
  <p class="muted peq">${FUENTE}. Pasos para puesto de salud, centros de salud tipo A y B y atención prehospitalaria.</p>`;
  const f = root.querySelector('#fs'), res = root.querySelector('#res');
  const pintar = () => {
    const d = Object.fromEntries([...f.elements].filter((e) => e.name).map((e) => [e.name, e.value]));
    const r = calcularScore(d);
    const hayAlgo = ['tas', 'tad', 'fc', 'fr', 'temp', 'sat'].some((k) => d[k] !== '') || r.total > 0;
    if (!hayAlgo) { res.innerHTML = ''; return; }
    const pa = PASOS[r.nivel];
    const ic = r.ic != null ? `<p>Índice de choque (FC/TAS): <b>${r.ic.toFixed(2)}</b> — ${r.ic >= 1.7 ? '<b class="t-rojo">hemorragia masiva (≥1,7)</b>' : r.ic >= 1.4 ? '<b class="t-rojo">hemorragia severa (≥1,4)</b>' : r.ic > 0.9 ? '<b class="t-rojo">posible choque (&gt;0,9)</b>' : r.ic >= 0.5 && r.ic <= 0.7 ? 'normal (0,5–0,7)' : 'vigilar'}</p>` : '';
    res.innerHTML = `<div class="card resultado sm-res sm-${pa.c}">
      <div class="res-grande">${r.total} ${r.total === 1 ? 'punto' : 'puntos'}</div>
      <p><b>${pa.t}</b>${r.algun3 && r.total < 5 ? ' (hay un parámetro en 3)' : ''}</p>
      ${r.completos ? '' : '<p class="muted peq">Faltan signos vitales: el puntaje puede estar incompleto.</p>'}
      ${ic}
      <ol class="sm-pasos">${pa.pasos.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
      ${r.nivel === 'amarillo' || r.nivel === 'rojo' ? `<div class="botones"><a class="btn btn-sm clave-roja" href="#/claves?c=roja">Clave roja</a><a class="btn btn-sm clave-azul" href="#/claves?c=azul">Clave azul</a><a class="btn btn-sm clave-amarilla" href="#/claves?c=amarilla">Clave amarilla</a></div>` : ''}
    </div>`;
  };
  f.addEventListener('input', pintar); f.addEventListener('change', pintar);
}

// ───────────── Claves obstétricas (acciones del primer nivel) ─────────────
const sec = (t, items) => `<section class="bloque"><h2 class="peq">${t}</h2><ul class="clave-lista">${items.map((x) => `<li>${x}</li>`).join('')}</ul></section>`;
const EQUIPO = sec('Equipo', [
  '<b>Coordinador/a</b> (a nivel de la pelvis): organiza, asigna roles, pide el kit, dirige el tratamiento y decide referencia.',
  '<b>Asistente 1</b> (cabecera): vía aérea, O₂, signos vitales con tiempos exactos, registro.',
  '<b>Asistente 2</b> (a un lado): abre el kit, 2 vías venosas 16 G o 18 G, muestras (tubos rojo, lila y celeste), administra lo indicado.',
  '<b>Circulante</b>: laboratorio, más personal, familia, activa la RED y llena el formulario 053.',
  'Con 3 integrantes, el asistente 1 asume las funciones del circulante.']);

const CLAVES = {
  roja: { nombre: 'Clave roja', sub: 'Hemorragia obstétrica', html: () => `
    ${sec('Cuándo activarla', [
      'Cualquier pérdida que cause <b>inestabilidad hemodinámica</b> en el embarazo, parto o puerperio, sin importar la cantidad.',
      'Pérdida acumulada <b>&gt; 1 000 mL</b>.',
      'Con 500–1 000 mL en 24 h y estabilidad hemodinámica: vigilancia estricta y tratar la causa.',
      'Cuantificar con método objetivo: bolsa retrosacal y/o pesaje de compresas.'])}
    ${EQUIPO}
    ${sec('Acciones en el primer nivel', [
      'Revisión primaria XABCDE.',
      'Compresión manual externa de la aorta abdominal (hasta 90 minutos).',
      'Traje antichoque no neumático (TANN).',
      'O₂ para saturación 94–96 %. Desviación uterina a la izquierda si &gt; 20 semanas.',
      'Dos vías venosas 16 G o 18 G (una para tratamiento, otra para muestras).',
      '<b>Ácido tranexámico 1 g en 100 mL de SS 0,9 % IV en 10 minutos</b>, antes de los líquidos, idealmente en las primeras 3 horas. Segunda dosis de 1 g a los 30 minutos si persiste el sangrado.',
      '<b>Líquidos:</b> bolos de 5 mL/kg hasta 3 dosis. No más de 1 500 mL en la 1.ª hora ni 4 000 mL en 24 h. Lactato de Ringer (1.ª opción) o SS 0,9 %, calentados a 36–38 °C.',
      'Reevaluar cada 15 minutos las 2 primeras horas: índice de choque, llenado capilar, score de moteado.',
      'Sonda vesical a drenaje. Abrigar a la paciente (evitar hipotermia).',
      'Prueba de coagulación junto a la cama (tubo rojo 10 mL).',
      'Activar la RED / UGR y referir con formulario 053, acompañada de un profesional.'])}
    ${sec('Tratamiento según la causa (4 T)', [
      '<b>Tono (atonía):</b> masaje uterino o compresión bimanual. <b>Oxitocina 5 UI IM (o 5 UI IV lento) + 20 UI en 500 mL de cristaloide a 60 mL/h (20 gotas/min) por 6 horas.</b> <b>Misoprostol 400 µg</b> sublingual u oral (rectal solo en eclampsia o inconsciencia). Metilergonovina 0,2 mg IM si no hay preeclampsia (cada 2–4 h, máx. 5 dosis = 1 mg/24 h). En el primer nivel se dispone de oxitocina y misoprostol. Si no cede: balón de compresión intrauterina.',
      '<b>Trauma:</b> inspección del canal, presión directa y reparación; si no se controla, referir.',
      '<b>Inversión uterina:</b> NO uterotónicos, NO retirar la placenta; maniobra de Johnson y referir.',
      '<b>Tejido (retención placentaria):</b> referir para resolución definitiva.',
      '<b>Trombina (coagulopatía):</b> referir.',
      'Pinzamiento transvaginal de las arterias uterinas si hay personal capacitado.'])}
    ${sec('Metas de la reanimación (hipotensión permisiva)', [
      'Alerta · TAM 55–60 mmHg · TAS 80–90 mmHg · FC &lt; 100 lpm',
      'Índice de choque &lt; 0,9 · llenado capilar &lt; 2 s · score de moteado &lt; 1 · diuresis &gt; 0,3 mL/kg/h'])}
    ${sec('Índice de choque (FC / TAS)', ['Normal 0,5–0,7', '&gt; 0,9 posible choque', '≥ 1,4 hemorragia severa', '≥ 1,7 hemorragia masiva'])}
    ${sec('Prevención: manejo activo del tercer periodo', [
      'Oxitocina 10 UI IV/IM en parto vaginal y cesárea (cuidar cadena de frío).',
      'Sin oxitocina: ergometrina/metilergometrina 200 µg IM (si se excluyen trastornos hipertensivos) o misoprostol 400–600 µg VO.',
      'Tracción y contratracción controlada del cordón; comprobar el globo de seguridad de Pinard.'])}` },
  azul: { nombre: 'Clave azul', sub: 'Trastornos hipertensivos', html: () => `
    ${sec('Cuándo activarla', [
      'Hipertensión crónica con preeclampsia sobreañadida.', 'Preeclampsia sin o con signos de severidad.', 'Eclampsia.',
      'En cualquier momento del embarazo, parto o puerperio.'])}
    ${EQUIPO}
    ${sec('Acciones en el primer nivel', [
      'Revisión primaria XABCDE. O₂ para saturación 94–96 %. Glasgow &lt; 9: considerar vía aérea avanzada.',
      'Si hay vómito o convulsiones: lateralizar la cabeza, aspirar secreciones, cánula de Guedel.',
      'Dos vías venosas 16 G o 18 G. Sonda vesical con bolsa recolectora.',
      '<b>Antihipertensivo si TAS ≥ 160 y/o TAD ≥ 110 mmHg</b> (ver abajo).',
      '<b>Sulfato de magnesio</b> (ver abajo). En el posparto, usar oxitócicos profilácticos (riesgo de atonía).',
      'Maduración pulmonar fetal si el embarazo está entre 24 y 34+6 semanas.',
      'Líquidos restrictivos: 1 mL/kg/h en total, incluyendo las diluciones de medicamentos.',
      'Activar la RED / UGR y referir con formulario 053, acompañada de un profesional.'])}
    ${sec('Antihipertensivos (inicie con el disponible · objetivo TAS 140–150 y TAD 90–100 en 60 minutos)', [
      '<b>Nifedipino</b> (1.ª opción): 10 mg VO → revaluar en 20 min → si persiste ≥160/110, 20 mg VO → revaluar en 20 min → 20 mg VO.',
      '<b>Labetalol</b> (1.ª opción): 20 mg IV en 2 min → revaluar en 10 min → 40 mg IV → revaluar en 10 min → 80 mg IV.',
      '<b>Hidralazina</b> (2.ª opción): diluir 1 ampolla (20 mg/1 mL) en 19 mL de SS 0,9 % (1 mg/mL). 5 mg (5 mL) IV en 2 min → revaluar en 20 min → 10 mg IV → revaluar en 20 min.',
      'Si no se alcanza el objetivo: cambiar de fármaco o llegar a la dosis máxima del primero y consultar al experto.',
      'Dosis máxima diaria: nifedipino 180 mg · labetalol 300 mg · hidralazina 20 mg.'])}
    ${sec('Sulfato de magnesio al 20 %', [
      '<b>Preeclampsia — impregnación 4 g:</b> 20 mL de MgSO₄ 20 % + 80 mL de solución isotónica en 20 min (300 mL/h o 100 gotas/min).',
      '<b>Preeclampsia — mantenimiento 1 g/h:</b> 50 mL de MgSO₄ 20 % (10 g) + 450 mL de solución isotónica a 50 mL/h (17 gotas/min).',
      '<b>Eclampsia — impregnación 6 g:</b> 30 mL de MgSO₄ 20 % + 70 mL de solución isotónica en 20 min (300 mL/h o 100 gotas/min).',
      '<b>Eclampsia — mantenimiento 2 g/h:</b> 100 mL de MgSO₄ 20 % (20 g) + 400 mL de solución isotónica a 50 mL/h (17 gotas/min).',
      'Convulsiones recurrentes: bolo adicional de 2 g en 20 min y subir la infusión a 2–3 g/h; no exceder 8 g sumando bolos e impregnación. Si persisten: diazepam 5–10 mg IV (máx. 10 mg) o midazolam 5–10 mg IV/IM.',
      '<b>Intoxicación</b> (reflejos ausentes o mínimos, oliguria, depresión respiratoria): suspender el MgSO₄ y dar <b>gluconato de calcio 10 % 2 g</b> (20 mL) en 80 mL de SS 0,9 % IV en 10 min.',
      'Revalorar cada 15 min: TA, FC, FR, SatO₂, consciencia, FCF, reflejos y diuresis.'])}
    ${sec('Prevención de la preeclampsia', [
      'Ácido acetilsalicílico 150 mg cada noche, desde la semana 11–16 hasta la 36.', 'Calcio 1,5 g diario.', 'Ejercicio moderado ≥ 140 minutos por semana.'])}` },
  amarilla: { nombre: 'Clave amarilla', sub: 'Sepsis / choque séptico materno', html: () => `
    ${sec('Cuándo activarla', ['Confirmación de sepsis materna y/o choque séptico en el embarazo, parto o puerperio.'])}
    ${sec('Cribado inicial de sepsis (primer nivel)', [
      'Temperatura axilar &lt; 36 °C o &gt; 38,3 °C', 'FC &gt; 110 lpm', 'FR &gt; 24 rpm',
      'Leucocitos &gt; 15 000 o &lt; 4 000/mm³, o &gt; 10 % de formas inmaduras', 'Estado mental alterado',
      'Positivo según el protocolo: "mayor a 2 puntos", alta sospecha de sepsis materna. Si es negativo: monitorizar y repetir el cribado a las 2 horas.'])}
    ${sec('Fallas orgánicas (positivo con 1 o más)', [
      'Respiratorio: ventilación mecánica o PaO₂/FiO₂ &lt; 400', 'Coagulación: plaquetas &lt; 150 000 o INR &gt; 1,5 o TTP &gt; 60 s',
      'Hepático: bilirrubina total &gt; 1,2 mg/dL', 'Cardiovascular: PAM &lt; 70 mmHg o vasopresores',
      'Renal: creatinina &gt; 1,2 mg/dL o diuresis &lt; 0,5 mL/kg/h en 2 horas', 'Neurológico: Glasgow &lt; 15'])}
    ${EQUIPO}
    ${sec('Acciones en el primer nivel', [
      'Revisión primaria XABCDE. O₂ para saturación 94–96 %. Monitoreo continuo de signos vitales.',
      'Dos vías venosas 16 G o 18 G. Sonda vesical a drenaje.',
      'Hemocultivos (dos) y cultivos según el foco, sin retrasar el antibiótico.',
      '<b>Líquidos:</b> bolos de 5–8 mL/kg hasta 3 dosis. No más de 1 000 mL en la 1.ª hora ni 3 000 mL en las primeras 6 h. Lactato de Ringer (1.ª opción) o SS 0,9 %.',
      'Reevaluar cada 15 min las 2 primeras horas: gasto urinario, llenado capilar, score de moteado.',
      '<b>Antibiótico de amplio espectro en la primera hora.</b>',
      'Fiebre &gt; 38,3 °C: paracetamol 10–15 mg/kg/dosis VO o IV.',
      'Tromboprofilaxis: enoxaparina 0,5 mg/kg/día (diferir si hay cirugía inminente).',
      'Valorar la frecuencia cardiaca fetal; corticoides para maduración pulmonar si el parto pretérmino es inminente.',
      'Activar la RED / UGR y referir con formulario 053, acompañada de un profesional.'])}
    ${sec('Antibiótico empírico · prehospitalario y primer nivel', [
      'Ampicilina-sulbactam 3 g de inicio y luego 1,5 g c/6 h + clindamicina 900 mg c/8 h',
      '<i>o</i> ceftriaxona 2 g diarios + clindamicina 900 mg c/8 h',
      '<i>o</i> ceftriaxona 2 g diarios + metronidazol 500 mg c/8 h',
      'Alergia a penicilinas/cefalosporinas: gentamicina 5 mg/kg diarios + clindamicina 900 mg c/8 h o metronidazol 500 mg c/8 h.'])}
    ${sec('Si persiste la hipotensión (TAM &lt; 65) tras los líquidos', [
      'Vasoactivos (en el nivel que corresponda): norepinefrina 0,05–3,3 µg/kg/min (1.ª opción) o epinefrina 0,05–3 µg/kg/min; sin ellas, dopamina 5–20 µg/kg/min. No suspender en forma brusca y vigilar la extravasación.'])}` },
};

export function vistaClaves(root, ctx, params) {
  const c = params.get('c');
  const k = CLAVES[c];
  if (!k) {
    root.innerHTML = `<h1>🚨 Emergencias obstétricas</h1>
      <p class="muted">${FUENTE}.</p>
      <a class="card clave-card" href="#/scoremama"><b>🧮 Score MAMÁ 2025</b><span>Calcula el puntaje y te dice qué hacer en el primer nivel</span></a>
      ${Object.entries(CLAVES).map(([id, x]) => `<a class="card clave-card clave-${id}" href="#/claves?c=${id}"><b>${x.nombre}</b><span>${x.sub}</span></a>`).join('')}`;
    return;
  }
  registrarUso('clave:' + c);
  root.innerHTML = `<a href="#/claves" class="volver">← Emergencias obstétricas</a>
    <div class="clave-head clave-${c}"><h1>${k.nombre}</h1><p>${k.sub}</p></div>
    ${k.html()}
    <p class="muted peq">${FUENTE}. Resumen para el primer nivel: revisa siempre la cartilla de tu kit y el protocolo completo.</p>`;
}
