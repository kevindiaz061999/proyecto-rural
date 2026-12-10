// Dictado por voz y escritura rápida.
// · Micrófono en cada cuadro de texto: el audio NO se guarda, solo el texto.
// · Motor: app nativa (reconocedor del teléfono: funciona sin internet si el idioma está descargado),
//   navegador con reconocimiento en el dispositivo (Chrome reciente) o, como respaldo, el del navegador.
// · "Nota rápida por voz": dictas la consulta de corrido y la app la ordena sin internet
//   (secciones, signos vitales, CIE-10 sugerido) para copiarla al PRAS o guardarla en la ficha.
// · Frases rápidas: escribe /efn y se expande el texto completo.
import { listar, obtener, guardar, kv } from './db.js';
import { registrarUso } from './sync.js';
import { esc, toast, modal, hoyISO, edad } from './ui.js';
import { buscarCie, elegirCie } from './cie10.js';

const sinTildes = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const NATIVO = () => window.Capacitor?.isNativePlatform?.() && window.Capacitor?.Plugins?.SpeechRecognition;
const SR = () => window.SpeechRecognition || window.webkitSpeechRecognition;
const IDIOMA = 'es-EC';

// ───────── Motor de reconocimiento ─────────
export function hayDictado() { return !!(NATIVO() || SR()); }

// Comprueba si el navegador puede reconocer voz en el propio dispositivo (Chrome 139+)
async function webLocal() {
  const C = SR();
  if (!C?.available) return null;
  for (const l of [IDIOMA, 'es-419', 'es-ES', 'es-US']) {
    try {
      const st = await C.available({ langs: [l], processLocally: true });
      if (st === 'available') return { lang: l, estado: st };
      if (st === 'downloadable' || st === 'downloading') return { lang: l, estado: st };
    } catch { /* no soportado */ }
  }
  return null;
}

// Devuelve un controlador { detener() }. Llama onParcial(texto) mientras hablas y onFinal(texto) por frase.
export async function escuchar({ onParcial = () => {}, onFinal = () => {}, onEstado = () => {}, onError = () => {} }) {
  let activo = true;
  const P = NATIVO();
  if (P) {
    const perm = await P.checkPermissions().catch(() => ({}));
    if (perm.speechRecognition !== 'granted') {
      const r = await P.requestPermissions().catch(() => ({}));
      if (r.speechRecognition !== 'granted') throw new Error('Permite el micrófono para dictar (Ajustes del teléfono → Rural360).');
    }
    let ultimo = '';
    const confirmar = () => { if (ultimo.trim()) onFinal(ultimo); ultimo = ''; onParcial(''); };
    await P.removeAllListeners().catch(() => {});
    await P.addListener('partialResults', (d) => { ultimo = d.matches?.[0] || ''; onParcial(ultimo); });
    await P.addListener('listeningState', (d) => {
      if (d.status !== 'stopped') return;
      confirmar();
      if (activo) setTimeout(() => activo && arrancar(), 150);   // Android corta tras un silencio: se reanuda solo
      else onEstado('fin');
    });
    const arrancar = () => P.start({ language: IDIOMA, partialResults: true, popup: false, maxResults: 1 })
      .catch((e) => { if (activo && !/no match|7|No speech/i.test(e?.message || '')) { activo = false; onError(e); onEstado('fin'); } else if (activo) setTimeout(() => activo && arrancar(), 300); });
    onEstado('escuchando'); arrancar();
    return { async detener() { activo = false; await P.stop().catch(() => {}); confirmar(); onEstado('fin'); } };
  }
  const C = SR();
  if (!C) throw new Error('Este navegador no reconoce voz. Usa el micrófono del teclado de tu celular.');
  const local = await webLocal();
  if (local?.estado === 'downloadable' || local?.estado === 'downloading') {
    try { C.install?.({ langs: [local.lang], processLocally: true }); } catch { /* se intentará con internet */ }
  }
  if (!local || local.estado !== 'available') {
    if (!navigator.onLine) throw new Error('Sin internet este navegador no puede dictar. Usa el micrófono del teclado (Gboard o el dictado del iPhone funcionan sin internet).');
  }
  let rec;
  const arrancar = () => {
    rec = new C();
    rec.lang = local?.estado === 'available' ? local.lang : IDIOMA;
    rec.continuous = true; rec.interimResults = true;
    if (local?.estado === 'available' && 'processLocally' in rec) rec.processLocally = true;
    rec.onresult = (e) => {
      let parcial = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) onFinal(r[0].transcript); else parcial += r[0].transcript;
      }
      onParcial(parcial);
    };
    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      activo = false;
      onError(new Error(e.error === 'not-allowed' ? 'Permite el micrófono para dictar.' : e.error === 'network' ? 'Sin conexión para dictar. Usa el micrófono del teclado.' : 'Error del dictado: ' + e.error));
    };
    rec.onend = () => { onParcial(''); if (activo) { try { arrancar(); } catch { onEstado('fin'); } } else onEstado('fin'); };
    rec.start();
  };
  arrancar(); onEstado(local?.estado === 'available' ? 'local' : 'escuchando');
  return { detener() { activo = false; try { rec.stop(); } catch { /* ya detenido */ } } };
}

// ───────── Puntuación y comandos dictados ─────────
export function puntuar(t) {
  let s = ' ' + t.trim() + ' ';
  const R = [
    [/\s+(punto y aparte|punto aparte|nuevo p[aá]rrafo)\s+/gi, '.\n'],
    [/\s+(nueva l[ií]nea|siguiente l[ií]nea|salto de l[ií]nea)\s+/gi, '\n'],
    [/\s+punto y coma\s+/gi, '; '],
    [/\s+punto y seguido\s+/gi, '. '],
    [/\s+dos puntos\s+/gi, ': '],
    [/(\d)\s+(punto|coma)\s+(\d)/gi, '$1.$3'],            // 36 punto 5 → 36.5
    [/(\d)\s+sobre\s+(\d)/gi, '$1/$2'],                   // 120 sobre 80 → 120/80
    [/\s+punto(\s+|$)/gi, '. '],
    [/\s+coma\s+/gi, ', '],
    [/\s+abre par[eé]ntesis\s+/gi, ' ('], [/\s+cierra par[eé]ntesis\s*/gi, ') '],
    [/\s+(gui[oó]n)\s+/gi, ' - '],
    [/\s+(signo de )?interrogaci[oó]n\s+/gi, '? '],
    [/\s+por ciento/gi, '%'],
  ];
  for (const [a, b] of R) s = s.replace(a, b);
  s = s.replace(/\s+([.,;:)%?])/g, '$1').replace(/ {2,}/g, ' ').replace(/\n /g, '\n').trim();
  return s;
}
const mayus = (s) => s.replace(/(^|[.?!]\s+|\n)([a-záéíóúñ])/g, (m, a, b) => a + b.toUpperCase());

// Inserta texto en un cuadro donde está el cursor
function insertar(ta, texto) {
  const ini = ta.selectionStart ?? ta.value.length, fin = ta.selectionEnd ?? ta.value.length;
  const antes = ta.value.slice(0, ini), despues = ta.value.slice(fin);
  let t = mayus(puntuar(texto));
  if (!antes.trim() || /[.?!]\s*$|\n\s*$/.test(antes)) t = t.charAt(0).toUpperCase() + t.slice(1);
  const sep = antes && !/[\s(]$/.test(antes) && !/^[.,;:]/.test(t) ? ' ' : '';
  ta.value = antes + sep + t + despues;
  const pos = (antes + sep + t).length;
  ta.setSelectionRange(pos, pos);
  ta.dispatchEvent(new Event('input', { bubbles: true }));
}

// ───────── Micrófono en cada cuadro de texto ─────────
let sesion = null;
const MIC = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5"/></svg>';

async function alternar(ta, btn) {
  if (sesion) { const era = sesion.ta; await sesion.ctrl.detener(); if (era === ta) return; }
  const burbuja = document.createElement('div');
  burbuja.className = 'dictar-burbuja'; burbuja.textContent = 'Escuchando… habla con naturalidad';
  btn.after(burbuja);
  btn.classList.add('on'); btn.setAttribute('aria-label', 'Detener dictado');
  const fin = () => { btn.classList.remove('on'); btn.setAttribute('aria-label', 'Dictar'); burbuja.remove(); sesion = null; };
  try {
    const ctrl = await escuchar({
      onParcial: (t) => { burbuja.textContent = t || 'Escuchando…'; },
      onFinal: (t) => insertar(ta, t),
      onEstado: (e) => { if (e === 'fin') fin(); if (e === 'local') burbuja.textContent = 'Escuchando (en el teléfono, sin internet)…'; },
      onError: (e) => { toast(e.message, 'error'); fin(); },
    });
    sesion = { ta, ctrl };
    ta.focus({ preventScroll: true });
  } catch (e) { fin(); ayudaDictado(e.message); }
}

export function ayudaDictado(motivo = '') {
  modal(`<h2>🎙️ Dictar sin internet</h2>
  ${motivo ? `<p class="aviso">${esc(motivo)}</p>` : ''}
  <p>El micrófono del teclado de tu celular también escribe por ti en cualquier cuadro de texto:</p>
  <ul class="lista-ayuda">
    <li><b>Android (Gboard):</b> toca el 🎤 del teclado. Para usarlo sin internet: Ajustes de Gboard → Dictado por voz → Reconocimiento de voz sin conexión → descarga <b>Español (Latinoamérica)</b>.</li>
    <li><b>iPhone:</b> toca el 🎤 del teclado. Ajustes → General → Teclado → activa <b>Dictado</b>. En iPhone XS o más nuevo funciona sin internet.</li>
  </ul>
  <p class="muted peq">Di “punto”, “coma”, “nueva línea” o “punto y aparte” para puntuar. “120 sobre 80” se escribe 120/80.</p>
  <button class="btn" data-cerrar>Entendido</button>`);
}

// Pone el botón 🎙️ en los cuadros de texto que aparezcan dentro de root
export function conDictado(root) {
  if (!root || root._dictado) return;
  root._dictado = true;
  const poner = (ta) => {
    if (ta._mic || ta.dataset.sinDictado !== undefined || ta.readOnly || ta.disabled) return;
    ta._mic = true;
    const w = document.createElement('span'); w.className = 'dictar-wrap';
    ta.parentNode.insertBefore(w, ta); w.appendChild(ta);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'dictar-btn'; b.innerHTML = MIC; b.setAttribute('aria-label', 'Dictar');
    b.onclick = (e) => { e.preventDefault(); hayDictado() ? alternar(ta, b) : ayudaDictado(); };
    w.appendChild(b);
  };
  const barrer = () => root.querySelectorAll('textarea').forEach(poner);
  barrer();
  new MutationObserver(barrer).observe(root, { childList: true, subtree: true });
  root.addEventListener('input', expandirAtajo, true);
  atajos().then((a) => { cacheAtajos = a; }).catch(() => {});
}
// Detener el dictado al cambiar de pantalla
window.addEventListener('hashchange', () => sesion?.ctrl.detener());

// ───────── Frases rápidas ( /efn → texto ) ─────────
export const ATAJOS_BASE = {
  sv: 'TA: __/__ mmHg · FC: __ lpm · FR: __ rpm · T: __ °C · SatO2: __ % · Peso: __ kg · Talla: __ cm',
  alarma: 'Se explican signos de alarma; se indica acudir de inmediato a la unidad si presenta: ',
  control: 'Se agenda control en __ días o antes si presenta signos de alarma.',
  ref: 'Se refiere a __ con formulario 053 por __. Paciente estable al momento de la referencia.',
  cons: 'Se brinda consejería sobre ',
};
export async function atajos() { return { ...ATAJOS_BASE, ...((await kv.get('atajos')) || {}) }; }
let cacheAtajos = null;
window.addEventListener('rural360:atajos', () => { cacheAtajos = null; });
async function expandirAtajo(e) {
  const ta = e.target;
  if (!(ta instanceof HTMLTextAreaElement) || e.inputType !== 'insertText' || !/^[\s.,]$/.test(e.data || '')) return;
  const pos = ta.selectionStart, antes = ta.value.slice(0, pos - 1);
  const m = antes.match(/(?:^|\s)\/([a-z0-9ñ]{1,15})$/i);
  if (!m) return;
  cacheAtajos ||= await atajos();
  const txt = cacheAtajos[m[1].toLowerCase()];
  if (!txt) return;
  const ini = pos - 1 - m[1].length - 1;
  const resto = ta.value.slice(pos - 1), fin = /\s$/.test(txt) ? resto.slice(1) : resto;
  ta.value = ta.value.slice(0, ini) + txt + fin;
  const p = ini + txt.length + (/\s$/.test(txt) ? 0 : 1);
  ta.setSelectionRange(p, p);
}

// ───────── Ordenar una nota dictada (sin internet) ─────────
const SECCIONES = {
  medicina: [
    ['motivo', 'Motivo de consulta', ['motivo de consulta', 'motivo de la consulta', 'acude por', 'consulta por']],
    ['actual', 'Enfermedad actual', ['enfermedad actual', 'cuadro clinico', 'historia de la enfermedad']],
    ['antecedentes', 'Antecedentes', ['antecedentes']],
    ['examen', 'Examen físico', ['examen fisico', 'al examen', 'exploracion fisica']],
    ['dx', 'Impresión diagnóstica', ['impresion diagnostica', 'diagnosticos', 'diagnostico']],
    ['plan', 'Plan', ['plan de tratamiento', 'plan terapeutico', 'plan', 'tratamiento', 'indicaciones']],
  ],
  enfermeria: [
    ['s', 'S — Subjetivo', ['subjetivo', 'refiere', 'paciente manifiesta']],
    ['o', 'O — Objetivo', ['objetivo', 'se observa', 'al examen']],
    ['a', 'A — Análisis (diagnóstico enfermero)', ['analisis', 'diagnostico enfermero', 'diagnostico de enfermeria']],
    ['p', 'P — Planificación', ['planificacion', 'plan']],
    ['i', 'I — Intervenciones', ['intervenciones', 'intervencion', 'se realiza', 'se administra']],
    ['e', 'E — Evaluación', ['evaluacion']],
  ],
  odontologia: [
    ['motivo', 'Motivo de consulta', ['motivo de consulta', 'motivo', 'acude por']],
    ['actual', 'Enfermedad actual', ['enfermedad actual']],
    ['examen', 'Examen estomatognático', ['examen estomatognatico', 'examen bucal', 'examen intraoral', 'examen clinico', 'al examen']],
    ['dx', 'Diagnóstico', ['diagnosticos', 'diagnostico']],
    ['proc', 'Procedimiento realizado', ['procedimiento realizado', 'procedimiento', 'se realiza']],
    ['plan', 'Indicaciones', ['indicaciones', 'plan', 'tratamiento']],
  ],
};

const VITALES = [
  ['TA', /(?:presi[oó]n arterial|tensi[oó]n arterial|presi[oó]n|tensi[oó]n|\bta\b|\bpa\b)\s*(?:de|es|en)?\s*:?\s*(\d{2,3})\s*(?:\/|sobre|con)\s*(\d{2,3})(?:\s*(?:mmhg|mil[ií]metros de mercurio))?/i, (m) => `${m[1]}/${m[2]} mmHg`],
  ['FC', /(?:frecuencia card[ií]aca|\bfc\b|pulso)\s*(?:de|es|en)?\s*:?\s*(\d{2,3})(?:\s*(?:lpm|latidos(?: por minuto)?|por minuto))?/i, (m) => `${m[1]} lpm`],
  ['FR', /(?:frecuencia respiratoria|\bfr\b)\s*(?:de|es|en)?\s*:?\s*(\d{1,2})(?:\s*(?:rpm|respiraciones(?: por minuto)?|por minuto))?/i, (m) => `${m[1]} rpm`],
  ['T', /(?:temperatura|\bt\b)\s*(?:de|es|en)?\s*:?\s*(\d{2}(?:[.,]\d)?)(?:\s*(?:°c|grados(?: cent[ií]grados)?))?/i, (m) => `${m[1].replace(',', '.')} °C`],
  ['SatO2', /(?:saturaci[oó]n(?: de ox[ií]geno)?|sat\s*o2|sato2)\s*(?:de|es|en)?\s*:?\s*(\d{2,3})\s*(?:%|por ciento)?/i, (m) => `${m[1]} %`],
  ['Peso', /(?:peso)\s*(?:de|es|en)?\s*:?\s*(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:kg|kilos|kilogramos)?/i, (m) => `${m[1].replace(',', '.')} kg`],
  ['Talla', /(?:talla|estatura|longitud)\s*(?:de|es|en)?\s*:?\s*(\d(?:[.,]\d{1,2})|\d{2,3}(?:[.,]\d)?)\s*(?:cm|cent[ií]metros|m|metros)?/i, (m) => { const v = Number(m[1].replace(',', '.')); return `${v < 3 ? Math.round(v * 100) : v} cm`; }],
  ['PC', /(?:per[ií]metro cef[aá]lico|\bpc\b)\s*(?:de|es|en)?\s*:?\s*(\d{2}(?:[.,]\d)?)\s*(?:cm|cent[ií]metros)?/i, (m) => `${m[1].replace(',', '.')} cm`],
  ['PAbd', /(?:per[ií]metro abdominal|circunferencia abdominal|cintura)\s*(?:de|es|en)?\s*:?\s*(\d{2,3}(?:[.,]\d)?)\s*(?:cm|cent[ií]metros)?/i, (m) => `${m[1].replace(',', '.')} cm`],
  ['Hb', /(?:hemoglobina|\bhb\b)\s*(?:de|es|en)?\s*:?\s*(\d{1,2}(?:[.,]\d)?)\s*(?:g\/dl|gramos)?/i, (m) => `${m[1].replace(',', '.')} g/dL`],
  ['Glucemia', /(?:glucemia|glicemia|glucosa)(?: capilar)?\s*(?:de|es|en)?\s*:?\s*(\d{2,3})\s*(?:mg\/dl|miligramos)?/i, (m) => `${m[1]} mg/dL`],
];

export function ordenarNota(texto, carrera = 'medicina') {
  const defs = SECCIONES[carrera] || SECCIONES.medicina;
  let t = puntuar(texto);
  // signos vitales: se extraen de cualquier parte
  const vitales = [];
  for (const [k, re, f] of VITALES) {
    const g = new RegExp(re.source, 'gi'); let m, ult = null;
    while ((m = g.exec(t))) ult = m;
    if (ult) { vitales.push([k, f(ult)]); t = t.replace(ult[0], ' '); }
  }
  t = t.replace(/(signos vitales|constantes vitales)\s*:?\s*/gi, ' ').replace(/[ ,;]+([.\n])/g, '$1').replace(/\.(?:\s*\.)+/g, '.').replace(/ {2,}/g, ' ');
  // cortar por palabras clave (la primera aparición de cada sección)
  const n = sinTildes(t); const cortes = [];
  for (const [k, , claves] of defs) {
    let mejor = -1, largo = 0;
    for (const c of claves) {
      const re = new RegExp(`(^|[\\s.,;:\\n])${c.replace(/ /g, '\\s+')}\\b\\s*:?`, 'i');
      const m = re.exec(n);
      if (!m) continue;
      const pos = m.index + m[1].length, l = m[0].length - m[1].length;
      if (mejor < 0 || pos < mejor || (pos === mejor && l > largo)) { mejor = pos; largo = l; }
    }
    if (mejor >= 0 && !cortes.some((c) => Math.abs(c.i - mejor) < 3)) cortes.push({ k, i: mejor, largo });
  }
  cortes.sort((a, b) => a.i - b.i);
  const sec = Object.fromEntries(defs.map(([k]) => [k, '']));
  const limpiar = (s) => mayus(s.replace(/^[\s.,;:]+|[\s,;:]+$/g, '').trim()).replace(/([^.?!])$/, '$1.');
  const inicio = t.slice(0, cortes[0]?.i ?? t.length);
  if (inicio.trim()) sec[defs[carrera === 'enfermeria' ? 0 : 1][0]] = limpiar(inicio);   // lo dicho al inicio = enfermedad actual / subjetivo
  cortes.forEach((c, j) => {
    const trozo = t.slice(c.i + c.largo, cortes[j + 1]?.i ?? t.length);
    if (trozo.trim()) sec[c.k] = (sec[c.k] ? sec[c.k] + ' ' : '') + limpiar(trozo);
  });
  for (const k in sec) if (sec[k] === '.') sec[k] = '';
  // IMC si hay peso y talla
  const peso = Number(vitales.find((v) => v[0] === 'Peso')?.[1].split(' ')[0]), talla = Number(vitales.find((v) => v[0] === 'Talla')?.[1].split(' ')[0]);
  if (peso && talla > 40) vitales.push(['IMC', `${(peso / (talla / 100) ** 2).toFixed(1)} kg/m²`]);
  const dxK = defs.find(([k]) => k === 'dx')?.[0];   // enfermería: el diagnóstico enfermero (NANDA) no lleva CIE-10
  return { defs, sec, vitales, dx: dxK ? sec[dxK] : '' };
}

// Frases del diagnóstico → sugerencias del CIE-10 local
// Cómo se dicen en consulta los diagnósticos más comunes del primer nivel → código CIE-10 (OMS)
const COMUNES = [
  [/faringoamigdalitis|amigdalitis/, 'J039'], [/faringitis/, 'J029'], [/rinofaringitis|resfriado|catarro comun|gripe comun/, 'J00'],
  [/hipertension arterial|\bhta\b|hipertension esencial/, 'I10'], [/diabetes (mellitus )?tipo 2|\bdm2\b|diabetes mellitus no insulino/, 'E119'],
  [/diarrea aguda|enfermedad diarreica|\beda\b|gastroenteritis/, 'A09'], [/infeccion (de vias |del tracto )?urinari|\bivu\b/, 'N390'],
  [/parasitosis/, 'B829'], [/gastritis aguda/, 'K291'], [/gastritis/, 'K297'], [/dispepsia/, 'K30'], [/lumbalgia|lumbago/, 'M545'], [/cefalea/, 'R51'],
  [/conjuntivitis/, 'H109'], [/otitis media/, 'H669'], [/neumonia/, 'J189'], [/bronquitis aguda/, 'J209'], [/anemia/, 'D649'],
  [/dermatitis/, 'L309'], [/vaginosis|vaginitis/, 'N760'], [/infeccion respiratoria alta|\bira\b/, 'J069'],
];
export async function sugerirCie(dx) {
  const base = sinTildes(dx).replace(/\.$/, '');
  const frases = base.split(/[,;.]|\s+y\s+|\s+mas\s+/).filter((s) => s.trim().length > 3);
  const out = [];
  const agregar = (x) => { if (x && !out.some((o) => o.c === x.c)) out.push(x); };
  for (const f of frases.slice(0, 5)) {
    const comun = COMUNES.find(([re]) => re.test(f));
    if (comun) { agregar((await buscarCie(comun[1], 1))[0]); }
    const limpia = f.replace(/\b(de|del|la|el|los|las|con|sin|por|leve|moderada?|severa?|aguda?|cronica?|probable|descartar)\b/g, ' ').trim();
    let r = await buscarCie(limpia, 15);
    if (!r.length) { const ps = limpia.split(/\s+/).filter((p) => p.length > 4); if (ps.length) r = await buscarCie(ps.sort((a, b) => b.length - a.length)[0], 15); }
    // el que menos palabras agrega a lo que dijiste (evita "herpética", "en el embarazo"… si no lo dijiste)
    const dichas = new Set(f.split(/\s+/));
    const extra = (x) => sinTildes(x.d).split(/[^a-z]+/).filter((w) => w.length > 3 && !dichas.has(w)).length;
    // perinatales (P) y del embarazo (O) solo si lo dijiste
    const perinatal = /recien nacido|neonat|perinatal/.test(base), obst = /embaraz|gestante|gestacion|puerper|parto|obstetr/.test(base);
    r = r.filter((y) => /^[A-Z]\d{2}/.test(y.c) && (perinatal || y.c[0] !== 'P') && (obst || y.c[0] !== 'O')).sort((a, b) => extra(a) - extra(b) || a.c.length - b.c.length).slice(0, 3);
    for (let x of r) {
      // el PRAS pide 4 caracteres: J03 → J03.9 "no especificada" si existe
      if (x.c.length === 3) { const sub = (await buscarCie(x.c, 30)).filter((y) => y.c.length === 4); x = sub.find((y) => y.c.endsWith('9')) || sub[0] || x; }
      agregar(x);
    }
  }
  return out.slice(0, 9);
}

// ───────── Pantalla: Nota rápida por voz ─────────
const nombreP = (p) => p ? `${p.nombres || ''} ${p.apellidos || ''}`.trim() : '';
async function copiar(t) {
  try { await navigator.clipboard.writeText(t); }
  catch { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); }
  toast('Copiado: pégalo en el PRAS');
}
const EJEMPLO = {
  medicina: '“Motivo de consulta dolor abdominal. Enfermedad actual paciente refiere dolor en epigastrio de tres días… Signos vitales presión 120 sobre 80, frecuencia cardíaca 78, temperatura 36 punto 8, saturación 96. Examen físico abdomen suave, doloroso en epigastrio… Diagnóstico gastritis aguda. Plan omeprazol 20 mg cada día por 14 días…”',
  enfermeria: '“Subjetivo paciente refiere dolor en herida… Objetivo presión 110 sobre 70, temperatura 37… Análisis dolor agudo relacionado con… Planificación… Intervenciones se realiza curación… Evaluación…”',
  odontologia: '“Motivo de consulta dolor en molar inferior derecho. Examen bucal caries profunda en pieza 46… Diagnóstico caries de la dentina. Procedimiento realizado restauración con resina… Indicaciones…”',
};

export async function vistaNotaVoz(root, ctx, params) {
  const car = ctx.perfil?.carrera || 'medicina';
  const pid = params.get('paciente') || '';
  const pacientes = (await listar('pacientes')).sort((a, b) => nombreP(a).localeCompare(nombreP(b)));
  const p = pid ? await obtener('pacientes', pid) : null;
  const clave = 'notaVoz:' + (pid || 'libre');
  const borrador = (await kv.get(clave)) || '';
  registrarUso('nota-voz');
  root.innerHTML = `
  <h1>🎙️ Nota rápida por voz</h1>
  <p class="muted">Dicta la atención de corrido. La app la ordena en secciones, saca los signos vitales y te sugiere el CIE-10, sin internet. El audio no se guarda.</p>
  <label class="form">Paciente<select id="pac"><option value="">Sin paciente (solo copiar al PRAS)</option>${pacientes.map((x) => `<option value="${x.id}" ${x.id === pid ? 'selected' : ''}>${esc(nombreP(x))}${x.fecha_nac ? ' · ' + esc(edad(x.fecha_nac)) : ''}</option>`).join('')}</select></label>
  <div class="voz-panel card">
    <button type="button" class="voz-mic" id="mic" aria-label="Empezar a dictar">${MIC.replace(/18/g, '34')}</button>
    <div><b id="voz-est">Toca el micrófono y habla</b><p class="muted peq" id="voz-parcial">Di el nombre de cada parte: ${car === 'enfermeria' ? 'subjetivo, objetivo, análisis, planificación, intervenciones, evaluación' : car === 'odontologia' ? 'motivo de consulta, examen bucal, diagnóstico, procedimiento realizado, indicaciones' : 'motivo de consulta, enfermedad actual, signos vitales, examen físico, diagnóstico, plan'}.</p></div>
  </div>
  <label class="form">Lo que dictaste (puedes corregirlo o escribir)<textarea id="txt" rows="9" data-sin-dictado placeholder="${esc(EJEMPLO[car] || EJEMPLO.medicina)}">${esc(borrador)}</textarea></label>
  <div class="botones"><button class="btn btn-cta" id="ordenar">✨ Ordenar nota</button>${car === 'medicina' ? '<button class="btn btn-borde" id="a-plantilla">📝 Llenar una plantilla</button>' : ''}<button class="btn btn-borde" id="limpiar">Borrar</button><button class="btn btn-borde" id="ayuda">❓ Sin internet</button></div>
  <div id="res"></div>
  <details class="card" id="frases"><summary><b>⚡ Frases rápidas</b> <small class="muted">escribe /clave y un espacio</small></summary><div id="frases-c"></div></details>`;

  const ta = root.querySelector('#txt'), est = root.querySelector('#voz-est'), parcial = root.querySelector('#voz-parcial'), mic = root.querySelector('#mic');
  const guardarBorrador = () => kv.set(clave, ta.value);
  ta.addEventListener('input', guardarBorrador);
  root.querySelector('#pac').onchange = (e) => ctx.navegar(`#/nota-voz${e.target.value ? '?paciente=' + e.target.value : ''}`, true);
  root.querySelector('#ayuda').onclick = () => ayudaDictado();
  root.querySelector('#limpiar').onclick = () => { if (!ta.value || confirm('¿Borrar el dictado?')) { ta.value = ''; guardarBorrador(); root.querySelector('#res').innerHTML = ''; } };
  let ctrl = null;
  const parar = () => { mic.classList.remove('on'); est.textContent = 'Toca el micrófono y habla'; ctrl = null; };
  mic.onclick = async () => {
    if (ctrl) { await ctrl.detener(); return parar(); }
    if (!hayDictado()) return ayudaDictado();
    try {
      ta.setSelectionRange(ta.value.length, ta.value.length);
      ctrl = await escuchar({
        onParcial: (t) => { parcial.textContent = t || '…'; },
        onFinal: (t) => { insertar(ta, t); guardarBorrador(); },
        onEstado: (e) => { if (e === 'fin') parar(); else est.textContent = e === 'local' ? '● Escuchando (en el teléfono)' : '● Escuchando… toca para terminar'; },
        onError: (e) => { toast(e.message, 'error'); parar(); },
      });
      mic.classList.add('on');
    } catch (e) { parar(); ayudaDictado(e.message); }
  };

  // Lo dictado llena una plantilla del curso: lo que no dijiste queda como en la plantilla
  root.querySelector('#a-plantilla')?.addEventListener('click', async () => {
    if (ctrl) { await ctrl.detener(); parar(); }
    if (!ta.value.trim()) return toast('Dicta o escribe la nota primero', 'error');
    const { PLANTILLAS } = await import('./contenido.js');
    modal(`<h2>📝 ¿Qué plantilla llenar?</h2><p class="muted peq">Lo que dictaste reemplaza solo lo que nombraste; el resto queda como en la plantilla.</p>
      <div class="lista-plantillas">${PLANTILLAS.map((x) => `<button class="btn btn-borde btn-bloque" data-pl="${x.id}">${esc(x.nombre)}</button>`).join('')}</div>
      <button class="btn-link" data-cerrar>Cancelar</button>`, {
      onMount: (m, cerrar) => m.querySelectorAll('[data-pl]').forEach((b) => b.onclick = async () => {
        await kv.set('plantillaVoz:desdeNota', ta.value);
        cerrar(); ctx.navegar(`#/plantilla?id=${b.dataset.pl}&voz=1${pid ? '&paciente=' + pid : ''}`);
      }),
    });
  });

  root.querySelector('#ordenar').onclick = async () => {
    if (ctrl) { await ctrl.detener(); parar(); }
    if (!ta.value.trim()) return toast('Dicta o escribe la nota primero', 'error');
    const r = ordenarNota(ta.value, car);
    const sug = r.dx ? await sugerirCie(r.dx) : [];
    const res = root.querySelector('#res');
    res.innerHTML = `
    ${r.vitales.length ? `<section class="bloque"><div class="bloque-tit"><h2 class="peq">Signos vitales</h2></div><textarea data-k="vitales" rows="2">${esc(r.vitales.map(([k, v]) => `${k}: ${v}`).join(' · '))}</textarea></section>` : ''}
    ${r.defs.map(([k, tit]) => `<section class="bloque plantilla-sec"><div class="bloque-tit"><h2 class="peq">${esc(tit)}</h2><button class="btn btn-sm btn-borde" data-copiar="${k}">📋 Copiar</button></div>
      <textarea data-k="${k}" rows="${Math.min(10, Math.max(2, Math.ceil((r.sec[k] || '').length / 42)))}" placeholder="(no lo dictaste)">${esc(r.sec[k] || '')}</textarea></section>`).join('')}
    <section class="bloque"><h2 class="peq">CIE-10 ${sug.length ? 'sugerido (revísalo)' : car === 'enfermeria' ? '(opcional: el del diagnóstico médico)' : ''}</h2><div class="cie-chips">
      ${sug.map((x, i) => `<label class="cie-chip"><input type="checkbox" value="${esc(x.c)}" ${i === 0 ? 'checked' : ''}><span><b>${esc(x.c)}</b> ${esc(x.d)}</span></label>`).join('') || (car === 'enfermeria' ? '' : '<p class="muted peq">Di “diagnóstico …” para que te sugiera códigos.</p>')}
    </div><button type="button" class="btn btn-sm btn-borde" id="cie-buscar" style="margin-top:.5rem">🔎 Buscar otro diagnóstico</button></section>
    <div class="botones"><button class="btn btn-borde" id="todo">📋 Copiar todo para el PRAS</button>${p ? '<button class="btn" id="guardar">✅ Guardar atención en la ficha</button>' : ''}</div>
    <p class="muted peq">Revisa siempre el texto antes de pegarlo: el reconocimiento de voz puede confundir palabras y dosis.</p>`;
    const val = (k) => res.querySelector(`[data-k="${k}"]`)?.value.trim() || '';
    const cies = () => [...res.querySelectorAll('.cie-chip input:checked')].map((c) => c.value);
    const notaFinal = () => [val('vitales') && `SIGNOS VITALES: ${val('vitales')}`, ...r.defs.map(([k, tit]) => val(k) && `${tit.toUpperCase()}:\n${val(k)}`)].filter(Boolean).join('\n\n') + (cies().length ? `\n\nCIE-10: ${cies().join(', ')}` : '');
    res.querySelectorAll('[data-copiar]').forEach((b) => b.onclick = () => copiar(val(b.dataset.copiar)));
    res.querySelector('#todo').onclick = () => copiar(notaFinal());
    res.querySelector('#cie-buscar').onclick = async () => {
      const x = await elegirCie(); if (!x) return;
      res.querySelector('.cie-chips').insertAdjacentHTML('beforeend', `<label class="cie-chip"><input type="checkbox" value="${esc(x.c)}" checked><span><b>${esc(x.c)}</b> ${esc(x.d)}</span></label>`);
    };
    res.querySelector('#guardar')?.addEventListener('click', async () => {
      const cie10 = cies();
      if (!cie10.length && car !== 'enfermeria') return toast('Marca al menos un CIE-10', 'error');
      const ahora = new Date().toTimeString().slice(0, 5);
      if (car === 'enfermeria') {   // queda como nota SOAPIE en la ficha
        await guardar('registros', { paciente_id: p.id, tipo: 'soapie', fecha: hoyISO(), datos: { origen: 'voz', hora: ahora, s: val('s'), o: [val('vitales'), val('o')].filter(Boolean).join(' · '), a: val('a'), p: val('p'), i: val('i'), e: val('e'), texto: notaFinal(), cie10 } });
      } else {
        await guardar('registros', { paciente_id: p.id, tipo: 'consulta', fecha: hoyISO(), datos: { origen: 'voz', plantilla: 'Nota por voz', nota: notaFinal(), cie10, vitales: Object.fromEntries(r.vitales) } });
      }
      await kv.set(clave, '');
      registrarUso('consulta');
      toast('Atención guardada'); ctx.navegar('#/seguimiento?id=' + p.id);
    });
    res.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Frases rápidas: las de base + las tuyas
  const pintarFrases = async () => {
    const mias = (await kv.get('atajos')) || {};
    const todas = { ...ATAJOS_BASE, ...mias };
    root.querySelector('#frases-c').innerHTML = `
      <ul class="lista frases-lista">${Object.entries(todas).map(([k, v]) => `<li><code>/${esc(k)}</code> <span>${esc(v)}</span>${k in mias ? `<button class="btn-link" data-borrar="${esc(k)}">quitar</button>` : ''}</li>`).join('')}</ul>
      <form id="fnueva" class="form"><div class="dos"><label>Clave<input name="k" required pattern="[a-z0-9ñ]{1,15}" placeholder="efn" autocapitalize="none"></label><label>Texto<input name="v" required placeholder="Examen físico: …"></label></div><button class="btn btn-sm">Agregar frase</button></form>`;
    root.querySelectorAll('[data-borrar]').forEach((b) => b.onclick = async () => { delete mias[b.dataset.borrar]; await kv.set('atajos', mias); window.dispatchEvent(new Event('rural360:atajos')); pintarFrases(); });
    root.querySelector('#fnueva').onsubmit = async (e) => {
      e.preventDefault(); const f = e.target;
      mias[f.k.value.toLowerCase()] = f.v.value; await kv.set('atajos', mias); window.dispatchEvent(new Event('rural360:atajos'));
      toast('Frase guardada: escribe /' + f.k.value.toLowerCase()); pintarFrases();
    };
  };
  pintarFrases();
}
