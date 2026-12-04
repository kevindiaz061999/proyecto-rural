// Motor clínico de Rural360: calcula, para cada paciente, qué le toca, qué ya se hizo y qué está atrasado.
// Lo usan PELDI, el tarjetero de vacunas y las alertas. Todo corre en el celular, sin internet.
//
// ⚠️ Los esquemas de abajo siguen la normativa del MSP (Ecuador) y la estrategia Ecuador Crece Sin Desnutrición
// Infantil (paquete priorizado PELDI). Son datos editables: si el MSP actualiza el esquema, se cambia aquí.
import { parseFecha, fechaISO, hoyISO } from './ui.js';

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
// Esquema regular de vacunación infantil (MSP Ecuador). meses = edad recomendada.
export const VACUNAS = [
  { id: 'bcg', nombre: 'BCG', dosis: [{ n: 1, meses: 0, et: 'Dosis única (RN)' }] },
  { id: 'hb', nombre: 'Hepatitis B pediátrica', dosis: [{ n: 1, meses: 0, et: 'RN (primeras 24 h)' }] },
  { id: 'rota', nombre: 'Rotavirus', dosis: [{ n: 1, meses: 2, et: '1ª' }, { n: 2, meses: 4, et: '2ª' }] },
  { id: 'fipv', nombre: 'fIPV (polio inactivada)', dosis: [{ n: 1, meses: 2, et: '1ª' }, { n: 2, meses: 4, et: '2ª' }] },
  { id: 'bopv', nombre: 'bOPV (polio oral)', dosis: [{ n: 1, meses: 6, et: '3ª dosis de polio' }, { n: 2, meses: 18, et: 'Refuerzo' }] },
  { id: 'penta', nombre: 'Pentavalente', dosis: [{ n: 1, meses: 2, et: '1ª' }, { n: 2, meses: 4, et: '2ª' }, { n: 3, meses: 6, et: '3ª' }] },
  { id: 'neumo', nombre: 'Neumococo conjugada', dosis: [{ n: 1, meses: 2, et: '1ª' }, { n: 2, meses: 4, et: '2ª' }, { n: 3, meses: 6, et: '3ª' }] },
  { id: 'influ', nombre: 'Influenza pediátrica', dosis: [{ n: 1, meses: 6, et: '1ª' }, { n: 2, meses: 7, et: '2ª' }] },
  { id: 'srp', nombre: 'SRP (sarampión, rubéola, paperas)', dosis: [{ n: 1, meses: 12, et: '1ª' }, { n: 2, meses: 18, et: '2ª' }] },
  { id: 'fa', nombre: 'Fiebre amarilla', dosis: [{ n: 1, meses: 12, et: 'Dosis única' }] },
  { id: 'varicela', nombre: 'Varicela', dosis: [{ n: 1, meses: 15, et: 'Dosis única' }] },
  { id: 'dpt', nombre: 'DPT', dosis: [{ n: 1, meses: 18, et: '1er refuerzo' }] },
];
export const VACUNAS_GESTANTE = [
  { id: 'dtpa', nombre: 'dTpa / dT (gestante)' },
  { id: 'influ_adulto', nombre: 'Influenza adulto (gestante)' },
];
export const nombreVacuna = (id) => [...VACUNAS, ...VACUNAS_GESTANTE].find((v) => v.id === id)?.nombre || id;

// Controles de niño sano: RN en la primera semana, mensual el 1.er año, bimestral el 2.º
export const CONTROLES_NINO = [
  { dias: 7, et: 'Recién nacido (1.ª semana)' },
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => ({ meses: m, et: `${m} ${m === 1 ? 'mes' : 'meses'}` })),
  ...[14, 16, 18, 20, 22].map((m) => ({ meses: m, et: `${m} meses` })),
];
// 8 contactos prenatales (OMS 2016) por semana de gestación
export const CONTACTOS_PRENATALES = [12, 20, 26, 30, 34, 36, 38, 40];

export const EXAMENES = {
  hb: 'Hemoglobina',
  vih: 'VIH (prueba rápida)',
  sifilis: 'Sífilis (VDRL / prueba rápida)',
  hepb: 'Hepatitis B (HBsAg)',
  glucosa: 'Glucosa / PTOG',
  emo: 'EMO / urocultivo',
  grupo: 'Grupo y factor Rh',
  tamizaje_neonatal: 'Tamizaje metabólico neonatal',
  otro: 'Otro',
};
export const SUPLEMENTOS = {
  hierro_folico: 'Hierro + ácido fólico',
  calcio: 'Calcio',
  micronutrientes: 'Micronutrientes en polvo',
  hierro: 'Hierro (gotas / jarabe)',
  vitamina_a: 'Vitamina A',
  otro: 'Otro',
};
export const LACTANCIA = { exclusiva: 'Lactancia materna exclusiva', mixta: 'Mixta', artificial: 'Fórmula', complementaria: 'LM + alimentación complementaria' };
export const TIPOS_REGISTRO = {
  control_prenatal: { nombre: 'Control prenatal', icono: '🤰' },
  control_nino: { nombre: 'Control de niño sano', icono: '👶' },
  vacuna: { nombre: 'Vacuna', icono: '💉' },
  suplemento: { nombre: 'Suplemento', icono: '💊' },
  laboratorio: { nombre: 'Examen / tamizaje', icono: '🧪' },
  consejeria: { nombre: 'Consejería', icono: '💬' },
  otro: { nombre: 'Otro', icono: '📝' },
};

// ───────────── Clasificación de pacientes ─────────────
export function esGestante(p) { return !!p?.grupos?.includes('embarazada'); }
export function esNinoPeldi(p, hoy = hoyISO()) {
  const m = edadMeses(p?.fecha_nac, hoy);
  return m !== null && m >= 0 && m < 24;
}
export function enPeldi(p, hoy) { return esGestante(p) || esNinoPeldi(p, hoy); }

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
  const mesesHoy = edadMeses(nac, hoy);
  const porTipo = (t) => regs.filter((r) => r.tipo === t).sort((a, b) => a.fecha.localeCompare(b.fecha));

  // Controles de niño sano (cada control llena una ventana de edad)
  const ctrl = CONTROLES_NINO.map((c, i) => {
    const fecha = c.dias != null ? sumarDias(nac, c.dias) : sumarMeses(nac, c.meses);
    const sig = CONTROLES_NINO[i + 1];
    const fin = sig ? (sig.dias != null ? sumarDias(nac, sig.dias) : sumarMeses(nac, sig.meses)) : sumarMeses(nac, 24);
    return { id: 'ctrl-' + i, grupo: 'Controles', nombre: 'Control ' + c.et, fecha, limite: sumarDias(fecha, c.dias != null ? 7 : 15),
      desde: i === 0 ? nac : sumarDias(fecha, -15), hasta: sumarDias(fin, -16), nuevo: { tipo: 'control_nino' } };
  });
  ctrl[ctrl.length - 1].hasta = sumarMeses(nac, 24);
  asignar(ctrl, porTipo('control_nino'), (r) => r.fecha);
  items.push(...ctrl);

  // Vacunas: cada dosis se identifica por vacuna + número de dosis
  const vacs = porTipo('vacuna');
  for (const v of VACUNAS) for (const d of v.dosis) {
    const fecha = sumarMeses(nac, d.meses);
    const hecho = vacs.find((r) => r.datos?.vacuna === v.id && Number(r.datos?.dosis) === d.n)?.fecha || null;
    items.push({ id: `vac-${v.id}-${d.n}`, grupo: 'Vacunas', nombre: `${v.nombre} · ${d.et}`, fecha, limite: sumarDias(fecha, d.meses === 0 ? 7 : 28),
      hecho, nuevo: { tipo: 'vacuna', datos: { vacuna: v.id, dosis: d.n } } });
  }

  // Tamizajes
  const labs = porTipo('laboratorio');
  const lab = (ex) => labs.filter((r) => r.datos?.examen === ex);
  items.push({ id: 'tamiz-neo', grupo: 'Tamizajes', nombre: 'Tamizaje metabólico neonatal (talón)', fecha: sumarDias(nac, 4), limite: sumarDias(nac, 28),
    hecho: lab('tamizaje_neonatal')[0]?.fecha || null, nuevo: { tipo: 'laboratorio', datos: { examen: 'tamizaje_neonatal' } } });
  const hbSlots = [
    { id: 'hb-6', grupo: 'Tamizajes', nombre: 'Hemoglobina (tamizaje de anemia) · 6 meses', fecha: sumarMeses(nac, 6), limite: sumarMeses(nac, 8), desde: sumarMeses(nac, 5), hasta: sumarMeses(nac, 11), nuevo: { tipo: 'laboratorio', datos: { examen: 'hb' } } },
    { id: 'hb-12', grupo: 'Tamizajes', nombre: 'Hemoglobina (control) · 12 meses', fecha: sumarMeses(nac, 12), limite: sumarMeses(nac, 14), desde: sumarMeses(nac, 11), hasta: sumarMeses(nac, 24), nuevo: { tipo: 'laboratorio', datos: { examen: 'hb' } } },
  ];
  asignar(hbSlots, lab('hb'), (r) => r.fecha);
  items.push(...hbSlots);

  // Suplementación
  const sup = porTipo('suplemento');
  for (const [m, dosis] of [[6, '100 000 UI'], [12, '200 000 UI'], [18, '200 000 UI']]) {
    const fecha = sumarMeses(nac, m);
    const hecho = sup.find((r) => r.datos?.producto === 'vitamina_a' && r.fecha >= sumarMeses(nac, m - 1) && r.fecha < sumarMeses(nac, m + 5))?.fecha || null;
    items.push({ id: 'vita-' + m, grupo: 'Suplementos', nombre: `Vitamina A ${dosis} · ${m} meses`, fecha, limite: sumarDias(fecha, 60), hecho,
      nuevo: { tipo: 'suplemento', datos: { producto: 'vitamina_a' } } });
  }
  if (mesesHoy >= 6 && mesesHoy < 24) {   // hierro / micronutrientes continuo de 6 a 23 meses
    const ult = sup.filter((r) => ['micronutrientes', 'hierro'].includes(r.datos?.producto)).pop();
    const fecha = ult ? sumarDias(ult.fecha, 60) : sumarMeses(nac, 6);
    items.push({ id: 'micro', grupo: 'Suplementos', nombre: 'Micronutrientes / hierro (entrega)', fecha, limite: sumarDias(fecha, 30), hecho: null,
      detalle: ult ? `Última entrega: ${ult.fecha}` : 'Sin entregas registradas', nuevo: { tipo: 'suplemento', datos: { producto: 'micronutrientes' } } });
  }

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

  // 8 contactos prenatales: cada control llena el siguiente contacto pendiente
  const slots = CONTACTOS_PRENATALES.map((w, i) => ({ id: 'cpn-' + (i + 1), grupo: 'Controles', nombre: `Control prenatal ${i + 1} · ${w} semanas`,
    fecha: sem(w), limite: sem(w + 2), nuevo: { tipo: 'control_prenatal' } }));
  let k = 0;   // un control llena el siguiente contacto si ya está cerca de su semana (controles extra no adelantan)
  for (const c of ctrls) {
    if (k < slots.length && (k === 0 || eg(c.fecha) >= CONTACTOS_PRENATALES[k] - 6)) slots[k++].hecho = c.fecha;
  }
  items.push(...slots);

  // Exámenes por trimestre
  const labs = porTipo('laboratorio');
  const ex = (id, ventanas) => {
    const s = ventanas.map(([w, d, h, et]) => ({ id: `lab-${id}-${w}`, grupo: 'Exámenes', nombre: `${EXAMENES[id]} · ${et}`, fecha: sem(w), limite: sem(w + 4),
      desde: sem(d), hasta: sem(h), nuevo: { tipo: 'laboratorio', datos: { examen: id } } }));
    asignar(s, labs.filter((r) => r.datos?.examen === id), (r) => r.fecha);
    items.push(...s);
  };
  ex('hb', [[12, -2, 20, '1.er trimestre'], [26, 21, 42, '24–28 semanas']]);
  ex('vih', [[12, -2, 27, '1.er control'], [30, 28, 42, '3.er trimestre']]);
  ex('sifilis', [[12, -2, 27, '1.er control'], [30, 28, 42, '3.er trimestre']]);
  ex('hepb', [[12, -2, 42, '1.er control']]);
  ex('emo', [[12, -2, 42, '1.er control']]);
  ex('glucosa', [[26, 23, 32, '24–28 semanas']]);

  // Hierro + ácido fólico continuo
  const sup = porTipo('suplemento').filter((r) => r.datos?.producto === 'hierro_folico');
  const ult = sup[sup.length - 1];
  const fechaSup = ult ? sumarDias(ult.fecha, 30) : (ctrls[0]?.fecha || hoy);
  if (egHoy < 42) items.push({ id: 'hierro', grupo: 'Suplementos', nombre: 'Hierro + ácido fólico (entrega mensual)', fecha: fechaSup, limite: sumarDias(fechaSup, 15), hecho: null,
    detalle: ult ? `Última entrega: ${ult.fecha}` : 'Sin entregas registradas', nuevo: { tipo: 'suplemento', datos: { producto: 'hierro_folico' } } });

  // Vacuna dTpa / dT
  const vac = porTipo('vacuna');
  items.push({ id: 'vac-dtpa', grupo: 'Vacunas', nombre: 'dTpa / dT', fecha: sem(20), limite: sem(36),
    hecho: vac.find((r) => r.datos?.vacuna === 'dtpa')?.fecha || null, nuevo: { tipo: 'vacuna', datos: { vacuna: 'dtpa', dosis: 1 } } });
  items.push({ id: 'vac-influ', grupo: 'Vacunas', nombre: 'Influenza (temporada)', fecha: sem(14), limite: null,
    hecho: vac.find((r) => r.datos?.vacuna === 'influ_adulto')?.fecha || null, nuevo: { tipo: 'vacuna', datos: { vacuna: 'influ_adulto', dosis: 1 } } });

  // ¿Ya debió dar a luz?
  if (egHoy >= 41) items.push({ id: 'parto', grupo: 'Parto', nombre: egHoy >= 42 ? 'Pasó las 42 semanas: confirma si ya dio a luz y registra el parto' : '41 semanas: vigilar y registrar el parto',
    fecha: sem(40), limite: sem(42), hecho: null, accion: 'parto' });

  return items.map((it) => ({ ...it, estado: it.estado || estadoItem(it, hoy) }));
}

export function planPaciente(p, registros, hoy = hoyISO()) {
  const regs = registros.filter((r) => r.paciente_id === p.id && !r.deleted);
  const out = [];
  let programa = null;
  if (esGestante(p)) { programa = 'gestante'; out.push(...planGestante(p, regs, hoy)); }
  else if (p.fecha_nac && esNinoPeldi(p, hoy)) { programa = 'nino'; out.push(...planNino(p, regs, hoy)); }
  else if (p.fecha_nac && edadMeses(p.fecha_nac, hoy) < 60) {   // 2 a 4 años: solo vacunas atrasadas
    programa = 'vacunas';
    out.push(...planNino(p, regs, hoy).filter((i) => i.grupo === 'Vacunas'));
  }
  const omitidos = p.datos?.omitidos || {};
  for (const it of out) if (!it.hecho && omitidos[it.id]) { it.estado = 'omitido'; it.detalle = omitidos[it.id]; }
  const vencidos = out.filter((i) => i.estado === 'vencido');
  const tocan = out.filter((i) => i.estado === 'toca');
  const proximos = out.filter((i) => i.estado === 'proximo');
  const semaforo = !programa ? null : vencidos.length ? 'rojo' : tocan.length ? 'amarillo' : 'verde';
  return { programa, items: out, vencidos, tocan, proximos, semaforo };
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
