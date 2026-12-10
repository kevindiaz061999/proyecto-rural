// Plantilla + dictado: dictas solo lo que cambia y la plantilla pone lo demás.
// · Signos vitales dictados → reemplazan los "XX" de la plantilla (o se agregan al examen físico).
// · Hallazgos del examen dictados → reemplazan solo la región que nombraste (abdomen, tórax…);
//   las regiones que no mencionas se quedan con el texto normal de la plantilla.
// · Motivo / enfermedad actual / antecedentes dictados → reemplazan esa pestaña.
// · Diagnóstico y plan dictados → se agregan al final de la Evolución.
// Todo sin internet. Devuelve también la lista de lo que cambió, para que el estudiante lo revise.
import { ordenarNota } from './dictado.js';

const sinTildes = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const MAY = (s) => s.toLocaleUpperCase('es-EC');

// Región del examen físico (como está escrita en las plantillas del curso) → palabras que la delatan.
// Cada región tiene subtemas: si dictas solo lo pulmonar, lo cardíaco normal se conserva.
export const REGIONES = [
  ['ESTADO GENERAL', [['consciente', 'conciente', 'orientad', 'lucid', 'hidratad', 'deshidrata', 'estado general', 'febril', 'decaid', 'algico', 'quejumbros', 'irritable']]],
  ['PIEL Y FANERAS', [['piel', 'palidez', 'palido', 'ictericia', 'icteric', 'exantema', 'erupcion', 'lesiones cutaneas', 'petequias', 'cianosis', 'llenado capilar', 'faneras', 'eritema']]],
  ['CABEZA', [['cabeza', 'craneo', 'normocefal', 'fontanela']]],
  ['OJOS', [['ojo', 'conjuntiva', 'esclera', 'pupila', 'parpado', 'secrecion ocular', 'ojeras']]],
  ['OÍDOS', [['oido', 'otoscopia', 'timpan', 'conducto auditivo', 'pabellon', 'otorrea']]],
  ['NARIZ', [['nariz', 'nasal', 'rinorrea', 'cornete', 'fosas nasales', 'aleteo']]],
  ['BOCA Y FARINGE', [['boca', 'faringe', 'faringeo', 'orofaringe', 'amigdala', 'mucosa oral', 'mucosas orales', 'lengua', 'exudado', 'piezas dentales', 'caries', 'labios']]],
  ['CUELLO', [['cuello', 'adenopatia', 'adenomegalia', 'ganglio', 'tiroides', 'yugular']]],
  ['TÓRAX', [
    ['torax', 'pulmon', 'pulmonar', 'murmullo', 'crepitante', 'estertor', 'sibilancia', 'roncus', 'tiraje', 'retraccion', 'campos pulmonares', 'ventilacion', 'expansibilidad', 'disminucion del murmullo'],
    ['corazon', 'cardiac', 'soplo', 'ruidos cardiacos', 'precordio', 'galope', 'arritmi'],
  ]],
  ['MAMAS', [['mama', 'pezon', 'areola', 'secrecion mamaria', 'calostro']]],
  ['ABDOMEN', [
    ['abdomen', 'abdominal', 'epigastri', 'hipocondrio', 'fosa iliaca', 'mesogastrio', 'hipogastrio', 'blando', 'depresible', 'doloroso a la palpacion', 'murphy', 'mcburney', 'blumberg', 'rebote', 'hepatomegalia', 'esplenomegalia', 'visceromegalia', 'ruidos hidroaereos', 'rha', 'distendido', 'timpanico'],
    ['altura uterina', 'fondo uterino', 'frecuencia cardiaca fetal', 'fcf', 'movimientos fetales', 'presentacion cefalica', 'presentacion podalica', 'maniobras de leopold', 'situacion longitudinal', 'utero'],
  ]],
  ['GENITOURINARIO', [['genital', 'genitourinario', 'puno percusion', 'punopercusion', 'vagina', 'vulva', 'cervix', 'cuello uterino', 'especuloscopia', 'tacto vaginal', 'flujo', 'leucorrea', 'testicul', 'escroto', 'prepucio', 'meato']]],
  ['EXTREMIDADES', [['extremidad', 'edema', 'pulsos distales', 'pulsos perifericos', 'miembros', 'fovea', 'varices', 'llenado capilar distal']]],
  ['NEUROLÓGICO', [['neurologic', 'glasgow', 'reflejo', 'fuerza muscular', 'sensibilidad', 'focalidad', 'meningeo', 'rigidez de nuca', 'pares craneales', 'marcha']]],
];

function regionDe(frase) {
  const n = ' ' + sinTildes(frase) + ' ';
  let mejor = null;
  for (const [reg, grupos] of REGIONES) {
    grupos.forEach((g, gi) => {
      for (const k of g) {
        const i = n.indexOf(k);
        if (i >= 0 && (!mejor || i < mejor.i)) mejor = { reg, gi, i };
      }
    });
  }
  return mejor;
}
const grupoDe = (reg, frase) => {
  const n = sinTildes(frase);
  const grupos = REGIONES.find((r) => r[0] === reg)?.[1] || [];
  return grupos.findIndex((g) => g.some((k) => n.includes(k)));
};

// Frases sueltas del examen dictado: "abdomen suave, doloroso en epigastrio. Tórax murmullo conservado…"
function frasesExamen(texto) {
  const partes = texto.split(/(?<=[.;])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
  // "abdomen blando, pulmones con sibilancias": si una frase nombra otra región al inicio de un trozo, se parte en la coma
  const out = [];
  for (const p of partes) {
    let actual = '', rA = null;
    for (const t of p.split(/,\s*/)) {
      const rT = regionDe(t);
      const cambia = actual && rT && rT.i < 25 && rA && (rT.reg !== rA.reg || rT.gi !== rA.gi);
      if (cambia) { out.push(actual); actual = t; rA = rT; }
      else { actual = actual ? actual + ', ' + t : t; rA = rA || rT; }
    }
    if (actual) out.push(actual);
  }
  return out.map((s) => s.replace(/[\s.;,]+$/, ''));
}

// Quita el nombre de la región al inicio ("abdomen: suave" → "SUAVE") porque la plantilla ya lo tiene
function sinEtiqueta(frase, reg) {
  const n = sinTildes(frase);
  const pal = sinTildes(reg).split(/\s+/)[0];
  if (n.startsWith(pal)) return frase.slice(pal.length).replace(/^\s*[:,-]?\s*/, '');
  if (reg === 'TÓRAX' && /^(pulmones|campos pulmonares)\b/.test(n)) return frase;   // "pulmones…" ya es informativo
  return frase;
}

// Reemplaza los "XX" de los signos vitales
function ponerVitales(texto, v) {
  const num = (k) => v[k]?.split(' ')[0];
  let t = texto;
  const reglas = [
    ['TA', /(PRESIÓN ARTERIAL|TENSIÓN ARTERIAL|TA:?)\s*XXX?\/XX\s*MMHG/g, (m, a) => `${a} ${num('TA')} MMHG`],
    ['FC', /FRECUENCIA CARDÍACA XX LPM/g, () => `FRECUENCIA CARDÍACA ${num('FC')} LPM`],
    ['FR', /FRECUENCIA RESPIRATORIA XX RPM/g, () => `FRECUENCIA RESPIRATORIA ${num('FR')} RPM`],
    ['T', /TEMPERATURA XX\.X\s*°C/g, () => `TEMPERATURA ${num('T')} °C`],
    ['SatO2', /SATURACIÓN (?:DE )?O2 XX\s*%/g, () => `SATURACIÓN O2 ${num('SatO2')}%`],
    ['Peso', /PESO XX(?:\.X+)? KG/g, () => `PESO ${num('Peso')} KG`],
    ['Talla', /TALLA X\.XX M\b/g, () => `TALLA ${(num('Talla') / 100).toFixed(2)} M`],
    ['Talla', /TALLA XX CM/g, () => `TALLA ${num('Talla')} CM`],
    ['PC', /PERÍMETRO CEFÁLICO XX CM/g, () => `PERÍMETRO CEFÁLICO ${num('PC')} CM`],
    ['IMC', /IMC XX\.X KG\/M²/g, () => `IMC ${num('IMC')} KG/M²`],
  ];
  const usados = new Set();
  for (const [k, re, f] of reglas) {
    if (!v[k]) continue;
    const nuevo = t.replace(re, f);
    if (nuevo !== t) { usados.add(k); t = nuevo; }
  }
  return { t, usados };
}

const lineaVitales = (v) => 'SIGNOS VITALES: ' + Object.entries(v).map(([k, x]) => `${{ TA: 'PRESIÓN ARTERIAL', FC: 'FRECUENCIA CARDÍACA', FR: 'FRECUENCIA RESPIRATORIA', T: 'TEMPERATURA', SatO2: 'SATURACIÓN O2', Peso: 'PESO', Talla: 'TALLA', PC: 'PERÍMETRO CEFÁLICO', PAbd: 'PERÍMETRO ABDOMINAL', IMC: 'IMC', Glucemia: 'GLUCOSA CAPILAR', Hb: 'HEMOGLOBINA' }[k] || k} ${MAY(x).replace(' %', '%')}`).join(', ') + '.';

// Reemplaza en el examen físico solo las regiones dictadas
function ponerExamen(texto, hallazgos, cambios) {
  const bloques = texto.split(/\n\s*\n/);
  const sueltos = [], dictadoEn = {};
  for (const h of hallazgos) {
    const r = regionDe(h);
    const bi = r ? bloques.findIndex((b) => sinTildes(b).startsWith(sinTildes(r.reg) + ':')) : -1;
    if (bi < 0) { sueltos.push(h); continue; }
    const [etq, ...resto] = bloques[bi].split(':');
    const cuerpo = resto.join(':').trim();
    const nuevo = MAY(sinEtiqueta(h, r.reg)).replace(/\.$/, '');
    // separar el texto normal en oraciones y cambiar solo las del mismo subtema
    const oraciones = cuerpo.split(/(?<=\.)\s+/).filter(Boolean);
    const gDict = grupoDe(r.reg, h);
    const grupos = REGIONES.find((x) => x[0] === r.reg)[1];
    let cuerpoNuevo;
    const previo = dictadoEn[bi];
    if (previo && previo.g === gDict) cuerpoNuevo = previo.texto.replace(/\.$/, '') + ', ' + nuevo + '.';   // ya dictaste algo de esto: se suma
    else if (grupos.length > 1 && gDict >= 0) {
      const idx = oraciones.map((o, i) => (grupoDe(r.reg, o) === gDict ? i : -1)).filter((i) => i >= 0);
      if (idx.length) cuerpoNuevo = oraciones.filter((_, i) => !idx.slice(1).includes(i)).map((o) => (o === oraciones[idx[0]] ? nuevo + '.' : o)).join(' ');
      else cuerpoNuevo = (cuerpo + ' ' + nuevo + '.').trim();
    } else cuerpoNuevo = nuevo + '.';
    bloques[bi] = `${etq}: ${cuerpoNuevo}`;
    dictadoEn[bi] = { g: gDict, texto: cuerpoNuevo };
    if (!cambios.includes(r.reg)) cambios.push(r.reg);
  }
  let out = bloques.join('\n\n');
  if (sueltos.length) { out += `\n\nOTROS HALLAZGOS: ${MAY(sueltos.join('. '))}.`; cambios.push('otros hallazgos'); }
  return out;
}

// Pendientes que el estudiante debe completar: "XX", "X.XX", "G X P X…" y opciones "REFIERE/NIEGA"
export const RE_PENDIENTE = /\((?:O )?(?:DETALLAR|ESPECIFICAR|INDICAR|COLOCAR)[^)]*\)|\bX{1,4}(?:[.\/]X{1,4})*\b|\b[A-ZÁÉÍÓÚÑ]{3,}(?:\s?\/\s?[A-ZÁÉÍÓÚÑ]{3,})+\b/g;
const NO_SON = /^(KG\/M|MMHG|CM\/S)$/;
export function pendientes(texto) {
  return [...texto.matchAll(RE_PENDIENTE)].filter((m) => !NO_SON.test(m[0])).map((m) => ({ i: m.index, largo: m[0].length, txt: m[0] }));
}

/**
 * secciones: [{ titulo, texto }] de la plantilla (ya con los datos del paciente)
 * dictado: texto libre dictado ("motivo… enfermedad actual… signos vitales… examen físico… diagnóstico… plan…")
 * → { secciones, cambios: [{ titulo, que }], dx, vitales }
 */
export function llenarConDictado(secciones, dictado) {
  const r = ordenarNota(dictado, 'medicina');
  const v = Object.fromEntries(r.vitales);
  const out = secciones.map((s) => ({ ...s }));
  const cambios = [];
  const idx = (re) => out.findIndex((s) => re.test(sinTildes(s.titulo)));
  const iMot = idx(/motivo/), iAct = idx(/enfermedad actual/), iEx = idx(/examen/), iAnt = idx(/antecedentes/);
  const iEvo = out.findIndex((s, i) => /evolucion/.test(sinTildes(s.titulo)) && i === out.map((x) => /evolucion/.test(sinTildes(x.titulo))).lastIndexOf(true));
  const anotar = (i, que) => { if (i >= 0) cambios.push({ titulo: out[i].titulo, que }); };

  if (r.sec.motivo && iMot >= 0) { out[iMot].texto = MAY(r.sec.motivo).trim().replace(/\.+$/, ''); anotar(iMot, 'lo que dictaste'); }
  if (r.sec.actual) {
    if (iAct >= 0) { out[iAct].texto = MAY(r.sec.actual); anotar(iAct, 'lo que dictaste'); }
  }
  if (r.sec.antecedentes) {
    if (iAnt >= 0) { out[iAnt].texto = MAY(r.sec.antecedentes); anotar(iAnt, 'lo que dictaste'); }
    else if (iAct >= 0) { out[iAct].texto += `\nANTECEDENTES: ${MAY(r.sec.antecedentes)}`; anotar(iAct, 'antecedentes'); }
  }
  // signos vitales en todas las pestañas que los piden
  if (r.vitales.length) {
    let alguno = false;
    out.forEach((s, i) => {
      const { t, usados } = ponerVitales(s.texto, v);
      if (usados.size) { s.texto = t; alguno = true; anotar(i, 'signos vitales: ' + [...usados].join(', ')); }
    });
    // los dictados que la plantilla no tenía (perímetro abdominal, glucosa, hemoglobina…) se suman a su línea de signos vitales
    const usadosTodos = new Set(cambios.flatMap((c) => (c.que.match(/signos vitales: (.*)/)?.[1] || '').split(', ')));
    const faltan = Object.fromEntries(Object.entries(v).filter(([k]) => !usadosTodos.has(k) && !(k === 'IMC' && !usadosTodos.has('Peso'))));
    if (alguno && Object.keys(faltan).length) {
      const i = out.findIndex((s) => /^SIGNOS VITALES:/m.test(s.texto));
      if (i >= 0) { out[i].texto = out[i].texto.replace(/^(SIGNOS VITALES:[^\n]*?)\.?\s*$/m, (m, a) => a + ', ' + lineaVitales(faltan).replace(/^SIGNOS VITALES: /, '')); anotar(i, 'signos vitales: ' + Object.keys(faltan).join(', ')); }
    }
    if (!alguno && iEx >= 0) { out[iEx].texto = lineaVitales(v) + '\n\n' + out[iEx].texto; anotar(iEx, 'signos vitales'); }
    else if (!alguno) { const i = iEvo >= 0 ? iEvo : out.length - 1; out[i].texto = out[i].texto.replace(/\s+$/, '') + '\n\n' + lineaVitales(v); anotar(i, 'signos vitales'); }
  }
  if (r.sec.examen && iEx < 0) {   // plantillas sin pestaña de examen (PAP, planificación…): va a la evolución
    const i = iEvo >= 0 ? iEvo : out.length - 1;
    out[i].texto = out[i].texto.replace(/\s+$/, '') + '\n\nEXAMEN FÍSICO: ' + MAY(r.sec.examen);
    anotar(i, 'examen físico');
  }
  if (r.sec.examen && iEx >= 0) {
    const regs = [];
    out[iEx].texto = ponerExamen(out[iEx].texto, frasesExamen(r.sec.examen), regs);
    if (regs.length) anotar(iEx, regs.map((x) => x.toLowerCase()).join(', '));
    // "AL EXAMEN FÍSICO PACIENTE PRESENTA (DETALLAR HALLAZGOS)" → lo que dictaste
    out.forEach((s, i) => {
      if (i === iEx || !/\(DETALLAR HALLAZGOS\)/.test(s.texto)) return;
      s.texto = s.texto.replace(/\(DETALLAR HALLAZGOS\)/g, MAY(r.sec.examen).trim().replace(/\.+$/, ''));
      anotar(i, 'hallazgos del examen');
    });
  }
  const cola = [r.sec.dx && `IMPRESIÓN DIAGNÓSTICA: ${MAY(r.sec.dx)}`, r.sec.plan && `PLAN: ${MAY(r.sec.plan)}`].filter(Boolean);
  if (cola.length) {
    const i = iEvo >= 0 ? iEvo : out.length - 1;
    out[i].texto = out[i].texto.replace(/\s+$/, '') + '\n\n' + cola.join('\n');
    anotar(i, [r.sec.dx && 'diagnóstico', r.sec.plan && 'plan'].filter(Boolean).join(' y '));
  }
  // Frases "todo normal" de la plantilla que pueden contradecir lo que dictaste
  const avisos = [];
  if (r.sec.examen || r.vitales.length || r.sec.dx) {
    const NORMAL = /SIN HALLAZGOS PATOL[ÓO]GICOS[^.]*|DENTRO DE PAR[ÁA]METROS NORMALES|EN BUEN ESTADO GENERAL|SIN SIGNOS DE ALARMA|EXAMEN F[ÍI]SICO NORMAL/g;
    out.forEach((s, i) => {
      if (i === iEx) return;
      const vistos = new Set([...s.texto.matchAll(NORMAL)].map((m) => m[0]));
      if (vistos.size) avisos.push({ titulo: s.titulo, frases: [...vistos] });
    });
  }
  // agrupar cambios por pestaña
  const porTab = [];
  for (const c of cambios) { const x = porTab.find((y) => y.titulo === c.titulo); if (x) x.que += '; ' + c.que; else porTab.push({ ...c }); }
  return { secciones: out, cambios: porTab, avisos, dx: r.sec.dx, vitales: r.vitales };
}
