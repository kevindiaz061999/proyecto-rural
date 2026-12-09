// Urgencias rurales: ofidismo (MSP 2017), profilaxis antirrábica (Manual de Inmunizaciones MSP 2026),
// intoxicación por organofosforados/carbamatos (OMS 2008) y dengue (OPS/MSP Ecuador, flujos de manejo clínico).
import { listar, guardar, obtener } from './db.js';
import { registrarUso } from './sync.js';
import { esc, toast, hoyISO, fmtFecha, formData } from './ui.js';
import { sumarDias, hollidaySegar } from './clinica.js';

const TABS = { ofidismo: '🐍 Ofidismo', rabia: '🐕 Rabia', organofosforados: '☠️ Organofosforados', dengue: '🦟 Dengue' };
export const FUENTES = {
  ofidismo: 'MSP Ecuador. Manejo clínico del envenenamiento por mordeduras de serpientes venenosas y picaduras de escorpiones. Protocolo, 2017',
  rabia: 'MSP Ecuador. Manual de Inmunizaciones para la Salud 2026, sección 9.16 (Rabia)',
  organofosforados: 'OMS. Clinical management of acute pesticide intoxication: prevention of suicidal behaviours, 2008',
  dengue: 'OPS/MSP Ecuador. Manejo clínico del dengue: flujos (2026), basado en las directrices OPS 2022',
};
const CIATOX = '<div class="card urg-tel"><b>📞 CIATOX 1800-VENENO (1800-836366) o ECU 911</b><span>Registro y orientación toxicológica las 24 horas, gratis.</span></div>';
const f1 = (n) => (Math.round(n * 10) / 10).toLocaleString('es-EC');

export async function vistaUrgencias(root, ctx, params) {
  const tab = TABS[params.get('tab')] ? params.get('tab') : 'ofidismo';
  registrarUso('urgencias:' + tab);
  const pid = params.get('paciente');
  const p = pid ? await obtener('pacientes', pid) : null;
  root.innerHTML = `<h1>🚑 Urgencias rurales</h1>
    <div class="chips scroll">${Object.entries(TABS).map(([k, v]) => `<a class="chip ${k === tab ? 'on' : ''}" href="#/urgencias?tab=${k}${pid ? '&paciente=' + pid : ''}">${v}</a>`).join('')}</div>
    <div id="c"></div><p class="fuente">Fuente: ${esc(FUENTES[tab])}. Herramienta de apoyo: no reemplaza el criterio clínico ni la referencia oportuna.</p>`;
  const c = root.querySelector('#c');
  await ({ ofidismo, rabia, organofosforados, dengue })[tab](c, ctx, p);
}

// ───────── Ofidismo ─────────
export function severidadBothrops({ coagula, edema, sistemico, cabeza, lachesis }) {
  if (cabeza || lachesis || edema === 'mas3' || sistemico === 'grave') return 'grave';
  if (edema === '2a3' || sistemico === 'mucosas' || coagula === 'no') return 'moderado';
  if (edema === '1') return 'leve';
  return 'no';
}
const FRASCOS = { leve: 4, moderado: 8, grave: 12 };
const VENENO = { leve: 100, moderado: 200, grave: 300 };
function ofidismo(c) {
  c.innerHTML = `
  ${CIATOX}
  <div class="card urg-no"><b>🚫 No hacer</b><span>Torniquete, hielo, electricidad, hidrocarburos, emplastos, calor local, incisiones ni succión. <b>Nunca AINE</b> (ketorolaco, diclofenaco). No se recomiendan antibióticos profilácticos.</span></div>
  <form id="f" class="form card">
    <div class="seg"><label><input type="radio" name="fam" value="viper" checked><span>Equis, verrugosa (Viperidae)</span></label><label><input type="radio" name="fam" value="coral"><span>Coral (Elapidae)</span></label></div>
    <div id="vip">
      <label>Prueba del coágulo (5 mL en tubo tapa roja sin gel, sin agitar, leer a los 20 min)<select name="coagula"><option value="">— Pendiente —</option><option value="si">Coagula</option><option value="no">NO coagula</option></select></label>
      <label>Edema<select name="edema"><option value="0">Sin edema o solo eritema local</option><option value="1">1 segmento, &lt; 4 cm más que el otro miembro</option><option value="2a3">2 a 3 segmentos, &gt; 4 cm, equimosis, escasas flictenas, sangrado local</option><option value="mas3">Más de 3 segmentos (hasta tronco o pelvis), síndrome compartimental, necrosis</option></select></label>
      <label>Manifestaciones sistémicas<select name="sistemico"><option value="no">Ninguna</option><option value="mucosas">Sangrado de mucosas sin alteración hemodinámica (hematuria, gingivorragia, conjuntival)</option><option value="grave">Hemorragia grave, choque, CID, falla renal o multiorgánica</option></select></label>
      <label class="check"><input type="checkbox" name="cabeza"> Mordedura en cabeza o cuello</label>
      <label class="check"><input type="checkbox" name="lachesis"> <span>Serpiente del género <i>Lachesis</i> (verrugosa, yamunga, guascama)</span></label>
      <label class="check"><input type="checkbox" name="nino"> Paciente pediátrico</label>
    </div>
    <div id="r"></div>
  </form>
  <details class="card"><summary><b>Manejo inicial (todas las mordeduras)</b></summary><ul class="peq">
    <li>Retirar ropa y objetos que compriman; signos vitales continuos.</li>
    <li>Vía venosa para el suero antiofídico y cristaloides (SS 0,9 % o lactato de Ringer); idealmente una segunda vía para tratar una posible anafilaxia.</li>
    <li>Asepsia del sitio; miembro en reposo y posición neutra. Delimitar y registrar el avance del edema.</li>
    <li>Dolor: paracetamol (adultos 500 mg–1 g cada 6 h, máximo 4 g/día; niños 10–15 mg/kg/dosis) o tramadol 50–100 mg cada 6–8 h. Nunca AINE.</li>
    <li>Toxoide tetánico 0,5 mL IM cuando la coagulación esté normal, si no está vacunado o no lo sabe.</li>
    <li>Tener listos adrenalina, corticoide y antihistamínico: el suero es de origen equino.</li>
    <li>Notificar: ficha EPI 1 individual; la Oficina Técnica registra en SIVE-ALERTA con CIE-10 T63.0.</li>
    <li>El primer nivel que tenga suero aplica la primera dosis según la severidad y refiere al segundo nivel.</li></ul></details>`;
  const f = c.querySelector('#f'), r = c.querySelector('#r');
  const calc = () => {
    const d = formData(f);
    c.querySelector('#vip').hidden = d.fam !== 'viper';
    if (d.fam === 'coral') {
      r.innerHTML = `<div class="urg-res urg-grave"><b>Coral verdadera: evaluar manifestaciones neurológicas</b>
        <p>Sin manifestaciones neurológicas: <b>observar 24 horas</b>. Signos de alarma: ptosis palpebral, disartria, desaturación.</p>
        <p>Con manifestaciones neurológicas: <b>10 frascos de suero anticoral (SAO-C)</b> (neutralizar al menos 10 mg de veneno) en ${d.nino ? '250' : '500'} mL de SS 0,9 % IV en 1 hora. Reevaluar a las 4 horas; si no remite, repetir la dosis.</p>
        <p>Bradicardia sintomática: atropina ${d.nino ? '0,02 mg/kg IV, máximo 3 veces cada 5 min' : '0,5 mg IV cada 5 min, máximo 6 veces'}. Bloqueo neuromuscular severo: neostigmina 0,5 mg IV cada 30 min (máximo 2 mg), siempre después de la atropina y con el suero específico.</p>
        <p>Referir siempre a II o III nivel con capacidad de manejar insuficiencia respiratoria (UCI).</p></div>`;
      return;
    }
    const sev = severidadBothrops(d);
    if (sev === 'no') {
      r.innerHTML = `<div class="urg-res urg-ok"><b>Sin envenenamiento por ahora</b><p>Observación 6 horas y repetir la prueba del coágulo. Si coagula y no progresa el edema ni hay síntomas, alta con signos de alarma (sangrado, aumento del edema, flictenas, equimosis).</p>${d.coagula ? '' : '<p class="t-ambar">Realiza la prueba del coágulo para clasificar.</p>'}</div>`;
      return;
    }
    r.innerHTML = `<div class="urg-res urg-${sev}"><b>Envenenamiento ${sev.toUpperCase()}</b>
      <p class="urg-big">${FRASCOS[sev]} frascos de suero antiofídico antibotrópico (SAO-B)</p>
      <p>Neutralizar al menos ${VENENO[sev]} mg de veneno. Diluir en <b>${d.nino ? '100' : '250'} mL de SS 0,9 %</b> e infundir en <b>30 minutos</b>.</p>
      ${d.cabeza || d.lachesis ? '<p>Mordedura en cabeza/cuello o por <i>Lachesis</i>: se maneja siempre como grave.</p>' : ''}
      ${sev === 'grave' ? '<p><b>Referir de inmediato a tercer nivel.</b></p>' : ''}
      <p class="peq">Revisa en el frasco cuánto veneno neutraliza tu presentación (en Ecuador el SAO-B más común neutraliza 25–30 mg de <i>Bothrops asper</i> por frasco) y ajusta el número de frascos. Reevaluar y repetir la prueba del coágulo cada 12 horas; si a las 12 horas sigue sin coagular: moderado 8 frascos más, grave 12 frascos más. Niños y embarazadas reciben la misma dosis.</p></div>`;
  };
  f.addEventListener('change', calc); calc();
}

// ───────── Rabia ─────────
function rabia(c, ctx, p) {
  const hoy = hoyISO();
  c.innerHTML = `
  <form id="f" class="form card">
    <label>Tipo de exposición<select name="cat">
      <option value="1">Categoría I: tocar o acariciar al animal, lamedura en piel intacta</option>
      <option value="2" selected>Categoría II: mordedura o arañazo leve sin sangrado</option>
      <option value="3">Categoría III: mordedura profunda, contacto con mucosas o piel lesionada, exposición a murciélagos</option></select></label>
    <label class="check"><input type="checkbox" name="previa"> Vacunado antes (esquema previo o profilaxis preexposición)</label>
    <label class="check"><input type="checkbox" name="inmuno"> Inmunocomprometido</label>
    <div class="dos"><label>Día 0 (primera dosis)<input type="date" name="d0" value="${hoy}"></label><label>Peso (kg)<input name="peso" type="number" step="0.1" inputmode="decimal" value="${p?.datos?.peso || ''}"></label></div>
    <div id="r"></div>
  </form>
  <div class="card peq"><b>Siempre</b><ul>
    <li>Lavar la herida con agua y jabón por al menos <b>15 minutos</b>. No suturar salvo que sea estrictamente necesario.</li>
    <li>Inmunoglobulina humana antirrábica: 20 UI/kg dosis única, lo antes posible, IM (deltoides; muslo en menores de 3 años), en un miembro distinto al de la vacuna. No aplicarla pasados 7 días desde el inicio de la vacuna. No exceder la dosis.</li>
    <li>Después de la inmunoglobulina, esperar 3 meses para la SRP.</li>
    <li>No hay contraindicaciones absolutas tras una exposición. Estar preparado para una anafilaxia.</li></ul></div>`;
  const f = c.querySelector('#f'), r = c.querySelector('#r');
  let plan = [], clave = '';
  const calc = () => {
    const d = formData(f), d0 = d.d0 || hoy;
    const k = JSON.stringify(d); if (k === clave) return; clave = k;   // no repintar en el "change" al salir del campo (se perdería el toque)
    if (d.cat === '1') { plan = []; r.innerHTML = '<div class="urg-res urg-ok"><b>No requiere profilaxis posexposición</b><p>Lavar la zona y educar.</p></div>'; return; }
    let dias, ig = false, txt;
    if (d.inmuno) { dias = [[0, '1.ª dosis'], [7, '2.ª dosis'], [21, '3.ª dosis (día 21 a 28)']]; ig = true; txt = 'Inmunocomprometido: esquema completo + inmunoglobulina, sin importar vacunas previas, y serología posterior.'; }
    else if (d.previa) { dias = [[0, '1.ª dosis'], [3, '2.ª dosis']]; txt = 'Vacunado previamente: 2 dosis IM (días 0 y 3), sin inmunoglobulina.'; }
    else { dias = [[0, '1.ª dosis'], [3, '2.ª dosis'], [7, '3.ª dosis'], [14, '4.ª dosis (día 14 a 28)']]; ig = d.cat === '3'; txt = d.cat === '3' ? 'Categoría III: limpieza + vacuna + inmunoglobulina.' : 'Categoría II: limpieza + esquema de vacuna inmediato.'; }
    plan = dias.map(([n, t]) => ({ f: sumarDias(d0, n), t: `Vacuna antirrábica · ${t}` }));
    const igUI = ig && +d.peso > 0 ? Math.round(+d.peso * 20) : null;
    r.innerHTML = `<div class="urg-res ${d.cat === '3' || d.inmuno ? 'urg-grave' : 'urg-moderado'}"><b>${esc(txt)}</b>
      <ul class="lista">${plan.map((x) => `<li class="fila-simple"><span class="num">💉</span><div><b>${fmtFecha(x.f, true)}</b><span>${esc(x.t)} · IM</span></div></li>`).join('')}</ul>
      ${ig ? `<p><b>Inmunoglobulina antirrábica:</b> ${igUI ? `<b>${igUI} UI</b> (20 UI/kg × ${d.peso} kg)` : '20 UI/kg (ingresa el peso)'}, junto con la 1.ª dosis y nunca después del día 7 (${fmtFecha(sumarDias(d0, 7))}).</p>` : ''}
      ${p ? '<button type="button" class="btn" id="agendar">📅 Agendar las dosis</button>' : '<p class="muted peq">Abre esta herramienta desde la ficha del paciente para agendar las dosis.</p>'}</div>`;
  };
  r.addEventListener('click', async (e) => {
    if (!e.target.closest('#agendar')) return;
    {
      const ya = (await listar('citas')).filter((x) => x.paciente_id === p.id && x.tipo === 'vacuna').map((x) => x.fecha.slice(0, 10));
      let n = 0;
      for (const x of plan) { if (x.f === hoy || ya.includes(x.f)) continue; await guardar('citas', { paciente_id: p.id, tipo: 'vacuna', fecha: `${x.f}T08:00`, estado: 'pendiente', notas: x.t }); n++; }
      toast(`${n} cita(s) agendada(s)`);
    }
  });
  f.addEventListener('input', calc); f.addEventListener('change', calc); calc();
}

// ───────── Organofosforados y carbamatos ─────────
function organofosforados(c) {
  c.innerHTML = `
  ${CIATOX}
  <div class="card"><b>Sospecha</b><p>Exposición a plaguicida + <b>pupilas pequeñas</b>, <b>sudoración profusa</b> y/o dificultad respiratoria: probable intoxicación por organofosforados o carbamatos.</p></div>
  <div class="card"><b>1. Estabilizar</b><ul class="peq">
    <li>Vía aérea; intubar y ventilar si lo requiere. <b>Evitar la succinilcolina</b> para intubar.</li>
    <li>Vía IV con SS 0,9 %. Escuchar pulmones, pulso y presión arterial.</li>
    <li>Convulsiones: diazepam; de segunda línea, fenobarbital (no fenitoína).</li></ul></div>
  <form id="f" class="form card">
    <b>2. Atropina (adultos): dosis que se duplican</b>
    <label>Dosis inicial IV (1,2 a 3 mg)<select name="ini"><option value="1.2">1,2 mg</option><option value="2" selected>2 mg</option><option value="3">3 mg</option></select></label>
    <p class="peq">Revisa a los 5 minutos. Si no mejora, da el <b>doble de la dosis anterior</b> cada 5–10 minutos hasta cumplir las 3 metas:</p>
    <div class="urg-metas"><span>🫁 Pulmones limpios</span><span>💓 Pulso &gt; 80 lpm</span><span>🩸 PAS &gt; 80 mmHg</span></div>
    <ol id="esc" class="urg-esc"></ol>
    <div class="dos"><button type="button" class="btn btn-borde" id="dar">✔️ Dosis aplicada</button><button type="button" class="btn btn-borde" id="reset">↺ Reiniciar</button></div>
    <p id="tot" class="peq"></p>
  </form>
  <div class="card"><b>3. Pralidoxima (organofosforados)</b><p>Dosis de carga IV de <b>1–2 g en 200 mL de SS 0,9 % en 20 minutos</b>, luego <b>500 mg/hora</b> hasta que ya no necesite atropina. La OMS indica que su beneficio varía según el tóxico; se recomienda en quienes necesitan atropina.</p>
    <p>Vigila con cuidado los cambios en la necesidad de atropina y de ventilación. Durante el traslado, continuar la atropina en infusión.</p></div>
  <div class="card"><b>4. Descontaminación</b><ul class="peq">
    <li>Si llegó en la primera hora, está consciente y acepta: considerar <b>carbón activado</b>. No forzarlo.</li>
    <li><b>No</b> provocar el vómito. No dar líquidos orales. El lavado gástrico tiene riesgos serios sin vía aérea protegida.</li></ul></div>
  <p class="muted peq">Niños: la guía de la OMS no da dosis pediátricas; consulta al CIATOX antes de indicar atropina o pralidoxima.</p>`;
  const f = c.querySelector('#f'), esc_ = c.querySelector('#esc'), tot = c.querySelector('#tot');
  let dadas = 0;
  const pintar = () => {
    const ini = +formData(f).ini;
    const dosis = Array.from({ length: Math.max(dadas + 1, 4) }, (_, i) => ini * 2 ** i);
    esc_.innerHTML = dosis.map((x, i) => `<li class="${i < dadas ? 'hecho' : i === dadas ? 'sig' : ''}">${f1(x)} mg IV${i < dadas ? ' ✓' : i === dadas ? ' ← siguiente' : ''}</li>`).join('');
    const total = dosis.slice(0, dadas).reduce((s, x) => s + x, 0);
    tot.innerHTML = dadas ? `Total administrado: <b>${f1(total)} mg</b> en ${dadas} dosis.` : '';
  };
  f.addEventListener('change', () => { dadas = 0; pintar(); });
  c.querySelector('#dar').onclick = () => { dadas++; pintar(); };
  c.querySelector('#reset').onclick = () => { dadas = 0; pintar(); };
  pintar();
}

// ───────── Dengue ─────────
export const ALARMA = ['Dolor abdominal intenso o a la palpación', 'Vómitos persistentes', 'Acumulación de líquidos (ascitis, derrame pleural o pericárdico)', 'Sangrado de mucosas', 'Letargo o irritabilidad', 'Hipotensión postural (lipotimia)', 'Hepatomegalia > 2 cm', 'Aumento progresivo del hematocrito'];
export const GRAVE = ['Choque o dificultad respiratoria por extravasación grave de plasma (pulso débil, taquicardia, extremidades frías, llenado capilar > 2 s, presión de pulso ≤ 20 mmHg)', 'Sangrado grave (hematemesis, melena, metrorragia voluminosa, sangrado del SNC)', 'Compromiso grave de órganos (AST o ALT ≥ 1000, alteración de conciencia, miocarditis)'];
export const COMORB = ['Embarazo', 'Edad ≤ 1 año', 'Edad ≥ 65 años', 'Obesidad mórbida', 'Hipertensión arterial', 'Diabetes', 'Asma', 'Daño renal', 'Enfermedad hemolítica', 'Hepatopatía crónica', 'Úlcera péptica o gastritis', 'Anticoagulantes', 'Riesgo social (vive solo o lejos, sin transporte, pobreza extrema)'];
export function grupoDengue({ grave, alarma, comorb }) {
  if (grave) return 'C';
  if (alarma) return 'B2';
  if (comorb) return 'B1';
  return 'A';
}
function dengue(c) {
  const chk = (arr, pref) => arr.map((t, i) => `<label class="check"><input type="checkbox" name="${pref}${i}"> ${esc(t)}</label>`).join('');
  c.innerHTML = `
  <form id="f" class="form card">
    <p class="peq">Caso probable: vive o viajó en los últimos 14 días a zona con dengue, fiebre de 2 a 7 días y 2 o más de: náuseas/vómitos, exantema, cefalea o dolor retroorbitario, mialgias/artralgias, petequias o prueba del torniquete +, leucopenia.</p>
    <details open><summary><b>🔴 Dengue grave</b></summary>${chk(GRAVE, 'g')}</details>
    <details open><summary><b>🟠 Signos de alarma</b> (cerca o a la caída de la fiebre)</summary>${chk(ALARMA, 'a')}</details>
    <details><summary><b>🟡 Comorbilidad, condición o riesgo social</b></summary>${chk(COMORB, 'c')}</details>
    <div class="dos"><label>Peso (kg)<input name="peso" type="number" step="0.1" inputmode="decimal"></label><label>Edad<select name="adulto"><option value="1">Adulto</option><option value="0">Niño/a</option></select></label></div>
    <div id="r"></div>
  </form>
  <details class="card"><summary><b>Criterios de hospitalización</b></summary><p class="peq">Signos de alarma, dengue grave, intolerancia a la vía oral, dificultad respiratoria, presión de pulso acortada, llenado capilar &gt; 2 s, hipotensión, insuficiencia renal aguda, embarazo, coagulopatía. Individualizar en comorbilidades, extremos de la vida y condiciones sociales.</p></details>
  <details class="card"><summary><b>Criterios de alta</b></summary><p class="peq">Sin fiebre por 48 horas sin antipiréticos; mejoría clínica (bienestar, apetito, hemodinamia y diuresis normales, sin dificultad respiratoria ni sangrado); plaquetas en ascenso y hematocrito estable sin líquidos IV.</p></details>`;
  const f = c.querySelector('#f'), r = c.querySelector('#r');
  const calc = () => {
    const d = formData(f);
    const cuenta = (pref, n) => Array.from({ length: n }, (_, i) => d[pref + i]).filter(Boolean).length;
    const g = grupoDengue({ grave: cuenta('g', GRAVE.length), alarma: cuenta('a', ALARMA.length), comorb: cuenta('c', COMORB.length) });
    const kg = +d.peso > 0 ? +d.peso : null, adulto = d.adulto === '1';
    const ml = (x) => kg ? ` = <b>${Math.round(x * kg)} mL</b>` : '';
    const mlh = (a, b) => kg ? ` (<b>${Math.round(a * kg)}–${Math.round(b * kg)} mL/h</b>)` : '';
    const html = {
      A: `<b>Grupo A · Dengue sin signos de alarma · tratamiento en casa</b><ul>
        <li>Reposo en cama, dieta normal y abundantes líquidos orales (sales de rehidratación oral). Lienzos de agua tibia en la frente.</li>
        <li>${adulto ? 'Paracetamol 500 mg VO cada 6 h (máximo 4 g/día) o metamizol 500 mg VO cada 6 h.' : `Paracetamol 10 mg/kg VO cada 6 h${kg ? ` = <b>${Math.round(10 * kg)} mg</b>` : ''} o metamizol 10 mg/kg cada 6 h.`}</li>
        <li>Educar en signos de alarma. Control cada 24–48 h hasta 48 h después de que cede la fiebre sin antipiréticos.</li></ul>`,
      B1: `<b>Grupo B1 · Sin signos de alarma con comorbilidad o riesgo social</b><ul>
        <li>¿Tiene criterio de hospitalización? Si sí: referir a unidad de dengue u hospital.</li>
        <li>Vigilar signos de alarma, curva febril, estabilizar la comorbilidad; en gestantes, valorar el binomio madre-hijo.</li>
        <li>Estimular líquidos orales. Si no bebe o está deshidratado: lactato de Ringer o SS 0,9 % IV ${adulto ? `a 2–4 mL/kg/h${mlh(2, 4)}` : `según Holliday-Segar${kg ? ` (<b>${Math.round(hollidaySegar(kg).hora)} mL/h</b>)` : ''}`}. Balance de líquidos y volver a la vía oral lo antes posible.</li></ul>`,
      B2: `<b>Grupo B2 · Dengue con signos de alarma · líquidos IV y referencia</b>
        <ol class="urg-pasos"><li>Cristaloide (Hartmann o SS 0,9 %) <b>10 mL/kg en 1 hora</b>${ml(10)}.</li>
        <li>Reevaluar. Si mejora: bajar a <b>5–7 mL/kg/h</b>${mlh(5, 7)} por 2–4 h → luego <b>3–5 mL/kg/h</b>${mlh(3, 5)} por 2–4 h → luego <b>2–4 mL/kg/h</b>${mlh(2, 4)} por 24–48 h, con monitoreo horario.</li>
        <li>Si no mejora: repetir 10 mL/kg en 1 h (2.ª y hasta 3.ª carga). Si sigue sin mejorar: manejar como dengue grave (grupo C).</li></ol>
        <p class="peq">Mejoría: desaparecen los signos de alarma, signos vitales estables, diuresis normal o aumentada, hematocrito baja, tolera la vía oral. En comorbilidad o adulto mayor el manejo se individualiza.</p>`,
      C: `<b>Grupo C · Dengue grave · urgencia, UCI</b>
        <p>ABC, oxígeno y signos vitales cada 5–30 min.</p>
        <ol class="urg-pasos"><li>Choque: cristaloide <b>20 mL/kg en 15–30 min</b>${ml(20)}.</li>
        <li>Si mejora: <b>10 mL/kg/h</b>${kg ? ` (<b>${Math.round(10 * kg)} mL/h</b>)` : ''} por 1–2 h → <b>5–7 mL/kg/h</b>${mlh(5, 7)} por 4–6 h → <b>3–5 mL/kg/h</b>${mlh(3, 5)} por 2–4 h → <b>2–4 mL/kg/h</b>${mlh(2, 4)} por 24–48 h.</li>
        <li>Si persiste el choque: 2.º y 3.º bolo de 20 mL/kg en 15–30 min. Luego evaluar función de bomba y aminas, acidosis y hemorragia oculta; de preferencia en cuidados intensivos.</li></ol>
        <p class="peq">Embarazada, adulto mayor o con comorbilidad: manejo individualizado y monitoreo estricto. Referir de inmediato.</p>`,
    }[g];
    r.innerHTML = `<div class="urg-res urg-${{ A: 'ok', B1: 'leve', B2: 'moderado', C: 'grave' }[g]}">${html}</div>${kg ? '' : '<p class="muted peq">Ingresa el peso para calcular los volúmenes.</p>'}`;
  };
  f.addEventListener('input', calc); f.addEventListener('change', calc); calc();
}
