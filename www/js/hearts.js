// Riesgo cardiovascular a 10 años: modelos OMS 2019 (Kaptoge et al., Lancet Glob Health 2019;7:e1332) recalibrados
// para la región "América Latina andina" (Bolivia, Ecuador, Perú), año 2017. Son los modelos de las tablas HEARTS OMS/OPS.
// Coeficientes y recalibración tomados del paquete WHORiskCalculator (CRAN), que reproduce las tablas publicadas.
import { listar, guardar, obtener } from './db.js';
import { registrarUso } from './sync.js';
import { esc, toast, hoyISO, fmtFecha, formData } from './ui.js';
import { edadMeses } from './clinica.js';

const COEF = {
  lab: {
    chd: {
      m: { age: 0.0719227, chol: 0.2284944, sbp: 0.0132183, dm: 0.6410114, smk: 0.5638109, chol_age: -0.0045806, sbp_age: -0.0001576, dm_age: -0.0124966, smk_age: -0.0182545, s0: 0.9540108 },
      f: { age: 0.1020713, chol: 0.2050377, sbp: 0.015823, dm: 1.070358, smk: 1.053223, chol_age: -0.0051932, sbp_age: -0.0001378, dm_age: -0.0234174, smk_age: -0.0332666, s0: 0.9894159 },
    },
    stroke: {
      m: { age: 0.0986578, chol: 0.029526, sbp: 0.0222629, dm: 0.6268712, smk: 0.4981217, chol_age: 0.00142, sbp_age: -0.0004147, dm_age: -0.026302, smk_age: -0.0150561, s0: 0.9849257 },
      f: { age: 0.1056632, chol: 0.0257782, sbp: 0.0206278, dm: 0.8581998, smk: 0.7443627, chol_age: -0.0021387, sbp_age: -0.0004897, dm_age: -0.0209826, smk_age: -0.0200822, s0: 0.9890569 },
    },
  },
  nolab: {
    chd: {
      m: { age: 0.073593, bmi: 0.0337219, sbp: 0.0133937, smk: 0.5954767, bmi_age: -0.0010432, sbp_age: -0.0001837, smk_age: -0.0200831, s0: 0.9544258 },
      f: { age: 0.1049418, bmi: 0.0257616, sbp: 0.016726, smk: 1.093132, bmi_age: -0.0006537, sbp_age: -0.0001966, smk_age: -0.0343739, s0: 0.9887124 },
    },
    stroke: {
      m: { age: 0.097674, bmi: 0.0159518, sbp: 0.0227294, smk: 0.4999862, bmi_age: -0.0003516, sbp_age: -0.0004374, smk_age: -0.0153895, s0: 0.984826 },
      f: { age: 0.1046105, bmi: 0.0036406, sbp: 0.0216741, smk: 0.7399405, bmi_age: -0.0000129, sbp_age: -0.0005311, smk_age: -0.0203997, s0: 0.9885706 },
    },
  },
};
// Recalibración América Latina andina, 2017: [cons, slope]
const RECAL = {
  lab: { m: { chd: [-0.7041509151, 0.9161930084], stroke: [-1.3820796013, 0.5832818747] }, f: { chd: [-0.9562279582, 0.6688321829], stroke: [-1.578369379, 0.5184817314] } },
  nolab: { m: { chd: [-0.6871128082, 1.0041251183], stroke: [-1.4203977585, 0.5710201263] }, f: { chd: [-0.9288045168, 0.7093917131], stroke: [-1.5059468746, 0.5321717262] } },
};

// sexo 'm'|'f'; colTotal en mmol/L
export function riesgoOMS({ modelo, sexo, edad, pas, fuma, dm, colTotal, imc }) {
  const a = edad - 60, s = pas - 120, k = fuma ? 1 : 0;
  const parte = (ev) => {
    const c = COEF[modelo][ev][sexo];
    let lp = c.age * a + c.sbp * s + c.smk * k + c.sbp_age * s * a + c.smk_age * k * a;
    if (modelo === 'lab') { const ch = colTotal - 6, d = dm ? 1 : 0; lp += c.chol * ch + c.chol_age * ch * a + c.dm * d + c.dm_age * d * a; }
    else { const b = imc - 25; lp += c.bmi * b + c.bmi_age * b * a; }
    const p = 1 - Math.pow(c.s0, Math.exp(lp));
    const [cons, slope] = RECAL[modelo][sexo][ev];
    return 1 - Math.exp(-Math.exp(cons + slope * Math.log(-Math.log(1 - p))));
  };
  const chd = parte('chd'), st = parte('stroke');
  return Math.round(1000 * (1 - (1 - chd) * (1 - st))) / 10;
}
export const CATEGORIAS = [
  { max: 5, t: '< 5 %', c: 'rcv-1' }, { max: 10, t: '5 a < 10 %', c: 'rcv-2' }, { max: 20, t: '10 a < 20 %', c: 'rcv-3' },
  { max: 30, t: '20 a < 30 %', c: 'rcv-4' }, { max: Infinity, t: '≥ 30 %', c: 'rcv-5' },
];
export const categoria = (r) => CATEGORIAS.find((x) => r < x.max);

export async function vistaHearts(root, ctx, params) {
  registrarUso('hearts');
  const hoy = hoyISO();
  const pid = params.get('paciente');
  const p = pid ? await obtener('pacientes', pid) : null;
  const adultos = (await listar('pacientes')).filter((x) => x.fecha_nac && edadMeses(x.fecha_nac, hoy) >= 240).sort((a, b) => (a.apellidos || '').localeCompare(b.apellidos || ''));
  const regs = p ? (await listar('registros')).filter((r) => r.paciente_id === p.id).sort((a, b) => b.fecha.localeCompare(a.fecha)) : [];
  const ultPA = regs.find((r) => r.datos?.pas);
  const ultPeso = regs.find((r) => r.datos?.peso);
  const prev = regs.filter((r) => r.tipo === 'riesgo_cv');
  const edad = p?.fecha_nac ? Math.floor(edadMeses(p.fecha_nac, hoy) / 12) : '';
  root.innerHTML = `
  <h1>❤️ Riesgo cardiovascular</h1>
  <label class="enf-pac">Paciente (opcional)<select id="pac"><option value="">— Sin ficha —</option>${adultos.map((x) => `<option value="${x.id}" ${x.id === pid ? 'selected' : ''}>${esc(x.apellidos || '')} ${esc(x.nombres || '')}</option>`).join('')}</select></label>
  <form id="f" class="form card">
    <div class="seg"><label><input type="radio" name="modelo" value="lab" checked><span>🧪 Con colesterol</span></label><label><input type="radio" name="modelo" value="nolab"><span>📏 Sin laboratorio (IMC)</span></label></div>
    <div class="dos"><label>Sexo<select name="sexo"><option value="m" ${p?.sexo === 'M' ? 'selected' : ''}>Hombre</option><option value="f" ${p?.sexo === 'F' ? 'selected' : ''}>Mujer</option></select></label>
      <label>Edad (años)<input name="edad" type="number" min="40" max="80" inputmode="numeric" value="${edad}" required></label></div>
    <label>Presión sistólica (mmHg)<input name="pas" type="number" min="70" max="260" inputmode="numeric" value="${ultPA?.datos?.pas || ''}" required>${ultPA ? `<small class="muted">Último registro: ${ultPA.datos.pas}/${ultPA.datos.pad || '?'} el ${fmtFecha(ultPA.fecha)}</small>` : ''}</label>
    <label class="check"><input type="checkbox" name="fuma"> Fuma actualmente (o dejó hace menos de 1 año)</label>
    <div id="lab">
      <label class="check"><input type="checkbox" name="dm" ${p?.datos?.dm ? 'checked' : ''}> Diabetes</label>
      <div class="dos"><label>Colesterol total<input name="col" type="number" step="0.1" inputmode="decimal" placeholder="200"></label>
      <label>Unidad<select name="unidad"><option value="mg">mg/dL</option><option value="mmol">mmol/L</option></select></label></div>
    </div>
    <div id="nolab" hidden><div class="dos"><label>Peso (kg)<input name="peso" type="number" step="0.1" inputmode="decimal" value="${ultPeso?.datos?.peso || ''}"></label>
      <label>Talla (cm)<input name="talla" type="number" step="0.1" inputmode="decimal" value="${p?.datos?.talla || ''}"></label></div></div>
    <div id="r"></div>
    ${p ? '<button class="btn" id="guardar" style="display:none">💾 Guardar en la ficha</button>' : ''}
  </form>
  ${prev.length ? `<section class="bloque"><h2 class="peq">Evaluaciones anteriores</h2><ul class="lista">${prev.map((r) => `<li class="fila-simple"><span class="num">❤️</span><div><b>${r.datos.riesgo} % · ${esc(categoria(r.datos.riesgo).t)}</b><span>${fmtFecha(r.fecha)} · ${r.datos.modelo === 'lab' ? 'con colesterol' : 'sin laboratorio'}</span></div></li>`).join('')}</ul></section>` : ''}
  <div class="card peq">
    <b>Cuándo calcularlo (Lineamientos HEARTS Ecuador, MSP 2021)</b>
    <ul><li>A toda persona mayor de 40 años, aunque no tenga factores de riesgo conocidos.</li>
      <li>Entre 20 y 40 años si hay historia familiar de enfermedad cardiovascular prematura, hiperlipidemia familiar, tabaquismo, presión alta, diabetes, enfermedad renal crónica, lípidos elevados u otras comorbilidades.</li></ul>
    <p>Los lineamientos del MSP sugieren la herramienta <a href="https://www.globorisk.org" target="_blank" rel="noopener">Globorisk</a>. Esta calculadora usa los modelos OMS 2019 de las tablas HEARTS de la OMS/OPS, recalibrados para la región andina (Bolivia, Ecuador y Perú).</p>
    <p>No se usa en personas que ya tuvieron un infarto, un ACV o tienen enfermedad arterial periférica: ya son de riesgo muy alto. El modelo está validado de 40 a 80 años.</p>
  </div>
  <p class="fuente">Fuente: OMS. Modelos de riesgo de ECV 2019 (WHO CVD Risk Chart Working Group, Lancet Glob Health 2019); coeficientes del paquete WHORiskCalculator. MSP Ecuador. Lineamientos operativos HEARTS, 2021.</p>`;
  root.querySelector('#pac').addEventListener('change', (e) => { location.hash = '#/hearts' + (e.target.value ? '?paciente=' + e.target.value : ''); });
  const f = root.querySelector('#f'), r = root.querySelector('#r'), bg = root.querySelector('#guardar');
  let ultimo = null;
  const calc = () => {
    const d = formData(f);
    root.querySelector('#lab').hidden = d.modelo !== 'lab';
    root.querySelector('#nolab').hidden = d.modelo !== 'nolab';
    const edad = +d.edad, pas = +d.pas;
    let falta = !(edad >= 40 && edad <= 80) ? 'Edad de 40 a 80 años' : !(pas >= 70) ? 'Presión sistólica' : '';
    let colTotal = null, imc = null;
    if (!falta && d.modelo === 'lab') { colTotal = d.unidad === 'mg' ? +d.col / 38.67 : +d.col; if (!(colTotal > 1.5 && colTotal < 20)) falta = 'Colesterol total'; }
    if (!falta && d.modelo === 'nolab') { imc = +d.peso / ((+d.talla / 100) ** 2); if (!(imc > 10 && imc < 80)) falta = 'Peso y talla'; }
    if (falta) { r.innerHTML = `<p class="muted">Falta: ${falta}.</p>`; if (bg) bg.style.display = 'none'; ultimo = null; return; }
    const v = riesgoOMS({ modelo: d.modelo, sexo: d.sexo, edad, pas, fuma: !!d.fuma, dm: !!d.dm, colTotal, imc });
    const cat = categoria(v);
    ultimo = { modelo: d.modelo, riesgo: v, categoria: cat.t, sexo: d.sexo, edad, pas, fuma: !!d.fuma, dm: d.modelo === 'lab' ? !!d.dm : null, col_mmol: colTotal && Math.round(colTotal * 100) / 100, imc: imc && Math.round(imc * 10) / 10 };
    r.innerHTML = `<div class="rcv ${cat.c}"><b>${v.toLocaleString('es-EC')} %</b><span>Riesgo de infarto o ACV en 10 años · ${cat.t}</span></div>
      ${imc ? `<small class="muted">IMC ${ultimo.imc}</small>` : ''}${colTotal ? `<small class="muted">Colesterol ${ultimo.col_mmol} mmol/L</small>` : ''}`;
    if (bg) bg.style.display = '';
  };
  f.addEventListener('input', calc); f.addEventListener('change', calc); calc();
  bg?.addEventListener('click', async (e) => {
    e.preventDefault(); if (!ultimo) return;
    await guardar('registros', { paciente_id: p.id, tipo: 'riesgo_cv', fecha: hoy, datos: ultimo });
    toast('Riesgo guardado en la ficha'); vistaHearts(root, ctx, params);
  });
}
