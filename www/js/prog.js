// Programas de seguimiento fuera de PELDI: ECNT (HEARTS), planificación familiar, adulto mayor,
// tuberculosis y tamizaje de cáncer cervicouterino. Solo genera los ítems; el estado lo calcula clinica.js.
import { parseFecha, fechaISO, hoyISO } from './ui.js';

const sumar = (iso, n) => { const d = parseFecha(iso); d.setDate(d.getDate() + n); return fechaISO(d); };
const dias = (a, b) => Math.round((parseFecha(b) - parseFecha(a)) / 86400000);
const anios = (fn, hoy) => { if (!fn) return null; const a = parseFecha(fn), h = parseFecha(hoy); let e = h.getFullYear() - a.getFullYear(); if (h < new Date(h.getFullYear(), a.getMonth(), a.getDate())) e--; return e; };
const num = (v) => { const m = String(v ?? '').replace(',', '.').match(/\d+(\.\d+)?/); return m ? Number(m[0]) : null; };

export const PROGRAMAS = {
  ecnt: { nombre: 'ECNT · HTA / diabetes', icono: '❤️' },
  pf: { nombre: 'Planificación familiar', icono: '💊' },
  am: { nombre: 'Adulto mayor', icono: '🧓' },
  tb: { nombre: 'Tuberculosis', icono: '🫁' },
  tamizaje: { nombre: 'Tamizaje cervicouterino', icono: '🔬' },
};

// HEARTS Ecuador (Lineamientos operativos MSP 2021): pasos cada 4 semanas si persiste ≥ 140/90
export const HEARTS = [
  { paso: 1, txt: 'Medir la PA en todas las consultas con técnica y equipo validados' },
  { paso: 2, txt: 'Losartán 50 mg VO BID + clortalidona 12,5 mg VO QD' },
  { paso: 3, txt: 'Losartán 50 mg VO BID + clortalidona 25 mg VO QD' },
  { paso: 4, txt: 'Losartán 50 mg VO BID + clortalidona 25 mg VO QD + amlodipino 5 mg VO QD' },
  { paso: 5, txt: 'Losartán 50 mg VO BID + clortalidona 25 mg VO QD + amlodipino 10 mg VO QD' },
  { paso: 6, txt: 'Comprobar que toma la medicación de forma regular y correcta; si es así, REFERIR al especialista' },
];
export const altoRiesgoCV = (p) => !!(p.datos?.dm || p.datos?.erc || p.datos?.cardiopatia);
export const metaPA = (p) => altoRiesgoCV(p) ? { s: 130, d: 80 } : { s: 140, d: 90 };
export const paControlada = (p, pas, pad) => pas != null && pad != null && pas < metaPA(p).s && pad < metaPA(p).d;

// Métodos (Manual mundial de planificación familiar, OMS): intervalo y margen para la siguiente dosis o recambio
export const METODOS_PF = {
  inyectable_mensual: { n: 'Inyectable mensual', dias: 30, gracia: 7, que: 'Inyección mensual' },
  inyectable_trimestral: { n: 'Inyectable trimestral (acetato de medroxiprogesterona)', dias: 91, gracia: 28, que: 'Inyección trimestral' },
  oral: { n: 'Anticonceptivo oral combinado', dias: 28, gracia: 7, que: 'Entrega de pastillas', porCiclo: true },
  oral_progestina: { n: 'Píldora de solo progestágeno', dias: 28, gracia: 3, que: 'Entrega de pastillas', porCiclo: true },
  implante_jadelle: { n: 'Implante de levonorgestrel (2 varillas)', dias: 365 * 5, gracia: 90, que: 'Retiro / recambio del implante' },
  implante_eto: { n: 'Implante de etonogestrel (1 varilla)', dias: 365 * 3, gracia: 90, que: 'Retiro / recambio del implante' },
  diu_cobre: { n: 'DIU de cobre (T Cu 380A)', dias: 365 * 12, gracia: 180, que: 'Retiro / recambio del DIU', control: 42 },
  diu_lng: { n: 'DIU hormonal (levonorgestrel)', dias: 365 * 5, gracia: 180, que: 'Retiro / recambio del DIU', control: 42 },
  condon: { n: 'Condón', dias: 30, gracia: 15, que: 'Entrega de condones' },
  definitivo: { n: 'Método definitivo (ligadura / vasectomía)', dias: 0 },
};

export function programasDe(p, hoy = hoyISO()) {
  const g = p.grupos || [], e = anios(p.fecha_nac, hoy), out = [];
  if (g.includes('ecnt')) out.push('ecnt');
  if (g.includes('planificacion') && p.datos?.pf_metodo) out.push('pf');
  if (g.includes('adulto_mayor') || (e != null && e >= 65)) out.push('am');
  if (g.includes('tb') && p.datos?.tb_inicio) out.push('tb');
  if (p.sexo === 'F' && e != null && e >= 30 && e <= 65 && !g.includes('embarazada')) out.push('tamizaje');
  return out;
}

export function planProgramas(p, regs, hoy = hoyISO()) {
  const its = [];
  const porTipo = (t) => regs.filter((r) => r.tipo === t).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const labs = porTipo('laboratorio');
  const ultLab = (ex) => labs.filter((r) => r.datos?.examen === ex).pop();
  const anual = (id, grupo, ex, nombre) => {
    const u = ultLab(ex); const fecha = u ? sumar(u.fecha, 365) : hoy;
    its.push({ id, grupo, nombre, fecha, limite: sumar(fecha, 60), hecho: null, detalle: u ? `Último: ${u.fecha}${u.datos?.resultado ? ' · ' + u.datos.resultado : ''}` : 'Sin registro',
      nuevo: { tipo: 'laboratorio', datos: { examen: ex } } });
  };
  const progs = programasDe(p, hoy);

  if (progs.includes('ecnt')) {
    const G = '❤️ ECNT';
    const ctrls = porTipo('control_cronico'), u = ctrls[ctrls.length - 1];
    if (!p.datos?.hta && !p.datos?.dm) its.push({ id: 'ecnt-ficha', grupo: G, nombre: 'Indica en la ficha si tiene hipertensión y/o diabetes', fecha: hoy, limite: null, hecho: null, accion: 'editar' });
    const controlada = u && paControlada(p, u.datos?.pas, u.datos?.pad);
    const fecha = u ? sumar(u.fecha, p.datos?.hta && !controlada ? 28 : 30) : hoy;
    const m = metaPA(p);
    its.push({ id: 'ecnt-control', grupo: G, nombre: p.datos?.hta && u && !controlada ? 'Control de PA a las 4 semanas (no está en meta: subir de paso HEARTS)' : 'Control mensual y entrega de medicación',
      fecha, limite: sumar(fecha, 14), hecho: null, nuevo: { tipo: 'control_cronico' },
      detalle: u ? `Último: ${u.fecha}${u.datos?.pas ? ` · PA ${u.datos.pas}/${u.datos.pad ?? '?'} (meta < ${m.s}/${m.d})` : ''}${u.datos?.glucosa ? ` · glucosa ${u.datos.glucosa}` : ''}` : 'Sin controles registrados' });
    anual('ecnt-creat', G, 'creatinina', 'Creatinina sérica (anual)');
    anual('ecnt-lip', G, 'lipidos', 'Perfil lipídico (anual)');
    anual('ecnt-emo', G, 'emo', 'Examen de orina (anual)');
    if (p.datos?.dm) {
      const h = ultLab('hba1c'), v = num(h?.datos?.resultado);
      const f = h ? sumar(h.fecha, v != null && v < 7 ? 182 : 91) : hoy;
      its.push({ id: 'ecnt-hba1c', grupo: G, nombre: `Hemoglobina glicosilada (cada ${v != null && v < 7 ? '6' : '3'} meses)`, fecha: f, limite: sumar(f, 30), hecho: null,
        detalle: h ? `Última: ${h.fecha}${h.datos?.resultado ? ' · ' + h.datos.resultado + ' %' : ''} (meta < 7 %)` : 'Sin registro', nuevo: { tipo: 'laboratorio', datos: { examen: 'hba1c' } } });
      anual('ecnt-ojo', G, 'fondo_ojo', 'Fondo de ojo (anual)');
      anual('ecnt-pie', G, 'pie_diabetico', 'Examen del pie diabético (anual)');
    }
  }

  if (progs.includes('pf')) {
    const G = '💊 Planificación familiar';
    const met = METODOS_PF[p.datos.pf_metodo];
    const ult = porTipo('planificacion').filter((r) => !r.datos?.metodo || r.datos.metodo === p.datos.pf_metodo).pop();
    const desde = ult?.fecha || p.datos.pf_fecha;
    if (met && met.dias) {
      if (!desde) its.push({ id: 'pf-inicio', grupo: G, nombre: `Registra la última aplicación o entrega (${met.n})`, fecha: hoy, limite: null, hecho: null, nuevo: { tipo: 'planificacion', datos: { metodo: p.datos.pf_metodo } } });
      else {
        const ciclos = met.porCiclo ? Math.max(1, num(ult?.datos?.cantidad) || 1) : 1;
        const f = sumar(desde, met.dias * ciclos);
        its.push({ id: 'pf-prox', grupo: G, nombre: `${met.que} · ${met.n}`, fecha: f, limite: sumar(f, met.gracia), hecho: null,
          detalle: `Última: ${desde}${met.gracia ? ` · margen ${met.gracia} días` : ''}`, nuevo: { tipo: 'planificacion', datos: { metodo: p.datos.pf_metodo } } });
        if (met.control && dias(desde, hoy) < 120) {
          const c = regs.find((r) => r.tipo === 'consejeria' && /control.*(diu|dispositivo)/i.test(r.datos?.tema || '') && r.fecha > desde);
          its.push({ id: 'pf-ctrl', grupo: G, nombre: 'Control después de la inserción del DIU (3 a 6 semanas)', fecha: sumar(desde, 21), limite: sumar(desde, 56), hecho: c?.fecha || null,
            nuevo: { tipo: 'consejeria', datos: { tema: 'Control de DIU' } } });
        }
      }
    }
  }

  if (progs.includes('am')) {
    const G = '🧓 Adulto mayor';
    const esc = porTipo('escala');
    for (const [k, n] of [['barthel', 'Barthel (actividades básicas)'], ['lawton', 'Lawton y Brody (actividades instrumentales)'], ['downton', 'Downton (riesgo de caídas)']]) {
      const u = esc.filter((r) => r.datos?.escala === k).pop();
      const f = u ? sumar(u.fecha, 365) : hoy;
      its.push({ id: 'am-' + k, grupo: G, nombre: `Valoración anual: ${n}`, fecha: f, limite: sumar(f, 60), hecho: null, accion: 'escala', escala: k,
        detalle: u ? `Última: ${u.fecha} · ${u.datos.puntaje} puntos, ${u.datos.interpretacion || ''}` : 'Sin valoración registrada' });
    }
    const flu = regs.filter((r) => r.tipo === 'vacuna' && r.datos?.vacuna === 'influ_adulto').sort((a, b) => a.fecha.localeCompare(b.fecha)).pop();
    const f = flu ? sumar(flu.fecha, 365) : hoy;
    its.push({ id: 'am-flu', grupo: G, nombre: 'Vacuna de influenza (anual)', fecha: f, limite: sumar(f, 90), hecho: null, detalle: flu ? `Última: ${flu.fecha}` : 'Sin registro',
      nuevo: { tipo: 'vacuna', datos: { vacuna: 'influ_adulto', dosis: 1 } } });
  }

  if (progs.includes('tb')) {
    const G = '🫁 Tuberculosis';
    const ini = p.datos.tb_inicio, total = Number(p.datos.tb_dosis_total) || 150, intensiva = Math.round(total / 3);
    const dosis = porTipo('tb_dosis').filter((r) => r.fecha >= ini);
    const n = dosis.length, ult = dosis[dosis.length - 1]?.fecha;
    const fase = n < intensiva ? `fase intensiva (HRZE) ${n}/${intensiva}` : `fase de continuación (HR) ${n - intensiva}/${total - intensiva}`;
    if (n < total) its.push({ id: 'tb-dot', grupo: G, nombre: `Dosis observada (TDO) · ${n}/${total}`, fecha: ult === hoy ? sumar(hoy, 1) : hoy,
      limite: sumar(ult || ini, 3), hecho: null, detalle: `${fase}${ult ? ` · última dosis ${ult}` : ''}`, nuevo: { tipo: 'tb_dosis' } });
    else its.push({ id: 'tb-dot', grupo: G, nombre: `Tratamiento completo · ${n}/${total} dosis`, fecha: ult, limite: null, hecho: ult });
    const bk = labs.filter((r) => ['baciloscopia', 'pcr_tb'].includes(r.datos?.examen) && r.fecha >= ini);
    const meses = Math.ceil(total / 25);
    for (let k = 1; k <= meses; k++) {
      const f = sumar(ini, 30 * k), h = bk.find((r) => r.fecha > sumar(ini, 30 * k - 16) && r.fecha <= sumar(ini, 30 * k + 14));
      its.push({ id: 'tb-bk' + k, grupo: G, nombre: `Baciloscopia de control · mes ${k}${k === 2 ? ' (si es positiva: mantener fase intensiva y pedir PCR, cultivo y sensibilidad)' : k === 5 ? ' (positiva = fracaso)' : ''}`,
        fecha: f, limite: sumar(f, 14), hecho: h?.fecha || null, nuevo: { tipo: 'laboratorio', datos: { examen: 'baciloscopia' } } });
    }
    const vih = labs.filter((r) => r.datos?.examen === 'vih' && r.fecha >= sumar(ini, -30));
    its.push({ id: 'tb-vih1', grupo: G, nombre: 'Prueba de VIH al inicio del tratamiento', fecha: ini, limite: sumar(ini, 30), hecho: vih[0]?.fecha || null, nuevo: { tipo: 'laboratorio', datos: { examen: 'vih' } } });
    const fin = sumar(ini, 30 * meses);
    its.push({ id: 'tb-vih2', grupo: G, nombre: 'Prueba de VIH al final del tratamiento', fecha: sumar(fin, -14), limite: sumar(fin, 30),
      hecho: vih.find((r) => r.fecha >= sumar(fin, -45))?.fecha || null, nuevo: { tipo: 'laboratorio', datos: { examen: 'vih' } } });
    const con = regs.find((r) => r.tipo === 'consejeria' && /contacto/i.test(r.datos?.tema || '') && r.fecha >= ini);
    its.push({ id: 'tb-contactos', grupo: G, nombre: 'Estudio de contactos (sintomáticos → PCR; resto → tratamiento de infección, 3HP)', fecha: ini, limite: sumar(ini, 30), hecho: con?.fecha || null,
      nuevo: { tipo: 'consejeria', datos: { tema: 'Estudio de contactos de TB' } } });
  }

  if (progs.includes('tamizaje')) {
    const u = labs.filter((r) => ['vph', 'pap'].includes(r.datos?.examen)).pop();
    its.push({ id: 'tam-vph', grupo: '🔬 Tamizajes', nombre: 'Tamizaje de cáncer cervicouterino (prueba de VPH, mujeres de 30 a 65 años)', fecha: u ? u.fecha : hoy, limite: null,
      hecho: u?.fecha || null, detalle: u ? `${u.datos.examen === 'vph' ? 'VPH' : 'PAP'}${u.datos?.resultado ? ': ' + u.datos.resultado : ''}` : 'Sin registro',
      nuevo: { tipo: 'laboratorio', datos: { examen: 'vph' } } });
  }
  return { programas: progs, items: its };
}
