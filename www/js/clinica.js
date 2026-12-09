// Motor clínico de Rural360: calcula, para cada paciente, qué le toca, qué ya se hizo y qué está atrasado.
// Lo usan PELDI, el tarjetero de vacunas y las alertas. Todo corre en el celular, sin internet.
//
// ⚠️ Los esquemas de abajo siguen la normativa del MSP (Ecuador) y la estrategia Ecuador Crece Sin Desnutrición
// Infantil (paquete priorizado PELDI). Son datos editables: si el MSP actualiza el esquema, se cambia aquí.
import { parseFecha, fechaISO, hoyISO } from './ui.js';
import { planProgramas } from './prog.js';

// ───────────── Fechas ─────────────
export const sumarDias = (iso, n) => { const d = parseFecha(iso); d.setDate(d.getDate() + n); return fechaISO(d); };
export function sumarMeses(iso, n) {
  const d = parseFecha(iso), dia = d.getDate();
  d.setDate(1); d.setMonth(d.getMonth() + n);
  d.setDate(Math.min(dia, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return fechaISO(d);
}
export const difDias = (a, b) => Math.round((parseFecha(b) - parseFecha(a)) / 86400000);
export function edadMeses(fechaNac, hoy = hoyISO()) {
  if (!fechaNac) return null;
  const n = parseFecha(fechaNac), h = parseFecha(hoy);
  let m = (h.getFullYear() - n.getFullYear()) * 12 + (h.getMonth() - n.getMonth());
  if (h.getDate() < n.getDate()) m--;
  return m;
}
export const edadDias = (fechaNac, hoy = hoyISO()) => fechaNac ? difDias(fechaNac, hoy) : null;

// ───────────── Embarazo ─────────────
export const fppDesdeFum = (fum) => sumarDias(fum, 280);                       // Naegele
export const fumDesdeFpp = (fpp) => sumarDias(fpp, -280);
export function edadGestacional(fum, fecha = hoyISO()) {
  if (!fum) return null;
  const d = difDias(fum, fecha);
  return { dias: d, semanas: Math.floor(d / 7), resto: d % 7, texto: `${Math.floor(d / 7)}+${d % 7} sem` };
}
export const trimestre = (sem) => sem < 14 ? 1 : sem < 28 ? 2 : 3;
// FUM efectiva de la gestante: FUM registrada o, si solo hay FPP por eco, la que corresponde
export const fumDe = (p) => p?.datos?.fum || (p?.datos?.fpp_eco ? fumDesdeFpp(p.datos.fpp_eco) : null);

// ───────────── Catálogos ─────────────
// Esquema regular de vacunación MSP Ecuador (Manual de Inmunizaciones 2026, tabla 15; actualizado en agosto de 2025):
// varicela en 2 dosis (15 meses y 5 años, intervalo mínimo 3 meses).
// hexavalente reemplaza a pentavalente, neumococo 13 reemplaza a neumococo 10, VPH dosis única a niñas y niños de 9 años.
// "equiv": vacunas del esquema antiguo que cuentan como esa dosis (niños que iniciaron con pentavalente + fIPV / DPT).
export const VACUNAS = [
  { id: 'bcg', nombre: 'BCG', dosis: [{ n: 1, meses: 0, et: 'Dosis única (RN)' }] },
  { id: 'hb', nombre: 'Hepatitis B pediátrica', dosis: [{ n: 1, meses: 0, et: 'RN (primeras 24 h)' }] },
  { id: 'hexa', nombre: 'Hexavalente (DTP-HB-Hib-Polio)', equiv: ['penta'], dosis: [{ n: 1, meses: 2, et: '1ª' }, { n: 2, meses: 4, et: '2ª' }, { n: 3, meses: 6, et: '3ª' }, { n: 4, meses: 18, et: '4ª (refuerzo)', equiv: ['dpt'] }] },
  { id: 'neumo', nombre: 'Neumococo 13 valente', equiv: ['neumo10'], dosis: [{ n: 1, meses: 2, et: '1ª' }, { n: 2, meses: 4, et: '2ª' }, { n: 3, meses: 6, et: '3ª' }] },
  { id: 'rota', nombre: 'Rotavirus', dosis: [{ n: 1, meses: 2, et: '1ª' }, { n: 2, meses: 4, et: '2ª' }] },
  { id: 'bopv', nombre: 'bOPV (polio oral)', dosis: [{ n: 1, meses: 6, et: '1ª' }, { n: 2, meses: 18, et: '2ª' }, { n: 3, meses: 60, et: '3ª · 5 años' }] },
  { id: 'influ', nombre: 'Influenza estacional', dosis: [{ n: 1, meses: 6, et: '1ª' }, { n: 2, meses: 7, et: '2ª' }] },
  { id: 'srp', nombre: 'SRP (sarampión, rubéola, paperas)', dosis: [{ n: 1, meses: 12, et: '1ª' }, { n: 2, meses: 18, et: '2ª' }] },
  { id: 'fa', nombre: 'Fiebre amarilla', dosis: [{ n: 1, meses: 12, et: 'Dosis única' }] },
  { id: 'varicela', nombre: 'Varicela', dosis: [{ n: 1, meses: 15, et: '1ª' }, { n: 2, meses: 60, et: '2ª · 5 años' }] },
  { id: 'dpt', nombre: 'DPT', dosis: [{ n: 2, meses: 60, et: 'Refuerzo · 5 años' }] },
  { id: 'vph', nombre: 'VPH (niñas y niños)', dosis: [{ n: 1, meses: 108, et: 'Dosis única · 9 años' }] },
  { id: 'td', nombre: 'dT (difteria y tétanos)', dosis: [{ n: 1, meses: 180, et: '15 años' }] },
];
// Vacunas que se pueden registrar aunque no estén en el plan (carné con esquema antiguo, etc.)
export const VACUNAS_OTRAS = [
  { id: 'penta', nombre: 'Pentavalente (esquema antiguo)' },
  { id: 'fipv', nombre: 'fIPV (esquema antiguo)' },
  { id: 'neumo10', nombre: 'Neumococo 10 (esquema antiguo)' },
];
export const VACUNAS_GESTANTE = [
  { id: 'dtpa', nombre: 'Tdap (gestante, > 20 semanas, 1 dosis en cada embarazo)' },
  { id: 'td', nombre: 'dT (según antecedente vacunal)' },
  { id: 'hb_adulto', nombre: 'Hepatitis B (según antecedente vacunal)' },
  { id: 'influ_adulto', nombre: 'Influenza estacional trivalente adulto' },
  { id: 'covid', nombre: 'COVID-19' },
];
export const nombreVacuna = (id) => [...VACUNAS, ...VACUNAS_OTRAS, ...VACUNAS_GESTANTE].find((v) => v.id === id)?.nombre || id;

// Controles de niño sano: RN al día 3–5, mensual el 1.er año, bimestral el 2.º
export const CONTROLES_NINO = [
  { dias: 4, et: 'Recién nacido (día 3–5)' },
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => ({ meses: m, et: `${m} ${m === 1 ? 'mes' : 'meses'}` })),
  ...[14, 16, 18, 20, 22].map((m) => ({ meses: m, et: `${m} meses` })),
];
// 8 contactos prenatales (OMS 2016) por semana de gestación
export const CONTACTOS_PRENATALES = [12, 20, 26, 30, 34, 36, 38, 40];
// Controles de puerperio (mínimo 3): ~1 semana, 4 semanas, 12 semanas
export const CONTROLES_POSPARTO = [{ dias: 7, et: '1.er control (día 3–7)' }, { dias: 28, et: '2.º control (4 semanas)' }, { dias: 84, et: '3.er control (12 semanas)' }];

export const EXAMENES = {
  hb: 'Hemoglobina / biometría',
  vih: 'VIH (prueba rápida)',
  sifilis: 'Sífilis (VDRL / prueba rápida)',
  hepb: 'Hepatitis B (HBsAg)',
  glucosa: 'Glucosa en ayunas',
  osullivan: "Test de O'Sullivan / tamizaje de diabetes gestacional",
  emo: 'EMO / urocultivo',
  grupo: 'Grupo y factor Rh',
  torch: 'TORCH',
  chagas: 'Chagas',
  tiroides: 'Función tiroidea',
  proteinuria: 'Proteinuria',
  sgb: 'Estreptococo grupo B (35–37 sem)',
  eco: 'Ecografía obstétrica',
  pap: 'Citología vaginal (PAP)',
  vph: 'Prueba de VPH (tamizaje cervicouterino)',
  hba1c: 'Hemoglobina glicosilada (HbA1c)',
  creatinina: 'Creatinina sérica',
  lipidos: 'Perfil lipídico',
  fondo_ojo: 'Fondo de ojo',
  pie_diabetico: 'Examen del pie diabético',
  baciloscopia: 'Baciloscopia (BK)',
  pcr_tb: 'PCR para TB (GeneXpert)',
  bhcg: 'BHCG',
  tamizaje_neonatal: 'Tamizaje metabólico neonatal',
  tamizaje_auditivo: 'Tamizaje auditivo neonatal',
  edimburgo: 'Escala de Edimburgo (depresión posparto)',
  otro: 'Otro',
};
export const SUPLEMENTOS = {
  hierro_folico: 'Hierro + ácido fólico',
  calcio: 'Calcio',
  asa: 'Ácido acetilsalicílico 150 mg (prevención de preeclampsia)',
  micronutrientes: 'Micronutrientes en polvo (chispas, 90 sobres)',
  hierro: 'Hierro / sulfato ferroso',
  vitamina_a: 'Vitamina A',
  otro: 'Otro',
};
export const LACTANCIA = { exclusiva: 'Lactancia materna exclusiva', mixta: 'Mixta', artificial: 'Fórmula', complementaria: 'LM + alimentación complementaria' };
export const TIPOS_REGISTRO = {
  control_prenatal: { nombre: 'Control prenatal', icono: '🤰' },
  control_posparto: { nombre: 'Control de puerperio', icono: '🤱' },
  control_nino: { nombre: 'Control de niño sano', icono: '👶' },
  vacuna: { nombre: 'Vacuna', icono: '💉' },
  suplemento: { nombre: 'Suplemento', icono: '💊' },
  laboratorio: { nombre: 'Examen / tamizaje', icono: '🧪' },
  consejeria: { nombre: 'Consejería', icono: '💬' },
  odontologia: { nombre: 'Atención odontológica', icono: '🦷' },
  odontograma: { nombre: 'Odontograma', icono: '🦷' },
  soapie: { nombre: 'Nota de enfermería SOAPIE', icono: '📝' },
  kardex: { nombre: 'Orden de medicación (kárdex)', icono: '💊' },
  kardex_adm: { nombre: 'Medicación administrada', icono: '✔️' },
  pae: { nombre: 'Proceso de atención de enfermería', icono: '🧠' },
  riesgo_cv: { nombre: 'Riesgo cardiovascular', icono: '❤️' },
  consulta: { nombre: 'Atención (plantilla / CIE-10)', icono: '🩺' },
  documento: { nombre: 'Documento emitido', icono: '🖨️' },
  escala: { nombre: 'Escala clínica', icono: '📏' },
  aiepi: { nombre: 'Consulta AIEPI', icono: '👶' },
  control_cronico: { nombre: 'Control HTA / DM', icono: '❤️' },
  planificacion: { nombre: 'Planificación familiar', icono: '💊' },
  tb_dosis: { nombre: 'Dosis TB observada', icono: '🫁' },
  otro: { nombre: 'Otro', icono: '📝' },
};

// Riesgo de preeclampsia (checklist del curso): alto = 1 factor alto o ≥ 2 moderados
export const PE_ALTO = { pe_previa: 'Preeclampsia en embarazo anterior', multiple: 'Gestación múltiple', hta: 'Hipertensión crónica', dm: 'Diabetes tipo 1 o 2', renal: 'Enfermedad renal', autoinmune: 'Enfermedad autoinmune (LES, SAF)' };
export const PE_MODERADO = { nulipara: 'Primer embarazo (nuliparidad)', edad35: 'Edad materna ≥ 35 años', imc30: 'IMC pregestacional > 30', familiar: 'Historia familiar de preeclampsia', intervalo: 'Intervalo entre embarazos > 10 años' };
export function riesgoPreeclampsia(sel = []) {
  const altos = sel.filter((k) => PE_ALTO[k]).length, mods = sel.filter((k) => PE_MODERADO[k]).length;
  return { alto: altos >= 1 || mods >= 2, altos, mods };
}

// ───────────── Clasificación de pacientes ─────────────
export function esGestante(p) { return !!p?.grupos?.includes('embarazada'); }
export function esNinoPeldi(p, hoy = hoyISO()) {
  const m = edadMeses(p?.fecha_nac, hoy);
  return m !== null && m >= 0 && m < 24;
}
export function enPeldi(p, hoy) { return esGestante(p) || esNinoPeldi(p, hoy); }
export const esPuerpera = (p, hoy = hoyISO()) => !esGestante(p) && p?.datos?.parto?.fecha && difDias(p.datos.parto.fecha, hoy) <= 90;
export function edadAnios(fechaNac, hoy = hoyISO()) { const m = edadMeses(fechaNac, hoy); return m === null ? null : Math.floor(m / 12); }

// ───────────── Plan de cada paciente ─────────────
// Cada ítem: { id, grupo, nombre, fecha (objetivo), limite (desde aquí es atraso), hecho (fecha|null), estado, nuevo (registro sugerido) }
// estado: hecho | omitido (ya se hizo antes / no aplica) | vencido (pasó el límite) | toca (ya es la fecha) | proximo (≤14 días) | futuro | tardia
const PROXIMO_DIAS = 14;
function estadoItem(it, hoy) {
  if (it.hecho) return 'hecho';
  if (it.limite && hoy > it.limite) return 'vencido';
  if (hoy >= it.fecha) return 'toca';
  if (difDias(hoy, it.fecha) <= PROXIMO_DIAS) return 'proximo';
  return 'futuro';
}

// Asigna registros a "ventanas" en orden: el primer registro llena la primera ventana libre que lo acepta.
function asignar(slots, regs, clave) {
  const usados = new Set();
  for (const s of slots) {
    const r = regs.find((x) => !usados.has(x.id) && clave(x) >= s.desde && clave(x) <= s.hasta);
    if (r) { usados.add(r.id); s.hecho = r.fecha; }
  }
}

function planNino(p, regs, hoy) {
  const nac = p.fecha_nac;
  const items = [];
  const porTipo = (t) => regs.filter((r) => r.tipo === t).sort((a, b) => a.fecha.localeCompare(b.fecha));

  // Controles de niño sano (cada control llena una ventana de edad)
  const fechaDe = (c) => c.dias != null ? sumarDias(nac, c.dias) : sumarMeses(nac, c.meses);
  const ctrl = CONTROLES_NINO.map((c, i) => {
    const fecha = fechaDe(c);
    const sig = CONTROLES_NINO[i + 1];
    const fin = sig ? fechaDe(sig) : sumarMeses(nac, 24);
    return { id: 'ctrl-' + i, grupo: 'Controles', nombre: 'Control ' + c.et, fecha, limite: c.dias != null ? sumarDias(nac, 7) : sumarDias(fecha, 15),
      desde: i === 0 ? nac : sumarDias(fecha, -15), hasta: sumarDias(fin, -16), nuevo: { tipo: 'control_nino' } };
  });
  ctrl[ctrl.length - 1].hasta = sumarMeses(nac, 24);
  asignar(ctrl, porTipo('control_nino'), (r) => r.fecha);
  items.push(...ctrl);

  // Vacunas: cada dosis se identifica por vacuna + número de dosis (acepta equivalentes del esquema antiguo)
  const vacs = porTipo('vacuna');
  for (const v of VACUNAS) for (const d of v.dosis) {
    const ids = [v.id, ...(v.equiv || []), ...(d.equiv || [])];
    const fecha = sumarMeses(nac, d.meses);
    const cuatro = sumarMeses(nac, 48);
    const hecho = vacs.find((r) => {
      const vac = r.datos?.vacuna;
      if (!ids.includes(vac)) return false;
      if (v.id === 'dpt') return Number(r.datos?.dosis) === d.n || r.fecha >= cuatro;   // DPT de los 5 años
      if (vac === 'dpt') return r.fecha < cuatro;                                        // DPT de 18 m del esquema antiguo = hexa 4ª
      return Number(r.datos?.dosis) === d.n || !!d.equiv?.includes(vac);
    })?.fecha || null;
    items.push({ id: `vac-${v.id}-${d.n}`, grupo: 'Vacunas', nombre: `${v.nombre} · ${d.et}`, fecha, limite: sumarDias(fecha, d.meses === 0 ? 7 : d.meses >= 60 ? 365 : 28),
      hecho, nuevo: { tipo: 'vacuna', datos: { vacuna: v.id, dosis: d.n } } });
  }

  // Tamizajes
  const labs = porTipo('laboratorio');
  const lab = (ex) => labs.filter((r) => r.datos?.examen === ex);
  items.push({ id: 'tamiz-neo', grupo: 'Tamizajes', nombre: 'Tamizaje metabólico neonatal (24–72 h)', fecha: sumarDias(nac, 3), limite: sumarDias(nac, 28),
    hecho: lab('tamizaje_neonatal')[0]?.fecha || null, nuevo: { tipo: 'laboratorio', datos: { examen: 'tamizaje_neonatal' } } });
  items.push({ id: 'tamiz-aud', grupo: 'Tamizajes', nombre: 'Tamizaje auditivo neonatal (antes del mes)', fecha: sumarDias(nac, 7), limite: sumarMeses(nac, 3),
    hecho: lab('tamizaje_auditivo')[0]?.fecha || null, nuevo: { tipo: 'laboratorio', datos: { examen: 'tamizaje_auditivo' } } });
  const hbSlots = [6, 12, 18].map((m, i) => ({ id: 'hb-' + m, grupo: 'Tamizajes', nombre: `Hemoglobina ${i + 1}ª valoración · ${m} meses`,
    fecha: sumarMeses(nac, m), limite: sumarMeses(nac, m + 2), desde: sumarMeses(nac, m - 1), hasta: sumarMeses(nac, m + 5), nuevo: { tipo: 'laboratorio', datos: { examen: 'hb' } } }));
  asignar(hbSlots, lab('hb'), (r) => r.fecha);
  items.push(...hbSlots);

  // Suplementación: vitamina A y chispas (90 sobres = 6 meses, 1 sobre pasando un día)
  const sup = porTipo('suplemento');
  for (const [m, dosis] of [[6, '100 000 UI'], [12, '200 000 UI'], [18, '200 000 UI']]) {
    const fecha = sumarMeses(nac, m);
    const hecho = sup.find((r) => r.datos?.producto === 'vitamina_a' && r.fecha >= sumarMeses(nac, m - 1) && r.fecha < sumarMeses(nac, m + 5))?.fecha || null;
    items.push({ id: 'vita-' + m, grupo: 'Suplementos', nombre: `Vitamina A ${dosis} · ${m} meses`, fecha, limite: sumarDias(fecha, 60), hecho,
      nuevo: { tipo: 'suplemento', datos: { producto: 'vitamina_a' } } });
  }
  const chis = [6, 12, 18].map((m, i) => ({ id: 'micro-' + m, grupo: 'Suplementos', nombre: `Chispas (micronutrientes) · ${i + 1}ª entrega de 90 sobres · ${m} meses`,
    fecha: sumarMeses(nac, m), limite: sumarDias(sumarMeses(nac, m), 45), desde: sumarMeses(nac, m - 1), hasta: sumarMeses(nac, m + 5),
    nuevo: { tipo: 'suplemento', datos: { producto: 'micronutrientes', cantidad: '90 sobres' } } }));
  asignar(chis, sup.filter((r) => ['micronutrientes', 'hierro'].includes(r.datos?.producto)), (r) => r.fecha);
  items.push(...chis);

  // Identidad: inscripción en Registro Civil
  items.push({ id: 'rc', grupo: 'Identidad', nombre: 'Inscripción en el Registro Civil / cédula', fecha: sumarDias(nac, 30), limite: sumarDias(nac, 90),
    hecho: p.datos?.inscrito_rc || (p.cedula ? nac : null) || null, accion: 'editar' });

  return items.map((it) => ({ ...it, estado: estadoItem(it, hoy) }));
}

function planGestante(p, regs, hoy) {
  const fum = fumDe(p);
  if (!fum) return [{ id: 'fum', grupo: 'Datos', nombre: 'Registrar FUM o FPP por ecografía', fecha: hoy, limite: null, hecho: null, estado: 'toca', accion: 'editar' }];
  const eg = (f) => difDias(fum, f) / 7;
  const sem = (w) => sumarDias(fum, Math.round(w * 7));
  const egHoy = eg(hoy);
  const items = [];
  const porTipo = (t) => regs.filter((r) => r.tipo === t && r.fecha >= sumarDias(fum, -14)).sort((a, b) => a.fecha.localeCompare(b.fecha));

  // Captación temprana (antes de las 12 semanas)
  const ctrls = porTipo('control_prenatal');
  items.push({ id: 'captacion', grupo: 'Controles', nombre: 'Captación temprana (< 12 semanas)', fecha: sem(8), limite: sem(12),
    hecho: ctrls[0] && eg(ctrls[0].fecha) < 12 ? ctrls[0].fecha : null, nuevo: { tipo: 'control_prenatal' },
    ...(ctrls[0] && eg(ctrls[0].fecha) >= 12 ? { estado: 'tardia', detalle: `Captación tardía a las ${Math.floor(eg(ctrls[0].fecha))} semanas` } : {}) });

  // 8 contactos prenatales: un control llena el siguiente contacto si ya está cerca de su semana
  const slots = CONTACTOS_PRENATALES.map((w, i) => ({ id: 'cpn-' + (i + 1), grupo: 'Controles', nombre: `Control prenatal ${i + 1} · ${w} semanas`,
    fecha: sem(w), limite: sem(w + 2), nuevo: { tipo: 'control_prenatal' } }));
  let k = 0;
  for (const c of ctrls) {
    if (k < slots.length && (k === 0 || eg(c.fecha) >= CONTACTOS_PRENATALES[k] - 6)) slots[k++].hecho = c.fecha;
  }
  items.push(...slots);

  // Exámenes y ecografías por trimestre (checklist de control prenatal del curso)
  const labs = porTipo('laboratorio');
  const ex = (id, ventanas, grupo = 'Exámenes') => {
    const s = ventanas.map(([w, d, h, et]) => ({ id: `lab-${id}-${w}`, grupo, nombre: `${EXAMENES[id]} · ${et}`, fecha: sem(w), limite: sem(w + 4),
      desde: sem(d), hasta: sem(h), nuevo: { tipo: 'laboratorio', datos: { examen: id } } }));
    asignar(s, labs.filter((r) => r.datos?.examen === id), (r) => r.fecha);
    items.push(...s);
  };
  ex('grupo', [[12, -2, 42, 'captación']]);
  ex('hb', [[12, -2, 20, 'captación'], [28, 26, 34, 'semana 28']]);
  ex('vih', [[12, -2, 19, 'captación'], [24, 20, 42, 'después de la semana 20']]);
  ex('sifilis', [[12, -2, 19, 'captación'], [24, 20, 42, 'después de la semana 20']]);
  ex('hepb', [[12, -2, 42, 'captación']]);
  ex('glucosa', [[12, -2, 22, 'captación']]);
  ex('emo', [[12, -2, 19, 'captación'], [24, 20, 42, 'después de la semana 20']]);
  ex('osullivan', [[24, 23, 30, 'semana 24–28']]);
  ex('sgb', [[36, 34, 40, 'semana 35–37']]);
  ex('pap', [[16, -2, 42, 'durante el embarazo']]);
  ex('eco', [[12, 10, 15, '1.ª · 11–14 semanas'], [22, 17, 26, '2.ª · morfológica 18–24 semanas'], [33, 29, 38, '3.ª · crecimiento 30–36 semanas']], 'Ecografías');

  // Odontología
  const odo = porTipo('odontologia');
  items.push({ id: 'odonto', grupo: 'Exámenes', nombre: 'Valoración odontológica', fecha: sem(14), limite: sem(28), hecho: odo[0]?.fecha || null, nuevo: { tipo: 'odontologia' } });

  // Suplementación continua: hierro + ácido fólico, y ASA/calcio según riesgo de preeclampsia
  const sup = porTipo('suplemento');
  const contin = (prod, id, nombre, desde) => {
    const ult = sup.filter((r) => r.datos?.producto === prod).pop();
    const fecha = ult ? sumarDias(ult.fecha, 30) : (desde && hoy < desde ? desde : (ctrls[0]?.fecha || hoy));
    items.push({ id, grupo: 'Suplementos', nombre, fecha, limite: sumarDias(fecha, 15), hecho: null,
      detalle: ult ? `Última entrega: ${ult.fecha}` : 'Sin entregas registradas', nuevo: { tipo: 'suplemento', datos: { producto: prod } } });
  };
  if (egHoy < 42) contin('hierro_folico', 'hierro', 'Hierro 60 mg + ácido fólico 0,4 mg (entrega mensual)');
  const pe = riesgoPreeclampsia(p.datos?.riesgo_pe || []);
  if (pe.alto && egHoy < 36) contin('asa', 'asa', 'Ácido acetilsalicílico 150 mg en la noche (inicio semana 11–16, hasta la 36)', sem(11));
  if (pe.alto && p.datos?.bajo_lacteos && egHoy < 42) contin('calcio', 'calcio', 'Calcio 1,5 g/día (riesgo alto y bajo consumo de lácteos)', sem(12));
  if (!p.datos?.riesgo_pe_eval) items.push({ id: 'pe-eval', grupo: 'Riesgo', nombre: 'Evaluar riesgo de preeclampsia', fecha: ctrls[0]?.fecha || hoy, limite: sem(16), hecho: null, accion: 'preeclampsia' });

  // Vacunas
  const vac = porTipo('vacuna');
  items.push({ id: 'vac-dtpa', grupo: 'Vacunas', nombre: 'Tdap (después de las 20 semanas, 1 dosis por embarazo)', fecha: sem(20), limite: sem(36),
    hecho: vac.find((r) => r.datos?.vacuna === 'dtpa')?.fecha || null, nuevo: { tipo: 'vacuna', datos: { vacuna: 'dtpa', dosis: 1 } } });
  items.push({ id: 'vac-influ', grupo: 'Vacunas', nombre: 'Influenza (según historial / temporada)', fecha: sem(14), limite: null,
    hecho: vac.find((r) => r.datos?.vacuna === 'influ_adulto')?.fecha || null, nuevo: { tipo: 'vacuna', datos: { vacuna: 'influ_adulto', dosis: 1 } } });

  // Referencia del parto y ¿ya dio a luz?
  if (p.datos?.riesgo === 'Alto') items.push({ id: 'ref-parto', grupo: 'Parto', nombre: 'Referencia del parto a mayor nivel (34 semanas, riesgo alto)', fecha: sem(34), limite: sem(36),
    hecho: p.datos?.referida || null, accion: 'editar' });
  if (egHoy >= 41) items.push({ id: 'parto', grupo: 'Parto', nombre: egHoy >= 42 ? 'Pasó las 42 semanas: confirma si ya dio a luz y registra el parto' : '41 semanas: vigilar y registrar el parto',
    fecha: sem(40), limite: sem(42), hecho: null, accion: 'parto' });

  return items.map((it) => ({ ...it, estado: it.estado || estadoItem(it, hoy) }));
}

function planPosparto(p, regs, hoy) {
  const parto = p.datos.parto.fecha;
  const items = [];
  const ctrls = regs.filter((r) => r.tipo === 'control_posparto' && r.fecha >= parto).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const slots = CONTROLES_POSPARTO.map((c, i) => ({ id: 'pp-' + (i + 1), grupo: 'Puerperio', nombre: 'Control posparto · ' + c.et,
    fecha: sumarDias(parto, c.dias), limite: sumarDias(parto, c.dias + (i === 0 ? 3 : 14)),
    desde: i === 0 ? parto : sumarDias(parto, CONTROLES_POSPARTO[i - 1].dias + 7), hasta: CONTROLES_POSPARTO[i + 1] ? sumarDias(parto, CONTROLES_POSPARTO[i + 1].dias - 7) : sumarDias(parto, 120),
    nuevo: { tipo: 'control_posparto' } }));
  asignar(slots, ctrls, (r) => r.fecha);
  items.push(...slots);
  const edim = regs.find((r) => r.tipo === 'laboratorio' && r.datos?.examen === 'edimburgo' && r.fecha >= parto);
  items.push({ id: 'pp-edim', grupo: 'Puerperio', nombre: 'Tamizaje de depresión posparto (Escala de Edimburgo)', fecha: sumarDias(parto, 14), limite: sumarDias(parto, 60),
    hecho: edim?.fecha || null, nuevo: { tipo: 'laboratorio', datos: { examen: 'edimburgo' } } });
  const hf = regs.filter((r) => r.tipo === 'suplemento' && r.datos?.producto === 'hierro_folico' && r.fecha >= parto).pop();
  if (difDias(parto, hoy) < 90) {
    const f = hf ? sumarDias(hf.fecha, 30) : sumarDias(parto, 7);
    items.push({ id: 'pp-hierro', grupo: 'Puerperio', nombre: 'Hierro + ácido fólico (hasta 3 meses posparto)', fecha: f, limite: sumarDias(f, 15), hecho: null,
      detalle: hf ? `Última entrega: ${hf.fecha}` : 'Sin entregas registradas', nuevo: { tipo: 'suplemento', datos: { producto: 'hierro_folico' } } });
  }
  const pf = regs.find((r) => r.tipo === 'consejeria' && /planific/i.test(r.datos?.tema || '') && r.fecha >= parto) || (p.grupos?.includes('planificacion') ? { fecha: parto } : null);
  items.push({ id: 'pp-pf', grupo: 'Puerperio', nombre: 'Consejería y método de planificación familiar', fecha: sumarDias(parto, 28), limite: sumarDias(parto, 60),
    hecho: pf?.fecha || null, nuevo: { tipo: 'consejeria', datos: { tema: 'Planificación familiar' } } });
  return items.map((it) => ({ ...it, estado: estadoItem(it, hoy) }));
}

export function planPaciente(p, registros, hoy = hoyISO()) {
  const regs = registros.filter((r) => r.paciente_id === p.id && !r.deleted);
  const out = [];
  let programa = null;
  if (esGestante(p)) { programa = 'gestante'; out.push(...planGestante(p, regs, hoy)); }
  else if (esPuerpera(p, hoy)) { programa = 'puerpera'; out.push(...planPosparto(p, regs, hoy)); }
  else if (p.fecha_nac && esNinoPeldi(p, hoy)) { programa = 'nino'; out.push(...planNino(p, regs, hoy)); }
  else if (p.fecha_nac && edadMeses(p.fecha_nac, hoy) < 192) {   // 2 a 15 años: solo vacunas (5, 9 y 15 años, y atrasadas)
    programa = 'vacunas';
    out.push(...planNino(p, regs, hoy).filter((i) => i.grupo === 'Vacunas'));
  }
  const extra = planProgramas(p, regs, hoy);
  out.push(...extra.items.map((it) => ({ ...it, estado: estadoItem(it, hoy) })));
  const programas = extra.programas;
  if (!programa && programas.length) programa = programas[0];
  const omitidos = p.datos?.omitidos || {};
  for (const it of out) if (!it.hecho && omitidos[it.id]) { it.estado = 'omitido'; it.detalle = omitidos[it.id]; }
  const vencidos = out.filter((i) => i.estado === 'vencido');
  const tocan = out.filter((i) => i.estado === 'toca');
  const proximos = out.filter((i) => i.estado === 'proximo');
  const semaforo = !programa ? null : vencidos.length ? 'rojo' : tocan.length ? 'amarillo' : 'verde';
  return { programa, programas, items: out, vencidos, tocan, proximos, semaforo };
}

// Lista de alertas de todos los pacientes + citas no cumplidas
export function calcularAlertas(pacientes, registros, citas, hoy = hoyISO()) {
  const pmap = Object.fromEntries(pacientes.map((p) => [p.id, p]));
  const alertas = [];
  for (const p of pacientes) {
    const plan = planPaciente(p, registros, hoy);
    for (const it of plan.items) {
      if (it.estado === 'vencido' || it.estado === 'toca' || it.estado === 'proximo') {
        alertas.push({ nivel: it.estado === 'vencido' ? 'rojo' : it.estado === 'toca' ? 'amarillo' : 'azul', paciente: p, item: it, fecha: it.fecha, programa: plan.programa });
      }
    }
  }
  // Citas: pendientes de días anteriores (sin marcar) y no asistió sin cita posterior
  const porPac = {};
  for (const c of citas) (porPac[c.paciente_id] ||= []).push(c);
  for (const c of citas) {
    const dia = c.fecha.slice(0, 10);
    const p = pmap[c.paciente_id];
    if (c.estado === 'pendiente' && dia < hoy) alertas.push({ nivel: 'amarillo', paciente: p, cita: c, fecha: dia, tipo: 'sin_marcar' });
    if (c.estado === 'no_asistio' && difDias(dia, hoy) <= 60) {
      const reagendada = (porPac[c.paciente_id] || []).some((x) => x.id !== c.id && x.fecha > c.fecha && x.estado !== 'cancelado');
      if (!reagendada) alertas.push({ nivel: 'rojo', paciente: p, cita: c, fecha: dia, tipo: 'no_asistio' });
    }
  }
  const orden = { rojo: 0, amarillo: 1, azul: 2 };
  return alertas.sort((a, b) => orden[a.nivel] - orden[b.nivel] || a.fecha.localeCompare(b.fecha));
}

// ───────────── Calculadoras ─────────────
export function imc(pesoKg, tallaCm) {
  const v = pesoKg / ((tallaCm / 100) ** 2);
  const cls = v < 18.5 ? 'Bajo peso' : v < 25 ? 'Normal' : v < 30 ? 'Sobrepeso' : v < 35 ? 'Obesidad grado I' : v < 40 ? 'Obesidad grado II' : 'Obesidad grado III';
  return { valor: v, clase: cls };
}
// CKD-EPI 2021 (sin raza). creatinina en mg/dL
export function ckdEpi2021(cr, edadAnios, sexo) {
  const f = sexo === 'F';
  const k = f ? 0.7 : 0.9, a = f ? -0.241 : -0.302;
  return 142 * Math.min(cr / k, 1) ** a * Math.max(cr / k, 1) ** -1.2 * 0.9938 ** edadAnios * (f ? 1.012 : 1);
}
export function cockcroftGault(cr, edadAnios, pesoKg, sexo) {
  return ((140 - edadAnios) * pesoKg) / (72 * cr) * (sexo === 'F' ? 0.85 : 1);
}
export function estadioERC(tfg) {
  return tfg >= 90 ? 'G1 (normal o alto)' : tfg >= 60 ? 'G2 (levemente disminuido)' : tfg >= 45 ? 'G3a' : tfg >= 30 ? 'G3b' : tfg >= 15 ? 'G4' : 'G5 (falla renal)';
}
// Holliday-Segar: mL/día de mantenimiento
export function hollidaySegar(pesoKg) {
  const d = pesoKg <= 10 ? pesoKg * 100 : pesoKg <= 20 ? 1000 + (pesoKg - 10) * 50 : 1500 + (pesoKg - 20) * 20;
  const h = pesoKg <= 10 ? pesoKg * 4 : pesoKg <= 20 ? 40 + (pesoKg - 10) * 2 : 60 + (pesoKg - 20);
  return { dia: d, hora: h };
}
// Goteo: volumen (mL) en horas con factor de goteo (gotas/mL)
export function goteo(volMl, horas, factor) {
  const mlh = volMl / horas;
  return { mlh, gotasMin: (volMl * factor) / (horas * 60) };
}
