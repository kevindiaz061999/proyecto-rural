// Formularios del MSP: se usan los archivos oficiales tal cual (www/formatos/MSP_xxx.xlsx).
// La app solo escribe los datos en las casillas en blanco y marca (X) en las opciones; el formato,
// la nomenclatura, los bordes y los dibujos no se tocan. El Word y el PDF reproducen la misma cuadrícula.
import { listar, obtener, guardar } from './db.js';
import { registrarUso } from './sync.js';
import { esc, toast, hoyISO, edad, compartirArchivo } from './ui.js';
import { ordenarNota, sugerirCie } from './dictado.js';
import { zip } from './xlsx.js';
import { cargarJsPDF } from './documentos.js';

export const FORMULARIOS = {
  '001': { n: 'Admisión y alta / egreso', g: 'adm' },
  '002': { n: 'Consulta externa — anamnesis y examen físico', g: 'cons' },
  '003': { n: 'Hospitalización — anamnesis y examen físico', g: 'hosp' },
  '005': { n: 'Evolución y prescripciones', g: 'hosp' },
  '006': { n: 'Epicrisis', g: 'hosp' },
  '007': { n: 'Interconsulta — solicitud e informe', g: 'cons' },
  '008': { n: 'Emergencia', g: 'emerg' },
  '010A': { n: 'Laboratorio clínico — solicitud', g: 'lab' },
  '010B': { n: 'Laboratorio clínico — informe / resultados', g: 'lab' },
  '012A': { n: 'Imagenología — solicitud', g: 'lab' },
  '012B': { n: 'Imagenología — informe', g: 'lab' },
  '013A': { n: 'Anatomía patológica / histopatología — solicitud', g: 'lab' },
  '013B': { n: 'Anatomía patológica — informe', g: 'lab' },
  '016': { n: 'Atención inmediata al recién nacido', g: 'mat' },
  '017': { n: 'Protocolo quirúrgico', g: 'hosp' },
  '018': { n: 'Evaluación preanestésica', g: 'hosp' },
  '018A': { n: 'Registro transanestésico', g: 'hosp' },
  '019': { n: 'Cuidados postanestésicos', g: 'hosp' },
  '020': { n: 'Constantes vitales y balance hídrico', g: 'enf' },
  '022': { n: 'Administración de medicamentos', g: 'enf' },
  '024': { n: 'Consentimiento informado', g: 'cons' },
  '033': { n: 'Odontología', g: 'odo' },
  '038': { n: 'Trabajo social — evaluación y evolución', g: 'cons' },
  '051': { n: 'Historia clínica materna perinatal (CLAP)', g: 'mat' },
  '053': { n: 'Referencia, derivación, contrarreferencia y referencia inversa', g: 'cons' },
  '054': { n: 'Concentrado de laboratorio', g: 'lab' },
  '055': { n: 'Concentrado de exámenes especiales', g: 'lab' },
  'ANEXO-2': { n: 'Atención prehospitalaria', g: 'emerg' },
  'EPI-1': { n: 'Notificación individual de vigilancia epidemiológica', g: 'emerg' },
};
const GRUPOS = { cons: 'Consulta, interconsulta y referencia', emerg: 'Emergencia, prehospitalaria y vigilancia', mat: 'Materno y recién nacido', enf: 'Enfermería', odo: 'Odontología', lab: 'Laboratorio, imagen y patología', hosp: 'Hospitalización y quirófano', adm: 'Admisión' };
const RECOM = { medicina: ['002', '053', '010A', '024', '008', '051', 'EPI-1'], enfermeria: ['020', '022', '005', '016', '053', 'EPI-1'], odontologia: ['033', '053', '024', '012A', '010A'] };
const nomK = (k) => k.replace('ANEXO-', 'Anexo ');

// ───────── Leer el archivo oficial ─────────
const dec = new TextDecoder(), enc = new TextEncoder();
async function inflar(u8) {
  if (typeof DecompressionStream === 'undefined') throw new Error('sin-descompresion');
  const s = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
async function unzip(buf) {
  const u = new Uint8Array(buf), dv = new DataView(buf), out = [];
  let e = u.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  let p = dv.getUint32(e + 16, true);
  for (let i = 0, n = dv.getUint16(e + 10, true); i < n; i++) {
    const met = dv.getUint16(p + 10, true), tam = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true);
    const nombre = dec.decode(u.subarray(p + 46, p + 46 + nl)), lo = dv.getUint32(p + 42, true);
    p += 46 + nl + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
    if (nombre.endsWith('/')) continue;
    const ini = lo + 30 + dv.getUint16(lo + 26, true) + dv.getUint16(lo + 28, true), raw = u.subarray(ini, ini + tam);
    out.push({ nombre, datos: met === 0 ? raw.slice() : await inflar(raw) });
  }
  return out;
}
const parse = (s) => new DOMParser().parseFromString(s, 'application/xml');
const tags = (el, t) => [...el.getElementsByTagName(t)];
const colN = (letras) => [...letras].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
const refRC = (ref) => { const m = /^([A-Z]+)(\d+)$/.exec(ref); return [Number(m[2]), colN(m[1])]; };
const dir = (p) => p.slice(0, p.lastIndexOf('/') + 1);
const resolver = (base, t) => { if (t.startsWith('/')) return t.slice(1); const o = []; for (const s of (dir(base) + t).split('/')) s === '..' ? o.pop() : o.push(s); return o.join('/'); };
const relaciones = (files, path) => {
  const f = files.get(dir(path) + '_rels/' + path.slice(dir(path).length) + '.rels');
  return f ? Object.fromEntries(tags(parse(dec.decode(f)), 'Relationship').map((r) => [r.getAttribute('Id'), resolver(path, r.getAttribute('Target'))])) : {};
};

const cache = new Map();
async function plantilla(k) {
  if (cache.has(k)) return cache.get(k);
  const res = await fetch(`formatos/MSP_${k}.xlsx`);
  if (!res.ok) throw new Error('no-formato');
  const lista = await unzip(await res.arrayBuffer());
  const files = new Map(lista.map((f) => [f.nombre, f.datos]));
  const txt = (n) => dec.decode(files.get(n));
  const sst = files.has('xl/sharedStrings.xml') ? tags(parse(txt('xl/sharedStrings.xml')), 'si').map((si) => tags(si, 't').map((t) => t.textContent).join('')) : [];
  const st = parse(txt('xl/styles.xml'));
  const fonts = tags(st, 'font').map((f) => ({ b: f.getElementsByTagName('b').length > 0, sz: Number(f.getElementsByTagName('sz')[0]?.getAttribute('val') || 10) }));
  const fills = tags(st, 'fill').map((f) => f.getElementsByTagName('fgColor')[0]?.getAttribute('rgb')?.slice(-6) || '');
  const borders = tags(st, 'border').map((b) => !!b.getElementsByTagName('left')[0]?.getAttribute('style'));
  const xfs = tags(st.getElementsByTagName('cellXfs')[0], 'xf').map((xf) => {
    const al = xf.getElementsByTagName('alignment')[0];
    return { ...fonts[+xf.getAttribute('fontId') || 0], fill: fills[+xf.getAttribute('fillId') || 0], borde: borders[+xf.getAttribute('borderId') || 0], h: al?.getAttribute('horizontal') || 'left' };
  });
  const wbPath = 'xl/workbook.xml', wbRels = relaciones(files, wbPath);
  const hojas = tags(parse(txt(wbPath)), 'sheet').map((sh) => {
    const path = wbRels[sh.getAttribute('r:id')], doc = parse(txt(path));
    const anchos = Array(12).fill(8.43);
    for (const c of tags(doc, 'col')) for (let i = +c.getAttribute('min'); i <= +c.getAttribute('max'); i++) if (i <= 12) anchos[i - 1] = +c.getAttribute('width');
    const altos = {}, celdas = {};
    for (const r of tags(doc, 'row')) {
      altos[+r.getAttribute('r')] = +(r.getAttribute('ht') || 15);
      for (const c of tags(r, 'c')) {
        const ref = c.getAttribute('r'), t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0];
        let texto = null;
        if (t === 's' && v) texto = sst[+v.textContent] ?? '';
        else if (t === 'inlineStr') texto = tags(c, 't').map((z) => z.textContent).join('');
        else if (v) texto = v.textContent;
        celdas[ref] = { ref, s: +(c.getAttribute('s') || 0), texto };
      }
    }
    const merges = tags(doc, 'mergeCell').map((m) => { const [a, b] = m.getAttribute('ref').split(':'); const [r1, c1] = refRC(a), [r2, c2] = refRC(b || a); return { r1, c1, r2, c2 }; });
    const filasN = Math.max(...Object.keys(altos).map(Number));
    // dibujo oficial (odontograma, mapa corporal, gráficas…)
    let img = null;
    const dr = doc.getElementsByTagName('drawing')[0];
    if (dr) {
      const dPath = relaciones(files, path)[dr.getAttribute('r:id')], d = dPath && files.get(dPath) && parse(txt(dPath));
      const from = d?.getElementsByTagName('xdr:from')[0], ext = d?.getElementsByTagName('xdr:ext')[0], blip = d?.getElementsByTagName('a:blip')[0];
      const media = blip && relaciones(files, dPath)[blip.getAttribute('r:embed')];
      if (from && ext && media && files.get(media)) img = { r: +from.getElementsByTagName('xdr:row')[0].textContent + 1, c: +from.getElementsByTagName('xdr:col')[0].textContent, cx: +ext.getAttribute('cx'), cy: +ext.getAttribute('cy'), datos: files.get(media) };
    }
    // cuadrícula: celdas ancla con su ancho (las tapadas por una combinación se saltan)
    const filas = [];
    for (let r = 1; r <= filasN; r++) {
      const fila = [];
      for (let c = 0; c < 12; c++) {
        const m = merges.find((z) => r >= z.r1 && r <= z.r2 && c >= z.c1 && c <= z.c2);
        if (m && (m.r1 !== r || m.c1 !== c)) continue;
        const ref = String.fromCharCode(65 + c) + r;
        fila.push({ ref, r, c, span: m ? m.c2 - m.c1 + 1 : 1, ...(celdas[ref] || { s: 0, texto: null }) });
      }
      filas.push({ r, ht: altos[r] || 15, celdas: fila });
    }
    // casillas para llenar: texto vacío, con su nombre oficial en la celda de arriba
    const encima = (ref) => { const [r, c] = refRC(ref); return celdas[String.fromCharCode(65 + c) + (r - 1)]?.texto || ''; };
    const slots = [], opciones = [];
    for (const f of filas) for (const c of f.celdas) {
      if (c.texto === '') slots.push({ ...c, label: encima(c.ref), ht: f.ht, dibujo: !!img && img.r === c.r });
      else if (c.texto && c.texto.includes('( )')) opciones.push({ ...c, label: encima(c.ref), items: c.texto.split('( )').map((z) => z.trim()).filter(Boolean) });
    }
    return { nombre: sh.getAttribute('name'), path, anchos, filas, slots, opciones, img, xml: txt(path) };
  });
  const T = { k, lista, xfs, hojas };
  cache.set(k, T);
  return T;
}

// ───────── Llenado automático por el nombre oficial de cada casilla ─────────
const sexoTxt = (s) => ({ F: 'Mujer', M: 'Hombre', f: 'Mujer', m: 'Hombre' })[s] || s || '';
const VMAP = { TA: 'ta', FC: 'fc', FR: 'fr', T: 'temp', SatO2: 'sat', Peso: 'peso', Talla: 'talla', IMC: 'imc', Glucemia: 'glucemia', Hb: 'hb', PC: 'pc', PAbd: 'pabd' };
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
const une = (...xs) => xs.filter(Boolean).join(' ');

export async function desdeTexto(texto, carrera = 'medicina') {
  const r = ordenarNota(texto, ['enfermeria', 'odontologia'].includes(carrera) ? carrera : 'medicina');
  const s = r.sec, v = {};
  if (carrera === 'enfermeria') Object.assign(v, { actual: s.s, examen: s.o, dx: s.a, plan: une(s.p, s.i), evolucion: s.e });
  else Object.assign(v, { motivo: s.motivo, actual: s.actual, antecedentes: s.antecedentes, examen: s.examen, dx: s.dx, plan: s.plan, proc: s.proc });
  for (const [k, val] of r.vitales) if (VMAP[k]) v[VMAP[k]] = val;
  if (r.dx && carrera !== 'enfermeria') {
    try { const c = await sugerirCie(r.dx); if (c.length) v.dx = `${r.dx.replace(/\.$/, '')} (CIE-10: ${c[0].c})`; } catch { /* sin CIE local */ }
  }
  return Object.fromEntries(Object.entries(v).filter(([, z]) => z));
}
async function ultimaConsulta(pid) {
  const regs = (await listar('registros')).filter((r) => r.paciente_id === pid && !r.deleted && ['consulta', 'soapie'].includes(r.tipo)).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || (b.updated_at || '').localeCompare(a.updated_at || ''));
  return regs[0] || null;
}
const cieRegistro = (r) => (r?.datos?.cie10 || []).map((c) => (typeof c === 'string' ? c : `${c.codigo || c.c || ''} ${c.desc || c.d || ''}`.trim())).filter(Boolean);

const vitalesTxt = (d) => [d.ta && `TA ${d.ta}`, d.fc && `FC ${d.fc}`, d.fr && `FR ${d.fr}`, d.temp && `T ${d.temp}`, d.sat && `SatO2 ${d.sat}`, d.peso && `Peso ${d.peso}`, d.talla && `Talla ${d.talla}`, d.imc && `IMC ${d.imc}`, d.glucemia && `Glucemia ${d.glucemia}`].filter(Boolean).join(' · ');
// examen físico de la 002 (reverso): cada frase a su casilla oficial
const TORAX = /t[oó]rax|pulm[oó]n|pulmonar|murmullo|estertor|sibilan|coraz[oó]n|card[ií]|soplo|abdom|peristal|hep[aá]t|espl[eé]n|depresible|mama/i;
const EXTR = /extremidad|miembro|columna|neurol|glasgow|reflej|pulsos|edema|marcha|fuerza|sensibilidad|genital|tacto/i;
function partirExamen(ex = '') {
  const o = { cab: [], tor: [], ext: [] };
  for (const f of ex.split(/(?<=\.)\s+/).filter(Boolean)) (TORAX.test(f) ? o.tor : EXTR.test(f) ? o.ext : o.cab).push(f);
  return { cab: o.cab.join(' '), tor: o.tor.join(' '), ext: o.ext.join(' ') };
}
const REGLAS = [
  [/^UNIDAD OPERATIVA$/, (d) => d.unidad], [/^PARROQUIA$/, (d) => d.parroquia], [/^CANTON$/, (d) => d.canton], [/^PROVINCIA$/, (d) => d.provincia],
  [/^N.{0,3}HCU$/, (d) => d.hcu], [/^APELLIDOS$/, (d) => d.apellidos], [/^NOMBRES$/, (d) => d.nombres], [/^CEDULA$/, (d) => d.cedula],
  [/^SEXO$/, (d) => d.sexo], [/^EDAD$/, (d) => d.edad], [/^FECHA \/ HORA$/, (d) => une(d.fecha, d.hora)],
  [/^NOMBRE Y APELLIDOS$/, (d) => d.prof_nombre], [/^CARGO \/ ESPECIALIDAD$/, (d) => d.prof_cargo], [/^CEDULA \/ REG\. MSP$/, (d) => d.prof_doc],
  [/^FECHA DE (ADMISION|EMISION|INGRESO)$|^FECHA DEL ESTUDIO$|^TURNO \/ FECHA/, (d) => d.fecha],
  [/^AUTOIDENTIFICACION ETNICA$/, (d) => d.etnia], [/^GESTA \/ PARTOS/, (d) => d.formula], [/^FUM \/ FPP/, (d) => d.fum && `FUM: ${d.fum}`],
  [/^MOTIVO DE (CONSULTA|INGRESO|ATENCION)/, (d) => d.motivo],
  [/ENFERMEDAD ACTUAL|^SIGNOS, SINTOMAS PRINCIPALES|^SUBJETIVO \(S\)/, (d) => d.actual],
  [/^RESUMEN DEL CUADRO CLINICO|^CUADRO CLINICO ACTUAL|^RESUMEN CLINICO QUE JUSTIFICA|^RESUMEN CLINICO, PROCEDIMIENTOS/, (d) => une(d.motivo, d.actual)],
  [/^ANTECEDENTES PATOLOGICOS FAMILIARES/, (d) => d.ant_fam],
  [/^ANTECEDENTES/, (d) => d.antecedentes],
  [/^REVISION ACTUAL/, (d) => d.revision],
  [/^PRESION ARTERIAL/, (d) => d.ta], [/^FRECUENCIA CARDIACA/, (d) => d.fc], [/^FRECUENCIA RESPIRATORIA/, (d) => d.fr],
  [/^TEMPERATURA \(/, (d) => d.temp], [/^SATO2/, (d) => d.sat], [/^PESO \(KG\) \/ TALLA/, (d) => [d.peso, d.talla, d.imc].filter(Boolean).join(' / ')],
  [/^SIGNOS VITALES/, (d) => vitalesTxt(d)],
  [/^OBJETIVO \(O\)|^EXAMEN FISICO, SIGNOS VITALES/, (d) => une(vitalesTxt(d) && vitalesTxt(d) + '.', d.examen)],
  [/^CABEZA, OJOS/, (d) => partirExamen(d.examen).cab], [/^TORAX, CARDIO/, (d) => partirExamen(d.examen).tor], [/^EXTREMIDADES, COLUMNA/, (d) => partirExamen(d.examen).ext],
  [/^EXAMEN FISICO (COMPLETO|REGIONAL)|^HALLAZGOS RELEVANTES DE EXAMENES|^EXAMEN DE LABIOS|^VALORACION ABCDE/, (d) => d.examen],
  [/^PLANES DIAGNOSTICOS|^IMPRESION|^PROCEDIMIENTO|POSTOPERATORIO|ANATOMOPATOLOGICO/, () => ''],
  [/^PLAN TERAPEUTICO|^PLAN DIAGNOSTICO Y TERAPEUTICO|^INDICACIONES, MEDICACION|^PROCEDIMIENTOS REALIZADOS Y PLAN|^TRATAMIENTO RECOMENDADO|^FARMACOTERAPIA|^PROCEDIMIENTOS Y (TRATAMIENTO|MEDICACION)|^PLAN DE PARTO|^TRATAMIENTO ADMINISTRADO PREVIO/, (d) => une(d.proc, d.plan)],
  [/DIAGNOSTIC|^ANALISIS \(A\)/, (d) => d.dx],
];
const valorPara = (label, d) => { const L = norm(label); for (const [re, fn] of REGLAS) if (re.test(L)) return fn(d) || ''; return ''; };

// ───────── Descargas ─────────
const xe = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// val: { '0!A9': 'texto' } · marcas: { '0!A7': 'Primera' }
function textoCelda(c, hi, val, marcas) {
  const key = `${hi}!${c.ref}`;
  if (c.texto === '') return val[key] || '';
  if (marcas[key]) return c.texto.replace(`( ) ${marcas[key]}`, `(X) ${marcas[key]}`);
  return c.texto ?? '';
}
const lineasNecesarias = (texto, anchoUnid, sz) => { const cpl = Math.max(8, Math.floor(anchoUnid * 1.55 * 8 / sz)); return String(texto).split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / cpl)), 0); };

export function xlsxLleno(T, val, marcas) {
  const nuevos = new Map();
  T.hojas.forEach((h, hi) => {
    let s = h.xml; const altos = {};
    const poner = (c, texto) => {
      s = s.replace(new RegExp(`<c r="${c.ref}"(?=[ />])[^>]*?(?:/>|>[\\s\\S]*?</c>)`), `<c r="${c.ref}" s="${c.s}" t="inlineStr"><is><t xml:space="preserve">${xe(texto)}</t></is></c>`);
    };
    for (const c of h.slots) {
      const v = val[`${hi}!${c.ref}`]; if (!v) continue;
      poner(c, v);
      const ancho = h.anchos.slice(c.c, c.c + c.span).reduce((a, b) => a + b, 0), sz = T.xfs[c.s]?.sz || 8;
      const alto = lineasNecesarias(v, ancho, sz) * sz * 1.3 + 4;
      if (alto > c.ht) altos[c.r] = Math.max(altos[c.r] || 0, Math.ceil(alto));
    }
    for (const c of h.opciones) if (marcas[`${hi}!${c.ref}`]) poner(c, textoCelda(c, hi, val, marcas));
    for (const [r, ht] of Object.entries(altos)) {
      s = s.replace(new RegExp(`<row r="${r}"(?=[ >])[^>]*>`), (tag) => {
        let t = / ht="/.test(tag) ? tag.replace(/ ht="[^"]*"/, ` ht="${ht}"`) : tag.replace(/>$/, ` ht="${ht}">`);
        if (!/customHeight=/.test(t)) t = t.replace(/>$/, ' customHeight="1">');
        return t;
      });
    }
    nuevos.set(h.path, enc.encode(s));
  });
  return zip(T.lista.map((f) => ({ nombre: f.nombre, datos: nuevos.get(f.nombre) || f.datos })));
}

const pxCol = (w) => Math.trunc(w * 7 + 5);
export function docxLleno(T, val, marcas) {
  const DISP = 11906 - 2 * 567, imgs = [];
  const cuerpo = T.hojas.map((h, hi) => {
    const pxs = h.anchos.map(pxCol), f = DISP / (pxs.reduce((a, b) => a + b, 0) * 15);
    const tw = pxs.map((p) => Math.round(p * 15 * f));
    const filas = h.filas.map((fl) => `<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="${Math.round(fl.ht * 20)}" w:hRule="atLeast"/></w:trPr>${fl.celdas.map((c) => {
      const st = T.xfs[c.s] || {}, ancho = tw.slice(c.c, c.c + c.span).reduce((a, b) => a + b, 0);
      const texto = textoCelda(c, hi, val, marcas);
      let dibujo = '';
      const contenido = texto ? String(texto).split('\n').map((l, i) => `<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>${st.b ? '<w:b/>' : ''}<w:sz w:val="${Math.round((st.sz || 8) * 2)}"/></w:rPr>${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${xe(l)}</w:t></w:r>`).join('') : '';
      if (h.img && h.img.r === c.r && h.img.c === c.c) {
        imgs.push(h.img.datos); const n = imgs.length;
        const cx = Math.round(h.img.cx * f), cy = Math.round(h.img.cy * f);
        dibujo = `<w:p><w:pPr><w:spacing w:before="40" w:after="40" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Dibujo ${n}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="dibujo${n}.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rImg${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
      }
      const borde = ['top', 'left', 'bottom', 'right'].map((b) => (st.borde ? `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="000000"/>` : `<w:${b} w:val="nil"/>`)).join('');
      const jc = { center: 'center', right: 'right' }[st.h] || 'left';
      return `<w:tc><w:tcPr><w:tcW w:w="${ancho}" w:type="dxa"/>${c.span > 1 ? `<w:gridSpan w:val="${c.span}"/>` : ''}<w:tcBorders>${borde}</w:tcBorders>${st.fill && st.fill !== 'FFFFFF' ? `<w:shd w:val="clear" w:color="auto" w:fill="${st.fill}"/>` : ''}<w:vAlign w:val="${c.texto === '' ? 'top' : 'center'}"/></w:tcPr><w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="228" w:lineRule="auto"/><w:jc w:val="${jc}"/></w:pPr>${contenido}</w:p>${dibujo}</w:tc>`;
    }).join('')}</w:tr>`).join('');
    return `${hi ? '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' : ''}<w:tbl><w:tblPr><w:tblW w:w="${tw.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="15" w:type="dxa"/><w:left w:w="45" w:type="dxa"/><w:bottom w:w="15" w:type="dxa"/><w:right w:w="45" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${tw.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${filas}</w:tbl>`;
  }).join('');
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${cuerpo}<w:p><w:pPr><w:spacing w:after="0"/></w:pPr></w:p><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="567" w:right="567" w:bottom="567" w:left="567" w:header="300" w:footer="300" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const A = (nombre, s) => ({ nombre, datos: typeof s === 'string' ? enc.encode(s) : s });
  return zip([
    A('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
    A('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    A('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${imgs.map((_, i) => `<Relationship Id="rImg${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/dibujo${i + 1}.png"/>`).join('')}</Relationships>`),
    A('word/document.xml', doc),
    ...imgs.map((d, i) => A(`word/media/dibujo${i + 1}.png`, d)),
  ], 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}

const aDataURL = (u8) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(new Blob([u8], { type: 'image/png' })); });
export async function pdfLleno(T, val, marcas) {
  const { jsPDF } = await cargarJsPDF();
  const doc = new jsPDF({ unit: 'mm', format: 'a4' }), W = 210, H = 297, m = 8, PT = 0.3528;
  const limpio = (t) => String(t ?? '').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/→/g, '->').replace(/₂/g, '2').replace(/²/g, '2');
  for (const [hi, h] of T.hojas.entries()) {
    if (hi) doc.addPage();
    const pxs = h.anchos.map(pxCol), f = (W - 2 * m) / pxs.reduce((a, b) => a + b, 0);
    const xs = [m]; pxs.forEach((p) => xs.push(xs[xs.length - 1] + p * f));
    let y = m;
    for (const fl of h.filas) {
      const piezas = fl.celdas.map((c) => {
        const st = T.xfs[c.s] || {}, w = xs[c.c + c.span] - xs[c.c], sz = st.sz || 8;
        doc.setFont('helvetica', st.b ? 'bold' : 'normal'); doc.setFontSize(sz);
        const t = limpio(textoCelda(c, hi, val, marcas)), ls = t ? doc.splitTextToSize(t, w - 1.4) : [];
        return { c, st, w, sz, ls, alto: ls.length * sz * PT * 1.18 + 1.2 };
      });
      const alto = Math.max(fl.ht * PT, ...piezas.filter((z) => z.ls.length).map((z) => z.alto));
      if (y + alto > H - m) { doc.addPage(); y = m; }
      for (const { c, st, w, sz, ls } of piezas) {
        const x0 = xs[c.c];
        if (st.fill && st.fill !== 'FFFFFF') { doc.setFillColor(parseInt(st.fill.slice(0, 2), 16), parseInt(st.fill.slice(2, 4), 16), parseInt(st.fill.slice(4), 16)); doc.rect(x0, y, w, alto, 'F'); }
        if (st.borde) { doc.setDrawColor(0); doc.setLineWidth(0.2); doc.rect(x0, y, w, alto); }
        if (ls.length) {
          doc.setFont('helvetica', st.b ? 'bold' : 'normal'); doc.setFontSize(sz);
          doc.setTextColor(0, 0, 0);
          const th = ls.length * sz * PT * 1.18, ty = c.texto === '' && ls.length > 1 ? y + sz * PT + 0.6 : y + (alto - th) / 2 + sz * PT * 0.95;
          const al = st.h === 'center' ? 'center' : st.h === 'right' ? 'right' : 'left';
          doc.text(ls, al === 'center' ? x0 + w / 2 : al === 'right' ? x0 + w - 0.7 : x0 + 0.7, ty, { align: al, lineHeightFactor: 1.18 });
        }
        if (h.img && h.img.r === c.r && h.img.c === c.c) {
          const iw = h.img.cx / 9525 * f, ih = h.img.cy / 9525 * f, k = Math.min(1, (w - 1) / iw, (alto - 1.2) / ih);
          doc.addImage(await aDataURL(h.img.datos), 'PNG', x0 + 0.5, y + 0.6, iw * k, ih * k);
        }
      }
      y += alto;
    }
  }
  return doc.output('blob');
}

// ───────── Vistas ─────────
export async function vistaFormularios(root, ctx, params) {
  registrarUso('formularios');
  const carrera = ctx.perfil?.carrera || 'medicina', pid = params.get('paciente') || '';
  const q = (params.get('q') || '').toLowerCase();
  const tarjeta = (k) => `<a class="herr listo fm-card" href="#/formulario?f=${k}${pid ? '&paciente=' + pid : ''}"><b class="fm-num">${nomK(k)}</b><span>${esc(FORMULARIOS[k].n)}</span></a>`;
  const todos = Object.keys(FORMULARIOS);
  const recom = (RECOM[carrera] || []).filter((k) => FORMULARIOS[k]);
  const filtro = (k) => !q || (k + ' ' + nomK(k) + ' ' + FORMULARIOS[k].n).toLowerCase().includes(q);
  root.innerHTML = `<h1>📑 Formularios MSP</h1>
    <p class="muted peq">Son los <b>formatos oficiales sin cambios</b>. La app solo escribe los datos del paciente en sus casillas para que lo imprimas en <b>Excel</b>, <b>Word</b> o <b>PDF</b>.</p>
    <input id="q" type="search" placeholder="Buscar: 053, epicrisis, consentimiento…" value="${esc(q)}">
    ${!q ? `<section class="bloque"><h2 class="peq">Los que más usarás</h2><div class="herrs">${recom.map(tarjeta).join('')}</div></section>` : ''}
    ${Object.entries(GRUPOS).map(([g, nom]) => { const ks = todos.filter((k) => FORMULARIOS[k].g === g && filtro(k)); return ks.length ? `<section class="bloque"><h2 class="peq">${nom}</h2><div class="herrs">${ks.map(tarjeta).join('')}</div></section>` : ''; }).join('')}`;
  const inp = root.querySelector('#q');
  inp.oninput = () => { clearTimeout(inp._t); inp._t = setTimeout(() => ctx.navegar(`#/formularios?q=${encodeURIComponent(inp.value)}${pid ? '&paciente=' + pid : ''}`, true), 350); };
  if (q) { inp.focus(); inp.setSelectionRange(q.length, q.length); }
}

export async function vistaFormulario(root, ctx, params) {
  const k = params.get('f');
  if (!FORMULARIOS[k]) return ctx.navegar('#/formularios', true);
  registrarUso('form:' + k);
  const perfil = ctx.perfil || {}, carrera = perfil.carrera || 'medicina';
  const pid = params.get('paciente') || '';
  root.innerHTML = '<p class="muted">Abriendo el formato oficial…</p>';
  let T;
  try { T = await plantilla(k); } catch (e) {
    console.error(e);
    root.innerHTML = `<a href="#/formularios" class="volver">← Formularios</a><p class="card">No se pudo abrir el formato. ${e.message === 'sin-descompresion' ? 'Actualiza el navegador o el sistema del celular.' : 'Revisa tu conexión y vuelve a intentarlo.'}</p>`;
    return;
  }
  const pacientes = (await listar('pacientes')).filter((z) => !z.deleted).sort((a, b) => (a.apellidos || '').localeCompare(b.apellidos || ''));
  const p = pid ? await obtener('pacientes', pid) : null;
  const ult = p ? await ultimaConsulta(p.id) : null;
  const ahora = new Date();
  const cargo = { medicina: 'Médico/a rural', enfermeria: 'Enfermero/a rural', odontologia: 'Odontólogo/a rural' }[carrera] || 'Profesional rural';
  const base = {
    unidad: perfil.unidad_salud || '', parroquia: perfil.parroquia || '', canton: perfil.canton || '', provincia: perfil.provincia || '',
    apellidos: p?.apellidos || '', nombres: p?.nombres || '', cedula: p?.cedula || '', hcu: p?.hcu || p?.cedula || '',
    sexo: sexoTxt(p?.sexo), edad: p?.fecha_nac ? edad(p.fecha_nac) : '', fecha: hoyISO().split('-').reverse().join('/'),
    hora: `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`,
    prof_nombre: perfil.nombre || '', prof_cargo: cargo, prof_doc: [perfil.cedula, perfil.registro_profesional].filter(Boolean).join(' / '),
    etnia: p?.d_etnia || '', fum: p?.d_fum ? p.d_fum.split('-').reverse().join('/') : '',
    formula: p?.d_gestas ? `G${p.d_gestas || 0} P${p.d_partos || 0} C${p.d_cesareas || 0} A${p.d_abortos || 0}` : '',
    antecedentes: p ? [p.d_hta && 'Hipertensión arterial', p.d_dm && 'Diabetes mellitus', p.d_erc && 'Enfermedad renal crónica', p.d_cardiopatia && 'Cardiopatía'].filter(Boolean).join(', ') : '',
  };
  const hojaHtml = (h, hi) => {
    const slotMap = new Map(h.slots.map((s) => [s.ref, s])), opMap = new Map(h.opciones.map((o) => [o.ref, o]));
    const labels = new Set([...h.slots, ...h.opciones].map((s) => String.fromCharCode(65 + s.c) + (s.r - 1)));
    const ultima = h.filas[h.filas.length - 1].r;
    let html = '', grid = [];
    const cerrar = () => { if (grid.length) html += `<div class="fm-grid">${grid.join('')}</div>`; grid = []; };
    for (const fl of h.filas) for (const c of fl.celdas) {
      const s = slotMap.get(c.ref), o = opMap.get(c.ref);
      if (s) {
        if (s.dibujo) { cerrar(); html += `<p class="fm-dibujo peq">🖼️ ${esc(s.label)}: el dibujo oficial sale impreso para llenarlo a mano.</p>`; continue; }
        const largo = s.ht > 20 || s.span >= 12, nm = `${hi}!${c.ref}`;
        grid.push(`<label class="${largo ? 'fm-full' : ''}">${esc(s.label)}${largo ? `<textarea name="${nm}" rows="${s.ht > 60 ? 5 : 3}"></textarea>` : `<input name="${nm}">`}</label>`);
      } else if (o) {
        grid.push(`<fieldset class="fm-checks fm-full"><legend>${esc(o.label)}</legend>${o.items.map((it) => `<label class="check"><input type="radio" name="op:${hi}!${c.ref}" value="${esc(it)}"> ${esc(it)}</label>`).join('')}</fieldset>`);
      } else if (c.texto && c.c === 0 && c.r > 4 && c.r !== ultima && !labels.has(c.ref)) {
        cerrar(); html += `<h3 class="fm-h">${esc(c.texto)}</h3>`;
      }
    }
    cerrar();
    return `<details class="fm-sec" open><summary>${esc(h.nombre)}</summary>${html}</details>`;
  };
  root.innerHTML = `<a href="#/formularios${pid ? '?paciente=' + pid : ''}" class="volver">← Formularios</a>
    <div class="fm-tit"><span class="fm-num">${nomK(k)}</span><h1>${esc(FORMULARIOS[k].n)}</h1></div>
    <p class="peq muted">Formato oficial sin cambios: la app solo escribe los datos en sus casillas.</p>
    <form id="ff" class="form" novalidate>
      <label>Paciente<select id="pac"><option value="">Escribir datos a mano</option>${pacientes.map((z) => `<option value="${z.id}" ${z.id === pid ? 'selected' : ''}>${esc(z.apellidos || '')} ${esc(z.nombres || '')}</option>`).join('')}</select></label>
      <div class="card fm-auto">
        <b>✍️ Llénalo con lo que escribas o dictes</b>
        <p class="peq muted">Ej.: "Motivo de consulta dolor de garganta. Enfermedad actual cuadro de 3 días… Presión 120/80, frecuencia cardiaca 88, temperatura 38,5. Al examen amígdalas con exudado. Diagnóstico faringoamigdalitis aguda. Plan amoxicilina…"</p>
        <textarea id="redaccion" rows="4" placeholder="Escribe o toca el micrófono para dictar lo del paciente"></textarea>
        <div class="fm-bts"><button type="button" class="btn btn-cta" id="llenar">Llenar formulario</button>${ult ? `<button type="button" class="btn btn-borde" id="ultima">Usar la última consulta (${esc((ult.fecha || '').split('-').reverse().join('/'))})</button>` : ''}</div>
      </div>
      ${T.hojas.map(hojaHtml).join('')}
      <div class="fm-desc">
        <button type="button" class="btn btn-grande" data-fmt="xlsx">📊 Excel</button>
        <button type="button" class="btn btn-grande" data-fmt="docx">📝 Word</button>
        <button type="button" class="btn btn-grande" data-fmt="pdf">📄 PDF</button>
      </div>
      <p class="peq muted">Revisa los datos antes de imprimir. Si una casilla no aplica, déjala en blanco.</p>
    </form>`;
  const f = root.querySelector('#ff');
  // pone cada dato en la casilla cuyo nombre oficial le corresponde
  const aplicar = (d) => {
    let n = 0;
    T.hojas.forEach((h, hi) => h.slots.forEach((s) => {
      if (s.dibujo) return;
      const e = f.querySelector(`[name="${hi}!${s.ref}"]`), v = valorPara(s.label, d);
      if (!e || !v) return;
      e.value = v; n++;
    }));
    return n;
  };
  aplicar(base);
  root.querySelector('#pac').onchange = (e) => ctx.navegar(`#/formulario?f=${k}${e.target.value ? '&paciente=' + e.target.value : ''}`, true);
  root.querySelector('#llenar').onclick = async () => {
    const t = root.querySelector('#redaccion').value.trim();
    if (!t) return toast('Escribe o dicta primero lo del paciente', 'error');
    const v = await desdeTexto(t, carrera);
    toast(`Listo: ${aplicar({ ...base, ...v, antecedentes: v.antecedentes || base.antecedentes })} casillas llenas. Revisa y descarga.`);
  };
  root.querySelector('#ultima')?.addEventListener('click', async () => {
    const v = await desdeTexto(ult?.datos?.nota || ult?.datos?.texto || '', ult.tipo === 'soapie' ? 'enfermeria' : carrera);
    const cies = cieRegistro(ult);
    if (cies.length) v.dx = `${(v.dx || '').replace(/\s*\(CIE-10:[^)]*\)/, '')} (CIE-10: ${cies.join(', ')})`.trim();
    aplicar({ ...base, ...v, antecedentes: v.antecedentes || base.antecedentes }); toast('Formulario llenado con la última consulta');
  });
  const leer = () => {
    const val = {}, marcas = {};
    for (const e of f.querySelectorAll('[name]')) {
      if (e.name.startsWith('op:')) { if (e.checked) marcas[e.name.slice(3)] = e.value; }
      else if (e.value.trim()) val[e.name] = e.value.trim();
    }
    return { val, marcas };
  };
  root.querySelectorAll('[data-fmt]').forEach((b) => b.onclick = async () => {
    const { val, marcas } = leer(), fmt = b.dataset.fmt;
    const ape = val['0!A4'] || 'paciente';
    const nom = `MSP_${k}_${ape.split(' ')[0]}_${hoyISO()}`.replace(/[^\w.-]+/g, '_');
    try {
      b.disabled = true;
      const blob = fmt === 'xlsx' ? xlsxLleno(T, val, marcas) : fmt === 'docx' ? docxLleno(T, val, marcas) : await pdfLleno(T, val, marcas);
      await compartirArchivo(`${nom}.${fmt}`, blob);
      const dx = T.hojas.flatMap((h, hi) => h.slots.filter((s) => /DIAGN/.test(norm(s.label))).map((s) => val[`${hi}!${s.ref}`])).find(Boolean) || '';
      if (p) await guardar('registros', { paciente_id: p.id, tipo: 'documento', fecha: hoyISO(), datos: { documento: 'form-' + k, resumen: `${nomK(k)} · ${FORMULARIOS[k].n}`, cie: dx } });
      toast('Formulario listo');
    } catch (e) { console.error(e); toast('No se pudo generar el archivo', 'error'); }
    finally { b.disabled = false; }
  });
}
