// Formularios de la Historia Clínica Única del MSP (AM 00115-2021) en versión propia de Rural360:
// se llenan solos con la ficha del paciente, la última consulta o lo que el profesional escriba o dicte,
// y se descargan en Word (.docx), Excel (.xlsx) o PDF para imprimir.
// Bloques y variables según el instructivo oficial; el diseño es propio.
import { listar, obtener, guardar } from './db.js';
import { registrarUso } from './sync.js';
import { esc, toast, hoyISO, edad, compartirArchivo } from './ui.js';
import { ordenarNota, sugerirCie } from './dictado.js';
import { zip } from './xlsx.js';
import { cargarJsPDF } from './documentos.js';
import { FORMULARIOS, GRUPOS, RECOM } from './formularios-def.js';
export { FORMULARIOS };

const nomK = (k) => k.replace('ANEXO-', 'Anexo ');
const titulo = (k) => FORMULARIOS[k].n;
const codigo = (k) => FORMULARIOS[k].otro ? `MSP · ${nomK(k)}` : `SNS-MSP / HCU-form. ${nomK(k)} / 2021`;

// ───────── Llenado automático ─────────
const sexoTxt = (s) => ({ F: 'Mujer', M: 'Hombre', f: 'Mujer', m: 'Hombre' })[s] || s || '';
const VMAP = { TA: 'ta', FC: 'fc', FR: 'fr', T: 'temp', SatO2: 'sat', Peso: 'peso', Talla: 'talla', IMC: 'imc', Glucemia: 'glucemia', Hb: 'hb', PC: 'pc', PAbd: 'pabd' };

export async function desdeTexto(texto, carrera = 'medicina') {
  const r = ordenarNota(texto, carrera === 'enfermeria' ? 'enfermeria' : carrera === 'odontologia' ? 'odontologia' : 'medicina');
  const s = r.sec, v = {};
  if (carrera === 'enfermeria') Object.assign(v, { actual: s.s, examen: s.o, dx: s.a, plan: [s.p, s.i].filter(Boolean).join(' '), evolucion: s.e });
  else Object.assign(v, { motivo: s.motivo, actual: s.actual, antecedentes: s.antecedentes, examen: s.examen, dx: s.dx, plan: s.plan, proc: s.proc });
  for (const [k, val] of r.vitales) if (VMAP[k]) v[VMAP[k]] = val;
  if (r.vitales.length) v.fecha_sv = ahoraTxt();
  if (r.dx && carrera !== 'enfermeria') {
    try { const c = await sugerirCie(r.dx); if (c.length) v.dx = `${r.dx.replace(/\.$/, '')} · CIE-10 ${c[0].c}`; } catch { /* sin CIE local */ }
  }
  return Object.fromEntries(Object.entries(v).filter(([, x]) => x));
}
const ahoraTxt = () => { const d = new Date(); return `${hoyISO().split('-').reverse().join('/')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

function desdePaciente(p) {
  if (!p) return {};
  const app = [p.d_cardiopatia && '1. Cardiopatía', p.d_hta && '2. Hipertensión', p.d_dm && '4. Endocrino metabólico'].filter(Boolean);
  const ant = [p.d_hta && 'Hipertensión arterial', p.d_dm && 'Diabetes mellitus', p.d_erc && 'Enfermedad renal crónica', p.d_cardiopatia && 'Cardiopatía'].filter(Boolean);
  return Object.fromEntries(Object.entries({
    direccion: p.direccion, telefono: p.telefono, comunidad: p.comunidad, etnia: p.d_etnia, fum: p.d_fum,
    fecha_nac: p.fecha_nac ? p.fecha_nac.split('-').reverse().join('/') : '',
    formula: p.d_gestas ? `G${p.d_gestas || 0} P${p.d_partos || 0} C${p.d_cesareas || 0} A${p.d_abortos || 0}` : '',
    antecedentes: ant.length ? ant.join(', ') + '.' : '', app: app.length ? app : null,
    app_odo: [p.d_hta && '8. Hipertensión', p.d_dm && '7. Diabetes', p.d_cardiopatia && '9. Enf. cardiaca'].filter(Boolean),
  }).filter(([, x]) => x && (!Array.isArray(x) || x.length)));
}

async function ultimaConsulta(pid) {
  const regs = (await listar('registros')).filter((r) => r.paciente_id === pid && !r.deleted && ['consulta', 'soapie'].includes(r.tipo)).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || (b.updated_at || '').localeCompare(a.updated_at || ''));
  return regs[0] || null;
}
const textoRegistro = (r) => r?.datos?.nota || r?.datos?.texto || '';
const cieRegistro = (r) => (r?.datos?.cie10 || []).map((c) => (typeof c === 'string' ? c : `${c.codigo || c.c || ''} ${c.desc || c.d || ''}`.trim())).filter(Boolean);

// ───────── Modelo común (lo mismo se dibuja en Word, Excel y PDF) ─────────
// Filas: sec {l, txt} · div {txt} · grid {cells:[{lab, val, span}]} (span en doceavos)
//        checks {lab, items:[[texto, marcado]], cols} · area {lab, val, lineas} · texto {txt} · firma {cells}
export function modelo(k, perfil, v) {
  const F = FORMULARIOS[k], filas = [];
  const partes = (s) => { const w = String(s || '').trim().split(/\s+/); return [w[0] || '', w.slice(1).join(' ')]; };
  const [ap1, ap2] = partes(v.apellidos), [no1, no2] = partes(v.nombres);
  filas.push({ t: 'sec', l: 'A', txt: 'Datos del establecimiento y usuario / paciente' });
  filas.push({ t: 'grid', cells: [{ lab: 'Institución del sistema', val: v.institucion || 'MSP', span: 3 }, { lab: 'Unicódigo', val: v.unicodigo, span: 2 }, { lab: 'Establecimiento de salud', val: v.unidad, span: 7 }] });
  filas.push({ t: 'grid', cells: [{ lab: 'N.° historia clínica única', val: v.hcu, span: 5 }, { lab: 'N.° de archivo', val: v.archivo, span: 4 }, { lab: 'N.° de hoja', val: v.hoja, span: 3 }] });
  filas.push({ t: 'grid', cells: [{ lab: 'Primer apellido', val: ap1, span: 3 }, { lab: 'Segundo apellido', val: ap2, span: 3 }, { lab: 'Primer nombre', val: no1, span: 3 }, { lab: 'Segundo nombre', val: no2, span: 3 }] });
  filas.push({ t: 'grid', cells: [{ lab: 'Cédula', val: v.cedula, span: 3 }, { lab: 'Sexo', val: v.sexo, span: 2 }, { lab: 'Edad', val: v.edad, span: 2 }, { lab: 'Cantón / provincia', val: [v.canton, v.provincia].filter(Boolean).join(' · '), span: 5 }] });
  for (const [letra, st, campos] of F.s) {
    if (letra === '•') { filas.push({ t: 'div', txt: st }); continue; }
    filas.push({ t: 'sec', l: letra, txt: st });
    let fila = [], ancho = 0;
    const cerrar = () => { if (fila.length) { const libre = 12 - ancho; if (libre > 0) fila[fila.length - 1].span += libre; filas.push({ t: 'grid', cells: fila }); } fila = []; ancho = 0; };
    for (const [key, lab, tipo, extra] of campos) {
      if (tipo === 'l' || tipo === 'v') {
        const span = tipo === 'v' ? 3 : 6;
        if (ancho + span > 12) cerrar();
        fila.push({ lab, val: v[key] || '', span }); ancho += span; continue;
      }
      cerrar();
      if (tipo === 'c' || tipo === 'o') {
        const sel = new Set([].concat(v[key] || []));
        const largo = Math.max(...extra.map((o) => o.length));
        filas.push({ t: 'checks', lab, unica: tipo === 'o', items: extra.map((o) => [o, sel.has(o)]), cols: largo > 26 ? 2 : largo > 16 ? 3 : 4 });
      } else if (tipo === 't') filas.push({ t: 'texto', txt: extra });
      else filas.push({ t: 'area', lab, val: v[key] || '', lineas: tipo === 'a' ? extra : 1 });
    }
    cerrar();
  }
  const cargo = { medicina: 'Médico/a de salud rural', enfermeria: 'Enfermero/a de salud rural', odontologia: 'Odontólogo/a de salud rural' }[perfil.carrera] || 'Profesional de salud rural';
  filas.push({ t: 'sec', l: '✓', txt: 'Datos del profesional responsable' });
  filas.push({ t: 'grid', cells: [{ lab: 'Fecha', val: v.fecha, span: 3 }, { lab: 'Hora', val: v.hora, span: 2 }, { lab: 'Nombres y apellidos del profesional', val: perfil.nombre, span: 7 }] });
  filas.push({ t: 'grid', cells: [{ lab: 'Cargo', val: cargo, span: 5 }, { lab: 'N.° de documento de identificación', val: perfil.cedula, span: 4 }, { lab: 'Registro', val: perfil.registro_profesional, span: 3 }] });
  filas.push({ t: 'firma', cells: ['Firma', 'Sello'] });
  return { titulo: titulo(k), codigo: codigo(k), num: nomK(k), filas };
}

// Paleta común
const AZUL = '003D8F', NARANJA = 'F58220', TINTA = '0F172A', GRIS = '64748B', SUAVE = 'EEF3FA', LINEA = 'B6C3D6';

// ───────── Word (.docx) ─────────
const x = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const enc = new TextEncoder();
export function docx(M) {
  const COL = 850, TOTAL = COL * 12;
  const r = (t, { b = false, sz = 18, color = TINTA, caps = false, font = 'Arial' } = {}) => String(t ?? '').split('\n').map((l, i) => `<w:r><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}" w:eastAsia="${font}"/>${b ? '<w:b/>' : ''}${caps ? '<w:caps/>' : ''}<w:color w:val="${color}"/><w:sz w:val="${sz}"/></w:rPr>${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${x(l)}</w:t></w:r>`).join('');
  const p = (runs, { jc = '', antes = 0, despues = 0 } = {}) => `<w:p><w:pPr><w:spacing w:before="${antes}" w:after="${despues}" w:line="240" w:lineRule="auto"/>${jc ? `<w:jc w:val="${jc}"/>` : ''}</w:pPr>${runs}</w:p>`;
  const tc = (cont, span, { fill = '', vAlign = '', sinBorde = false } = {}) => `<w:tc><w:tcPr><w:tcW w:w="${span * COL}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${sinBorde ? '<w:tcBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/></w:tcBorders>' : ''}${fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : ''}${vAlign ? `<w:vAlign w:val="${vAlign}"/>` : ''}</w:tcPr>${cont}</w:tc>`;
  const tr = (cells, alto = 0) => `<w:tr><w:trPr><w:cantSplit/>${alto ? `<w:trHeight w:val="${alto}"/>` : ''}</w:trPr>${cells}</w:tr>`;
  const etiqueta = (t) => p(r(t, { b: true, sz: 13, color: GRIS, caps: true }));
  const valor = (t) => p(r(t || ' ', { sz: 19 }), { antes: 20 });
  const caja = (t, on, unica) => r(on ? (unica ? '◉ ' : '☒ ') : (unica ? '○ ' : '☐ '), { sz: 20, color: on ? AZUL : GRIS, font: 'Segoe UI Symbol' }) + r(t, { sz: 17, b: on, color: on ? TINTA : '334155' });
  const filas = M.filas.map((f) => {
    if (f.t === 'sec') return tr(tc(p(r(` ${f.l} `, { b: true, sz: 20, color: 'FFFFFF' }) + r('  ' + f.txt.toUpperCase(), { b: true, sz: 18, color: 'FFFFFF' })), 12, { fill: AZUL, vAlign: 'center' }), 340);
    if (f.t === 'div') return tr(tc(p(r(f.txt.toUpperCase(), { b: true, sz: 18, color: NARANJA }), { antes: 120 }), 12, { sinBorde: true }), 400);
    if (f.t === 'grid') return tr(f.cells.map((c) => tc(etiqueta(c.lab) + valor(c.val), c.span)).join(''), 520);
    if (f.t === 'texto') return tr(tc(p(r(f.txt, { sz: 18 }), { antes: 40, despues: 40 }), 12, { fill: SUAVE }));
    if (f.t === 'firma') return tr(f.cells.map((c) => tc(p('', { antes: 900 }) + p(r('_______________________________', { color: LINEA })) + etiqueta(c), 6)).join(''), 1300);
    if (f.t === 'checks') {
      const span = 12 / f.cols, celdas = [];
      for (let i = 0; i < f.items.length; i += f.cols) celdas.push(f.items.slice(i, i + f.cols));
      return tr(tc(etiqueta(f.lab) + `<w:tbl><w:tblPr><w:tblW w:w="${TOTAL - 160}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders></w:tblPr><w:tblGrid>${Array(f.cols).fill(`<w:gridCol w:w="${Math.floor((TOTAL - 160) / f.cols)}"/>`).join('')}</w:tblGrid>${celdas.map((fila) => `<w:tr>${fila.map(([t, on]) => `<w:tc><w:tcPr><w:tcW w:w="${Math.floor((TOTAL - 160) / f.cols)}" w:type="dxa"/></w:tcPr>${p(caja(t, on, f.unica))}</w:tc>`).join('')}${Array(f.cols - fila.length).fill(`<w:tc><w:tcPr><w:tcW w:w="${Math.floor((TOTAL - 160) / f.cols)}" w:type="dxa"/></w:tcPr><w:p/></w:tc>`).join('')}</w:tr>`).join('')}</w:tbl><w:p><w:pPr><w:spacing w:after="0"/></w:pPr></w:p>`, 12));
    }
    return tr(tc(etiqueta(f.lab) + valor(f.val), 12), 260 + f.lineas * 300);
  }).join('');
  const borde = (n) => `<w:${n} w:val="single" w:sz="4" w:space="0" w:color="${LINEA}"/>`;
  const cab = `<w:tbl><w:tblPr><w:tblW w:w="${TOTAL}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="single" w:sz="18" w:space="0" w:color="${NARANJA}"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="${COL * 9}"/><w:gridCol w:w="${COL * 3}"/></w:tblGrid>
<w:tr><w:tc><w:tcPr><w:tcW w:w="${COL * 9}" w:type="dxa"/></w:tcPr>${p(r('MINISTERIO DE SALUD PÚBLICA', { b: true, sz: 17, color: AZUL }))}${p(r(M.titulo.toUpperCase(), { b: true, sz: 26 }), { despues: 60 })}</w:tc>
<w:tc><w:tcPr><w:tcW w:w="${COL * 3}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="${AZUL}"/><w:vAlign w:val="center"/></w:tcPr>${p(r('FORMULARIO', { b: true, sz: 13, color: 'C7D6EE' }), { jc: 'center' })}${p(r(M.num, { b: true, sz: 36, color: 'FFFFFF' }), { jc: 'center' })}</w:tc></w:tr></w:tbl>`;
  const body = `${cab}${p(r(M.codigo, { sz: 14, color: GRIS }), { jc: 'right', antes: 40, despues: 80 })}
<w:tbl><w:tblPr><w:tblW w:w="${TOTAL}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(borde).join('')}</w:tblBorders><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr>
<w:tblGrid>${Array(12).fill(`<w:gridCol w:w="${COL}"/>`).join('')}</w:tblGrid>${filas}</w:tbl>
${p(r(`${M.codigo} · Elaborado con Rural360 Meducators según el instructivo de la Historia Clínica Única (AM 00115-2021).`, { sz: 13, color: '94A3B8' }), { antes: 80 })}
<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="680" w:right="850" w:bottom="680" w:left="850" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr>`;
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`;
  const A = (nombre, s) => ({ nombre, datos: enc.encode(s) });
  return zip([
    A('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
    A('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    A('word/document.xml', doc),
  ], 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}

// ───────── Excel (.xlsx) ─────────
// Rejilla de 12 columnas; estilos: 1 ministerio · 2 título · 3 sección · 4 etiqueta · 5 valor · 6 nota · 7 casilla · 8 casilla marcada · 9 código grande · 10 texto fijo · 11 separador
export function xlsxForm(M) {
  const L = 'ABCDEFGHIJKL';
  let r = 0; const rows = [], merges = [];
  const c = (ref, v, s) => `<c r="${ref}" t="inlineStr" s="${s}"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  const vacias = (n, desde, hasta, s) => { let o = ''; for (let i = desde; i <= hasta; i++) o += `<c r="${L[i]}${n}" s="${s}"/>`; return o; };
  const fila = (cells, ht) => { r++; rows.push(`<row r="${r}"${ht ? ` ht="${ht}" customHeight="1"` : ''}>${cells(r)}</row>`); return r; };
  const ancho = (n, col, span, txt, s) => { merges.push(`${L[col]}${n}:${L[col + span - 1]}${n}`); return c(`${L[col]}${n}`, txt, s) + vacias(n, col + 1, col + span - 1, s); };
  fila((n) => ancho(n, 0, 9, 'MINISTERIO DE SALUD PÚBLICA', 1) + ancho(n, 9, 3, 'FORMULARIO', 9), 16);
  fila((n) => ancho(n, 0, 9, M.titulo.toUpperCase(), 2) + ancho(n, 9, 3, M.num, 12), 28);
  fila((n) => ancho(n, 0, 12, M.codigo, 6), 14);
  for (const f of M.filas) {
    if (f.t === 'sec') { fila((n) => c(`A${n}`, f.l, 13) + ancho(n, 1, 11, f.txt.toUpperCase(), 3), 18); continue; }
    if (f.t === 'div') { fila((n) => ancho(n, 0, 12, f.txt.toUpperCase(), 11), 24); continue; }
    if (f.t === 'texto') { fila((n) => ancho(n, 0, 12, f.txt, 10), Math.max(30, Math.ceil(f.txt.length / 110) * 13)); continue; }
    if (f.t === 'grid') {
      let col = 0; fila((n) => f.cells.map((cl) => { const o = ancho(n, col, cl.span, cl.lab, 4); col += cl.span; return o; }).join(''), 13);
      col = 0; const alto = Math.max(18, ...f.cells.map((cl) => Math.ceil(String(cl.val || '').length / (cl.span * 9)) * 13));
      fila((n) => f.cells.map((cl) => { const o = ancho(n, col, cl.span, cl.val || '', 5); col += cl.span; return o; }).join(''), alto);
      continue;
    }
    if (f.t === 'checks') {
      fila((n) => ancho(n, 0, 12, f.lab, 4), 13);
      const span = 12 / f.cols;
      for (let i = 0; i < f.items.length; i += f.cols) {
        const grupo = f.items.slice(i, i + f.cols);
        fila((n) => grupo.map(([t, on], j) => ancho(n, j * span, span, `${on ? (f.unica ? '◉' : '☒') : (f.unica ? '○' : '☐')}  ${t}`, on ? 8 : 7)).join('') + (grupo.length < f.cols ? vacias(n, grupo.length * span, 11, 7) : ''), 16);
      }
      continue;
    }
    if (f.t === 'firma') { fila((n) => ancho(n, 0, 6, '', 5) + ancho(n, 6, 6, '', 5), 54); fila((n) => ancho(n, 0, 6, 'Firma', 4) + ancho(n, 6, 6, 'Sello', 4), 13); continue; }
    fila((n) => ancho(n, 0, 12, f.lab, 4), 13);
    const lineas = Math.max(f.lineas, Math.ceil(String(f.val).length / 105) + String(f.val).split('\n').length - 1);
    fila((n) => ancho(n, 0, 12, f.val, 5), Math.max(18, lineas * 14));
  }
  fila((n) => ancho(n, 0, 12, `${M.codigo} · Elaborado con Rural360 Meducators según el instructivo de la Historia Clínica Única (AM 00115-2021).`, 6), 14);
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews>
<cols><col min="1" max="12" width="9.6" customWidth="1"/></cols>
<sheetData>${rows.join('')}</sheetData><mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>
<printOptions horizontalCentered="1"/><pageMargins left="0.35" right="0.35" top="0.45" bottom="0.45" header="0.25" footer="0.25"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;L&amp;8${x(M.codigo)}&amp;R&amp;8Página &amp;P de &amp;N</oddFooter></headerFooter></worksheet>`;
  const b = `<border><left style="thin"><color rgb="FF${LINEA}"/></left><right style="thin"><color rgb="FF${LINEA}"/></right><top style="thin"><color rgb="FF${LINEA}"/></top><bottom style="thin"><color rgb="FF${LINEA}"/></bottom><diagonal/></border>`;
  const sinAbajo = `<border><left style="thin"><color rgb="FF${LINEA}"/></left><right style="thin"><color rgb="FF${LINEA}"/></right><top style="thin"><color rgb="FF${LINEA}"/></top><bottom/><diagonal/></border>`;
  const sinArriba = `<border><left style="thin"><color rgb="FF${LINEA}"/></left><right style="thin"><color rgb="FF${LINEA}"/></right><top/><bottom style="thin"><color rgb="FF${LINEA}"/></bottom><diagonal/></border>`;
  const naranjaAbajo = `<border><left/><right/><top/><bottom style="medium"><color rgb="FF${NARANJA}"/></bottom><diagonal/></border>`;
  const xf = (font, fill, border, al = '', fmt = 0) => `<xf numFmtId="${fmt}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyFont="1" applyFill="1" applyBorder="1"${fmt ? ' applyNumberFormat="1"' : ''}${al ? ` applyAlignment="1"><alignment ${al}/></xf>` : '/>'}`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="11"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="9"/><color rgb="FF${AZUL}"/><name val="Arial"/></font><font><b/><sz val="13"/><color rgb="FF${TINTA}"/><name val="Arial"/></font><font><b/><sz val="9"/><color rgb="FFFFFFFF"/><name val="Arial"/></font><font><b/><sz val="7"/><color rgb="FF${GRIS}"/><name val="Arial"/></font><font><sz val="10"/><color rgb="FF${TINTA}"/><name val="Arial"/></font><font><sz val="7"/><color rgb="FF94A3B8"/><name val="Arial"/></font><font><sz val="9"/><color rgb="FF334155"/><name val="Segoe UI Symbol"/></font><font><b/><sz val="9"/><color rgb="FF${AZUL}"/><name val="Segoe UI Symbol"/></font><font><b/><sz val="20"/><color rgb="FFFFFFFF"/><name val="Arial"/></font><font><b/><sz val="10"/><color rgb="FF${NARANJA}"/><name val="Arial"/></font></fonts>
<fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${AZUL}"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${SUAVE}"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${NARANJA}"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/></patternFill></fill></fills>
<borders count="5"><border/>${b}${sinAbajo}${sinArriba}${naranjaAbajo}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="14"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
${xf(1, 0, 0, 'vertical="bottom"')}
${xf(2, 0, 4, 'vertical="center" wrapText="1"')}
${xf(3, 2, 1, 'vertical="center" indent="1"')}
${xf(4, 0, 2, 'vertical="bottom" wrapText="1"')}
${xf(5, 0, 3, 'vertical="top" wrapText="1"', 49)}
${xf(6, 0, 0, 'horizontal="right" vertical="center"')}
${xf(7, 0, 0, 'vertical="center"')}
${xf(8, 3, 0, 'vertical="center"')}
${xf(4, 2, 1, 'horizontal="center" vertical="bottom"').replace('fontId="4"', 'fontId="3"')}
${xf(5, 3, 1, 'vertical="center" wrapText="1"')}
${xf(10, 0, 4, 'vertical="bottom"')}
${xf(9, 2, 1, 'horizontal="center" vertical="center"')}
${xf(3, 4, 1, 'horizontal="center" vertical="center"')}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const A = (nombre, s) => ({ nombre, datos: enc.encode(s) });
  const hoja = `Form ${M.num}`.slice(0, 31);
  return zip([
    A('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'),
    A('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    A('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${x(hoja)}" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm.Print_Area" localSheetId="0">'${x(hoja)}'!$A$1:$L$${r}</definedName></definedNames></workbook>`),
    A('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'),
    A('xl/styles.xml', styles),
    A('xl/worksheets/sheet1.xml', sheet),
  ]);
}

// ───────── PDF ─────────
const rgb = (h) => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
export async function pdfForm(M) {
  const { jsPDF } = await cargarJsPDF();
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, H = 297, m = 11, ancho = W - 2 * m, u = ancho / 12;
  const limpio = (t) => String(t ?? '').replace(/[≥]/g, '>=').replace(/[≤]/g, '<=').replace(/→/g, '->').replace(/₂/g, '2').replace(/²/g, '2').replace(/[•·]/g, '·');
  const col = (h, tipo = 'text') => (tipo === 'fill' ? doc.setFillColor(...rgb(h)) : tipo === 'draw' ? doc.setDrawColor(...rgb(h)) : doc.setTextColor(...rgb(h)));
  const fuente = (tam, negrita = false) => { doc.setFont('helvetica', negrita ? 'bold' : 'normal'); doc.setFontSize(tam); };
  let y = m;
  const cab = (primera) => {
    if (primera) {
      col(AZUL, 'fill'); doc.rect(W - m - 3 * u, m, 3 * u, 17, 'F');
      fuente(6.5, true); col('C7D6EE'); doc.text('FORMULARIO', W - m - 1.5 * u, m + 5, { align: 'center' });
      fuente(M.num.length > 4 ? 15 : 20, true); col('FFFFFF'); doc.text(M.num, W - m - 1.5 * u, m + 13.5, { align: 'center' });
      fuente(8, true); col(AZUL); doc.text('MINISTERIO DE SALUD PÚBLICA', m, m + 3.5);
      fuente(13, true); col(TINTA); doc.text(doc.splitTextToSize(limpio(M.titulo.toUpperCase()), 9 * u - 4), m, m + 10);
      col(NARANJA, 'fill'); doc.rect(m, m + 18.5, ancho, 0.9, 'F');
      fuente(6.5); col(GRIS); doc.text(M.codigo, W - m, m + 23, { align: 'right' });
      y = m + 26;
    } else {
      fuente(7, true); col(AZUL); doc.text(`${M.codigo} · ${limpio(M.titulo)}`, m, m + 2); col(NARANJA, 'fill'); doc.rect(m, m + 3.5, ancho, 0.5, 'F'); y = m + 6;
    }
  };
  const salto = (h) => { if (y + h > H - m - 6) { doc.addPage(); cab(false); return true; } return false; };
  const lineasDe = (t, w, tam) => { fuente(tam); return doc.splitTextToSize(limpio(t), w - 2.6); };
  cab(true);
  doc.setLineWidth(0.2); col(LINEA, 'draw');
  const caja = (xx, yy, w, h, fill) => { if (fill) { col(fill, 'fill'); doc.rect(xx, yy, w, h, 'FD'); } else doc.rect(xx, yy, w, h); };
  for (const f of M.filas) {
    if (f.t === 'sec') {
      salto(14); y += 1.2;
      col(AZUL, 'fill'); doc.rect(m, y, ancho, 5.4, 'F');
      col(NARANJA, 'fill'); doc.rect(m, y, 6.5, 5.4, 'F');
      fuente(8.5, true); col('FFFFFF'); doc.text(f.l === '✓' ? '>' : f.l, m + 3.25, y + 3.9, { align: 'center' });
      fuente(8, true); doc.text(limpio(f.txt.toUpperCase()), m + 8.5, y + 3.8); y += 5.4; continue;
    }
    if (f.t === 'div') { salto(14); y += 3; fuente(9, true); col(NARANJA); doc.text(limpio(f.txt.toUpperCase()), m, y + 3); col(NARANJA, 'fill'); doc.rect(m, y + 4.3, ancho, 0.4, 'F'); y += 5; continue; }
    if (f.t === 'texto') { const ls = lineasDe(f.txt, ancho, 8); const h = ls.length * 3.5 + 3; salto(h); col(LINEA, 'draw'); caja(m, y, ancho, h, SUAVE); col(TINTA); doc.text(ls, m + 1.5, y + 3.6); y += h; continue; }
    if (f.t === 'grid') {
      const ls = f.cells.map((c) => [lineasDe(c.lab.toUpperCase(), c.span * u, 5.6), lineasDe(c.val || '', c.span * u, 8.8)]);
      const h = Math.max(...ls.map(([a, b]) => a.length * 2.3 + Math.max(1, b.length) * 3.6 + 2.6));
      salto(h); let xx = m; col(LINEA, 'draw');
      ls.forEach(([a, b], i) => {
        const w = f.cells[i].span * u; caja(xx, y, w, h);
        fuente(5.6, true); col(GRIS); doc.text(a, xx + 1.3, y + 2.6);
        fuente(8.8); col(TINTA); doc.text(b, xx + 1.3, y + 2.6 + a.length * 2.3 + 2.4);
        xx += w;
      });
      y += h; continue;
    }
    if (f.t === 'checks') {
      const w = ancho / f.cols, filasN = Math.ceil(f.items.length / f.cols);
      const items = f.items.map(([t, on]) => [lineasDe(t, w - 4.5, 7.6), on]);
      const altoFila = (i) => Math.max(...items.slice(i * f.cols, i * f.cols + f.cols).map(([ls]) => ls.length * 3.1)) + 1.4;
      const h = 4.2 + Array.from({ length: filasN }, (_, i) => altoFila(i)).reduce((a, b) => a + b, 0) + 1;
      salto(h); col(LINEA, 'draw'); caja(m, y, ancho, h);
      fuente(5.6, true); col(GRIS); doc.text(limpio(f.lab.toUpperCase()), m + 1.3, y + 2.6);
      let yy = y + 4.2;
      for (let i = 0; i < filasN; i++) {
        items.slice(i * f.cols, i * f.cols + f.cols).forEach(([ls, on], j) => {
          const xx = m + 1.5 + j * w;
          col(on ? AZUL : '94A3B8', 'draw'); doc.setLineWidth(0.3);
          if (f.unica) { if (on) { col(AZUL, 'fill'); doc.circle(xx + 1.4, yy + 1.4, 1.3, 'FD'); } else doc.circle(xx + 1.4, yy + 1.4, 1.3); }
          else { if (on) { col(AZUL, 'fill'); doc.rect(xx, yy, 2.8, 2.8, 'FD'); col('FFFFFF', 'draw'); doc.setLineWidth(0.45); doc.line(xx + 0.6, yy + 1.5, xx + 1.2, yy + 2.2); doc.line(xx + 1.2, yy + 2.2, xx + 2.3, yy + 0.6); } else doc.rect(xx, yy, 2.8, 2.8); }
          doc.setLineWidth(0.2); fuente(7.6, on); col(on ? TINTA : '334155'); doc.text(ls, xx + 4, yy + 2.3);
        });
        yy += altoFila(i);
      }
      y += h; continue;
    }
    if (f.t === 'firma') {
      const h = 22; salto(h); col(LINEA, 'draw');
      f.cells.forEach((c, i) => { const xx = m + i * ancho / 2; caja(xx, y, ancho / 2, h); col('94A3B8', 'draw'); doc.line(xx + 12, y + h - 6, xx + ancho / 2 - 12, y + h - 6); col(LINEA, 'draw'); fuente(5.6, true); col(GRIS); doc.text(c.toUpperCase(), xx + ancho / 4, y + h - 2.5, { align: 'center' }); });
      y += h; continue;
    }
    const le = lineasDe(f.lab.toUpperCase(), ancho, 5.6), lv = lineasDe(f.val, ancho, 8.8);
    const minimo = f.lineas * 4.6 + 1.6, h = le.length * 2.3 + 2.4 + Math.max(minimo, lv.length * 3.7 + 1.4);
    if (h > H - 2 * m - 30) {   // texto muy largo: continúa en la página siguiente
      salto(14); fuente(5.6, true); col(GRIS); doc.text(le, m + 1.3, y + 2.6); y += le.length * 2.3 + 2.4;
      fuente(8.8); col(TINTA); for (const l of lv) { if (salto(4)) fuente(8.8), col(TINTA); doc.text(l, m + 1.3, y + 3); y += 3.7; }
      y += 1.5; continue;
    }
    salto(h); col(LINEA, 'draw'); caja(m, y, ancho, h);
    // renglones suaves para escribir a mano si está vacío
    if (!f.val) { col('E2E8F0', 'draw'); for (let yy = y + le.length * 2.3 + 6.6; yy < y + h - 1; yy += 4.6) doc.line(m + 1.5, yy, m + ancho - 1.5, yy); col(LINEA, 'draw'); }
    fuente(5.6, true); col(GRIS); doc.text(le, m + 1.3, y + 2.6);
    fuente(8.8); col(TINTA); doc.text(lv, m + 1.3, y + 2.6 + le.length * 2.3 + 2.6);
    y += h;
  }
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) { doc.setPage(i); fuente(6.2); col('94A3B8'); doc.text('Elaborado con Rural360 Meducators según el instructivo de la Historia Clínica Única (AM 00115-2021).', m, H - 6); doc.text(`Página ${i} de ${total}`, W - m, H - 6, { align: 'right' }); }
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
    <p class="muted peq">Según el instructivo oficial de la Historia Clínica Única (AM 00115-2021). Se llenan solos con la ficha del paciente, su última consulta o lo que escribas o dictes, y los descargas en <b>Word</b>, <b>Excel</b> o <b>PDF</b>.</p>
    <input id="q" type="search" placeholder="Buscar: 053, epicrisis, consentimiento…" value="${esc(q)}">
    ${!q ? `<section class="bloque"><h2 class="peq">Los que más usarás</h2><div class="herrs">${recom.map(tarjeta).join('')}</div></section>` : ''}
    ${Object.entries(GRUPOS).map(([g, nom]) => { const ks = todos.filter((k) => FORMULARIOS[k].g === g && filtro(k)); return ks.length ? `<section class="bloque"><h2 class="peq">${nom}</h2><div class="herrs">${ks.map(tarjeta).join('')}</div></section>` : ''; }).join('')}`;
  const inp = root.querySelector('#q');
  inp.oninput = () => { clearTimeout(inp._t); inp._t = setTimeout(() => ctx.navegar(`#/formularios?q=${encodeURIComponent(inp.value)}${pid ? '&paciente=' + pid : ''}`, true), 350); };
  if (q) { inp.focus(); inp.setSelectionRange(q.length, q.length); }
}

export async function vistaFormulario(root, ctx, params) {
  const k = params.get('f'), F = FORMULARIOS[k];
  if (!F) return ctx.navegar('#/formularios', true);
  registrarUso('form:' + k);
  const perfil = ctx.perfil || {}, carrera = perfil.carrera || 'medicina';
  const pid = params.get('paciente') || '';
  const pacientes = (await listar('pacientes')).filter((x) => !x.deleted).sort((a, b) => (a.apellidos || '').localeCompare(b.apellidos || ''));
  const p = pid ? await obtener('pacientes', pid) : null;
  const ult = p ? await ultimaConsulta(p.id) : null;
  const ahora = new Date();
  const base = {
    unidad: perfil.unidad_salud || '', canton: perfil.canton || '', provincia: perfil.provincia || '',
    apellidos: p?.apellidos || '', nombres: p?.nombres || '', cedula: p?.cedula || '', hcu: p?.hcu || p?.cedula || '',
    sexo: sexoTxt(p?.sexo), edad: p?.fecha_nac ? edad(p.fecha_nac) : '', fecha: hoyISO().split('-').reverse().join('/'),
    hora: `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`, hoja: '1',
    ...desdePaciente(p),
  };
  const campo = ([key, lab, tipo, extra]) => {
    if (tipo === 't') return `<p class="fm-texto peq">${esc(extra)}</p>`;
    if (tipo === 'o') return `<fieldset class="fm-checks"><legend>${esc(lab)}</legend>${extra.map((o) => `<label class="check"><input type="radio" name="${key}" value="${esc(o)}"> ${esc(o)}</label>`).join('')}</fieldset>`;
    if (tipo === 'c') return `<fieldset class="fm-checks"><legend>${esc(lab)}</legend>${extra.map((o) => `<label class="check"><input type="checkbox" name="${key}" value="${esc(o)}"> ${esc(o)}</label>`).join('')}</fieldset>`;
    if (tipo === 'a') return `<label class="fm-full">${esc(lab)}<textarea name="${key}" rows="${Math.min(6, Math.max(2, extra))}"></textarea></label>`;
    return `<label class="${tipo === 'L' ? 'fm-full' : tipo === 'v' ? 'fm-v' : ''}">${esc(lab)}<input name="${key}"></label>`;
  };
  const bloque = ([l, st, campos]) => l === '•' ? `<h2 class="fm-div">${esc(st)}</h2>` : `<details class="fm-sec" open><summary><span class="fm-l">${esc(l)}</span>${esc(st)}</summary><div class="fm-grid">${campos.map(campo).join('')}</div></details>`;
  root.innerHTML = `<a href="#/formularios${pid ? '?paciente=' + pid : ''}" class="volver">← Formularios</a>
    <div class="fm-tit"><span class="fm-num">${nomK(k)}</span><h1>${esc(titulo(k))}</h1></div>
    <form id="ff" class="form" novalidate>
      <label>Paciente<select id="pac"><option value="">Escribir datos a mano</option>${pacientes.map((x) => `<option value="${x.id}" ${x.id === pid ? 'selected' : ''}>${esc(x.apellidos || '')} ${esc(x.nombres || '')}</option>`).join('')}</select></label>
      <div class="card fm-auto">
        <b>✍️ Llénalo con lo que escribas o dictes</b>
        <p class="peq muted">Ej.: "Motivo de consulta dolor de garganta. Enfermedad actual cuadro de 3 días… Presión 120/80, frecuencia cardiaca 88, temperatura 38,5. Al examen amígdalas con exudado. Diagnóstico faringoamigdalitis aguda. Plan amoxicilina…"</p>
        <textarea id="redaccion" rows="4" placeholder="Escribe o toca el micrófono para dictar lo del paciente"></textarea>
        <div class="fm-bts"><button type="button" class="btn btn-cta" id="llenar">Llenar formulario</button>${ult ? `<button type="button" class="btn btn-borde" id="ultima">Usar la última consulta (${esc((ult.fecha || '').split('-').reverse().join('/'))})</button>` : ''}</div>
      </div>
      <details class="fm-sec" open><summary><span class="fm-l">A</span>Datos del establecimiento y usuario / paciente</summary><div class="fm-grid">
        <label>Institución del sistema<input name="institucion" value="MSP"></label><label>Unicódigo<input name="unicodigo" inputmode="numeric"></label>
        <label class="fm-full">Establecimiento de salud<input name="unidad"></label>
        <label>N.° historia clínica única<input name="hcu"></label><label>N.° de archivo<input name="archivo"></label>
        <label>Apellidos<input name="apellidos"></label><label>Nombres<input name="nombres"></label>
        <label>Cédula<input name="cedula" inputmode="numeric"></label><label>N.° de hoja<input name="hoja"></label>
        <label>Sexo<input name="sexo"></label><label>Edad<input name="edad"></label>
        <label>Cantón<input name="canton"></label><label>Provincia<input name="provincia"></label>
      </div></details>
      ${F.s.map(bloque).join('')}
      <details class="fm-sec" open><summary><span class="fm-l">✓</span>Datos del profesional responsable</summary><div class="fm-grid">
        <label>Fecha<input name="fecha"></label><label>Hora<input name="hora"></label>
        <p class="peq muted fm-full">Tu nombre, cédula y registro salen de tu perfil.</p></div></details>
      <div class="fm-desc">
        <button type="button" class="btn btn-grande" data-fmt="docx">📝 Word</button>
        <button type="button" class="btn btn-grande" data-fmt="xlsx">📊 Excel</button>
        <button type="button" class="btn btn-grande" data-fmt="pdf">📄 PDF</button>
      </div>
      <p class="peq muted">Revisa los datos antes de imprimir. Bloques y variables según el instructivo de la Historia Clínica Única (AM 00115-2021).</p>
    </form>`;
  const f = root.querySelector('#ff');
  const poner = (v) => {
    for (const [key, val] of Object.entries(v)) {
      const els = f.querySelectorAll(`[name="${key}"]`);
      if (!els.length || val == null || val === '') continue;
      if (els[0].type === 'checkbox' || els[0].type === 'radio') { const set = new Set([].concat(val)); els.forEach((e) => { if (set.has(e.value)) e.checked = true; }); continue; }
      els[0].value = val;
    }
  };
  poner(base);
  root.querySelector('#pac').onchange = (e) => ctx.navegar(`#/formulario?f=${k}${e.target.value ? '&paciente=' + e.target.value : ''}`, true);
  root.querySelector('#llenar').onclick = async () => {
    const t = root.querySelector('#redaccion').value.trim();
    if (!t) return toast('Escribe o dicta primero lo del paciente', 'error');
    const v = await desdeTexto(t, carrera);
    poner(v); toast(`Listo: ${Object.keys(v).filter((x) => f.querySelector(`[name="${x}"]`)).length} campos llenados. Revisa y descarga.`);
  };
  root.querySelector('#ultima')?.addEventListener('click', async () => {
    const v = await desdeTexto(textoRegistro(ult), ult.tipo === 'soapie' ? 'enfermeria' : carrera);
    const cies = cieRegistro(ult);
    if (cies.length) v.dx = [v.dx?.replace(/\s*·\s*CIE-10.*$/, ''), `CIE-10 ${cies.join(', ')}`].filter(Boolean).join(' · ');
    poner(v); toast('Formulario llenado con la última consulta');
  });
  const leer = () => {
    const v = {};
    for (const e of f.querySelectorAll('[name]')) {
      if (e.type === 'checkbox') { (v[e.name] ||= []); if (e.checked) v[e.name].push(e.value); }
      else if (e.type === 'radio') { if (e.checked) v[e.name] = e.value; }
      else v[e.name] = e.value.trim();
    }
    return v;
  };
  root.querySelectorAll('[data-fmt]').forEach((b) => b.onclick = async () => {
    const v = leer(), M = modelo(k, perfil, v), fmt = b.dataset.fmt;
    const nom = `MSP_${k}_${(v.apellidos || 'paciente').split(' ')[0]}_${hoyISO()}`.replace(/[^\w.-]+/g, '_');
    try {
      b.disabled = true;
      const blob = fmt === 'docx' ? docx(M) : fmt === 'xlsx' ? xlsxForm(M) : await pdfForm(M);
      await compartirArchivo(`${nom}.${fmt}`, blob);
      if (p) await guardar('registros', { paciente_id: p.id, tipo: 'documento', fecha: hoyISO(), datos: { documento: 'form-' + k, resumen: `${nomK(k)} · ${titulo(k)}`, cie: v.dx || '' } });
      toast('Formulario listo');
    } catch (e) { console.error(e); toast('No se pudo generar el archivo', 'error'); }
    finally { b.disabled = false; }
  });
}
