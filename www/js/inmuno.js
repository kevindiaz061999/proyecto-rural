// Inmunizaciones para enfermería: puesta al día (esquema tardío), fichas técnicas por vacuna,
// cadena de frío (temperatura mañana y tarde) y política del frasco abierto.
// Fuente: MSP Ecuador. "Inmunizaciones para la salud". Manual. Dirección Nacional de Inmunizaciones; 2026.
import { listar, guardar, borrar } from './db.js';
import { registrarUso } from './sync.js';
import { esc, toast, hoyISO, fmtFecha, descargar, csv, formData } from './ui.js';
import { sumarMeses, sumarDias, difDias, edadMeses, edadDias } from './clinica.js';

export const FUENTE_MANUAL = 'MSP Ecuador. Inmunizaciones para la salud. Manual 2026 (Dirección Nacional de Inmunizaciones)';

// ───────── Fichas técnicas (tablas descriptivas del capítulo 9) ─────────
export const FICHAS = [
  { id: 'bcg', nombre: 'BCG', previene: 'Formas graves de tuberculosis (meníngea y miliar)', tipo: 'Viva atenuada',
    edad: 'RN, preferentemente en las primeras 24 h; hasta los 11 meses 29 días', dosis: '0,05 o 0,1 mL (según proveedor)', via: 'Intradérmica, ángulo 15°',
    sitio: 'Región deltoidea derecha (pápula que desaparece en 15–30 min)', aguja: '0,05 mL: 26 G × 3/8" · 0,1 mL: 27 G × 3/8"',
    esquema: 'Dosis única', tardio: 'Sin dosis: aplicar hasta los 11 meses 29 días.', frasco: '6 horas o fin de la jornada (liofilizada)',
    nota: 'Los tuberculostáticos (excepto pirazinamida) pueden inactivar la vacuna. Hijo de madre con VIH: diferir hasta descartar transmisión.' },
  { id: 'hb', nombre: 'Hepatitis B (HB)', previene: 'Hepatitis B (transmisión vertical)', tipo: 'Inactivada (recombinante)',
    edad: 'RN: primeras 12 h, preferentemente antes de 24 h; hasta el 7.º día', dosis: 'Pediátrica 0,5 mL · Adulto 1 mL', via: 'Intramuscular, ángulo 90°',
    sitio: 'RN: cara anterolateral del muslo · Niños mayores y adultos: deltoides', aguja: 'Pediátrica: 23 G × 1" · Adulto: 22 G × 1½" o 23 G × 1"',
    esquema: 'HB0 al nacer y luego 3 dosis con la hexavalente', tardio: 'RN sin HB0: hasta el 7.º día. Mayores de 1 año sin esquema: 3 dosis (al contacto, al mes y a los 6 meses de la 1.ª). Hemodiálisis o inmunosupresión: 4 dosis (40 µg) a los 0, 1, 2 y 6 meses.',
    frasco: 'Multidosis: hasta 28 días', nota: 'Gestantes no vacunadas: segura en cualquier trimestre, esquema 0-1-6 meses.' },
  { id: 'rota', nombre: 'Rotavirus (monovalente)', previene: 'Diarrea grave por rotavirus', tipo: 'Viva atenuada oral',
    edad: '1.ª: 2 meses (máximo 3 meses 29 días) · 2.ª: 4 meses (máximo 7 meses 29 días)', dosis: '1,5 mL', via: 'Oral', sitio: 'Boca',
    aguja: 'Jeringuilla prellenada con aplicador oral', esquema: '2 dosis: 2 y 4 meses, intervalo mínimo 1 mes',
    tardio: 'No se aplica la 1.ª dosis después de los 3 meses 29 días, ni la 2.ª después de los 7 meses 29 días.', frasco: 'Monodosis: uso inmediato', nota: '' },
  { id: 'hexa', nombre: 'Hexavalente (célula entera)', previene: 'Difteria, tétanos, tosferina, Hib, hepatitis B y polio (IPV)', tipo: 'Inactivada',
    edad: 'Desde las 6 semanas hasta los 6 años 11 meses 29 días', dosis: '0,5 mL', via: 'Intramuscular, ángulo 90°',
    sitio: '< 3 años: cara anterolateral del muslo · > 3 años: deltoides', aguja: '23 G × 1"',
    esquema: '2, 4 y 6 meses + refuerzo 1 año después de la 3.ª (18 meses)', tardio: 'Completar hasta los 6 años 11 meses 29 días. Intervalo mínimo entre las 3 primeras: 1 mes; entre la 3.ª y la 4.ª: 1 año.',
    frasco: 'Monodosis: uso inmediato', nota: 'Reemplazó a la pentavalente (agosto 2025). La pentavalente previa cuenta como dosis.' },
  { id: 'neumo', nombre: 'Neumococo conjugada 13-valente', previene: 'Neumonía, meningitis y otitis por neumococo', tipo: 'Inactivada (conjugada)',
    edad: 'Desde las 6 semanas; menores de 1 año', dosis: '0,5 mL', via: 'Intramuscular, ángulo 90°',
    sitio: 'Lactantes: cara anterolateral del muslo izquierdo · Niños mayores: deltoides', aguja: '23 G × 1"',
    esquema: '3 dosis: 2, 4 y 6 meses', tardio: 'El manual la indica en menores de 1 año, con intervalo mínimo de 1 mes. Después del año, consulta con el responsable de inmunizaciones de la Oficina Técnica.',
    frasco: 'Monodosis: uso inmediato', nota: '' },
  { id: 'bopv', nombre: 'bOPV (polio oral bivalente)', previene: 'Poliomielitis (tipos 1 y 3)', tipo: 'Viva atenuada oral',
    edad: '6 meses, 18 meses y 5 años (hasta los 6 años 11 meses 29 días)', dosis: '2 gotas (0,1 mL)', via: 'Oral', sitio: 'Boca', aguja: 'Gotero. No usar aguja.',
    esquema: 'Polio: 5 dosis. Hexavalente (IPV) a los 2, 4, 6 y 18 meses + bOPV a los 6 meses, 18 meses y 5 años. Mínimo 2 dosis de IPV antes de la bOPV.',
    tardio: 'Completar hasta los 6 años 11 meses 29 días. Intervalo mínimo: 1 mes en el esquema primario, 1 año entre la 3.ª y la 4.ª y 1 año entre la 4.ª y la 5.ª.',
    frasco: 'Multidosis: hasta 28 días', nota: 'Inmunosupresión moderada o grave: 5 dosis de IPV en lugar de bOPV.' },
  { id: 'influ', nombre: 'Influenza estacional (trivalente)', previene: 'Influenza', tipo: 'Inactivada',
    edad: 'Desde los 6 meses', dosis: 'Pediátrica 0,25 mL · Adulto 0,5 mL (según fabricante y lineamiento anual)', via: 'Intramuscular, ángulo 90°',
    sitio: '< 3 años: cara anterolateral del muslo · > 3 años: deltoides', aguja: 'Pediátrica: jeringa de 1 mL, 23 G × 1" · Adulto: 22 G × 1½" o 23 G × 1"',
    esquema: '6 a 11 meses: 2 dosis con 28 días de intervalo · Desde los 12 meses: 1 dosis anual', tardio: 'Según el lineamiento estacional de cada año.',
    frasco: 'Multidosis: hasta 28 días', nota: '' },
  { id: 'srp', nombre: 'SRP (sarampión, rubéola, paperas)', previene: 'Sarampión, rubéola y parotiditis', tipo: 'Viva atenuada',
    edad: 'Desde los 12 meses hasta los 6 años 11 meses 29 días', dosis: '0,5 mL', via: 'Subcutánea, ángulo 45°', sitio: 'Región deltoidea', aguja: '25 G × 5/8"',
    esquema: '2 dosis: 12 y 18 meses (intervalo mínimo 1 mes)', tardio: 'Menores de 7 años: 1.ª al contacto y 2.ª al mes. Desde los 7 años se usa SR (doble viral) en personas en riesgo: nacidos antes de 1999, 2 dosis con 6 meses de intervalo; nacidos desde 1999, 1 dosis.',
    frasco: '6 horas o fin de la jornada (liofilizada)', nota: 'Viva parenteral: con otra viva inyectable, el mismo día o con 28 días de diferencia.' },
  { id: 'fa', nombre: 'Fiebre amarilla (FA)', previene: 'Fiebre amarilla', tipo: 'Viva atenuada',
    edad: 'Desde los 12 meses hasta los 59 años', dosis: '0,5 mL', via: 'Subcutánea, ángulo 45°', sitio: 'Región deltoidea', aguja: '25 G × 5/8"',
    esquema: 'Dosis única (12 a 23 meses)', tardio: 'Sin antecedente vacunal: puede recibirla hasta los 59 años.', frasco: '6 horas o fin de la jornada (liofilizada)',
    nota: 'Viva parenteral: con otra viva inyectable, el mismo día o con 28 días de diferencia.' },
  { id: 'varicela', nombre: 'Varicela', previene: 'Varicela', tipo: 'Viva atenuada',
    edad: '1.ª: 15 a 23 meses · 2.ª: 5 años', dosis: '0,5 mL', via: 'Subcutánea, ángulo 45°', sitio: 'Región deltoidea', aguja: '25 G × 5/8"',
    esquema: '2 dosis, intervalo mínimo 3 meses', tardio: 'La 1.ª dosis puede aplicarse hasta los 5 años 11 meses 29 días; la 2.ª con un intervalo mínimo de 3 meses.',
    frasco: 'Monodosis: uso inmediato', nota: 'Evitar salicilatos 6 semanas después en menores de 18 años. Sin aciclovir y similares 24 h antes; si se necesitan, reiniciarlos 21 días después.' },
  { id: 'dpt', nombre: 'DPT (pediátrica)', previene: 'Difteria, tosferina y tétanos (refuerzo)', tipo: 'Inactivada',
    edad: 'Desde los 5 años hasta los 6 años 11 meses 29 días', dosis: '0,5 mL', via: 'Intramuscular, ángulo 90°', sitio: 'Deltoides (> 3 años)', aguja: '23 G × 1"',
    esquema: 'Refuerzo a los 5 años', tardio: 'De 5 a 6 años 11 meses 29 días sin antecedente vacunal: una dosis de refuerzo con DPT.', frasco: 'Multidosis: hasta 28 días', nota: '' },
  { id: 'vph', nombre: 'VPH (tetravalente o nonavalente)', previene: 'Infección por VPH y cáncer de cuello uterino', tipo: 'Inactivada (recombinante)',
    edad: '9 años (niñas y niños)', dosis: '0,5 mL', via: 'Intramuscular, ángulo 90°', sitio: 'Región deltoidea', aguja: '23 G × 1"',
    esquema: 'Dosis única', tardio: 'El manual no fija un esquema tardío: sigue el lineamiento vigente de tu Oficina Técnica.', frasco: 'Monodosis: uso inmediato', nota: '' },
  { id: 'td', nombre: 'dT (adultos)', previene: 'Difteria y tétanos', tipo: 'Inactivada (toxoides)',
    edad: 'Desde los 7 años', dosis: '0,5 mL', via: 'Intramuscular, ángulo 90°', sitio: 'Región deltoidea', aguja: '22 G × 1½" o 23 G × 1"',
    esquema: '15 años (si tiene las 6 dosis previas) y refuerzo cada 10 años (25–75 años)',
    tardio: 'Sin antecedente documentado (7–75 años en riesgo: agricultores, trabajadores rurales, heridas contaminadas): 5 dosis. 1.ª al contacto, 2.ª al mes, 3.ª 6 meses después de la 2.ª, 4.ª 1 año después de la 3.ª y 5.ª 1 año después de la 4.ª. Gestantes sin esquema completo: al menos 2 dosis en el embarazo (al contacto y al mes).',
    frasco: 'Multidosis: hasta 28 días', nota: '' },
  { id: 'dtpa', nombre: 'Tdap (gestantes)', previene: 'Tosferina del recién nacido, difteria y tétanos', tipo: 'Inactivada (acelular)',
    edad: 'Gestantes desde las 20 semanas hasta el parto (idealmente 27–36)', dosis: '0,5 mL', via: 'Intramuscular, ángulo 90°', sitio: 'Región deltoidea', aguja: '22 G × 1½" o 23 G × 1"',
    esquema: '1 dosis en cada embarazo', tardio: 'Intervalo mínimo de 1 mes con la dT.', frasco: 'Monodosis: uso inmediato', nota: '' },
  { id: 'vsr', nombre: 'Virus sincitial respiratorio (VSR, materna)', previene: 'Infección por VSR en el recién nacido', tipo: 'Inactivada (proteína recombinante)',
    edad: 'Gestantes de 32 a 36 semanas', dosis: '0,5 mL', via: 'Intramuscular, ángulo 90°', sitio: 'Región deltoidea derecha', aguja: '23 G × 1"',
    esquema: 'Dosis única (según la regulación vigente)', tardio: '—', frasco: 'Monodosis', nota: 'Se aplica en temporada o según la regulación vigente.' },
  { id: 'rabia', nombre: 'Antirrábica humana', previene: 'Rabia', tipo: 'Inactivada',
    edad: 'Cualquier edad, según indicación', dosis: '0,5 mL', via: 'Intramuscular, ángulo 90°', sitio: 'Niños pequeños: muslo · Mayores: deltoides. Nunca en el glúteo.', aguja: 'Adulto: 23 G × 1" · Pediátrico: 25 G × 5/8"',
    esquema: 'Preexposición: días 0 y 7 (inmunosuprimidos: 3.ª dosis entre el día 21 y el 28) · Posexposición: 4–5 dosis según el tipo de exposición',
    tardio: '—', frasco: 'Unidosis', nota: 'Posexposición: sigue el cuadro de tipo de exposición del manual y la indicación médica.' },
];

// ───────── Puesta al día: reglas del esquema temprano y tardío ─────────
// Cada dosis: rec = edad recomendada (meses), min = edad mínima (días de vida), int = intervalo mínimo desde la dosis anterior (días),
// max = edad límite en meses (desde ese mes cumplido ya no se aplica).
const M = 30;   // días por mes para intervalos mínimos
const SERIES = [
  { id: 'bcg', vac: 'bcg', nombre: 'BCG', viva: true, dosis: [{ rec: 0, max: 12 }] },
  { id: 'hb', vac: 'hb', nombre: 'Hepatitis B (RN)', dosis: [{ rec: 0, maxDias: 7 }] },
  { id: 'rota', vac: 'rota', nombre: 'Rotavirus', oral: true, dosis: [{ rec: 2, min: 42, max: 4 }, { rec: 4, int: M, max: 8 }] },
  { id: 'hexa', vac: 'hexa', nombre: 'Hexavalente', dosis: [{ rec: 2, min: 42, max: 84 }, { rec: 4, int: M, max: 84 }, { rec: 6, int: M, max: 84 }, { rec: 18, int: 365, max: 84 }] },
  { id: 'neumo', vac: 'neumo', nombre: 'Neumococo 13', dosis: [{ rec: 2, min: 42, max: 12 }, { rec: 4, int: M, max: 12 }, { rec: 6, int: M, max: 12 }] },
  { id: 'bopv', vac: 'bopv', nombre: 'bOPV (polio oral)', oral: true, requiere: { serie: 'hexa', n: 2, int: M },
    dosis: [{ rec: 6, max: 84 }, { rec: 18, int: 365, max: 84 }, { rec: 60, int: 365, max: 84 }] },
  { id: 'influ', vac: 'influ', nombre: 'Influenza (6 a 11 meses)', dosis: [{ rec: 6, min: 182, max: 12 }, { rec: 7, int: 28, max: 12 }] },
  { id: 'srp', vac: 'srp', nombre: 'SRP', viva: true, dosis: [{ rec: 12, min: 365, max: 84 }, { rec: 18, int: M, max: 84 }] },
  { id: 'fa', vac: 'fa', nombre: 'Fiebre amarilla', viva: true, dosis: [{ rec: 12, min: 365, max: 720 }] },
  { id: 'varicela', vac: 'varicela', nombre: 'Varicela', viva: true, dosis: [{ rec: 15, min: 365, max: 72 }, { rec: 60, int: 90 }] },
  { id: 'dpt', vac: 'dpt', nombre: 'DPT (refuerzo 5 años)', dosisN: 2, requiere: { serie: 'hexa', n: 4 }, dosis: [{ rec: 60, min: 1826, max: 84 }] },
  { id: 'vph', vac: 'vph', nombre: 'VPH', dosis: [{ rec: 108, min: 3287 }] },
];
const mayor = (...f) => f.filter(Boolean).sort().pop();

// hechas: { serie: [fechas ISO ordenadas] }. Devuelve una fila por serie con estado y fecha.
export function puestaAlDia(nac, hechas, hoy = hoyISO()) {
  const filas = [];
  const vivasHechas = SERIES.filter((s) => s.viva).flatMap((s) => hechas[s.id] || []).sort();
  const edadD = difDias(nac, hoy);
  for (const s of SERIES) {
    const h = (hechas[s.id] || []).slice().sort();
    const k = h.length;
    const fila = { id: s.id, vac: s.vac, nombre: s.nombre, dosisN: s.dosisN || k + 1, total: s.dosis.length, hechas: k };
    if (k >= s.dosis.length) { filas.push({ ...fila, estado: 'completo', texto: `Completo (${k}/${s.dosis.length})` }); continue; }
    const d = s.dosis[k];
    const ult = h[k - 1];
    let fecha = mayor(sumarMeses(nac, d.rec), d.min ? sumarDias(nac, d.min) : null, ult && d.int ? sumarDias(ult, d.int) : null);
    let minima = mayor(d.min ? sumarDias(nac, d.min) : nac, ult && d.int ? sumarDias(ult, d.int) : null);
    const notas = [];
    if (s.requiere) {
      const r = (hechas[s.requiere.serie] || []).slice().sort();
      if (r.length < s.requiere.n) {
        filas.push({ ...fila, estado: 'espera', texto: `Primero ${s.requiere.n} dosis de ${SERIES.find((x) => x.id === s.requiere.serie).nombre}` });
        continue;
      }
      if (s.requiere.int) { const desde = sumarDias(r[s.requiere.n - 1], s.requiere.int); fecha = mayor(fecha, desde); minima = mayor(minima, desde); }
    }
    if (s.viva && vivasHechas.length) {
      const ultViva = vivasHechas[vivasHechas.length - 1];
      if (ultViva !== hoy && difDias(ultViva, hoy) < 28) {
        const desde = sumarDias(ultViva, 28);
        fecha = mayor(fecha, desde); minima = mayor(minima, desde);
        notas.push('28 días desde la última vacuna viva inyectable');
      }
    }
    const limite = d.maxDias != null ? sumarDias(nac, d.maxDias + 1) : d.max != null ? sumarMeses(nac, d.max) : null;   // desde este día ya no se aplica
    if (limite && (hoy >= limite || fecha >= limite)) {
      const extra = { influ: 'Desde los 12 meses: 1 dosis anual en la campaña de influenza', hb: 'La hepatitis B continúa con las dosis de hexavalente',
        neumo: 'El manual la indica en menores de 1 año: consulta al responsable de inmunizaciones', rota: 'No se aplica fuera de la edad límite' }[s.id];
      filas.push({ ...fila, estado: s.id === 'influ' ? 'info' : 'fuera', texto: s.id === 'influ' ? 'Anual (campaña)' : k ? `${k + 1}.ª dosis: fuera de edad` : 'Fuera de edad: ya no se aplica', notas: extra ? [extra] : [] }); continue;
    }
    if (s.id === 'vph' && edadD > 3652) notas.push('Fuera de la edad del esquema regular (9 años): aplica según el lineamiento vigente');
    const n = s.dosisN || k + 1;
    const etq = s.dosis.length > 1 ? `${n}.ª dosis` : 'Dosis única';
    if (fecha <= hoy) filas.push({ ...fila, estado: edadD > difDias(nac, sumarMeses(nac, d.rec)) + 28 ? 'atrasada' : 'toca', fecha: hoy, texto: `${etq}: aplicar hoy`, limite, notas });
    else filas.push({ ...fila, estado: 'proxima', fecha, minima, texto: `${etq}: desde el ${fmtFecha(fecha)}`, limite, notas });
  }
  return filas;
}

// Convierte los registros de vacuna de un paciente en fechas por serie (acepta el esquema antiguo)
export function hechasDePaciente(p, registros) {
  const regs = registros.filter((r) => r.paciente_id === p.id && r.tipo === 'vacuna' && !r.deleted).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const cuatro = sumarMeses(p.fecha_nac, 48);
  const out = {};
  const add = (s, f) => (out[s] ||= []).push(f);
  for (const r of regs) {
    const v = r.datos?.vacuna;
    if (v === 'hexa' || v === 'penta') add('hexa', r.fecha);
    else if (v === 'neumo' || v === 'neumo10') add('neumo', r.fecha);
    else if (v === 'dpt') add(r.fecha < cuatro ? 'hexa' : 'dpt', r.fecha);
    else if (SERIES.some((s) => s.id === v)) add(v, r.fecha);
  }
  return out;
}

// ───────── Vista ─────────
const TABS = { aldia: '⏱️ Puesta al día', fichas: '📋 Fichas técnicas', frio: '🧊 Cadena de frío', frasco: '🧴 Frasco abierto' };

export async function vistaInmuno(root, ctx, params) {
  const tab = TABS[params.get('tab')] ? params.get('tab') : 'aldia';
  registrarUso('inmuno:' + tab);
  root.innerHTML = `<h1>💉 Inmunizaciones</h1>
    <div class="chips scroll">${Object.entries(TABS).map(([k, v]) => `<a class="chip ${k === tab ? 'on' : ''}" href="#/inmuno?tab=${k}${params.get('paciente') && k === 'aldia' ? '&paciente=' + params.get('paciente') : ''}">${v}</a>`).join('')}</div>
    <div id="c"></div>
    <p class="fuente">Fuente: ${esc(FUENTE_MANUAL)}. Verifica siempre el lineamiento vigente y la información del fabricante.</p>`;
  const c = root.querySelector('#c');
  await ({ aldia, fichas, frio, frasco })[tab](c, ctx, params);
}

// ── Puesta al día ──
async function aldia(c, ctx, params) {
  const [pacientes, registros] = await Promise.all([listar('pacientes'), listar('registros')]);
  const hoy = hoyISO();
  const menores = pacientes.filter((p) => p.fecha_nac && edadMeses(p.fecha_nac, hoy) < 192).sort((a, b) => (a.apellidos || '').localeCompare(b.apellidos || ''));
  const pid = params.get('paciente') || '';
  c.innerHTML = `
  <div class="card form">
    <label>Paciente<select id="pac"><option value="">— Sin ficha: ingreso manual —</option>${menores.map((p) => `<option value="${p.id}" ${p.id === pid ? 'selected' : ''}>${esc(p.apellidos || '')} ${esc(p.nombres || '')}</option>`).join('')}</select></label>
    <div id="manual"></div>
  </div>
  <div id="res"></div>`;
  const sel = c.querySelector('#pac'), man = c.querySelector('#manual'), res = c.querySelector('#res');

  const pintarManual = () => {
    man.innerHTML = `<label>Fecha de nacimiento<input type="date" id="nac" max="${hoy}"></label>
      <p class="muted">Marca las dosis que constan en el carné (número y fecha de la última).</p>
      <div class="ad-man">${SERIES.map((s) => `<div class="ad-fila"><b>${esc(s.nombre)}</b>
        <select data-n="${s.id}">${Array.from({ length: s.dosis.length + 1 }, (_, i) => `<option value="${i}">${i} dosis</option>`).join('')}</select>
        <input type="date" data-f="${s.id}" max="${hoy}" aria-label="Fecha de la última dosis de ${esc(s.nombre)}"></div>`).join('')}</div>`;
  };
  const calcular = () => {
    let nac, hechas, p = null;
    if (sel.value) {
      p = pacientes.find((x) => x.id === sel.value);
      nac = p.fecha_nac; hechas = hechasDePaciente(p, registros);
    } else {
      nac = man.querySelector('#nac')?.value;
      hechas = {};
      for (const s of SERIES) {
        const n = +man.querySelector(`[data-n="${s.id}"]`).value, f = man.querySelector(`[data-f="${s.id}"]`).value;
        if (n) hechas[s.id] = Array.from({ length: n }, (_, i) => i === n - 1 && f ? f : (f ? sumarDias(f, -(n - 1 - i)) : sumarMeses(nac || hoy, s.dosis[i].rec)));
      }
    }
    if (!nac) { res.innerHTML = '<p class="muted">Elige un paciente o ingresa la fecha de nacimiento.</p>'; return; }
    const filas = puestaAlDia(nac, hechas, hoy);
    const hoyAplica = filas.filter((f) => f.estado === 'toca' || f.estado === 'atrasada');
    const ed = edadMeses(nac, hoy);
    const edadTxt = ed < 1 ? `${edadDias(nac, hoy)} días` : ed < 24 ? `${ed} meses` : `${Math.floor(ed / 12)} años ${ed % 12} meses`;
    const ic = { completo: '✅', toca: '🟢', atrasada: '🔴', proxima: '🟡', fuera: '⚪', espera: '⏳', info: '🔁' };
    res.innerHTML = `
      <section class="card ad-resumen ${hoyAplica.length ? 'ad-hay' : ''}">
        <small>${p ? esc(`${p.nombres || ''} ${p.apellidos || ''}`) + ' · ' : ''}${edadTxt}</small>
        <h2>${hoyAplica.length ? `Hoy puede recibir ${hoyAplica.length} vacuna(s)` : 'No tiene vacunas pendientes para hoy'}</h2>
        ${hoyAplica.length ? `<ul>${hoyAplica.map((f) => `<li>${ic[f.estado]} <b>${esc(f.nombre)}</b> · ${esc(f.texto.split(':')[0])}${f.estado === 'atrasada' ? ' <span class="t-rojo">(atrasada)</span>' : ''}</li>`).join('')}</ul>
        <p class="muted">Todas se pueden aplicar el mismo día, en sitios anatómicos distintos; si usas el mismo miembro, deja 2,5 cm entre inyecciones.</p>` : ''}
        ${p && hoyAplica.length ? `<button class="btn" id="reg">💉 Registrar las aplicadas hoy</button>` : ''}
      </section>
      <ul class="lista ad-lista">${filas.map((f) => `<li class="ad-it ad-${f.estado}"><span>${ic[f.estado]}</span><div><b>${esc(f.nombre)}</b><small>${esc(f.texto)}${f.hechas ? ` · ${f.hechas}/${f.total} aplicadas` : ''}${f.limite && f.estado !== 'fuera' ? ` · límite: antes del ${fmtFecha(f.limite)}` : ''}</small>
        ${f.notas?.length ? `<small class="t-ambar">${f.notas.map(esc).join(' · ')}</small>` : ''}</div>
        <a class="ad-ficha" href="#/inmuno?tab=fichas&v=${f.id === 'influ' ? 'influ' : f.id}" aria-label="Ver ficha técnica">ℹ️</a></li>`).join('')}</ul>
      ${ed >= 84 ? `<div class="card"><b>7 años o más</b><p>La hexavalente, la SRP y la polio ya no se aplican. Si no tiene antecedente documentado de difteria y tétanos, aplica el <b>esquema de 5 dosis de dT</b>: 1.ª al contacto, 2.ª al mes, 3.ª 6 meses después de la 2.ª, 4.ª 1 año después de la 3.ª y 5.ª 1 año después de la 4.ª. En personas en riesgo se usa SR (doble viral) en lugar de SRP.</p><a href="#/inmuno?tab=fichas&v=td">Ver ficha de la dT →</a></div>` : ''}
      <p class="muted peq">Reglas del Manual 2026: una dosis aplicada antes del intervalo mínimo es nula (se aceptan 1 a 4 días de adelanto, excepto en antirrábica y antitifoídica). Si el intervalo se pasó, no se reinicia el esquema: se continúa. Las vacunas vivas inyectables (SRP, SR, varicela, FA, BCG) van el mismo día o con 28 días de diferencia; las orales (rotavirus, bOPV) no tienen restricción.</p>`;
    res.querySelector('#reg')?.addEventListener('click', () => registrarHoy(p, hoyAplica, c, ctx, params));
  };
  sel.addEventListener('change', () => { if (sel.value) man.innerHTML = ''; else pintarManual(); calcular(); });
  man.addEventListener('input', calcular); man.addEventListener('change', calcular);
  if (!sel.value) pintarManual();
  calcular();
}

function registrarHoy(p, items, c, ctx, params) {
  const hoy = hoyISO();
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true"><h2>Vacunas aplicadas hoy</h2>
    <p class="muted">${esc(`${p.nombres || ''} ${p.apellidos || ''}`)} · ${fmtFecha(hoy)}</p>
    <form class="form">${items.map((f, i) => `<label class="check"><input type="checkbox" name="v${i}" checked> ${esc(f.nombre)} · ${esc(f.texto.split(':')[0])}</label>`).join('')}
    <label>Lote / observaciones (opcional)<input name="lote"></label>
    <div class="dos"><button type="button" class="btn btn-borde" data-cerrar>Cancelar</button><button class="btn">Guardar</button></div></form></div>`;
  document.body.appendChild(wrap);
  const cerrar = () => wrap.remove();
  wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('[data-cerrar]')) cerrar(); });
  wrap.querySelector('form').onsubmit = async (e) => {
    e.preventDefault();
    const d = formData(e.target);
    let n = 0;
    for (const [i, f] of items.entries()) {
      if (!d['v' + i]) continue;
      await guardar('registros', { paciente_id: p.id, tipo: 'vacuna', fecha: hoy, datos: { vacuna: f.vac, dosis: f.dosisN, ...(d.lote ? { lote: d.lote } : {}) } });
      n++;
    }
    cerrar(); toast(`${n} vacuna(s) registrada(s) en la ficha`);
    aldia(c, ctx, params);
  };
}

// ── Fichas técnicas ──
async function fichas(c, ctx, params) {
  const sel = params.get('v');
  c.innerHTML = `<label class="buscar"><input id="q" type="search" placeholder="Buscar vacuna (ej. SRP, hexavalente, intradérmica)"></label>
    <div id="fl" class="fichas"></div>`;
  const fl = c.querySelector('#fl'), q = c.querySelector('#q');
  const fila = (k, v) => v ? `<div class="fv-f"><span>${k}</span><b>${esc(v)}</b></div>` : '';
  const pintar = () => {
    const t = q.value.trim().toLowerCase();
    const lista = FICHAS.filter((f) => !t || JSON.stringify(f).toLowerCase().includes(t));
    fl.innerHTML = lista.map((f) => `<details class="card fv" id="fv-${f.id}" ${f.id === sel || (t && lista.length <= 2) ? 'open' : ''}>
      <summary><b>${esc(f.nombre)}</b><small>${esc(f.via)} · ${esc(f.dosis)}</small></summary>
      ${fila('Previene', f.previene)}${fila('Tipo', f.tipo)}${fila('Edad', f.edad)}${fila('Esquema', f.esquema)}${fila('Dosis', f.dosis)}
      ${fila('Vía', f.via)}${fila('Sitio', f.sitio)}${fila('Jeringa / aguja', f.aguja)}${fila('Esquema tardío', f.tardio)}${fila('Frasco abierto', f.frasco)}${f.nota ? fila('Ojo', f.nota) : ''}
    </details>`).join('') || '<p class="muted">Sin resultados.</p>';
  };
  q.addEventListener('input', pintar);
  pintar();
  if (sel) setTimeout(() => c.querySelector('#fv-' + sel)?.scrollIntoView({ block: 'start' }), 50);
}

// ── Cadena de frío ──
const RANGO = [2, 8];
const fueraRango = (t) => t != null && t !== '' && (Number(t) < RANGO[0] || Number(t) > RANGO[1]);
async function frio(c, ctx, params) {
  const todos = (await listar('frio')).sort((a, b) => (b.fecha + b.turno).localeCompare(a.fecha + a.turno));
  const hoy = hoyISO();
  const mes = params.get('mes') || hoy.slice(0, 7);
  const equipos = [...new Set(todos.map((r) => r.equipo))];
  const eq = params.get('eq') || equipos[0] || 'Refrigerador 1';
  const delEq = todos.filter((r) => r.equipo === eq);
  const hora = new Date().getHours();
  const turnoSug = hora < 13 ? 'am' : 'pm';
  const yaHoy = { am: delEq.find((r) => r.fecha === hoy && r.turno === 'am'), pm: delEq.find((r) => r.fecha === hoy && r.turno === 'pm') };
  const delMes = delEq.filter((r) => r.fecha.startsWith(mes));
  const alertas = delMes.filter((r) => fueraRango(r.temp) || fueraRango(r.minima) || fueraRango(r.maxima));
  const [y, m] = mes.split('-').map(Number);
  const dias = new Date(y, m, 0).getDate();
  const porDia = {};
  for (const r of delMes) (porDia[+r.fecha.slice(8)] ||= {})[r.turno] = r;
  const celda = (r) => !r ? '<td class="cf-vacio">—</td>' : `<td class="${fueraRango(r.temp) ? 'cf-mal' : 'cf-ok'}">${Number(r.temp).toFixed(1)}</td>`;
  const ultimo = (d) => d > (mes === hoy.slice(0, 7) ? +hoy.slice(8) : dias);
  const faltan = [];
  for (let d = 1; d <= dias; d++) { if (ultimo(d)) break; for (const t of ['am', 'pm']) if (!porDia[d]?.[t] && !(d === +hoy.slice(8) && t === 'pm' && hora < 13)) faltan.push(`${d} ${t === 'am' ? 'mañana' : 'tarde'}`); }

  c.innerHTML = `
  <section class="card cf-hoy">
    <div class="tit-fila"><h2>🧊 ${esc(eq)}</h2><button class="btn btn-sm btn-borde" id="nuevoEq">＋ Otro equipo</button></div>
    ${equipos.length > 1 ? `<div class="chips">${equipos.map((e) => `<a class="chip ${e === eq ? 'on' : ''}" href="#/inmuno?tab=frio&eq=${encodeURIComponent(e)}">${esc(e)}</a>`).join('')}</div>` : ''}
    <div class="cf-turnos">${['am', 'pm'].map((t) => `<div class="cf-t ${yaHoy[t] ? (fueraRango(yaHoy[t].temp) ? 'mal' : 'ok') : ''}"><small>${t === 'am' ? '☀️ Mañana' : '🌇 Tarde'}</small><b>${yaHoy[t] ? Number(yaHoy[t].temp).toFixed(1) + ' °C' : 'Pendiente'}</b></div>`).join('')}</div>
    <form id="ft" class="form">
      <div class="dos"><label>Turno<select name="turno"><option value="am" ${turnoSug === 'am' ? 'selected' : ''}>Mañana</option><option value="pm" ${turnoSug === 'pm' ? 'selected' : ''}>Tarde</option></select></label>
      <label>Fecha<input type="date" name="fecha" value="${hoy}" max="${hoy}"></label></div>
      <label>Temperatura actual (°C)<input name="temp" type="number" step="0.1" inputmode="decimal" required placeholder="Ej. 4.5"></label>
      <div class="dos"><label>Mínima (°C, opcional)<input name="minima" type="number" step="0.1" inputmode="decimal"></label>
      <label>Máxima (°C, opcional)<input name="maxima" type="number" step="0.1" inputmode="decimal"></label></div>
      <label>Observaciones<input name="notas" placeholder="Corte de luz, descongelado, etc."></label>
      <div id="aviso"></div>
      <button class="btn btn-grande">Guardar temperatura</button>
    </form>
  </section>
  ${alertas.length ? `<div class="card cf-alerta"><b>⚠️ ${alertas.length} registro(s) fuera de +2 a +8 °C este mes</b>
    <p>Si hubo ruptura de la cadena de frío: no uses ni descartes las vacunas por tu cuenta. Sepáralas, rotúlalas “NO USAR”, mantenlas entre +2 y +8 °C y notifica: a la Dirección Nacional de Inmunizaciones en 24 horas (“Reporte de incidente por ruptura de la cadena de frío”) y, por medio del nivel desconcentrado, a la ARCSA en un máximo de 5 días. La ARCSA decide si las vacunas siguen siendo viables.</p>
    <details><summary>Corte de energía en refrigeradora doméstica</summary><ul>
      <li>No abrir. Rótulo “NO ABRIR”; anotar la temperatura, la fecha y la hora del corte.</li>
      <li>Si a las 3 horas no vuelve la luz: pasar las vacunas a termos o cajas frías con paquetes fríos acondicionados y sellarlos con fecha y hora.</li>
      <li>En termo o caja fría cerrada aguantan hasta 24 horas; luego cambiar los paquetes fríos cada 24 horas o trasladar a otra unidad con energía.</li>
      <li>Al volver la luz: esperar al menos 1 hora antes de abrir la refrigeradora, hasta que vuelva a estar entre +2 y +8 °C.</li></ul></details></div>` : ''}
  <section class="bloque">
    <div class="tit-fila"><h2 class="peq">Registro de ${esc(new Date(y, m - 1, 1).toLocaleDateString('es-EC', { month: 'long', year: 'numeric' }))}</h2>
      <div class="adm-btns"><input type="month" id="mes" value="${mes}" max="${hoy.slice(0, 7)}" aria-label="Mes"><button class="btn btn-sm btn-borde" id="csv">⬇️ Excel</button></div></div>
    ${faltan.length ? `<p class="t-ambar peq">Faltan ${faltan.length} registro(s): ${esc(faltan.slice(0, 8).join(', '))}${faltan.length > 8 ? '…' : ''}</p>` : delMes.length ? '<p class="t-verde peq">✅ Registro completo</p>' : ''}
    <div class="tabla-scroll"><table class="tabla cf-tabla"><thead><tr><th>Día</th><th>Mañana</th><th>Tarde</th><th>Mín.</th><th>Máx.</th><th>Obs.</th><th></th></tr></thead><tbody>
    ${Array.from({ length: dias }, (_, i) => i + 1).filter((d) => !ultimo(d) || porDia[d]).map((d) => { const r = porDia[d] || {};
      const mins = [r.am?.minima, r.pm?.minima].filter((x) => x != null && x !== ''), maxs = [r.am?.maxima, r.pm?.maxima].filter((x) => x != null && x !== '');
      const mn = mins.length ? Math.min(...mins.map(Number)) : null, mx = maxs.length ? Math.max(...maxs.map(Number)) : null;
      return `<tr><td>${d}</td>${celda(r.am)}${celda(r.pm)}<td class="${fueraRango(mn) ? 'cf-mal' : ''}">${mn ?? ''}</td><td class="${fueraRango(mx) ? 'cf-mal' : ''}">${mx ?? ''}</td>
        <td><small>${esc([r.am?.notas, r.pm?.notas].filter(Boolean).join(' · '))}</small></td>
        <td>${[r.am, r.pm].filter(Boolean).map((x) => `<button class="mini" data-del="${x.id}" aria-label="Borrar registro de la ${x.turno === 'am' ? 'mañana' : 'tarde'} del día ${d}">🗑</button>`).join('')}</td></tr>`; }).join('')}
    </tbody></table></div>
    <p class="muted peq">Rango para vacunas en el refrigerador: +2 a +8 °C. Registra mañana y tarde; usa un termómetro de máxima y mínima para detectar cambios mientras no hay personal. Abre la puerta solo dos veces al día. Sin energía, la temperatura interna se mantiene unas 3 horas.</p>
  </section>`;

  const ft = c.querySelector('#ft'), aviso = c.querySelector('#aviso');
  ft.addEventListener('input', () => {
    const d = formData(ft);
    const mal = ['temp', 'minima', 'maxima'].filter((k) => fueraRango(d[k]));
    aviso.innerHTML = mal.length ? `<p class="cf-mal-txt">⚠️ Fuera del rango de +2 a +8 °C${(d.temp !== '' && Number(d.temp) < 2) || (d.minima !== '' && d.minima != null && Number(d.minima) < 2) ? ': riesgo de congelación (las vacunas con adyuvante, como hexavalente, neumococo, dT o HB, nunca deben congelarse)' : ''}. Revisa el termostato y sigue el protocolo de ruptura de cadena de frío.</p>` : '';
  });
  ft.onsubmit = async (e) => {
    e.preventDefault();
    const d = formData(ft);
    const previo = delEq.find((r) => r.fecha === d.fecha && r.turno === d.turno);
    if (previo && !confirm('Ya hay un registro para ese turno. ¿Reemplazarlo?')) return;
    const num = (v) => v === '' || v == null ? null : Number(v);
    await guardar('frio', { ...(previo ? { id: previo.id } : {}), fecha: d.fecha, turno: d.turno, equipo: eq, temp: num(d.temp), minima: num(d.minima), maxima: num(d.maxima), notas: d.notas || null });
    toast(fueraRango(d.temp) ? 'Guardado · ⚠️ fuera de rango' : 'Temperatura guardada', fueraRango(d.temp) ? 'error' : 'ok');
    frio(c, ctx, params);
  };
  c.querySelector('#nuevoEq').onclick = () => {
    const n = prompt('Nombre del equipo (ej. Refrigerador 2, Termo brigada)');
    if (n?.trim()) location.hash = `#/inmuno?tab=frio&eq=${encodeURIComponent(n.trim())}`;
  };
  c.querySelector('#mes').onchange = (e) => { location.hash = `#/inmuno?tab=frio&eq=${encodeURIComponent(eq)}&mes=${e.target.value}`; };
  c.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => { if (!confirm('¿Borrar este registro?')) return; await borrar('frio', b.dataset.del); frio(c, ctx, params); });
  c.querySelector('#csv').onclick = () => {
    const p = ctx.perfil || {};
    const filas = Array.from({ length: dias }, (_, i) => i + 1).map((d) => { const r = porDia[d] || {};
      return { establecimiento: p.unidad_salud || '', provincia: p.provincia || '', distrito: p.distrito || '', equipo: eq, fecha: `${mes}-${String(d).padStart(2, '0')}`,
        manana_C: r.am?.temp ?? '', tarde_C: r.pm?.temp ?? '', minima_C: r.am?.minima ?? r.pm?.minima ?? '', maxima_C: r.am?.maxima ?? r.pm?.maxima ?? '',
        rango: '+2 a +8 °C', fuera_de_rango: [r.am, r.pm].some((x) => x && fueraRango(x.temp)) ? 'SÍ' : '', observaciones: [r.am?.notas, r.pm?.notas].filter(Boolean).join(' · ') }; });
    descargar(`cadena-frio-${eq.replace(/\W+/g, '-')}-${mes}.csv`, csv(filas), 'text/csv;charset=utf-8');
  };
}

// ── Política del frasco abierto ──
const FRASCO = {
  m28: { t: 'Multidosis líquida: hasta 28 días', vacs: 'bOPV, DPT, dT, hepatitis B, IPV, influenza', horas: 28 * 24 },
  h6: { t: 'Liofilizada o reconstituida: 6 horas o fin de la jornada', vacs: 'BCG, fiebre amarilla, SR, SRP (y COVID-19 según fabricante)', horas: 6 },
};
function frasco(c) {
  const ahora = new Date(); ahora.setMinutes(ahora.getMinutes() - ahora.getTimezoneOffset());
  c.innerHTML = `
  <form id="ff" class="card form">
    <label>Tipo de frasco<select name="tipo">${Object.entries(FRASCO).map(([k, v]) => `<option value="${k}">${v.t} (${v.vacs})</option>`).join('')}</select></label>
    <label>Fecha y hora de apertura<input type="datetime-local" name="ab" value="${ahora.toISOString().slice(0, 16)}"></label>
    <div id="fr" class="res-grande"></div>
  </form>
  <div class="card"><b>Condiciones para seguir usando un multidosis</b><ul>
    <li>Fecha de caducidad vigente.</li><li>Conservado entre +2 y +8 °C dentro de la cadena de frío.</li>
    <li>Manipulado con técnica aséptica, sin dejar la aguja en el tapón.</li><li>Fecha y hora de apertura escritas en la etiqueta (indispensable).</li>
    <li>El tapón no estuvo en contacto con agua de paquetes fríos descongelados.</li></ul>
    <p class="muted">Los frascos reconstituidos o manipulados fuera del establecimiento (brigadas) no regresan al refrigerador. Monodosis (hexavalente, neumococo, rotavirus, varicela, VPH, Tdap): uso inmediato.</p></div>`;
  const f = c.querySelector('#ff'), out = c.querySelector('#fr');
  const calc = () => {
    const d = formData(f);
    if (!d.ab) { out.textContent = ''; return; }
    const ab = new Date(d.ab), vence = new Date(ab.getTime() + FRASCO[d.tipo].horas * 3600e3);
    const ya = vence < new Date();
    out.innerHTML = `<div class="${ya ? 't-rojo' : 't-verde'}">${ya ? '⛔ Descartar' : '✅ Se puede usar'} hasta el<br><b>${vence.toLocaleString('es-EC', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</b></div>
      ${d.tipo === 'h6' ? '<small class="muted">o al terminar la jornada de vacunación, lo que ocurra primero</small>' : ''}`;
  };
  f.addEventListener('input', calc); calc();
}
