// Odontología: urgencias dentales, fármacos (analgesia, antibióticos y profilaxis), índices (CPI/PSR, O'Leary, ICDAS)
// y guía rápida (erupción, numeración FDI, clases de Black). Todo funciona sin internet.
// Fuentes: IADT 2020 (traumatismos dentales); ADA 2019 (antibióticos en dolor e inflamación pulpar y periapical);
// ADA 2023-2024 (manejo del dolor dental agudo en adultos y niños); AHA 2021 (prevención de endocarditis);
// OMS 1997 (CPI); AAP/ADA (PSR); O'Leary 1972; ICDAS/ICCMS; tablas de erupción de la ADA.
import { esc, formData } from './ui.js';

const sub = (params, def, op) => (op[params?.get('u')] ? params.get('u') : def);
const chips = (tab, op, act) => `<div class="chips scroll og-sub">${Object.entries(op).map(([k, v]) => `<a class="chip ${k === act ? 'on' : ''}" href="#/odonto?tab=${tab}&u=${k}">${v}</a>`).join('')}</div>`;
const lista = (xs) => `<ul>${xs.map((x) => `<li>${x}</li>`).join('')}</ul>`;
const fuente = (t) => `<p class="muted peq">Fuente: ${t}</p>`;

// ───────────────────────── URGENCIAS ─────────────────────────
const URG = { avulsion: 'Avulsión', fractura: 'Fracturas y luxaciones', absceso: 'Infección y absceso', alveolitis: 'Alveolitis y sangrado' };

export function urgencias(c, ctx, p, params) {
  const u = sub(params, 'avulsion', URG);
  c.innerHTML = chips('urgencias', URG, u) + '<div id="u"></div>';
  ({ avulsion, fractura, absceso, alveolitis })[u](c.querySelector('#u'));
}

// Avulsión de un diente: decisiones según dentición, tiempo fuera de la boca y medio de transporte (IADT 2020)
export function decisionAvulsion({ denticion, apice, minutos, medio, reimplantado }) {
  if (denticion === 'temporal') return { nivel: 'rojo', titulo: 'NO reimplantar el diente temporal',
    pasos: ['Reimplantar un diente temporal puede dañar el germen del diente permanente.', 'Controla el sangrado con gasa, revisa tejidos blandos y los demás dientes.', 'Dieta blanda, cepillado suave y clorhexidina 0,12 % con hisopo por 1 semana.', 'Explica a los padres los signos de infección y que el permanente puede tardar en salir o salir con cambios de color.', 'Controles: 6 meses, 1 año y hasta que erupcione el permanente.'] };
  const seco = medio === 'seco';
  const tardio = seco && minutos > 60;
  const pasos = [];
  if (!reimplantado) {
    pasos.push('Sostén el diente por la corona, nunca por la raíz.');
    pasos.push('Si está sucio, enjuágalo 10 segundos con suero fisiológico o leche (no lo frotes ni lo cepilles).');
    if (tardio) pasos.push('Lleva más de 60 minutos en seco: retira con gasa húmeda los restos de ligamento necrótico antes de reimplantar.');
  }
  pasos.push('Anestesia local (de preferencia sin vasoconstrictor). Irriga el alvéolo con suero y revisa si hay fractura de la pared.');
  if (!reimplantado) pasos.push('Reimplanta con presión suave de los dedos. Confirma la posición con radiografía.');
  else pasos.push('Verifica la posición del diente reimplantado (clínica y radiografía) y corrígela si hace falta.');
  pasos.push('Férula flexible pasiva por 2 semanas. Sutura las laceraciones de encía.');
  pasos.push('Verifica la vacuna antitetánica. Antibiótico sistémico: su beneficio es dudoso; puede considerarse (amoxicilina; doxiciclina solo en mayores de 12 años).');
  pasos.push('Indicaciones: dieta blanda 2 semanas, cepillo suave después de cada comida, clorhexidina 0,12 % dos veces al día por 2 semanas.');
  if (apice === 'cerrado') pasos.push('Ápice cerrado: inicia el tratamiento de conducto a las 2 semanas, antes de retirar la férula.');
  else pasos.push('Ápice abierto: la pulpa puede revascularizarse. Controla la vitalidad; haz endodoncia solo si aparecen signos de necrosis, infección o reabsorción.');
  pasos.push('Controles: 2 semanas (retiro de férula), 4 semanas, 3 meses, 6 meses, 1 año y luego cada año por al menos 5 años.');
  return {
    nivel: tardio ? 'ambar' : 'verde',
    titulo: tardio ? 'Pronóstico reservado: igual se reimplanta (reimplante tardío)' : (reimplantado ? 'Ya reimplantado: confirma la posición y feruliza' : 'Reimplanta lo antes posible'),
    nota: tardio ? 'Después de 60 minutos en seco las células del ligamento ya no son viables: se espera anquilosis y reabsorción. Aun así, reimplantar conserva el hueso y el espacio. Si puedes, refiere a un especialista.'
      : (seco ? `Lleva ${minutos} min fuera de la boca. Cada minuto en seco empeora el pronóstico.` : 'Mantenerlo en leche, suero o saliva protege las células del ligamento.'),
    pasos,
  };
}

function avulsion(c) {
  c.innerHTML = `<div class="card"><h3 class="og-h">Diente que se salió por un golpe</h3>
  <p class="peq"><b>Por teléfono, antes de que lleguen:</b> que lo reimplanten en el lugar si es permanente y el paciente está consciente. Si no pueden, que lo traigan en <b>leche, suero fisiológico o saliva</b> (puede ir en la boca, entre la mejilla y la encía). <b>Nunca en agua ni envuelto en papel.</b></p></div>
  <form id="f" class="form card">
    <div class="og-crono"><div><small>Tiempo desde el accidente</small><b id="reloj">--:--</b></div><button type="button" class="btn btn-borde" id="ya">Empezó ahora</button></div>
    <label>O escribe hace cuántos minutos fue<input name="minutos" type="number" min="0" inputmode="numeric" placeholder="Ej. 25"></label>
    <div class="dos"><label>Dentición<select name="denticion"><option value="permanente">Permanente</option><option value="temporal">Temporal (de leche)</option></select></label>
    <label>Ápice<select name="apice"><option value="cerrado">Cerrado (raíz completa)</option><option value="abierto">Abierto (raíz inmadura)</option></select></label></div>
    <label>¿Dónde estuvo el diente?<select name="medio"><option value="seco">En seco (papel, bolsillo, a mano)</option><option value="humedo">En leche, suero o saliva</option></select></label>
    <label class="check"><input type="checkbox" name="reimplantado"> Ya lo reimplantaron en el lugar del accidente</label>
  </form>
  <div id="r"></div>
  ${fuente('International Association of Dental Traumatology (IADT). Guías para el manejo de los traumatismos dentales, 2020: avulsión de dientes permanentes y lesiones en dentición temporal.')}`;
  const f = c.querySelector('#f'), r = c.querySelector('#r'), reloj = c.querySelector('#reloj');
  let inicio = null, timer = null;
  const minutos = () => inicio ? Math.floor((Date.now() - inicio) / 60000) : (+formData(f).minutos || 0);
  const pintar = () => {
    const d = formData(f);
    c.querySelector('[name=apice]').closest('label').style.display = d.denticion === 'temporal' ? 'none' : '';
    const x = decisionAvulsion({ ...d, minutos: minutos(), reimplantado: !!d.reimplantado });
    r.innerHTML = `<div class="card og-res og-${x.nivel}"><b>${esc(x.titulo)}</b>${x.nota ? `<p>${esc(x.nota)}</p>` : ''}<ol>${x.pasos.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></div>`;
  };
  const tic = () => {
    if (!document.body.contains(reloj)) { clearInterval(timer); return; }
    const s = Math.floor((Date.now() - inicio) / 1000);
    reloj.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    if (s % 60 === 0) pintar();
  };
  c.querySelector('#ya').onclick = () => { inicio = Date.now() - (+formData(f).minutos || 0) * 60000; clearInterval(timer); timer = setInterval(tic, 1000); tic(); pintar(); };
  f.addEventListener('input', pintar); f.addEventListener('change', pintar);
  pintar();
}

export const LESIONES = {
  infraccion: { g: 'Fracturas', t: 'Infracción del esmalte', ve: 'Fisura del esmalte sin pérdida de estructura.', hacer: ['No necesita tratamiento si no hay otra lesión. Puede sellarse con resina para evitar tinciones.'], ctrl: 'Sin controles, salvo que haya luxación asociada.' },
  esmalte: { g: 'Fracturas', t: 'Fractura del esmalte', ve: 'Pérdida de esmalte sin dentina expuesta.', hacer: ['Pega el fragmento si lo traen, o alisa los bordes o restaura con resina.'], ctrl: '6-8 semanas y 1 año.' },
  dentina: { g: 'Fracturas', t: 'Fractura de esmalte y dentina (no complicada)', ve: 'Dentina expuesta (amarillenta), sin exposición pulpar. Sensibilidad al aire o al frío.', hacer: ['Cubre la dentina con ionómero de vidrio o adhesivo + resina.', 'Si traen el fragmento, rehidrátalo 20 minutos en agua o suero y pégalo.', 'Si la fractura está a menos de 0,5 mm de la pulpa (se ve rosada), protege con hidróxido de calcio antes de restaurar.'], ctrl: '6-8 semanas y 1 año.' },
  complicada: { g: 'Fracturas', t: 'Fractura de corona con exposición pulpar (complicada)', ve: 'Se ve la pulpa (punto rojo que sangra).', hacer: ['En pacientes jóvenes con ápice abierto, conserva la pulpa: recubrimiento pulpar o pulpotomía parcial (Cvek).', 'Material: silicato de calcio que no manche o hidróxido de calcio; sella con resina.', 'En dientes maduros con exposición grande o tiempo largo, puede necesitar endodoncia: refiere si no puedes hacerla.'], ctrl: '6-8 semanas, 3 meses, 6 meses y 1 año.' },
  coronoradicular: { g: 'Fracturas', t: 'Fractura corono-radicular', ve: 'La fractura pasa de la corona a la raíz, bajo la encía; el fragmento se mueve.', hacer: ['Estabiliza temporalmente el fragmento móvil (férula o adhesivo) y alivia el dolor.', 'Refiere a especialista: requiere plan definitivo (endodoncia, cirugía u ortodoncia).'], ctrl: 'Según el especialista.' },
  radicular: { g: 'Fracturas', t: 'Fractura radicular', ve: 'Corona móvil o desplazada; se confirma con radiografía.', hacer: ['Reposiciona el fragmento coronal si está desplazado y confirma con radiografía.', 'Férula flexible pasiva por 4 semanas (hasta 4 meses si la fractura es cervical).', 'No hagas endodoncia de entrada: controla la vitalidad.'], ctrl: '4 semanas (retiro), 6-8 semanas, 4 meses, 6 meses, 1 año y luego anual por 5 años.' },
  concusion: { g: 'Luxaciones', t: 'Concusión', ve: 'Diente sensible a la percusión, sin movilidad ni desplazamiento.', hacer: ['No necesita tratamiento. Controla la vitalidad pulpar.'], ctrl: '4 semanas y 1 año.' },
  subluxacion: { g: 'Luxaciones', t: 'Subluxación', ve: 'Movilidad aumentada sin desplazamiento; puede sangrar el surco.', hacer: ['Por lo general no necesita férula. Si hay mucha molestia, férula flexible pasiva hasta 2 semanas.'], ctrl: '2 semanas, 3 meses, 6 meses y 1 año.' },
  extrusion: { g: 'Luxaciones', t: 'Luxación extrusiva', ve: 'Diente más largo, parcialmente fuera del alvéolo.', hacer: ['Anestesia local, reposiciona suavemente y confirma con radiografía.', 'Férula flexible pasiva por 2 semanas.', 'Ápice cerrado: suele necesitar endodoncia. Ápice abierto: controla, puede revascularizar.'], ctrl: '2 semanas, 4 semanas, 8 semanas, 3 meses, 6 meses, 1 año y anual por 5 años.' },
  lateral: { g: 'Luxaciones', t: 'Luxación lateral', ve: 'Diente desplazado (casi siempre hacia palatino) y trabado; suele haber fractura de la tabla ósea.', hacer: ['Anestesia local; desengancha y reposiciona con los dedos. Confirma con radiografía.', 'Férula flexible pasiva por 4 semanas.', 'Ápice cerrado: suele necesitar endodoncia.'], ctrl: '2 semanas, 4 semanas, 8 semanas, 3 meses, 6 meses, 1 año y anual por 5 años.' },
  intrusion: { g: 'Luxaciones', t: 'Luxación intrusiva', ve: 'Diente hundido dentro del hueso; sonido metálico a la percusión.', hacer: ['Raíz inmadura: se espera que vuelva a erupcionar solo.', 'Raíz madura: requiere reposición (quirúrgica u ortodóntica) y endodoncia.', 'Refiere a especialista lo antes posible.'], ctrl: 'Según el especialista; controles frecuentes el primer año.' },
};

function fractura(c) {
  const grupos = [...new Set(Object.values(LESIONES).map((l) => l.g))];
  c.innerHTML = `<label class="og-sel">Tipo de lesión<select id="les">${grupos.map((g) => `<optgroup label="${g}">${Object.entries(LESIONES).filter(([, l]) => l.g === g).map(([k, l]) => `<option value="${k}">${l.t}</option>`).join('')}</optgroup>`).join('')}</select></label>
  <div id="r"></div>
  <div class="card peq"><b>En todo traumatismo</b>${lista(['Radiografías periapicales (dos angulaciones) y oclusal si sospechas fractura radicular o alveolar.', 'Prueba de sensibilidad pulpar de base (puede salir negativa al inicio sin que haya necrosis).', 'Revisa la vacuna antitetánica si hay herida contaminada.', 'Sospecha maltrato si la historia no coincide con la lesión.', 'Dieta blanda, cepillo suave y clorhexidina 0,12 % por 1 a 2 semanas.', 'En dientes temporales se interviene menos: lo principal es no dañar el germen permanente. Refiere las intrusiones.'])}</div>
  ${fuente('International Association of Dental Traumatology (IADT). Guías 2020: fracturas y luxaciones de dientes permanentes.')}`;
  const s = c.querySelector('#les'), r = c.querySelector('#r');
  const pintar = () => { const l = LESIONES[s.value]; r.innerHTML = `<div class="card og-res"><b>${esc(l.t)}</b><p class="peq"><b>Cómo se ve:</b> ${esc(l.ve)}</p><b class="peq">Qué hacer</b><ol>${l.hacer.map((x) => `<li>${esc(x)}</li>`).join('')}</ol><p class="peq"><b>Controles:</b> ${esc(l.ctrl)}</p></div>`; };
  s.onchange = pintar; pintar();
}

function absceso(c) {
  c.innerHTML = `<div class="card og-res og-rojo"><b>Refiere de inmediato al hospital si hay:</b>${lista(['Hinchazón que baja al cuello o al piso de la boca, o que levanta la lengua', 'Dificultad para tragar, para respirar o para hablar', 'Trismus importante (no puede abrir la boca)', 'Hinchazón que cierra el ojo', 'Fiebre alta, decaimiento marcado o aspecto tóxico', 'Paciente inmunodeprimido (diabetes descompensada, VIH, quimioterapia) con infección que avanza'])}
  <p class="peq">Mientras se coordina el traslado (formulario 053), inicia antibiótico y analgesia y asegura la vía aérea.</p></div>
  <div class="card"><h3 class="og-h">¿Necesita antibiótico?</h3>
  <table class="tabla og-tabla"><thead><tr><th>Situación</th><th>Antibiótico</th><th>Qué hacer</th></tr></thead><tbody>
    <tr><td>Pulpitis (reversible o irreversible)</td><td class="og-no">No</td><td>Tratamiento de la pulpa (pulpotomía, pulpectomía) o extracción, y analgésico.</td></tr>
    <tr><td>Periodontitis apical o necrosis pulpar sin hinchazón</td><td class="og-no">No</td><td>Abre y limpia el conducto, o extrae. Analgésico.</td></tr>
    <tr><td>Absceso localizado, sin fiebre ni malestar</td><td class="og-no">No</td><td>Drena (por el conducto o incisión) o extrae. Analgésico.</td></tr>
    <tr><td>Absceso con fiebre, malestar, ganglios, trismus o hinchazón que se extiende</td><td class="og-si">Sí</td><td>Antibiótico <b>y además</b> el tratamiento del diente (drenaje, endodoncia o extracción). El antibiótico solo no cura.</td></tr>
  </tbody></table>
  <h3 class="og-h">Antibiótico en adultos (cuando está indicado)</h3>
  ${lista(['<b>Primera opción:</b> amoxicilina 500 mg cada 8 horas.', '<b>Alergia a penicilina:</b> azitromicina 500 mg el primer día y luego 250 mg diarios por 4 días; o cefalexina 500 mg cada 6 horas si la alergia no fue grave (sin anafilaxia, angioedema ni urticaria); o clindamicina 300 mg cada 6 horas.', '<b>Si no mejora en 48-72 horas</b> con el diente ya tratado: amoxicilina + metronidazol 500 mg cada 8 horas, o amoxicilina con ácido clavulánico.', '<b>Duración:</b> 3 a 7 días. Revalora al tercer día: suspende 24 horas después de que se resuelvan los síntomas.'])}
  <p class="peq">En niños calcula la dosis por peso en <a href="#/escala?id=dosis">Dosis pediátricas</a>.</p></div>
  ${fuente('American Dental Association (ADA), guía de uso de antibióticos para el dolor y la inflamación dental de origen pulpar y periapical, 2019; MSP Ecuador, Protocolos odontológicos 2014.')}`;
}

function alveolitis(c) {
  c.innerHTML = `<div class="card"><h3 class="og-h">Alveolitis seca</h3>
  <p class="peq"><b>Cómo reconocerla:</b> dolor intenso que se irradia al oído, empieza 2 a 4 días después de la extracción; alvéolo vacío, hueso expuesto grisáceo, sin coágulo; mal olor y mal sabor; casi nunca hay fiebre ni pus.</p>
  <ol><li>Anestesia local si el dolor no permite trabajar.</li><li>Irriga suavemente con suero tibio o clorhexidina 0,12 %. <b>No legrar</b> el hueso.</li><li>Coloca un apósito (gasa yodoformada o pasta de óxido de zinc-eugenol tipo Alvogyl). Cámbialo cada 24 a 72 horas hasta que ceda el dolor.</li><li>Analgesia: ibuprofeno con o sin paracetamol (ver Fármacos).</li><li>No necesita antibiótico de rutina.</li></ol>
  <h3 class="og-h">Alveolitis húmeda (supurada)</h3>
  <p class="peq">Alvéolo con restos, pus y encía inflamada. Irriga, retira restos con cuidado y deja sangrar para formar un nuevo coágulo. Antibiótico solo si hay fiebre, ganglios o celulitis.</p></div>
  <div class="card"><h3 class="og-h">Sangrado después de una extracción</h3>
  <ol><li>Que muerda una gasa doblada con presión firme por 30 minutos, sin mirar a cada rato.</li><li>Si sigue sangrando: anestesia con vasoconstrictor, irriga, retira el coágulo mal formado y ubica el punto que sangra.</li><li>Coloca material hemostático en el alvéolo (esponja de gelatina o celulosa oxidada) y sutura.</li><li>Gasa empapada con ácido tranexámico (ampolla) sobre el alvéolo por 20 a 30 minutos.</li><li>Pregunta por anticoagulantes, antiagregantes, enfermedad del hígado, trastornos de la coagulación o dengue.</li><li>Si no cede o el paciente está pálido, con taquicardia o mareo: refiere de inmediato.</li></ol>
  <p class="peq">Indicaciones al paciente: <a href="#/hojas?t=extraccion">hoja "Después de una extracción"</a>.</p></div>
  ${fuente('MSP Ecuador, Protocolos odontológicos 2014; literatura de cirugía oral (manejo de la osteítis alveolar y la hemorragia posextracción).')}`;
}

// ───────────────────────── FÁRMACOS ─────────────────────────
const FAR = { dolor: 'Dolor', profilaxis: 'Profilaxis (endocarditis)' };
export function farmacos(c, ctx, p, params) {
  const u = sub(params, 'dolor', FAR);
  c.innerHTML = chips('farmacos', FAR, u) + '<div id="u"></div>';
  ({ dolor, profilaxis })[u](c.querySelector('#u'));
}

// Dosis pediátricas por peso para el dolor dental (ADA 2023: ibuprofeno 10 mg/kg c/6-8 h; paracetamol 15 mg/kg c/6 h)
export function dosisDolorNino(peso) {
  const ibu = Math.min(10 * peso, 400), para = Math.min(15 * peso, 1000);
  const ml = (mg, c) => (Math.round((mg / c) * 10) / 10).toLocaleString('es-EC');
  return { ibu: Math.round(ibu), para: Math.round(para), ibu100: ml(ibu, 20), ibu200: ml(ibu, 40), para120: ml(para, 24), para160: ml(para, 32) };
}

function dolor(c) {
  c.innerHTML = `<div class="card"><h3 class="og-h">Adultos</h3>
  ${lista(['<b>Primera opción:</b> ibuprofeno 400 mg cada 6 a 8 horas (máximo 2 400 mg al día).', '<b>Más efectivo para dolor moderado a intenso:</b> ibuprofeno 400 mg + paracetamol 500-1 000 mg juntos, cada 6 a 8 horas.', '<b>Si no puede tomar AINE</b> (úlcera, sangrado, embarazo de 20 semanas o más, enfermedad renal, dengue): paracetamol 500-1 000 mg cada 6 horas (máximo 3-4 g al día).', 'Evita los opioides: no son mejores que la combinación ibuprofeno + paracetamol.', 'El analgésico no reemplaza el tratamiento del diente.'])}</div>
  <form id="f" class="form card"><h3 class="og-h">Niños: dosis por peso</h3>
    <label>Peso (kg)<input name="peso" type="number" step="0.1" min="3" max="80" inputmode="decimal" placeholder="Ej. 20"></label><div id="r"></div>
    <p class="peq">No uses ibuprofeno en menores de 6 meses, con sospecha de dengue o deshidratación. No uses codeína ni tramadol en menores de 12 años.</p></form>
  ${fuente('American Dental Association (ADA), guías de manejo del dolor dental agudo en adultos (2024) y en niños (2023).')}`;
  const f = c.querySelector('#f'), r = c.querySelector('#r');
  f.oninput = () => {
    const w = +formData(f).peso;
    if (!(w >= 3)) { r.innerHTML = ''; return; }
    const d = dosisDolorNino(w);
    r.innerHTML = `<div class="og-dosis"><div><b>Ibuprofeno</b><span>${d.ibu} mg cada 6-8 h</span><small>100 mg/5 mL: ${d.ibu100} mL · 200 mg/5 mL: ${d.ibu200} mL</small></div>
      <div><b>Paracetamol</b><span>${d.para} mg cada 6 h</span><small>120 mg/5 mL: ${d.para120} mL · 160 mg/5 mL: ${d.para160} mL</small></div></div>`;
  };
}

export const PROFILAXIS = [
  ['Vía oral', 'Amoxicilina 2 g', 'Amoxicilina 50 mg/kg'],
  ['Alergia a penicilina (vía oral)', 'Cefalexina 2 g*, o azitromicina o claritromicina 500 mg, o doxiciclina 100 mg', 'Cefalexina 50 mg/kg*, o azitromicina o claritromicina 15 mg/kg, o doxiciclina 2,2 mg/kg (hasta 45 kg)'],
  ['No puede tomar por vía oral', 'Ampicilina 2 g IM/IV, o cefazolina o ceftriaxona 1 g IM/IV', 'Ampicilina 50 mg/kg, o cefazolina o ceftriaxona 50 mg/kg IM/IV'],
];
function profilaxis(c) {
  c.innerHTML = `<div class="card"><h3 class="og-h">¿Quién la necesita?</h3><p class="peq">Solo pacientes de <b>alto riesgo</b> de endocarditis:</p>
  ${lista(['Válvula cardiaca protésica o material protésico usado para reparar una válvula', 'Endocarditis infecciosa previa', 'Cardiopatía congénita cianótica no reparada', 'Cardiopatía congénita reparada con material protésico, durante los primeros 6 meses', 'Cardiopatía congénita reparada con defecto residual junto al material protésico', 'Trasplante cardiaco con enfermedad valvular'])}
  <p class="peq"><b>¿En qué procedimientos?</b> Los que manipulan la encía o la región periapical, o perforan la mucosa: extracciones, profilaxis y raspado, endodoncia que pasa el ápice, biopsias.</p>
  <p class="peq"><b>No hace falta en:</b> anestesia en tejido sano, radiografías, colocar o ajustar aparatos removibles u ortodoncia, caída de dientes temporales, sangrado por golpe en labios o mucosa.</p></div>
  <div class="card"><h3 class="og-h">Dosis única, 30 a 60 minutos antes</h3>
  <table class="tabla og-tabla"><thead><tr><th>Situación</th><th>Adulto</th><th>Niño</th></tr></thead><tbody>${PROFILAXIS.map((f) => `<tr>${f.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table>
  <p class="peq">* No uses cefalosporinas si la alergia a la penicilina fue anafilaxia, angioedema o urticaria. La clindamicina ya no se recomienda para esta profilaxis. Si se olvidó, puede darse hasta 2 horas después del procedimiento.</p></div>
  ${fuente('American Heart Association (AHA), Prevención de la endocarditis por estreptococos del grupo viridans, actualización 2021.')}`;
}

// ───────────────────────── ÍNDICES ─────────────────────────
const IND = { cpi: 'CPI / PSR', oleary: "O'Leary", icdas: 'ICDAS', black: 'Clases de Black' };
export function indicesOdo(c, ctx, p, params) {
  const u = sub(params, 'cpi', IND);
  c.innerHTML = chips('indices', IND, u) + '<div id="u"></div>';
  ({ cpi, oleary, icdas, black })[u](c.querySelector('#u'));
}

export const CPI_COD = { 0: 'Sano', 1: 'Sangrado al sondaje', 2: 'Cálculo o márgenes defectuosos', 3: 'Bolsa de 4-5 mm', 4: 'Bolsa de 6 mm o más', X: 'Sextante excluido' };
export const CPI_TRAT = { 0: 'Sin necesidad de tratamiento: refuerza la prevención.', 1: 'Instrucción de higiene oral.', 2: 'Higiene oral + destartraje y profilaxis; corrige márgenes defectuosos.', 3: 'Higiene oral + destartraje y raspado radicular; revalora.', 4: 'Tratamiento complejo: examen periodontal completo y referencia a periodoncia.' };
export function resultadoCpi(codigos) {
  const v = codigos.filter((x) => x !== '' && x !== 'X').map(Number);
  if (!v.length) return null;
  const max = Math.max(...v);
  return { max, sextantes: v.length, trat: CPI_TRAT[max], cuenta: [0, 1, 2, 3, 4].map((k) => v.filter((x) => x === k).length) };
}
function cpi(c) {
  const sext = [['S1', '18-14'], ['S2', '13-23'], ['S3', '24-28'], ['S6', '48-44'], ['S5', '43-33'], ['S4', '34-38']];
  c.innerHTML = `<form id="f" class="form card"><p class="peq">Sonda OMS (punta de 0,5 mm). Anota el código más alto de cada sextante.</p>
    <div class="og-sext">${sext.map(([k, z]) => `<label>${k} <small>${z}</small><select name="${k}"><option value=""></option>${Object.entries(CPI_COD).map(([n, t]) => `<option value="${n}">${n} · ${t}</option>`).join('')}</select></label>`).join('')}</div>
    <div id="r"></div></form>
  <div class="card peq"><b>Dientes índice (OMS)</b>${lista(['20 años o más: 17, 16, 11, 26, 27, 47, 46, 31, 36, 37.', 'Menores de 20 años: 16, 11, 26, 36, 31, 46 (en menores de 15 no se registran bolsas, solo sangrado y cálculo).'])}
  <b>PSR (sonda con banda de color)</b>${lista(['Código 3: la banda de color queda parcialmente visible (3,5-5,5 mm).', 'Código 4: la banda desaparece (más de 5,5 mm).', 'Agrega * si hay furca, movilidad, problema mucogingival o recesión de 3,5 mm o más.'])}</div>
  ${fuente('OMS, Encuestas de salud bucodental: métodos básicos, 4.ª ed. (1997), Índice periodontal comunitario; AAP/ADA, Periodontal Screening and Recording (PSR).')}`;
  const f = c.querySelector('#f'), r = c.querySelector('#r');
  f.onchange = () => {
    const x = resultadoCpi(Object.values(formData(f)));
    r.innerHTML = x ? `<div class="res-grande"><div>Código más alto: <b>${x.max}</b></div><small>${esc(CPI_TRAT[x.max])}</small></div>` : '';
  };
}

export const olearyPct = (dientes, sup) => dientes > 0 ? Math.round((sup / (dientes * 4)) * 1000) / 10 : null;
function oleary(c) {
  c.innerHTML = `<form id="f" class="form card"><p class="peq">Tiñe con revelador de placa. Revisa 4 caras por diente (mesial, distal, vestibular y lingual o palatina) y cuenta las caras con placa.</p>
    <div class="dos"><label>Dientes presentes<input name="d" type="number" min="1" max="32" inputmode="numeric"></label><label>Caras con placa<input name="s" type="number" min="0" inputmode="numeric"></label></div>
    <div id="r"></div></form>
  ${fuente("O'Leary TJ, Drake RB, Naylor JE. The plaque control record. J Periodontol 1972.")}`;
  const f = c.querySelector('#f'), r = c.querySelector('#r');
  f.oninput = () => {
    const d = formData(f), x = olearyPct(+d.d, +d.s);
    if (x == null || +d.s > +d.d * 4) { r.innerHTML = +d.s > +d.d * 4 ? '<p class="og-err peq">Hay más caras con placa que caras revisadas.</p>' : ''; return; }
    r.innerHTML = `<div class="res-grande"><div><b>${x.toLocaleString('es-EC')} %</b> de caras con placa</div><small>${x <= 20 ? 'Control de placa aceptable (20 % o menos).' : 'Control de placa deficiente: refuerza la técnica de cepillado y vuelve a medir.'} Total revisadas: ${+d.d * 4}.</small></div>`;
  };
}

export const ICDAS = [
  [0, 'Sano', 'Sin cambios en el esmalte después de secar 5 segundos.', 'Prevención: cepillado 2 veces al día con pasta de 1 000-1 450 ppm de flúor.'],
  [1, 'Primer cambio visual en el esmalte', 'Opacidad o mancha que solo se ve con el diente seco.', 'No operatorio: flúor barniz, sellante en fosas y fisuras, higiene y dieta.'],
  [2, 'Cambio visual claro en el esmalte', 'Mancha blanca o marrón que se ve con el diente húmedo.', 'No operatorio: flúor barniz, sellante, control de placa y azúcares.'],
  [3, 'Ruptura localizada del esmalte', 'Microcavidad en esmalte, sin dentina visible.', 'Sellante o tratamiento mínimamente invasivo según la actividad de la lesión.'],
  [4, 'Sombra oscura de la dentina', 'Sombra gris o azulada bajo el esmalte, con o sin ruptura.', 'Evalúa con radiografía; tratamiento mínimamente invasivo o restauración.'],
  [5, 'Cavidad clara con dentina visible', 'Cavidad que expone dentina en menos de la mitad de la superficie.', 'Operatorio: restauración (ionómero de vidrio o resina).'],
  [6, 'Cavidad extensa con dentina visible', 'Cavidad que compromete más de la mitad de la superficie; puede llegar a la pulpa.', 'Operatorio: restauración; valora compromiso pulpar.'],
];
function icdas(c) {
  c.innerHTML = `<div class="og-icdas">${ICDAS.map(([n, t, ve, h]) => `<div class="card og-ic og-ic${n}"><b><span>${n}</span>${esc(t)}</b><p class="peq">${esc(ve)}</p><p class="peq"><b>Qué hacer:</b> ${esc(h)}</p></div>`).join('')}</div>
  <p class="peq">Examina el diente limpio, con buena luz y secado con aire. Además del código, valora si la lesión está activa (opaca, rugosa, en zona de placa) o inactiva (brillante, lisa, dura).</p>
  ${fuente('International Caries Detection and Assessment System (ICDAS II) e International Caries Classification and Management System (ICCMS).')}`;
}

export const BLACK = [
  ['I', 'Fosas y fisuras: caras oclusales de molares y premolares, fosas vestibulares y palatinas de molares, cara palatina de incisivos superiores.'],
  ['II', 'Caras proximales (mesial o distal) de molares y premolares.'],
  ['III', 'Caras proximales de incisivos y caninos, sin tomar el ángulo incisal.'],
  ['IV', 'Caras proximales de incisivos y caninos que incluyen el ángulo incisal.'],
  ['V', 'Tercio gingival (cervical) de las caras vestibular o lingual de cualquier diente.'],
  ['VI', 'Bordes incisales y puntas de cúspides (agregada por Simon).'],
];
function black(c) {
  c.innerHTML = `<div class="card"><table class="tabla og-tabla"><thead><tr><th>Clase</th><th>Dónde está la lesión</th></tr></thead><tbody>${BLACK.map(([k, t]) => `<tr><td><b>${k}</b></td><td>${t}</td></tr>`).join('')}</tbody></table>
  <p class="peq"><b>Superficies en el odontograma:</b> O = oclusal (o I = incisal), M = mesial, D = distal, V = vestibular, L/P = lingual o palatina.</p></div>
  ${fuente('G. V. Black, clasificación de cavidades; clase VI de Simon.')}`;
}

// ───────────────────────── GUÍA RÁPIDA ─────────────────────────
const GUI = { erupcion: 'Erupción', fdi: 'Numeración FDI' };
export function guia(c, ctx, p, params) {
  const u = sub(params, 'erupcion', GUI);
  c.innerHTML = chips('guia', GUI, u) + '<div id="u"></div>';
  ({ erupcion, fdi })[u](c.querySelector('#u'));
}

export const ERUPCION = {
  temporal: [['Incisivo central', '8-12 meses', '6-10 meses'], ['Incisivo lateral', '9-13 meses', '10-16 meses'], ['Canino', '16-22 meses', '17-23 meses'], ['Primer molar', '13-19 meses', '14-18 meses'], ['Segundo molar', '25-33 meses', '23-31 meses']],
  permanente: [['Incisivo central', '7-8 años', '6-7 años'], ['Incisivo lateral', '8-9 años', '7-8 años'], ['Canino', '11-12 años', '9-10 años'], ['Primer premolar', '10-11 años', '10-12 años'], ['Segundo premolar', '10-12 años', '11-12 años'], ['Primer molar', '6-7 años', '6-7 años'], ['Segundo molar', '12-13 años', '11-13 años'], ['Tercer molar', '17-21 años', '17-21 años']],
};
function erupcion(c) {
  const t = (k, tit) => `<div class="card"><h3 class="og-h">${tit}</h3><table class="tabla og-tabla"><thead><tr><th>Diente</th><th>Superior</th><th>Inferior</th></tr></thead><tbody>${ERUPCION[k].map((f) => `<tr>${f.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  c.innerHTML = t('temporal', 'Dientes temporales (de leche)') + t('permanente', 'Dientes permanentes') +
    `<p class="peq">Variaciones de algunos meses son normales. Consulta si no ha salido ningún diente a los 13 meses o si hay mucha diferencia entre un lado y el otro.</p>${fuente('American Dental Association (ADA), tablas de erupción de dientes temporales y permanentes.')}`;
}

const CUAD = { 1: ['superior', 'derecho', 'permanente'], 2: ['superior', 'izquierdo', 'permanente'], 3: ['inferior', 'izquierdo', 'permanente'], 4: ['inferior', 'derecho', 'permanente'], 5: ['superior', 'derecho', 'temporal'], 6: ['superior', 'izquierdo', 'temporal'], 7: ['inferior', 'izquierdo', 'temporal'], 8: ['inferior', 'derecho', 'temporal'] };
const NOM_P = ['incisivo central', 'incisivo lateral', 'canino', 'primer premolar', 'segundo premolar', 'primer molar', 'segundo molar', 'tercer molar'];
const NOM_T = ['incisivo central', 'incisivo lateral', 'canino', 'primer molar', 'segundo molar'];
export function nombreFdi(n) {
  const s = String(n).trim(); if (!/^[1-8][1-8]$/.test(s)) return null;
  const [q, d] = [+s[0], +s[1]], [arc, lado, tipo] = CUAD[q];
  const nom = (tipo === 'temporal' ? NOM_T : NOM_P)[d - 1];
  return nom ? `${nom[0].toUpperCase() + nom.slice(1)} ${arc} ${lado} ${tipo}` : null;
}
function fdi(c) {
  c.innerHTML = `<form id="f" class="form card"><label>Número del diente<input name="n" inputmode="numeric" maxlength="2" placeholder="Ej. 36"></label><div id="r"></div></form>
  <div class="card peq"><b>Cómo se lee</b>${lista(['Primer número = cuadrante. Permanentes: 1 superior derecho, 2 superior izquierdo, 3 inferior izquierdo, 4 inferior derecho. Temporales: 5, 6, 7 y 8 en el mismo orden.', 'Segundo número = diente, contando desde la línea media: 1 incisivo central hasta 8 tercer molar (en temporales hasta 5).', 'Derecho e izquierdo son del paciente.'])}
  <table class="tabla og-tabla og-fdi"><tbody>
    <tr><td>18 17 16 15 14 13 12 11</td><td>21 22 23 24 25 26 27 28</td></tr><tr><td>48 47 46 45 44 43 42 41</td><td>31 32 33 34 35 36 37 38</td></tr>
    <tr><td>55 54 53 52 51</td><td>61 62 63 64 65</td></tr><tr><td>85 84 83 82 81</td><td>71 72 73 74 75</td></tr></tbody></table></div>
  ${fuente('Federación Dental Internacional (FDI), sistema de dos dígitos (ISO 3950).')}`;
  const f = c.querySelector('#f'), r = c.querySelector('#r');
  f.oninput = () => { const v = formData(f).n || ''; const t = nombreFdi(v); r.innerHTML = v.length === 2 ? (t ? `<div class="res-grande"><b>${esc(t)}</b></div>` : '<p class="og-err peq">Ese número no existe en la numeración FDI.</p>') : ''; };
}
