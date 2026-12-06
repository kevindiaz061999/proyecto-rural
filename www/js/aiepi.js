// Consulta AIEPI guiada: niñas y niños de 2 meses a menores de 5 años.
// Fuente: MSP Ecuador. AIEPI Clínico, Cuadros de Procedimientos. Actualización 2017.
// Las páginas citadas (p. N) son las del cuadro de procedimientos.
import { obtener, guardar } from './db.js';
import { registrarUso } from './sync.js';
import { esc, toast, hoyISO } from './ui.js';
import { edadMeses } from './clinica.js';
import { cargarOMS, puntajeZ } from './crecimiento.js';

const ORDEN = { rojo: 0, naranja: 1, amarillo: 2, verde: 3 };
const r1 = (x) => Math.round(x * 10) / 10;
const n = (v) => { const x = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(x) ? x : null; };

// Signos que se marcan con un toque, por sección
const SECCIONES = [
  { id: 'peligro', tit: '1. Signos de peligro en general', siempre: true, signos: [
    ['no_bebe', 'No puede beber o tomar el seno'], ['vomita', 'Vomita todo lo que ingiere'],
    ['conv_hist', 'Ha tenido convulsiones'], ['conv_ahora', 'Está convulsionando ahora'], ['letargico', 'Letárgico o inconsciente'],
  ] },
  { id: 'tos', tit: '2. ¿Tos o dificultad para respirar?', signos: [
    ['tiraje', 'Tiraje subcostal'], ['estridor', 'Estridor agudo'], ['sibilancia', 'Sibilancias'],
    ['sib_previa', 'Episodios previos de sibilancias', 'sibilancia'], ['gripal', 'Cuadro gripal 1 a 3 días antes', 'sibilancia'],
    ['apnea', 'Apneas', 'sibilancia'], ['cianosis', 'Cianosis'], ['prematuro', 'Nació prematuro', 'sibilancia'], ['tos21', 'Tos de más de 21 días'],
  ], num: [['fr', 'Respiraciones por minuto'], ['sat', 'Saturación O₂ (%)']] },
  { id: 'diarrea', tit: '3. ¿Tiene diarrea?', signos: [
    ['d_letargico', 'Letárgico o inconsciente'], ['d_intranquilo', 'Intranquilo, irritable'], ['ojos', 'Ojos hundidos'],
    ['bebe_mal', 'Bebe mal o no puede beber'], ['bebe_avido', 'Bebe ávidamente, con sed'],
    ['pliegue_muy', 'Pliegue: vuelve MUY lentamente (> 2 s)'], ['pliegue_lento', 'Pliegue: vuelve lentamente (≤ 2 s)'],
    ['sangre', 'Sangre en las heces'], ['fiebre_alta', 'Fiebre alta', 'sangre'], ['colicos', 'Cólicos abdominales', 'sangre'], ['disuria', 'Dolor al orinar o defecar', 'sangre'],
  ], num: [['dias_diarrea', 'Días con diarrea']] },
  { id: 'fiebre', tit: '4. ¿Tiene fiebre?', signos: [
    ['nuca', 'Rigidez de nuca'], ['toxico', 'Aspecto tóxico o de enfermo grave'],
    ['z_dengue', 'Vive o estuvo (14 días) en zona de riesgo de dengue o chikungunya'], ['z_malaria', 'Vive o estuvo (14 días) en zona de riesgo de malaria'],
    ['gota_pos', 'Gota gruesa o prueba rápida de malaria positiva', 'z_malaria'],
    ['cefalea', 'Cefalea', 'z_dengue'], ['retro', 'Dolor retroorbitario', 'z_dengue'], ['mialgias', 'Mialgias', 'z_dengue'], ['artralgias', 'Artralgias', 'z_dengue'],
    ['nausea', 'Náusea o vómitos', 'z_dengue'], ['erupcion', 'Erupción cutánea', 'z_dengue'], ['leucopenia', 'Leucopenia', 'z_dengue'],
    ['g_choque', 'GRAVEDAD: choque o hemorragia masiva', 'z_dengue'], ['g_fuga', 'GRAVEDAD: ascitis, derrame pleural o edemas', 'z_dengue'],
    ['g_conciencia', 'GRAVEDAD: alteración de la conciencia', 'z_dengue'], ['g_higado', 'GRAVEDAD: afección hepática (transaminasas ≥ 1000)', 'z_dengue'],
    ['a_dolor', 'ALARMA: dolor abdominal intenso y continuo', 'z_dengue'], ['a_vomito', 'ALARMA: vómito persistente', 'z_dengue'],
    ['a_mucosas', 'ALARMA: sangrado de mucosas', 'z_dengue'], ['a_letargia', 'ALARMA: letargia o irritabilidad', 'z_dengue'],
    ['a_hepato', 'ALARMA: hepatomegalia dolorosa > 2 cm', 'z_dengue'], ['a_hto', 'ALARMA: hematocrito en aumento', 'z_dengue'],
    ['exantema', 'Erupción generalizada cefalocaudal, no vesicular'], ['catarro', 'Tos, catarro u ojos enrojecidos', 'exantema'],
  ], num: [['temp', 'Temperatura axilar (°C)'], ['dias_fiebre', 'Días con fiebre']] },
  { id: 'oido', tit: '5. ¿Problema de oído?', signos: [
    ['mastoides', 'Tumefacción dolorosa detrás de la oreja'], ['dolor_oido', 'Dolor de oído'], ['supura', 'Secreción visible del oído'],
  ], num: [['dias_oido', 'Días con secreción']] },
  { id: 'garganta', tit: '6. ¿Problema de garganta?', signos: [
    ['fiebre38', 'Fiebre > 38 °C'], ['exudado', 'Amígdalas eritematosas con exudado'],
    ['ganglios', 'Ganglios cervicales anteriores crecidos y dolorosos'], ['sin_tos', 'Ausencia de tos'],
  ] },
  { id: 'nutri', tit: '7. Crecimiento', siempre: true, signos: [
    ['edema', 'Edema en AMBOS pies'], ['apetito_neg', 'Prueba de apetito negativa'], ['seno', 'Problema para tomar el seno'],
  ], num: [['talla', 'Longitud o talla (cm)'], ['pb', 'Perímetro braquial (cm)']] },
  { id: 'anemia', tit: '8. Anemia', siempre: true, signos: [
    ['palidez_int', 'Palidez palmar intensa'], ['palidez_leve', 'Palidez palmar leve'],
  ], num: [['hb', 'Hemoglobina medida (g/dL)'], ['altitud', 'Altitud (m s. n. m.)']] },
  { id: 'social', tit: 'Riesgo social (p. 89)', siempre: true, signos: [
    ['riesgo_social', 'Al menos un criterio de riesgo social'],
  ], ayuda: 'Cuidador que no entiende o no cumple las indicaciones, cuidador niño/adolescente/con discapacidad, más de 1 hora al establecimiento, sin transporte 24 h, muerte de un menor de 5 años en la familia en los últimos 2 años, niños de 6 a 12 años fuera de la escuela.' },
];

// Ajuste de hemoglobina por altitud (p. 13)
const AJUSTE_HB = [[1000, 0], [1500, 0.2], [2000, 0.5], [2500, 0.8], [3000, 1.3], [3500, 1.9], [4000, 2.7], [4500, 3.5], [5000, 4.5]];
export const ajusteHb = (alt) => { if (!(alt >= 0)) return 0; for (const [h, v] of AJUSTE_HB) if (alt < h) return v; return 4.5; };

// Dosis (p. 21–27). Devuelven texto o '' si no hay peso.
const banda = (peso, filas) => filas.find(([min, max]) => peso >= min && peso < max);
const D = {
  amoxNeumonia(peso, dias) {
    const f = banda(peso, [[4, 7, '4–5'], [7, 10, '6–8'], [10, 13, '9–10'], [13, 16, '11–13'], [16, 19, '14–16'], [19, 22, '18']]);
    const mg = Math.round(peso * 85 / 2);
    return `Amoxicilina 80–90 mg/kg/día en 2 tomas (≈ ${mg} mg cada 12 h${f ? `; suspensión 250 mg/5 mL: ${f[2]} mL` : ''}) por ${dias} días (p. 21).`;
  },
  amoxOtitis(peso) {
    const mg = Math.round(peso * 85 / 2);
    return `Amoxicilina 80–90 mg/kg/día en 2 tomas (≈ ${mg} mg cada 12 h) por 5 días; alergia comprobada: azitromicina 10 mg/kg/día por 3 días (p. 21).`;
  },
  amoxFaringe(peso) { const mg = Math.round(peso * 25); return `Amoxicilina 50 mg/kg/día en 2 tomas (${mg} mg = ${r1(mg / 50)} mL de 250 mg/5 mL cada 12 h) por 6 días. Si no cumplirá: penicilina benzatínica 600 000 UI dosis única (p. 23).`; },
  cipro(peso) { const mg = Math.round(peso * 15); return `Ciprofloxacina 30 mg/kg/día en 2 tomas (${mg} mg cada 12 h) por 3 días (p. 21).`; },
  paracetamol(peso) {
    const a = Math.round(peso * 10), b = Math.round(peso * 15);
    return `Paracetamol 10–15 mg/kg/dosis = ${a}–${b} mg (jarabe 120 mg/5 mL: ${r1(a / 24)}–${r1(b / 24)} mL; 160 mg/5 mL: ${r1(a / 32)}–${r1(b / 32)} mL) cada 4–6 h, máximo 4 dosis al día, si fiebre > 38,5 °C o malestar (p. 22).`;
  },
  zinc(m) { return m < 6 ? 'Zinc 10 mg (½ tableta de 20 mg o 2,5 mL de jarabe 20 mg/5 mL) una vez al día por 14 días (p. 22).' : 'Zinc 20 mg (1 tableta dispersable o 5 mL de jarabe 20 mg/5 mL) una vez al día por 14 días (p. 22).'; },
  ceftriaxona(peso) { return `Ceftriaxona 50 mg/kg IM = ${Math.round(peso * 50)} mg, una dosis antes de referir (p. 23).`; },
  ampicilina(peso, genta) { return `Ampicilina 50 mg/kg/dosis IM = ${Math.round(peso * 50)} mg${genta ? ` + gentamicina 7,5 mg/kg/día = ${r1(peso * 7.5)} mg` : ''} antes de referir (p. 23).`; },
  diazepam(m) { return `Diazepam intrarrectal sin diluir, con jeringa sin aguja: ${m < 12 ? '5 mg (1 mL de 10 mg/2 mL)' : '5–10 mg (1–2 mL de 10 mg/2 mL)'}; si sigue convulsionando a los 10 minutos, repetir (p. 23).`; },
  hierro(peso) {
    const f = banda(peso, [[4, 6, 15], [6, 9, 20], [9, 12, 30], [12, 15, 40], [15, 18, 45], [18, 99, 50]]);
    if (!f) return 'Hierro elemental ≈ 3 mg/kg/día por 3 meses (p. 27).';
    const mg = f[2];
    return `Hierro elemental ${mg} mg/día (≈ 3 mg/kg/día) por 3 meses: sulfato ferroso 25 mg/mL ${Math.round(mg / 1.25)} gotas, o hierro polimaltosado 50 mg/mL ${Math.round(mg / 2.5)} gotas, o jarabe 50 mg/5 mL ${r1(mg / 10)} mL. Con sobres de micronutrientes (6–23 meses): 1 sobre/día + hierro hasta completar la dosis (p. 27).`;
  },
  vitA(m) { return `Vitamina A ${m < 6 ? '50 000' : m < 12 ? '100 000' : '200 000'} UI dosis única, salvo megadosis en el último mes (p. 27).`; },
};

// Clasificación completa. s = Set de signos; v = valores numéricos; edad en meses.
export function clasificarAIEPI(s, v, m, z) {
  const out = [];
  const add = (sec, t, c, tto = [], dias = null) => out.push({ sec, t, c, tto: tto.filter(Boolean), dias });
  const peso = v.peso, P = peso > 0;
  const peligro = ['no_bebe', 'vomita', 'conv_hist', 'conv_ahora', 'letargico'].some((k) => s.has(k));
  const rs = s.has('riesgo_social');
  const fRapida = v.fr != null && (m < 12 ? v.fr >= 50 : v.fr >= 40);
  const sat90 = v.sat != null && v.sat < 90;

  // 1. Peligro
  if (peligro) add('peligro', 'Enfermedad muy grave', 'rojo', [
    'Completar de inmediato la evaluación y dar los medicamentos indicados antes de referir.',
    s.has('conv_ahora') && D.diazepam(m),
    'Referir URGENTE al hospital con medidas de estabilización y transporte "REFIERA" (p. 59).',
  ]);

  // Deshidratación (se usa también en bronquiolitis)
  const grave2 = ['d_letargico', 'ojos', 'bebe_mal', 'pliegue_muy'].filter((k) => s.has(k)).length;
  const alg2 = ['d_intranquilo', 'ojos', 'bebe_avido', 'pliegue_lento', 'pliegue_muy'].filter((k) => s.has(k)).length;
  const deshid = s.has('_diarrea') ? (grave2 >= 2 ? 'grave' : alg2 >= 2 ? 'algun' : 'no') : null;

  // 2. Respiratorio
  if (s.has('_tos')) {
    if (s.has('estridor')) add('tos', 'Crup', 'amarillo', ['Clasificar la severidad de la obstrucción y tratar según el cuadro de crup (p. 20).'], 2);
    if (s.has('sibilancia')) {
      if (s.has('sib_previa')) add('tos', 'Sibilancia recurrente', 'amarillo', ['Clasificar la severidad de la crisis y tratar según el cuadro (p. 18).'], 2);
      else if (m < 24 && s.has('gripal')) {
        const grave = s.has('tiraje') || fRapida || m < 3 || s.has('prematuro') || s.has('apnea') || s.has('cianosis') || s.has('bebe_mal') || s.has('no_bebe') || (deshid && deshid !== 'no') || sat90 || rs;
        if (grave) add('tos', 'Bronquiolitis grave', 'rojo', ['Administrar oxígeno si es posible.', 'Si tolera la vía oral, aumentar líquidos y leche materna.', 'Referir URGENTE al hospital, normas "REFIERA" (p. 59).']);
        else add('tos', 'Bronquiolitis', 'amarillo', ['Limpieza nasal con suero fisiológico cada 3–4 h si hay obstrucción.', 'Aumentar líquidos y leche materna.', 'NO dar antibiótico, salbutamol ni corticoides (no están indicados).', 'Consulta de seguimiento en 2 días (p. 29).'], 2);
      } else add('tos', 'Sibilancia', 'amarillo', ['Broncodilatador de acción rápida y volver a clasificar 1 hora después del ciclo (p. 18).'], 2);
    }
    if (!s.has('sibilancia') && !s.has('estridor')) {
      if (peligro || sat90) add('tos', 'Enfermedad muy grave o neumonía grave', 'rojo', [P && D.ampicilina(peso, false), 'Administrar oxígeno si es posible.', 'Referir URGENTE al hospital, normas "REFIERA" (p. 59).']);
      else if (s.has('tiraje') || fRapida) add('tos', 'Neumonía', 'amarillo', [
        `${s.has('tiraje') ? 'Tiraje subcostal' : 'Respiración rápida'}${v.fr != null ? ` (FR ${v.fr}; rápida si ≥ ${m < 12 ? 50 : 40})` : ''}.`,
        rs && 'Tiene riesgo social: decidir entre observación en el establecimiento o referencia.',
        P ? D.amoxNeumonia(peso, s.has('tiraje') ? 5 : 3) : `Amoxicilina 80–90 mg/kg/día en 2 tomas por ${s.has('tiraje') ? 5 : 3} días (p. 21).`,
        'Control en 3 días (p. 29).',
      ], 3);
      else add('tos', 'Tos o resfriado', 'verde', ['Aliviar la obstrucción nasal y la tos con un remedio casero inocuo (p. 26).', 'Volver en 5 días si no mejora.'], 5);
    }
    if (s.has('tos21')) add('tos', 'Tos de más de 21 días', 'amarillo', ['Referir para valorar asma, tosferina, tuberculosis u otra patología.']);
  }

  // 3. Diarrea
  if (s.has('_diarrea')) {
    const gravesOtras = () => out.some((x) => x.c === 'rojo');
    if (deshid === 'grave') add('diarrea', 'Deshidratación grave', 'rojo', [
      'Plan C en la unidad de salud (p. 25). Calculadora: Rehidratación A/B/C.',
      'Si tiene otra clasificación grave: iniciar plan C y referir URGENTE con sorbos de SRO en el trayecto.',
      m >= 24 && 'En zona de cólera: primera dosis de antibiótico para cólera cuando se controlen los vómitos (p. 21).',
    ]);
    else if (deshid === 'algun') add('diarrea', 'Deshidratación', 'amarillo', [
      'Plan B (p. 24): SRO 75 mL/kg en 4 horas' + (P ? ` = ${Math.round(peso * 75)} mL.` : '.'),
      D.zinc(m), (gravesOtras() || rs) && 'Tiene otra clasificación grave o riesgo social: referir URGENTE con sorbos de SRO.',
      'Seguimiento a los 5 días si no mejora (p. 29).',
    ], 5);
    else add('diarrea', 'Diarrea sin deshidratación', 'verde', ['Plan A en casa (p. 24).', D.zinc(m), 'Seguimiento a los 5 días si no mejora.'], 5);
    if (v.dias_diarrea >= 14) {
      if (deshid !== 'no') add('diarrea', 'Diarrea persistente grave', 'rojo', ['Tratar la deshidratación antes de referir, salvo otra clasificación grave.', 'Referir al hospital (p. 59); seguir dando el pecho.']);
      else add('diarrea', 'Diarrea persistente', 'amarillo', [D.vitA(m), D.zinc(m), 'Alimentación para diarrea persistente (p. 36).', 'Seguimiento a los 5 días.'], 5);
    }
    if (s.has('sangre')) {
      if (s.has('fiebre_alta') || s.has('colicos') || s.has('disuria')) add('diarrea', 'Disentería grave', 'rojo', ['Tratar la deshidratación antes de referir.', P ? D.ceftriaxona(peso) : 'Una dosis de antibiótico apropiado antes de referir (p. 21).', 'Referir al hospital, normas "REFIERA" (p. 59).']);
      else add('diarrea', 'Disentería', 'amarillo', ['Tratar la deshidratación.', 'Antibiótico solo en epidemia de disentería si lo indica la autoridad sanitaria' + (P ? `: ${D.cipro(peso)}` : ' (p. 21).'), 'Seguimiento en 3 días (p. 29).'], 3);
    }
  }

  // 4. Fiebre
  if (s.has('_fiebre')) {
    const t = v.temp;
    const muyGrave = peligro || s.has('nuca') || s.has('toxico') || (m < 3 && t >= 38) || (m >= 3 && m < 6 && t >= 39);
    let dengue = false;
    if (s.has('z_dengue')) {
      const grave = ['g_choque', 'g_fuga', 'g_conciencia', 'g_higado'].some((k) => s.has(k));
      const alarma = ['a_dolor', 'a_vomito', 'a_mucosas', 'a_letargia', 'a_hepato', 'a_hto'].some((k) => s.has(k));
      const probable = (v.dias_fiebre == null || v.dias_fiebre <= 7) && ['cefalea', 'retro', 'mialgias', 'artralgias', 'nausea', 'erupcion', 'leucopenia'].filter((k) => s.has(k)).length >= 2;
      const ivDengue = ['Hidratación IV según plan de dengue (lactato de Ringer o SS 0,9 %).', 'Administrar oxígeno si hay.', 'NO medicamentos IM ni rectales.', 'Notificar de inmediato a epidemiología.', 'Referir URGENTE acompañado por personal de salud (p. 59).'];
      if (grave) { dengue = true; add('fiebre', 'Dengue grave', 'rojo', [P ? `Choque: 20 mL/kg en 15–30 min = ${Math.round(peso * 20)} mL; si desaparecen los signos de choque, bajar a 10 mL/kg/h por 1–2 h.` : 'Choque: 20 mL/kg en 15–30 min.', ...ivDengue]); }
      else if (alarma) { dengue = true; add('fiebre', 'Dengue con signos de alarma', 'rojo', [P ? `Carga 10 mL/kg en 1 hora = ${Math.round(peso * 10)} mL; repetir 1–2 veces si persisten los signos de alarma y la diuresis es < 1 mL/kg/h.` : 'Carga 10 mL/kg en 1 hora.', ...ivDengue]); }
      else if (probable) {
        dengue = true;
        add('fiebre', 'Dengue sin signos de alarma (o chikungunya)', 'amarillo', [
          (m < 12 || rs) && 'Menor de 1 año, riesgo social o comorbilidad: supervisar durante el día en el establecimiento o referir.',
          'Reposo, mosquitero en la fase febril y abundantes líquidos orales.', P && D.paracetamol(peso),
          'NO ibuprofeno, diclofenaco ni otros AINE; nada IM ni rectal; NI corticoides NI antibióticos.',
          'Control cada 24–48 h; anotar la dirección por si no acude.', 'Notificar a vigilancia epidemiológica.',
        ], 1);
      }
    }
    if (muyGrave) add('fiebre', s.has('z_malaria') && s.has('gota_pos') ? 'Malaria grave' : 'Enfermedad febril muy grave', 'rojo', [
      s.has('z_malaria') && s.has('gota_pos') ? 'Llenar notificación y dar antimalárico IM o IV (p. 23).' : (P ? D.ceftriaxona(peso) : 'Primera dosis de antibiótico apropiado (p. 23).'),
      t > 38.5 && P && D.paracetamol(peso), 'Referir URGENTE, normas "REFIERA" (p. 59).',
    ]);
    else if (s.has('z_malaria') && (s.has('gota_pos'))) add('fiebre', 'Malaria', 'amarillo', ['Llenar formulario de notificación.', 'Tratamiento antimalárico completo según especie (p. 22).', P && D.paracetamol(peso), 'Seguimiento en 3 días si persiste la fiebre.'], 3);
    else if (!dengue) add('fiebre', 'Fiebre', 'verde', [P && D.paracetamol(peso), 'Tratar la causa de la fiebre.', 'Seguimiento en 3 días si persiste.', v.dias_fiebre > 7 && 'Fiebre todos los días por más de 7 días: referir para evaluación.'], 3);
    if (s.has('exantema')) {
      if (s.has('catarro')) add('fiebre', 'Sospecha de sarampión', 'amarillo', [D.vitA(m), P && D.paracetamol(peso), 'Notificar el caso a epidemiología y seguir su orientación.']);
      else add('fiebre', 'Otra enfermedad eruptiva', 'verde', ['Identificar la causa probable; seguimiento en 3 días si persiste la fiebre.'], 3);
    }
    if (s.has('z_malaria') && !s.has('gota_pos')) add('fiebre', 'Zona de malaria', 'amarillo', ['Tomar gota gruesa o prueba de diagnóstico rápido.']);
  }

  // 5. Oído
  if (s.has('_oido')) {
    if (s.has('mastoides')) add('oido', 'Mastoiditis', 'rojo', [P ? D.ampicilina(peso, false) : 'Primera dosis de antibiótico apropiado (p. 23).', P && D.paracetamol(peso), 'Referir URGENTE.']);
    else if (s.has('supura') && v.dias_oido >= 14) add('oido', 'Otitis media crónica', 'amarillo', ['Secar el oído con mecha (p. 26).', 'Gotas de ciprofloxacina 3 gotas 3 veces al día por 14 días tras el aseo (se puede suspender a los 7 días si deja de supurar).', 'Seguimiento en 5 días.'], 5);
    else if (s.has('supura') || s.has('dolor_oido')) add('oido', 'Otitis media aguda', 'amarillo', [
      P ? D.amoxOtitis(peso) : 'Amoxicilina por 5 días (p. 21).',
      m >= 24 && 'Mayor de 2 años sin otitis bilateral, sin secreción, no desnutrido ni prematuro: se puede diferir el antibiótico 3 días y tratar el dolor.',
      P && D.paracetamol(peso), 'Seguimiento en 5 días.',
    ], 5);
    else add('oido', 'No tiene otitis media', 'verde', ['Examinar el oído y tratar según la causa (cera, cuerpo extraño, otitis externa).']);
  }

  // 6. Garganta
  if (s.has('_garganta')) {
    const crit = ['exudado', 'ganglios', 'sin_tos'].filter((k) => s.has(k)).length;
    if (m >= 36 && s.has('fiebre38') && crit === 3) add('garganta', 'Faringoamigdalitis estreptocócica', 'amarillo', [P ? D.amoxFaringe(peso) : 'Amoxicilina 50 mg/kg/día por 6 días (p. 23).', 'El antibiótico es para prevenir la fiebre reumática.', P && D.paracetamol(peso)]);
    else if (crit + (s.has('fiebre38') ? 1 : 0) >= 1) add('garganta', 'Faringoamigdalitis viral', 'verde', ['Paracetamol para fiebre y dolor; remedio casero inocuo.', 'Explicar por qué NO necesita antibiótico.']);
    else add('garganta', 'No tiene faringoamigdalitis', 'verde', ['Buscar otras causas (respiración bucal, goteo posnasal, úlceras).']);
  }

  // 7. Desnutrición o sobrepeso (P/T)
  const pb = v.pb;
  if (s.has('edema') || (z != null && z < -3) || (pb != null && pb < 11.5 && m >= 6)) {
    const compl = m < 6 || (P && peso < 4) || peligro || out.some((x) => x.c === 'rojo') || out.some((x) => x.t === 'Neumonía' && s.has('tiraje')) || s.has('apetito_neg') || s.has('seno') || rs;
    if (compl) add('nutri', 'Desnutrición aguda severa con complicación', 'rojo', ['Llenar notificación.', D.vitA(m), P ? D.ampicilina(peso, true) : 'Primera dosis de antibiótico (p. 23).', 'Referir URGENTE, normas "REFIERA" (p. 59).']);
    else add('nutri', 'Desnutrición aguda severa sin complicación', 'naranja', ['Llenar notificación.', P ? `Amoxicilina por 5 días (p. 21): ≈ ${Math.round(peso * 85 / 2)} mg cada 12 h.` : 'Amoxicilina por 5 días (p. 21).', 'Alimento terapéutico listo para usar (ATLU) (p. 90).', 'Manejo multidisciplinario; investigar las causas (p. 39).', 'Seguimiento en 7 días con visita domiciliaria.'], 7);
  } else if ((z != null && z < -2) || (pb != null && pb < 12.5 && m >= 6)) add('nutri', 'Desnutrición aguda moderada', 'amarillo', ['Llenar notificación.', 'Investigar causas y aconsejar sobre alimentación (p. 33 y 39).', 'ATLU o micronutrientes según la edad.', 'Evaluar desarrollo psicomotor.', 'Seguimiento en 7 días.'], 7);
  else if (z != null && z > 3) add('nutri', 'Obesidad', 'amarillo', ['Investigar causas y aconsejar (p. 40): menos bebidas azucaradas y comida chatarra, más juego activo.', 'Si persiste tras dos controles, referir a equipo multidisciplinario.']);
  else if (z != null && z > 2) add('nutri', 'Sobrepeso', 'amarillo', ['Aconsejar sobre alimentación y actividad física (p. 40).', 'Control regular según cronograma.']);
  else if (z != null && z > 1) add('nutri', 'Riesgo de sobrepeso', 'amarillo', ['Evaluar la alimentación y reforzar recomendaciones (p. 33–34).']);
  else if (z != null || (pb != null && m >= 6)) add('nutri', 'No tiene desnutrición aguda', 'verde', ['Felicitar a la madre; control de niño sano y desarrollo.']);

  // 8. Anemia (Hb ajustada por altitud)
  const hb = v.hb != null ? r1(v.hb - ajusteHb(v.altitud)) : null;
  const hbTxt = hb != null ? `Hb ajustada ${hb} g/dL${ajusteHb(v.altitud) ? ` (medida ${v.hb} − ${ajusteHb(v.altitud)} por altitud)` : ''}.` : null;
  if (s.has('palidez_int') || (hb != null && hb < 7)) add('anemia', 'Anemia grave', 'rojo', [hbTxt, P ? D.ampicilina(peso, true) : '', 'Referir URGENTE al hospital (p. 59).']);
  else if (s.has('palidez_leve') || (hb != null && hb < 10)) add('anemia', 'Anemia moderada', 'amarillo', [hbTxt, s.has('z_malaria') && 'En zona de malaria: gota gruesa antes del hierro.', P ? D.hierro(peso) : 'Hierro ≈ 3 mg/kg/día por 3 meses (p. 27).', 'Consejería nutricional (p. 33).', 'Citar a los 14 días y luego cada mes.'], 14);
  else if (hb != null && hb < 11) add('anemia', 'Anemia leve', 'amarillo', [hbTxt, m >= 6 && m < 24 ? 'Micronutrientes en polvo: 1 sobre pasando un día por 6 meses (90 sobres) (p. 27).' : (P ? D.hierro(peso) : 'Hierro como en anemia moderada (p. 27).'), 'Citar a los 14 días y luego cada mes.'], 14);
  else if (hb != null) add('anemia', 'No tiene anemia', 'verde', [hbTxt, 'Suplementos según la edad (vitamina A, micronutrientes, albendazol).']);

  out.sort((a, b) => ORDEN[a.c] - ORDEN[b.c]);
  return out;
}

// Signos de alarma para regresar de inmediato (p. 28)
function alarmas(s) {
  const l = ['Empeora', 'Dejó de comer o beber', 'Está anormalmente somnoliento', 'Tiene fiebre', 'Tiene convulsiones'];
  if (s.has('_tos')) l.push('Respiración rápida', 'Dificultad para respirar');
  if (s.has('_diarrea')) l.push('Sangre en las heces', 'Bebe poco');
  if (s.has('z_dengue')) l.push('Dolor abdominal intenso y continuo', 'Vómito persistente', 'Sangrado, sobre todo de encías', 'Descenso brusco de la temperatura', 'No ha orinado en 6 horas o más');
  return l;
}

const nombreP = (p) => `${p.nombres || ''} ${p.apellidos || ''}`.trim();

export async function vistaAIEPI(root, ctx, params) {
  registrarUso('aiepi');
  const pid = params.get('paciente') || '';
  const p = pid ? await obtener('pacientes', pid) : null;
  const m0 = p?.fecha_nac ? edadMeses(p.fecha_nac) : null;
  const s = new Set();
  let tablas = null; cargarOMS().then((t) => { tablas = t; pintar(); }).catch(() => {});

  const chip = (k, t, dep) => `<button type="button" class="ck-it esc-op ai-sig" data-k="${k}"${dep ? ` data-dep="${dep}"` : ''}><span class="ck-box cuadro"></span><span class="ck-lbl">${esc(t)}</span></button>`;
  const num = ([k, t]) => `<label>${esc(t)}<input name="${k}" type="number" step="any" inputmode="decimal"></label>`;
  root.innerHTML = `<a href="#/herramientas" class="volver">← Herramientas</a>
    <h1>👶 Consulta AIEPI</h1>
    <p class="muted">${p ? esc(nombreP(p)) + ' · ' : ''}De 2 meses a menores de 5 años. Cuadros de procedimientos del MSP, actualización 2017.</p>
    <form id="fa" class="form ai-datos" onsubmit="return false">
      <label>Edad (meses)<input name="edad" type="number" min="2" max="59" inputmode="numeric" value="${m0 ?? ''}"></label>
      <label>Peso (kg)<input name="peso" type="number" step="0.1" inputmode="decimal"></label>
      <fieldset class="ai-sexo"><legend>Sexo</legend>
        <label class="chip-radio"><input type="radio" name="sexo" value="F" ${p?.sexo === 'F' ? 'checked' : ''}><span>Niña</span></label>
        <label class="chip-radio"><input type="radio" name="sexo" value="M" ${p?.sexo === 'M' ? 'checked' : ''}><span>Niño</span></label></fieldset>
    </form>
    <div id="secs">${SECCIONES.map((x) => `<section class="ck-grupo ai-sec ${x.siempre ? 'abierta' : ''}" data-sec="${x.id}">
      <h2 class="ck-tit">${x.siempre ? esc(x.tit) : `<button type="button" class="ai-si" data-abre="${x.id}">${esc(x.tit)}<b>No</b></button>`}</h2>
      <div class="ai-cuerpo">${x.num ? `<div class="form ai-nums">${x.num.map(num).join('')}</div>` : ''}${x.ayuda ? `<p class="muted peq">${esc(x.ayuda)}</p>` : ''}<div class="ck-items">${x.signos.map(([k, t, d]) => chip(k, t, d)).join('')}</div></div>
    </section>`).join('')}</div>
    <div id="res"></div>
    <div class="esc-barra esc-gris" id="barra"></div>
    <p class="muted peq">Apoyo a la decisión según el AIEPI clínico del MSP 2017. No reemplaza el juicio clínico; verifica dosis y presentaciones con el CNMB vigente. Menores de 2 meses: usar AIEPI neonatal.</p>`;

  const fa = root.querySelector('#fa'), secs = root.querySelector('#secs'), res = root.querySelector('#res'), barra = root.querySelector('#barra');
  const valores = () => {
    const v = {};
    root.querySelectorAll('input[type=number]').forEach((i) => { v[i.name] = n(i.value); });
    v.sexo = fa.querySelector('[name=sexo]:checked')?.value || null;
    return v;
  };
  let ultimo = [];
  function pintar() {
    const v = valores(), m = v.edad;
    secs.querySelectorAll('.ai-sig').forEach((b) => {
      const dep = b.dataset.dep, ver = !dep || s.has(dep);
      if (!ver) s.delete(b.dataset.k);
      b.hidden = !ver; b.classList.toggle('on', s.has(b.dataset.k));
    });
    secs.querySelectorAll('.ai-si').forEach((b) => { const on = s.has('_' + b.dataset.abre); b.querySelector('b').textContent = on ? 'Sí' : 'No'; b.classList.toggle('on', on); b.closest('.ai-sec').classList.toggle('abierta', on); });
    if (!(m >= 2 && m < 60)) { res.innerHTML = '<p class="card muted">Escribe la edad en meses (2 a 59) para clasificar.</p>'; barra.className = 'esc-barra esc-gris'; barra.innerHTML = '<div><span>Faltan datos</span></div>'; ultimo = []; return; }
    const z = tablas && v.peso && v.talla && v.sexo ? puntajeZ(tablas, 'wfl', v.sexo, v.talla, v.peso) : null;
    const cl = clasificarAIEPI(s, v, m, z); ultimo = cl;
    const peor = cl[0]?.c || 'verde';
    const dias = cl.map((x) => x.dias).filter(Boolean);
    const control = dias.length ? Math.min(...dias) : null;
    res.innerHTML = `${z != null ? `<p class="muted peq">Peso/talla: z ${z}</p>` : ''}
      ${cl.some((x) => x.c === 'rojo') ? '<div class="card ai-referir">🚑 <b>Referir URGENTE</b> tras dar el tratamiento previo indicado.</div>' : ''}
      ${cl.map((x) => `<div class="card ai-cl ai-${x.c}"><h3>${esc(x.t)}</h3><ul>${x.tto.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>`).join('') || '<p class="card muted">Marca los síntomas principales (Sí) y los signos encontrados.</p>'}
      ${cl.length ? `<div class="card"><h3>Regresar de inmediato si…</h3><p>${alarmas(s).map(esc).join(' · ')}</p>${control ? `<p><b>Consulta de seguimiento en ${control} día${control > 1 ? 's' : ''}.</b></p>` : ''}</div>` : ''}`;
    barra.className = 'esc-barra esc-' + (cl.length ? peor : 'gris');
    barra.innerHTML = `<div><b>${cl.length}</b><span>${cl.length ? esc(cl[0].t) : 'Sin clasificaciones'}</span></div>
      ${cl.length && p ? '<button class="btn btn-sm" id="guardar">Guardar</button>' : ''}${cl.length ? '<button class="btn btn-sm btn-borde" id="copiar">Copiar</button>' : ''}`;
    const texto = () => `AIEPI (${m} MESES${v.peso ? `, ${v.peso} KG` : ''}): ` + cl.map((x) => x.t.toUpperCase()).join('; ') + '. ' + cl.flatMap((x) => x.tto).join(' ');
    barra.querySelector('#copiar')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(texto()); } catch {} toast('Copiado'); });
    barra.querySelector('#guardar')?.addEventListener('click', async () => {
      await guardar('registros', { paciente_id: p.id, tipo: 'aiepi', fecha: hoyISO(), datos: { edad_meses: m, peso: v.peso, talla: v.talla, clasificaciones: cl.map((x) => ({ t: x.t, c: x.c })), control_dias: control, texto: texto() } });
      toast('Guardado en la ficha'); ctx.navegar('#/seguimiento?id=' + p.id);
    });
  }
  secs.addEventListener('click', (e) => {
    const a = e.target.closest('.ai-si');
    if (a) { const k = '_' + a.dataset.abre; s.has(k) ? s.delete(k) : s.add(k); pintar(); return; }
    const b = e.target.closest('.ai-sig'); if (!b) return;
    const k = b.dataset.k; s.has(k) ? s.delete(k) : s.add(k);
    // Excluyentes
    const par = { palidez_int: 'palidez_leve', palidez_leve: 'palidez_int', pliegue_muy: 'pliegue_lento', pliegue_lento: 'pliegue_muy' }[k];
    if (par && s.has(k)) s.delete(par);
    navigator.vibrate?.(8); pintar();
  });
  for (const el of [fa, secs]) { el.addEventListener('input', pintar); el.addEventListener('change', pintar); }
  pintar();
}
