// Escalas clínicas (puntaje con un toque) y calculadoras de enfermería / pediatría.
// Cada escala es solo datos: ítems con opciones y puntos, y cómo interpretar el total.
import { obtener, guardar } from './db.js';
import { registrarUso } from './sync.js';
import { esc, toast, hoyISO } from './ui.js';

const nombreP = (p) => p ? `${p.nombres || ''} ${p.apellidos || ''}`.trim() : '';
const r = (txt, c) => ({ txt, c });
const op = (t, v) => ({ t, v });

export const ESCALAS = {
  glasgow: {
    nombre: 'Glasgow (adulto)', cat: 'Urgencias', icono: '🧠',
    items: [
      { t: 'Apertura ocular', ops: [op('Espontánea', 4), op('A la orden verbal', 3), op('Al dolor', 2), op('Ninguna', 1)] },
      { t: 'Respuesta verbal', ops: [op('Orientada', 5), op('Confusa', 4), op('Palabras inapropiadas', 3), op('Sonidos incomprensibles', 2), op('Ninguna', 1)] },
      { t: 'Respuesta motora', ops: [op('Obedece órdenes', 6), op('Localiza el dolor', 5), op('Retira al dolor', 4), op('Flexión anormal (decorticación)', 3), op('Extensión (descerebración)', 2), op('Ninguna', 1)] },
    ],
    interp: (s) => s <= 8 ? r('TCE / compromiso grave (≤ 8): proteger vía aérea', 'rojo') : s <= 12 ? r('Moderado (9–12)', 'naranja') : r('Leve (13–15)', 'verde'),
  },
  glasgow_ped: {
    nombre: 'Glasgow pediátrico (< 2 años)', cat: 'Urgencias', icono: '👶',
    items: [
      { t: 'Apertura ocular', ops: [op('Espontánea', 4), op('Al hablarle', 3), op('Al dolor', 2), op('Ninguna', 1)] },
      { t: 'Respuesta verbal', ops: [op('Balbucea, sonríe, sigue objetos', 5), op('Llanto consolable / irritable', 4), op('Llanto al dolor', 3), op('Quejido al dolor', 2), op('Ninguna', 1)] },
      { t: 'Respuesta motora', ops: [op('Movimientos espontáneos', 6), op('Retira al tocarlo', 5), op('Retira al dolor', 4), op('Flexión anormal', 3), op('Extensión anormal', 2), op('Ninguna', 1)] },
    ],
    interp: (s) => s <= 8 ? r('Grave (≤ 8)', 'rojo') : s <= 12 ? r('Moderado (9–12)', 'naranja') : r('Leve (13–15)', 'verde'),
  },
  qsofa: {
    nombre: 'qSOFA', cat: 'Urgencias', icono: '🦠', tipo: 'multi',
    items: [{ t: 'Marca los que presenta', ops: [op('Frecuencia respiratoria ≥ 22 rpm', 1), op('Alteración del estado mental (Glasgow < 15)', 1), op('Presión sistólica ≤ 100 mmHg', 1)] }],
    interp: (s) => s >= 2 ? r('≥ 2: alto riesgo de mala evolución por sepsis. Evaluar falla orgánica y referir', 'rojo') : r('< 2: no descarta sepsis; reevaluar', 'verde'),
  },
  apgar: {
    nombre: 'APGAR', cat: 'Neonatal', icono: '👶',
    items: [
      { t: 'Frecuencia cardiaca', ops: [op('Ausente', 0), op('< 100 lpm', 1), op('≥ 100 lpm', 2)] },
      { t: 'Esfuerzo respiratorio', ops: [op('Ausente', 0), op('Lento, irregular', 1), op('Bueno, llanto', 2)] },
      { t: 'Tono muscular', ops: [op('Flácido', 0), op('Alguna flexión', 1), op('Movimiento activo', 2)] },
      { t: 'Irritabilidad refleja', ops: [op('Sin respuesta', 0), op('Mueca', 1), op('Llanto vigoroso, tos, estornudo', 2)] },
      { t: 'Color', ops: [op('Azul o pálido', 0), op('Cuerpo rosado, extremidades azules', 1), op('Completamente rosado', 2)] },
    ],
    interp: (s) => s <= 3 ? r('0–3: depresión severa', 'rojo') : s <= 6 ? r('4–6: depresión moderada', 'naranja') : r('7–10: normal', 'verde'),
  },
  silverman: {
    nombre: 'Silverman-Andersen', cat: 'Neonatal', icono: '🫁',
    items: [
      { t: 'Movimientos toracoabdominales', ops: [op('Rítmicos y regulares', 0), op('Tórax inmóvil, abdomen en movimiento', 1), op('Disociación toracoabdominal', 2)] },
      { t: 'Tiraje intercostal', ops: [op('No', 0), op('Leve', 1), op('Intenso', 2)] },
      { t: 'Retracción xifoidea', ops: [op('No', 0), op('Apenas visible', 1), op('Marcada', 2)] },
      { t: 'Aleteo nasal', ops: [op('No', 0), op('Leve', 1), op('Marcado', 2)] },
      { t: 'Quejido espiratorio', ops: [op('No', 0), op('Audible con estetoscopio', 1), op('Audible sin estetoscopio', 2)] },
    ],
    interp: (s) => s === 0 ? r('0: sin dificultad respiratoria', 'verde') : s <= 3 ? r('1–3: dificultad leve', 'amarillo') : s <= 6 ? r('4–6: dificultad moderada', 'naranja') : r('7–10: dificultad severa', 'rojo'),
  },
  barthel: {
    nombre: 'Barthel (actividades básicas)', cat: 'Adulto mayor', icono: '🧓',
    items: [
      { t: 'Comer', ops: [op('Independiente', 10), op('Necesita ayuda (cortar, untar)', 5), op('Dependiente', 0)] },
      { t: 'Lavarse (bañarse)', ops: [op('Independiente', 5), op('Dependiente', 0)] },
      { t: 'Vestirse', ops: [op('Independiente', 10), op('Necesita ayuda', 5), op('Dependiente', 0)] },
      { t: 'Arreglarse', ops: [op('Independiente', 5), op('Dependiente', 0)] },
      { t: 'Deposiciones', ops: [op('Continente', 10), op('Incontinencia ocasional', 5), op('Incontinente', 0)] },
      { t: 'Micción', ops: [op('Continente', 10), op('Incontinencia ocasional', 5), op('Incontinente o sondado', 0)] },
      { t: 'Uso del retrete', ops: [op('Independiente', 10), op('Necesita ayuda', 5), op('Dependiente', 0)] },
      { t: 'Trasladarse (sillón–cama)', ops: [op('Independiente', 15), op('Mínima ayuda', 10), op('Gran ayuda', 5), op('Dependiente', 0)] },
      { t: 'Deambular', ops: [op('Independiente 50 m', 15), op('Necesita ayuda', 10), op('Independiente en silla de ruedas', 5), op('Dependiente', 0)] },
      { t: 'Subir y bajar escaleras', ops: [op('Independiente', 10), op('Necesita ayuda', 5), op('Dependiente', 0)] },
    ],
    max: 100,
    interp: (s) => s === 100 ? r('100: independiente', 'verde') : s >= 91 ? r('91–99: dependencia escasa', 'verde') : s >= 61 ? r('61–90: dependencia moderada', 'amarillo') : s >= 21 ? r('21–60: dependencia severa', 'naranja') : r('0–20: dependencia total', 'rojo'),
  },
  lawton: {
    nombre: 'Lawton y Brody (actividades instrumentales)', cat: 'Adulto mayor', icono: '🛒',
    items: [
      { t: 'Uso del teléfono', ops: [op('Lo usa por iniciativa propia', 1), op('Marca unos cuantos números conocidos', 1), op('Contesta pero no marca', 1), op('No lo usa', 0)] },
      { t: 'Compras', ops: [op('Realiza todas las compras', 1), op('Solo pequeñas compras', 0), op('Necesita compañía', 0), op('Incapaz', 0)] },
      { t: 'Preparación de la comida', ops: [op('Organiza, prepara y sirve solo/a', 1), op('Prepara si le dan los ingredientes', 0), op('Calienta y sirve, sin dieta adecuada', 0), op('Necesita que se la preparen', 0)] },
      { t: 'Cuidado de la casa', ops: [op('Solo/a o con ayuda ocasional', 1), op('Tareas ligeras', 1), op('Tareas ligeras sin buena limpieza', 1), op('Necesita ayuda en todas', 1), op('No participa', 0)] },
      { t: 'Lavado de la ropa', ops: [op('Lava toda su ropa', 1), op('Solo prendas pequeñas', 1), op('Otros lo hacen', 0)] },
      { t: 'Uso de transporte', ops: [op('Viaja solo/a', 1), op('Solo en taxi', 1), op('Transporte público acompañado', 1), op('Taxi o auto con ayuda', 0), op('No viaja', 0)] },
      { t: 'Responsabilidad con su medicación', ops: [op('Toma su medicación sola/o', 1), op('Si se la preparan', 0), op('No es capaz', 0)] },
      { t: 'Manejo del dinero', ops: [op('Se encarga solo/a', 1), op('Compras diarias, ayuda con las grandes', 1), op('Incapaz', 0)] },
    ],
    max: 8,
    interp: (s) => s === 8 ? r('8: independiente', 'verde') : s >= 6 ? r('6–7: dependencia leve', 'amarillo') : s >= 4 ? r('4–5: dependencia moderada', 'naranja') : s >= 2 ? r('2–3: dependencia severa', 'rojo') : r('0–1: dependencia total', 'rojo'),
    nota: 'En varones algunos autores excluyen comida, casa y ropa (máximo 5).',
  },
  downton: {
    nombre: 'Downton (riesgo de caídas)', cat: 'Adulto mayor', icono: '⚠️', tipo: 'multi',
    items: [
      { t: 'Caídas previas', ops: [op('Sí ha tenido caídas', 1)] },
      { t: 'Medicamentos', ops: [op('Tranquilizantes / sedantes', 1), op('Diuréticos', 1), op('Hipotensores (no diuréticos)', 1), op('Antiparkinsonianos', 1), op('Antidepresivos', 1), op('Otros medicamentos', 1)] },
      { t: 'Déficits sensitivo-motores', ops: [op('Alteraciones visuales', 1), op('Alteraciones auditivas', 1), op('Extremidades (ictus, neuropatía…)', 1)] },
      { t: 'Estado mental', ops: [op('Confuso', 1)] },
      { t: 'Deambulación', ops: [op('Segura con ayuda', 1), op('Insegura con o sin ayuda', 1), op('Imposible', 1)] },
    ],
    interp: (s) => s >= 3 ? r('≥ 3: alto riesgo de caídas', 'rojo') : r('0–2: riesgo bajo', 'verde'),
  },
  braden: {
    nombre: 'Braden (úlceras por presión)', cat: 'Enfermería', icono: '🛏️',
    items: [
      { t: 'Percepción sensorial', ops: [op('Completamente limitada', 1), op('Muy limitada', 2), op('Ligeramente limitada', 3), op('Sin limitaciones', 4)] },
      { t: 'Exposición a la humedad', ops: [op('Constantemente húmeda', 1), op('A menudo húmeda', 2), op('Ocasionalmente húmeda', 3), op('Raramente húmeda', 4)] },
      { t: 'Actividad', ops: [op('Encamado/a', 1), op('En silla', 2), op('Deambula ocasionalmente', 3), op('Deambula frecuentemente', 4)] },
      { t: 'Movilidad', ops: [op('Completamente inmóvil', 1), op('Muy limitada', 2), op('Ligeramente limitada', 3), op('Sin limitaciones', 4)] },
      { t: 'Nutrición', ops: [op('Muy pobre', 1), op('Probablemente inadecuada', 2), op('Adecuada', 3), op('Excelente', 4)] },
      { t: 'Roce y peligro de lesiones', ops: [op('Es un problema', 1), op('Problema potencial', 2), op('No existe problema aparente', 3)] },
    ],
    interp: (s) => s <= 12 ? r('≤ 12: riesgo alto', 'rojo') : s <= 14 ? r('13–14: riesgo moderado', 'naranja') : s <= 18 ? r('15–18: riesgo bajo', 'amarillo') : r('≥ 19: sin riesgo', 'verde'),
  },
  norton: {
    nombre: 'Norton (úlceras por presión)', cat: 'Enfermería', icono: '🛏️',
    items: [
      { t: 'Estado físico general', ops: [op('Bueno', 4), op('Mediano', 3), op('Regular', 2), op('Muy malo', 1)] },
      { t: 'Estado mental', ops: [op('Alerta', 4), op('Apático', 3), op('Confuso', 2), op('Estuporoso / comatoso', 1)] },
      { t: 'Actividad', ops: [op('Ambulante', 4), op('Camina con ayuda', 3), op('Sentado', 2), op('Encamado', 1)] },
      { t: 'Movilidad', ops: [op('Total', 4), op('Disminuida', 3), op('Muy limitada', 2), op('Inmóvil', 1)] },
      { t: 'Incontinencia', ops: [op('Ninguna', 4), op('Ocasional', 3), op('Urinaria o fecal', 2), op('Urinaria y fecal', 1)] },
    ],
    interp: (s) => s <= 9 ? r('5–9: riesgo muy alto', 'rojo') : s <= 12 ? r('10–12: riesgo alto', 'naranja') : s <= 14 ? r('13–14: riesgo medio', 'amarillo') : r('> 14: riesgo mínimo', 'verde'),
  },
  phq9: {
    nombre: 'PHQ-9 (depresión)', cat: 'Salud mental', icono: '💭',
    intro: 'Durante las últimas 2 semanas, ¿con qué frecuencia le han molestado los siguientes problemas?',
    items: ['Poco interés o placer en hacer cosas', 'Se ha sentido decaído/a, deprimido/a o sin esperanzas', 'Dificultad para dormir o permanecer dormido/a, o ha dormido demasiado',
      'Se ha sentido cansado/a o con poca energía', 'Sin apetito o ha comido en exceso', 'Se ha sentido mal consigo mismo/a, o que es un fracaso',
      'Dificultad para concentrarse en cosas como leer o ver televisión', 'Se mueve o habla tan lento que otros lo notan, o lo contrario: muy inquieto/a',
      'Pensamientos de que estaría mejor muerto/a o de hacerse daño'].map((t) => ({ t, ops: [op('Nunca', 0), op('Varios días', 1), op('Más de la mitad de los días', 2), op('Casi todos los días', 3)] })),
    interp: (s) => s >= 20 ? r('20–27: depresión severa', 'rojo') : s >= 15 ? r('15–19: moderadamente severa', 'naranja') : s >= 10 ? r('10–14: moderada', 'amarillo') : s >= 5 ? r('5–9: leve', 'amarillo') : r('0–4: mínima', 'verde'),
    alerta: (sel) => sel[8] > 0 ? '⚠️ Respondió positivo a la pregunta 9 (ideación de muerte o autolesión): evaluar riesgo suicida hoy y activar la ruta de salud mental.' : '',
  },
  gad7: {
    nombre: 'GAD-7 (ansiedad)', cat: 'Salud mental', icono: '😰',
    intro: 'Durante las últimas 2 semanas, ¿con qué frecuencia le han molestado los siguientes problemas?',
    items: ['Sentirse nervioso/a, ansioso/a o con los nervios de punta', 'No poder dejar de preocuparse o controlar la preocupación', 'Preocuparse demasiado por diferentes cosas',
      'Dificultad para relajarse', 'Estar tan inquieto/a que es difícil quedarse quieto/a', 'Molestarse o irritarse fácilmente', 'Sentir miedo, como si algo terrible fuera a pasar']
      .map((t) => ({ t, ops: [op('Nunca', 0), op('Varios días', 1), op('Más de la mitad de los días', 2), op('Casi todos los días', 3)] })),
    interp: (s) => s >= 15 ? r('15–21: ansiedad severa', 'rojo') : s >= 10 ? r('10–14: moderada', 'naranja') : s >= 5 ? r('5–9: leve', 'amarillo') : r('0–4: mínima', 'verde'),
  },
  edimburgo: {
    nombre: 'Edimburgo (depresión posparto)', cat: 'Salud mental', icono: '🤱',
    intro: 'En los últimos 7 días…',
    items: [
      { t: 'He sido capaz de reír y ver el lado bueno de las cosas', ops: [op('Tanto como siempre', 0), op('No tanto ahora', 1), op('Mucho menos ahora', 2), op('No, nada', 3)] },
      { t: 'He mirado el futuro con placer', ops: [op('Tanto como siempre', 0), op('Algo menos de lo que solía hacer', 1), op('Definitivamente menos', 2), op('No, nada', 3)] },
      { t: 'Me he culpado sin necesidad cuando las cosas no salían bien', ops: [op('Sí, la mayoría de las veces', 3), op('Sí, algunas veces', 2), op('No muy a menudo', 1), op('No, nunca', 0)] },
      { t: 'He estado ansiosa y preocupada sin motivo', ops: [op('No, para nada', 0), op('Casi nada', 1), op('Sí, a veces', 2), op('Sí, a menudo', 3)] },
      { t: 'He sentido miedo y pánico sin motivo alguno', ops: [op('Sí, bastante', 3), op('Sí, a veces', 2), op('No, no mucho', 1), op('No, nada', 0)] },
      { t: 'Las cosas me oprimen o agobian', ops: [op('Sí, la mayor parte de las veces no he podido hacer las cosas', 3), op('Sí, a veces no he podido hacer las cosas tan bien como siempre', 2), op('No, la mayor parte de las veces las he hecho bastante bien', 1), op('No, he estado haciendo las cosas tan bien como siempre', 0)] },
      { t: 'Me he sentido tan infeliz que he tenido dificultad para dormir', ops: [op('Sí, la mayoría de las veces', 3), op('Sí, a veces', 2), op('No muy a menudo', 1), op('No, nada', 0)] },
      { t: 'Me he sentido triste y desgraciada', ops: [op('Sí, casi siempre', 3), op('Sí, bastante a menudo', 2), op('No muy a menudo', 1), op('No, nada', 0)] },
      { t: 'He sido tan infeliz que he estado llorando', ops: [op('Sí, casi siempre', 3), op('Sí, bastante a menudo', 2), op('Solo en ocasiones', 1), op('No, nunca', 0)] },
      { t: 'He pensado en hacerme daño a mí misma', ops: [op('Sí, bastante a menudo', 3), op('A veces', 2), op('Casi nunca', 1), op('No, nunca', 0)] },
    ],
    interp: (s) => s >= 13 ? r('≥ 13: probable depresión posparto, referir a salud mental', 'rojo') : s >= 10 ? r('10–12: posible depresión, repetir en 2–4 semanas', 'naranja') : r('< 10: sin indicios de depresión', 'verde'),
    alerta: (sel) => sel[9] > 0 ? '⚠️ Pregunta 10 positiva (ideas de hacerse daño): evaluar riesgo hoy y activar la ruta de salud mental.' : '',
  },
  // ───── Medicina (solo se listan para la carrera de Medicina) ─────
  curb65: {
    nombre: 'CURB-65 (neumonía adquirida en la comunidad)', cat: 'Respiratorio e infecciones', icono: '🫁', tipo: 'multi', med: true,
    items: [{ t: 'Marca los que presenta', ops: [op('Confusión nueva', 1), op('Urea > 42 mg/dL (BUN > 19 mg/dL)', 1), op('Frecuencia respiratoria ≥ 30 rpm', 1), op('PA sistólica < 90 o diastólica ≤ 60 mmHg', 1), op('Edad ≥ 65 años', 1)] }],
    interp: (s) => s >= 3 ? r('3–5: neumonía grave — hospitalizar; con 4–5 valorar UCI. Referir', 'rojo') : s === 2 ? r('2: riesgo intermedio — considerar hospitalización o control estrecho', 'naranja') : r('0–1: riesgo bajo — tratamiento ambulatorio', 'verde'),
    nota: 'Lim WS et al., Thorax 2003 (BTS). Sin laboratorio usa CRB-65 (sin la urea): 0 ambulatorio; 1–2 valorar referencia; 3–4 referir urgente.',
  },
  centor: {
    nombre: 'Centor / McIsaac (faringoamigdalitis)', cat: 'Respiratorio e infecciones', icono: '🗣️', med: true,
    items: [
      { t: 'Fiebre > 38 °C', ops: [op('Sí', 1), op('No', 0)] },
      { t: 'Ausencia de tos', ops: [op('Sí (no tiene tos)', 1), op('No (tiene tos)', 0)] },
      { t: 'Adenopatías cervicales anteriores dolorosas', ops: [op('Sí', 1), op('No', 0)] },
      { t: 'Amígdalas inflamadas o con exudado', ops: [op('Sí', 1), op('No', 0)] },
      { t: 'Edad', ops: [op('3 a 14 años', 1), op('15 a 44 años', 0), op('45 años o más', -1)] },
    ],
    interp: (s) => s >= 4 ? r('≥ 4: alta probabilidad de estreptococo — prueba rápida/cultivo o antibiótico empírico', 'naranja') : s >= 2 ? r('2–3: hacer prueba rápida o cultivo; antibiótico solo si es positiva', 'amarillo') : r('≤ 1: no prueba ni antibiótico (probable viral)', 'verde'),
    nota: 'McIsaac WJ et al., CMAJ 1998.',
  },
  wells_tvp: {
    nombre: 'Wells para trombosis venosa profunda', cat: 'Trombosis', icono: '🦵', tipo: 'multi', med: true,
    items: [{ t: 'Marca los que presenta', ops: [op('Cáncer activo (tratamiento en los últimos 6 meses o paliativo)', 1), op('Parálisis, paresia o inmovilización con yeso de la pierna', 1), op('Encamado > 3 días o cirugía mayor en las últimas 12 semanas', 1), op('Dolor localizado en el trayecto venoso profundo', 1), op('Toda la pierna hinchada', 1), op('Pantorrilla > 3 cm más gruesa que la otra', 1), op('Edema con fóvea solo en la pierna afectada', 1), op('Venas superficiales colaterales (no varicosas)', 1), op('TVP previa documentada', 1), op('Otro diagnóstico es igual o más probable que TVP', -2)] }],
    interp: (s) => s >= 2 ? r('≥ 2: TVP probable — ecografía Doppler; referir', 'rojo') : r('< 2: TVP improbable — dímero D; si es negativo se descarta', 'verde'),
    nota: 'Wells PS et al., N Engl J Med 2003.',
  },
  wells_tep: {
    nombre: 'Wells para tromboembolia pulmonar', cat: 'Trombosis', icono: '🫀', tipo: 'multi', med: true,
    items: [{ t: 'Marca los que presenta', ops: [op('Signos clínicos de TVP', 3), op('TEP es el diagnóstico más probable', 3), op('Frecuencia cardiaca > 100 lpm', 1.5), op('Inmovilización ≥ 3 días o cirugía en las últimas 4 semanas', 1.5), op('TVP o TEP previos', 1.5), op('Hemoptisis', 1), op('Cáncer activo', 1)] }],
    interp: (s) => s > 4 ? r('> 4: TEP probable — referir para angiotomografía; anticoagular si no hay contraindicación', 'rojo') : r('≤ 4: TEP improbable — dímero D (o criterios PERC)', 'verde'),
    nota: 'Wells PS et al., Thromb Haemost 2000 (modelo de dos niveles).',
  },
  perc: {
    nombre: 'PERC (descartar TEP)', cat: 'Trombosis', icono: '✅', tipo: 'multi', med: true,
    intro: 'Úsalo solo si tu sospecha clínica de TEP es baja.',
    items: [{ t: 'Marca los que presenta', ops: [op('Edad ≥ 50 años', 1), op('Frecuencia cardiaca ≥ 100 lpm', 1), op('SatO₂ < 95 % al aire ambiente', 1), op('Hemoptisis', 1), op('Uso de estrógenos', 1), op('TVP o TEP previos', 1), op('Edema unilateral de pierna', 1), op('Cirugía o trauma con hospitalización en las últimas 4 semanas', 1)] }],
    interp: (s) => s === 0 ? r('0 criterios: PERC negativo — con sospecha baja se descarta TEP sin más pruebas', 'verde') : r('≥ 1 criterio: no se puede descartar — usar Wells y dímero D', 'naranja'),
    nota: 'Kline JA et al., J Thromb Haemost 2004.',
  },
  alvarado: {
    nombre: 'Alvarado (apendicitis)', cat: 'Cirugía', icono: '🩻', tipo: 'multi', med: true,
    items: [{ t: 'Marca los que presenta', ops: [op('Dolor que migra a la fosa ilíaca derecha', 1), op('Anorexia', 1), op('Náuseas o vómitos', 1), op('Dolor a la palpación en fosa ilíaca derecha', 2), op('Rebote (Blumberg)', 1), op('Temperatura ≥ 37,3 °C', 1), op('Leucocitos > 10 000/mm³', 2), op('Neutrófilos > 75 %', 1)] }],
    max: 10,
    interp: (s) => s >= 7 ? r('7–10: apendicitis probable — referir a cirugía', 'rojo') : s >= 5 ? r('5–6: posible — observación, reevaluar y ecografía; referir si no mejora', 'naranja') : r('1–4: poco probable — buscar otra causa y dar signos de alarma', 'verde'),
    nota: 'Alvarado A, Ann Emerg Med 1986. Sin laboratorio el máximo es 7 (Alvarado modificado clínico).',
  },
  findrisc: {
    nombre: 'FINDRISC (riesgo de diabetes a 10 años)', cat: 'Diabetes y metabolismo', icono: '🩸', med: true,
    items: [
      { t: 'Edad', ops: [op('Menos de 45 años', 0), op('45 a 54 años', 2), op('55 a 64 años', 3), op('Más de 64 años', 4)] },
      { t: 'IMC (kg/m²)', ops: [op('Menos de 25', 0), op('25 a 30', 1), op('Más de 30', 3)] },
      { t: 'Perímetro de cintura', ops: [op('Hombre < 94 cm · Mujer < 80 cm', 0), op('Hombre 94–102 cm · Mujer 80–88 cm', 3), op('Hombre > 102 cm · Mujer > 88 cm', 4)] },
      { t: '¿Hace al menos 30 minutos de actividad física al día?', ops: [op('Sí', 0), op('No', 2)] },
      { t: '¿Come verduras o frutas todos los días?', ops: [op('Sí', 0), op('No', 1)] },
      { t: '¿Toma medicación para la presión alta?', ops: [op('No', 0), op('Sí', 2)] },
      { t: '¿Le han encontrado alguna vez la glucosa alta?', ops: [op('No', 0), op('Sí', 5)] },
      { t: '¿Familiares con diabetes?', ops: [op('No', 0), op('Abuelos, tíos o primos', 3), op('Padres, hermanos o hijos', 5)] },
    ],
    max: 26,
    interp: (s) => s > 20 ? r('> 20: riesgo muy alto (≈ 50 %) — glucosa en ayunas o HbA1c', 'rojo') : s >= 15 ? r('15–20: riesgo alto (≈ 33 %) — glucosa en ayunas o HbA1c', 'naranja') : s >= 12 ? r('12–14: riesgo moderado (≈ 17 %) — cambios de estilo de vida; considerar glucosa', 'amarillo') : s >= 7 ? r('7–11: riesgo ligeramente elevado (≈ 4 %)', 'amarillo') : r('< 7: riesgo bajo (≈ 1 %)', 'verde'),
    nota: 'Lindström J, Tuomilehto J, Diabetes Care 2003. Recomendado para tamizaje en la GPC Diabetes mellitus tipo 2, MSP 2017.',
  },
  bishop: {
    nombre: 'Bishop (maduración cervical)', cat: 'Obstetricia', icono: '🤰', med: true,
    items: [
      { t: 'Dilatación', ops: [op('0 cm', 0), op('1–2 cm', 1), op('3–4 cm', 2), op('≥ 5 cm', 3)] },
      { t: 'Borramiento', ops: [op('0–30 %', 0), op('40–50 %', 1), op('60–70 %', 2), op('≥ 80 %', 3)] },
      { t: 'Altura de la presentación', ops: [op('−3', 0), op('−2', 1), op('−1 / 0', 2), op('+1 / +2', 3)] },
      { t: 'Consistencia del cuello', ops: [op('Firme', 0), op('Media', 1), op('Blanda', 2)] },
      { t: 'Posición del cuello', ops: [op('Posterior', 0), op('Media', 1), op('Anterior', 2)] },
    ],
    max: 13,
    interp: (s) => s >= 8 ? r('≥ 8: cuello favorable — buena probabilidad de parto vaginal con inducción', 'verde') : s >= 7 ? r('7: intermedio', 'amarillo') : r('≤ 6: cuello desfavorable — requiere maduración cervical', 'naranja'),
    nota: 'Bishop EH, Obstet Gynecol 1964. La inducción se hace solo en un establecimiento con capacidad resolutiva: en primer nivel, referir.',
  },
  cha2ds2va: {
    nombre: 'CHA₂DS₂-VA (fibrilación auricular)', cat: 'Cardiovascular', icono: '💓', tipo: 'multi', med: true,
    items: [{ t: 'Marca los que presenta', ops: [op('Insuficiencia cardiaca', 1), op('Hipertensión arterial', 1), op('Edad ≥ 75 años', 2), op('Diabetes mellitus', 1), op('ACV, AIT o tromboembolia previa', 2), op('Enfermedad vascular (infarto, arteriopatía periférica, placa aórtica)', 1), op('Edad 65–74 años', 1)] }],
    interp: (s) => s >= 2 ? r('≥ 2: anticoagulación oral recomendada', 'rojo') : s === 1 ? r('1: considerar anticoagulación oral', 'naranja') : r('0: anticoagulación no indicada', 'verde'),
    nota: 'Guía ESC 2024 de fibrilación auricular (ya no suma el sexo femenino). Valorar también el riesgo de sangrado (HAS-BLED).',
  },
  hasbled: {
    nombre: 'HAS-BLED (riesgo de sangrado)', cat: 'Cardiovascular', icono: '🩸', tipo: 'multi', med: true,
    items: [{ t: 'Marca los que presenta', ops: [op('Hipertensión no controlada (sistólica > 160 mmHg)', 1), op('Función renal alterada (diálisis, trasplante, creatinina > 2,26 mg/dL)', 1), op('Función hepática alterada (cirrosis o bilirrubina > 2× / transaminasas > 3×)', 1), op('ACV previo', 1), op('Sangrado previo o predisposición', 1), op('INR lábil', 1), op('Edad > 65 años', 1), op('Fármacos que aumentan el sangrado (antiagregantes, AINE)', 1), op('Alcohol ≥ 8 bebidas por semana', 1)] }],
    interp: (s) => s >= 3 ? r('≥ 3: riesgo alto de sangrado — corregir factores modificables y controlar de cerca (no es motivo para no anticoagular)', 'naranja') : r('0–2: riesgo bajo a moderado', 'verde'),
    nota: 'Pisters R et al., Chest 2010.',
  },
  childpugh: {
    nombre: 'Child-Pugh (cirrosis)', cat: 'Hígado', icono: '🫃', med: true,
    items: [
      { t: 'Bilirrubina total', ops: [op('< 2 mg/dL', 1), op('2–3 mg/dL', 2), op('> 3 mg/dL', 3)] },
      { t: 'Albúmina', ops: [op('> 3,5 g/dL', 1), op('2,8–3,5 g/dL', 2), op('< 2,8 g/dL', 3)] },
      { t: 'INR', ops: [op('< 1,7', 1), op('1,7–2,3', 2), op('> 2,3', 3)] },
      { t: 'Ascitis', ops: [op('Ausente', 1), op('Leve', 2), op('Moderada a severa', 3)] },
      { t: 'Encefalopatía hepática', ops: [op('Ausente', 1), op('Grado 1–2', 2), op('Grado 3–4', 3)] },
    ],
    max: 15,
    interp: (s) => s >= 10 ? r('Clase C (10–15): enfermedad descompensada — sobrevida a 1 año ≈ 45 %', 'rojo') : s >= 7 ? r('Clase B (7–9): compromiso funcional significativo — sobrevida a 1 año ≈ 80 %', 'naranja') : r('Clase A (5–6): enfermedad compensada — sobrevida a 1 año ≈ 100 %', 'verde'),
    nota: 'Pugh RN et al., Br J Surg 1973.',
  },
  westley: {
    nombre: 'Westley (crup / laringotraqueítis)', cat: 'Pediatría', icono: '🐶', med: true,
    items: [
      { t: 'Estridor', ops: [op('Ninguno', 0), op('Con agitación', 1), op('En reposo', 2)] },
      { t: 'Tiraje', ops: [op('Ninguno', 0), op('Leve', 1), op('Moderado', 2), op('Severo', 3)] },
      { t: 'Entrada de aire', ops: [op('Normal', 0), op('Disminuida', 1), op('Muy disminuida', 2)] },
      { t: 'Cianosis', ops: [op('Ninguna', 0), op('Con agitación', 4), op('En reposo', 5)] },
      { t: 'Nivel de conciencia', ops: [op('Normal', 0), op('Desorientado', 5)] },
    ],
    max: 17,
    interp: (s) => s >= 12 ? r('≥ 12: insuficiencia respiratoria inminente — adrenalina nebulizada, dexametasona, oxígeno y referir urgente', 'rojo') : s >= 8 ? r('8–11: crup grave — adrenalina nebulizada + dexametasona y referir', 'rojo') : s >= 3 ? r('3–7: crup moderado — dexametasona 0,15–0,6 mg/kg y observar', 'naranja') : r('≤ 2: crup leve — dexametasona 0,15 mg/kg dosis única, manejo en casa con signos de alarma', 'verde'),
    nota: 'Westley CR et al., Am J Dis Child 1978. Dosis según Canadian Paediatric Society.',
  },
  // ───── Enfermería ─────
  flacc: {
    nombre: 'FLACC (dolor en niños o pacientes que no hablan)', cat: 'Dolor y sedación', icono: '😣', carr: 'enfermeria',
    items: [
      { t: 'Cara', ops: [op('Sin expresión particular o sonrisa', 0), op('Mueca o ceño fruncido ocasional, retraído', 1), op('Ceño fruncido frecuente o constante, mandíbula apretada, temblor del mentón', 2)] },
      { t: 'Piernas', ops: [op('Posición normal o relajadas', 0), op('Inquietas, tensas', 1), op('Patea o piernas encogidas', 2)] },
      { t: 'Actividad', ops: [op('Tranquilo, posición normal, se mueve con facilidad', 0), op('Se retuerce, se balancea, tenso', 1), op('Arqueado, rígido o con sacudidas', 2)] },
      { t: 'Llanto', ops: [op('No llora', 0), op('Gime o lloriquea, queja ocasional', 1), op('Llanto constante, gritos o sollozos, quejas frecuentes', 2)] },
      { t: 'Consuelo', ops: [op('Contento, relajado', 0), op('Se calma al tocarlo, abrazarlo o hablarle', 1), op('Difícil de consolar', 2)] },
    ],
    max: 10,
    interp: (s) => s >= 7 ? r('7–10: dolor intenso — avisar al médico, analgesia y reevaluar en 30 minutos', 'rojo') : s >= 4 ? r('4–6: dolor moderado — analgesia según indicación y reevaluar', 'naranja') : s >= 1 ? r('1–3: dolor leve — medidas de confort', 'amarillo') : r('0: relajado y cómodo', 'verde'),
    nota: 'Merkel SI et al., Pediatr Nurs 1997. Para niños de 2 meses a 7 años o pacientes que no pueden comunicarse.',
  },
  rass: {
    nombre: 'RASS (agitación y sedación)', cat: 'Dolor y sedación', icono: '😴', carr: 'enfermeria',
    items: [{ t: 'Observa al paciente 30 segundos; si no está alerta, llámalo por su nombre', ops: [op('+4 Combativo: violento, peligro para el personal', 4), op('+3 Muy agitado: se quita sondas o catéteres', 3), op('+2 Agitado: movimientos sin propósito, lucha con el ventilador', 2), op('+1 Inquieto: ansioso, sin movimientos agresivos', 1), op('0 Alerta y tranquilo', 0), op('−1 Somnoliento: se mantiene despierto > 10 s al llamarlo', -1), op('−2 Sedación leve: despierta < 10 s al llamarlo', -2), op('−3 Sedación moderada: se mueve al llamarlo pero sin contacto visual', -3), op('−4 Sedación profunda: no responde a la voz, se mueve al estímulo físico', -4), op('−5 No despierta: sin respuesta a la voz ni al estímulo físico', -5)] }],
    interp: (s) => s >= 2 ? r('Agitación: proteger al paciente, buscar causa (dolor, hipoxia, delirio) y avisar al médico', 'rojo') : s === 1 ? r('Inquieto: buscar causa y reorientar', 'amarillo') : s === 0 ? r('Alerta y tranquilo', 'verde') : s >= -2 ? r('Sedación leve: vigilar', 'amarillo') : s === -3 ? r('Sedación moderada: vigilar vía aérea y signos vitales', 'naranja') : r('Sedación profunda o coma: vigilar vía aérea, avisar al médico', 'rojo'),
    nota: 'Sessler CN et al., Am J Respir Crit Care Med 2002.',
  },
  morse: {
    nombre: 'Morse (riesgo de caídas)', cat: 'Seguridad del paciente', icono: '⚠️', carr: 'enfermeria',
    items: [
      { t: 'Antecedente de caídas (últimos 3 meses o en esta hospitalización)', ops: [op('No', 0), op('Sí', 25)] },
      { t: 'Diagnóstico secundario (más de un diagnóstico)', ops: [op('No', 0), op('Sí', 15)] },
      { t: 'Ayuda para deambular', ops: [op('Ninguna, reposo en cama o ayuda de enfermería', 0), op('Bastón, muletas o andador', 15), op('Se apoya en los muebles', 30)] },
      { t: 'Vía intravenosa o catéter heparinizado', ops: [op('No', 0), op('Sí', 20)] },
      { t: 'Marcha', ops: [op('Normal, reposo en cama o silla de ruedas', 0), op('Débil', 10), op('Alterada', 20)] },
      { t: 'Estado mental', ops: [op('Consciente de sus capacidades', 0), op('Olvida sus limitaciones', 15)] },
    ],
    max: 125,
    interp: (s) => s >= 45 ? r('≥ 45: riesgo alto — medidas de prevención de caídas de alto riesgo', 'rojo') : s >= 25 ? r('25–44: riesgo medio — medidas estándar de prevención', 'naranja') : r('0–24: riesgo bajo — cuidados básicos', 'verde'),
    nota: 'Morse JM et al., Can J Aging 1989.',
  },
  aldrete: {
    nombre: 'Aldrete modificado (recuperación postanestésica)', cat: 'Dolor y sedación', icono: '🛌', carr: 'enfermeria',
    items: [
      { t: 'Actividad', ops: [op('Mueve las 4 extremidades', 2), op('Mueve 2 extremidades', 1), op('No mueve ninguna', 0)] },
      { t: 'Respiración', ops: [op('Respira profundo y tose', 2), op('Disnea o respiración limitada', 1), op('Apnea', 0)] },
      { t: 'Circulación (PA respecto a la previa)', ops: [op('± 20 % de la basal', 2), op('± 20–49 %', 1), op('± 50 % o más', 0)] },
      { t: 'Conciencia', ops: [op('Despierto', 2), op('Despierta al llamarlo', 1), op('No responde', 0)] },
      { t: 'Saturación de oxígeno', ops: [op('> 92 % al aire ambiente', 2), op('Necesita O₂ para mantener > 90 %', 1), op('< 90 % aun con O₂', 0)] },
    ],
    max: 10,
    interp: (s) => s >= 9 ? r('≥ 9: criterio de alta de la sala de recuperación', 'verde') : s >= 7 ? r('7–8: continuar en recuperación y reevaluar', 'amarillo') : r('≤ 6: vigilancia estrecha, avisar al anestesiólogo', 'rojo'),
    nota: 'Aldrete JA, J Clin Anesth 1995. Se registra en el formulario 019.',
  },
  vip: {
    nombre: 'Flebitis (escala VIP)', cat: 'Seguridad del paciente', icono: '💉', carr: 'enfermeria',
    items: [{ t: '¿Cómo está el sitio del catéter?', ops: [op('Sano', 0), op('Uno de estos: dolor leve o enrojecimiento leve', 1), op('Dos de estos: dolor, eritema, hinchazón', 2), op('Todos: dolor en el trayecto, eritema, induración', 3), op('Todos y cordón venoso palpable', 4), op('Todos, cordón venoso y fiebre', 5)] }],
    interp: (s) => s === 0 ? r('0: sin signos — observar el sitio', 'verde') : s === 1 ? r('1: posible flebitis — observar de cerca', 'amarillo') : s === 2 ? r('2: flebitis temprana — retirar el catéter y canalizar en otro sitio', 'naranja') : s === 3 ? r('3: flebitis moderada — retirar, canalizar en otro sitio y considerar tratamiento', 'naranja') : r(`${s}: tromboflebitis — retirar, iniciar tratamiento y avisar al médico`, 'rojo'),
    nota: 'Jackson A, Nurs Times 1998 (Visual Infusion Phlebitis score). Registrar en la nota de enfermería.',
  },
  // ───── Odontología ─────
  asa: {
    nombre: 'Clasificación ASA (estado físico)', cat: 'Riesgo antes de atender', icono: '🩺', carr: 'odontologia',
    items: [{ t: '¿Cómo está el paciente?', ops: [op('ASA I · sano', 1), op('ASA II · enfermedad sistémica leve y controlada (HTA o diabetes controlada, fumador, embarazo, obesidad IMC 30–40)', 2), op('ASA III · enfermedad sistémica grave que limita (diabetes o HTA mal controladas, EPOC, IMC ≥ 40, infarto o ACV hace > 3 meses)', 3), op('ASA IV · enfermedad grave que amenaza la vida (infarto o ACV < 3 meses, angina inestable, insuficiencia cardiaca descompensada)', 4), op('ASA V · moribundo', 5)] }],
    interp: (s) => s <= 2 ? r('Atención odontológica habitual en el consultorio', 'verde') : s === 3 ? r('Atender con precauciones: sesiones cortas, control de signos vitales y anestesia con poco vasoconstrictor; interconsulta médica si no está controlado', 'naranja') : r('Solo urgencias para aliviar dolor o infección; tratamiento electivo diferido. Referir a un establecimiento con capacidad resolutiva', 'rojo'),
    nota: 'American Society of Anesthesiologists, ASA Physical Status Classification System (actualización 2020).',
  },
  mdas: {
    nombre: 'Ansiedad dental (MDAS)', cat: 'Conducta y ansiedad', icono: '😟', carr: 'odontologia',
    intro: 'Pregúntele al paciente cómo se sentiría en cada situación.',
    items: ['Si mañana tuviera que ir al dentista', 'Sentado en la sala de espera', 'Cuando está por empezar a usar la fresa en un diente', 'Cuando le van a hacer una limpieza', 'Cuando le van a poner anestesia en la encía']
      .map((t) => ({ t, ops: [op('Tranquilo', 1), op('Un poco nervioso', 2), op('Bastante nervioso', 3), op('Muy nervioso', 4), op('Extremadamente nervioso', 5)] })),
    max: 25,
    interp: (s) => s >= 19 ? r('≥ 19: ansiedad dental extrema (posible fobia) — citas cortas, explicar cada paso, valorar referencia a psicología', 'rojo') : s >= 11 ? r('11–18: ansiedad moderada — explicar antes de cada paso, acordar una señal para parar, técnica indolora', 'naranja') : r('5–10: ansiedad baja', 'verde'),
    nota: 'Humphris GM et al., Community Dent Health 1995 (Modified Dental Anxiety Scale).',
  },
  frankl: {
    nombre: 'Frankl (conducta del niño en la consulta)', cat: 'Conducta y ansiedad', icono: '🧒', carr: 'odontologia',
    items: [{ t: '¿Cómo se comporta el niño?', ops: [op('1 · Definitivamente negativa: rechaza el tratamiento, llora con fuerza, miedo intenso', 1), op('2 · Negativa: poco dispuesto, signos de rechazo leves (retraído, malhumorado)', 2), op('3 · Positiva: acepta el tratamiento con cautela, sigue instrucciones', 3), op('4 · Definitivamente positiva: buena relación, interesado, disfruta', 4)] }],
    interp: (s) => s === 1 ? r('Definitivamente negativa: solo urgencias; decir-mostrar-hacer en varias citas cortas; considerar referir a odontopediatría', 'rojo') : s === 2 ? r('Negativa: decir-mostrar-hacer, refuerzo positivo, presencia del padre o madre, citas cortas', 'naranja') : s === 3 ? r('Positiva: puede tratarse con decir-mostrar-hacer y refuerzo positivo', 'verde') : r('Definitivamente positiva: tratamiento habitual', 'verde'),
    nota: 'Frankl SN et al., J Dent Child 1962. Técnicas según la guía de manejo de conducta de la AAPD.',
  },
};

// ───────── Calculadoras numéricas ─────────
const n = (v) => { if (v === '' || v == null) return null; const x = Number(String(v).trim().replace(',', '.')); return Number.isFinite(x) ? x : null; };
const fx1 = (x) => (Math.round(x * 10) / 10).toLocaleString('es-EC');
export const CALCULOS = {
  news2: {
    nombre: 'NEWS2 (alerta temprana adulto)', cat: 'Urgencias', icono: '📟',
    campos: [['fr', 'FR (rpm)'], ['sat', 'SatO₂ (%)'], ['tas', 'PA sistólica'], ['fc', 'FC (lpm)'], ['temp', 'Temperatura (°C)', 0.1]],
    extra: `<label class="check"><input type="checkbox" name="o2"> Recibe oxígeno suplementario</label><label class="check"><input type="checkbox" name="cvpu"> Confusión nueva, responde a la voz, al dolor o no responde</label>`,
    calc(d) {
      const fr = n(d.fr), sat = n(d.sat), tas = n(d.tas), fc = n(d.fc), t = n(d.temp);
      if ([fr, sat, tas, fc, t].some((x) => x == null)) return null;
      const p = [
        fr <= 8 ? 3 : fr <= 11 ? 1 : fr <= 20 ? 0 : fr <= 24 ? 2 : 3,
        sat <= 91 ? 3 : sat <= 93 ? 2 : sat <= 95 ? 1 : 0,
        d.o2 ? 2 : 0,
        tas <= 90 ? 3 : tas <= 100 ? 2 : tas <= 110 ? 1 : tas <= 219 ? 0 : 3,
        fc <= 40 ? 3 : fc <= 50 ? 1 : fc <= 90 ? 0 : fc <= 110 ? 1 : fc <= 130 ? 2 : 3,
        d.cvpu ? 3 : 0,
        t <= 35 ? 3 : t <= 36 ? 1 : t <= 38 ? 0 : t <= 39 ? 1 : 2,
      ];
      const s = p.reduce((a, b) => a + b, 0), tres = p.includes(3);
      const res = s >= 7 ? r('≥ 7: riesgo ALTO — respuesta de emergencia y referir', 'rojo') : s >= 5 ? r('5–6: riesgo medio — valoración médica urgente', 'naranja')
        : tres ? r('Un parámetro en 3: riesgo bajo-medio — valoración urgente', 'amarillo') : r('0–4: riesgo bajo — monitoreo', 'verde');
      return { grande: `${s} puntos`, ...res, detalle: 'Escala 1 de SatO₂ (sin EPOC con hipercapnia).' };
    },
  },
  vitales: {
    nombre: 'Signos vitales normales por edad', cat: 'Pediatría', icono: '🩺',
    campos: [['edad', 'Edad (años; usa decimales: 0,5 = 6 meses)', 0.1]],
    calc(d) {
      const e = n(d.edad); if (e == null || !Number.isFinite(e) || e < 0) return null;
      // Rangos AHA/PALS 2020 (despierto)
      const T = [[1 / 12, 'Neonato', '100–205', '30–53', '67–84', '35–53'], [1, 'Lactante (1–12 meses)', '100–180', '30–53', '72–104', '37–56'], [3, 'Niño pequeño (1–2 años)', '98–140', '22–37', '86–106', '42–63'],
        [6, 'Preescolar (3–5 años)', '80–120', '20–28', '89–112', '46–72'], [10, 'Escolar (6–9 años)', '75–118', '18–25', '97–115', '57–76'], [12, 'Preadolescente (10–11 años)', '75–118', '18–25', '102–120', '61–80'], [200, 'Adolescente (12–15 años)', '60–100', '12–20', '110–131', '64–83']];
      if (e >= 16) return { grande: 'Adulto', txt: 'Esta tabla es pediátrica (hasta 15 años). En adultos usa los valores de adulto o la escala NEWS2.', c: 'amarillo', detalle: 'Rangos pediátricos AHA/PALS 2020.' };
      const f = T.find(([hasta]) => e < hasta) || T[T.length - 1];
      const hipo = e < 1 / 12 ? 60 : e < 1 ? 70 : e <= 10 ? 70 + 2 * Math.floor(e) : 90;
      return { grande: f[1], txt: '', c: 'verde', html: `<div class="vit"><div><b>${f[2]}</b><span>FC (lpm)</span></div><div><b>${f[3]}</b><span>FR (rpm)</span></div><div><b>${f[4]}</b><span>PA sistólica</span></div><div><b>${f[5]}</b><span>PA diastólica</span></div></div>
        <p>Hipotensión: PA sistólica <b>&lt; ${hipo} mmHg</b>.</p>`, detalle: 'Rangos en vigilia, AHA/PALS 2020.' };
    },
  },
  rehidratacion: {
    nombre: 'Rehidratación OMS (planes A, B, C)', cat: 'Pediatría', icono: '💧',
    campos: [['peso', 'Peso (kg)', 0.1], ['edad', 'Edad (meses)']],
    calc(d) {
      const p = n(d.peso), m = n(d.edad); if (!p || m == null) return null;
      const f = (x) => Math.round(x).toLocaleString('es-EC');
      const sroDiar = m < 24 ? '50–100 mL' : m < 120 ? '100–200 mL' : 'lo que desee';
      return { grande: `${p} kg · ${m} meses`, txt: '', c: 'verde', html: `
        <h3 class="peq">Plan A · sin deshidratación (en casa)</h3><p>SRO después de cada deposición: <b>${sroDiar}</b>. Zinc ${m < 6 ? '<b>10 mg/día</b>' : '<b>20 mg/día</b>'} por 10–14 días. Continuar la alimentación y la lactancia.</p>
        <h3 class="peq">Plan B · algún grado de deshidratación</h3><p>SRO <b>75 mL/kg en 4 horas = ${f(75 * p)} mL</b> (≈ ${f(75 * p / 4)} mL por hora). Reevaluar a las 4 horas.</p>
        <h3 class="peq">Plan C · deshidratación grave (IV)</h3><p>Lactato de Ringer (o SS 0,9 %) <b>100 mL/kg = ${f(100 * p)} mL</b>:</p>
        <ul class="clave-lista">${m < 12 ? `<li>Primero <b>30 mL/kg = ${f(30 * p)} mL en 1 hora</b></li><li>Después <b>70 mL/kg = ${f(70 * p)} mL en 5 horas</b></li>` : `<li>Primero <b>30 mL/kg = ${f(30 * p)} mL en 30 minutos</b></li><li>Después <b>70 mL/kg = ${f(70 * p)} mL en 2 horas y media</b></li>`}</ul>
        <p class="muted peq">Si no hay acceso IV: SRO por sonda nasogástrica 20 mL/kg/h por 6 horas (${f(20 * p)} mL/h) y referir.</p>`, detalle: 'Tratamiento de la diarrea, OMS/AIEPI.' };
    },
  },
  diluciones: {
    nombre: 'Diluciones (C1·V1 = C2·V2)', cat: 'Enfermería', icono: '🧪',
    campos: [['c1', 'Concentración inicial (C1)', 0.01], ['v1', 'Volumen inicial (V1)', 0.01], ['c2', 'Concentración final (C2)', 0.01], ['v2', 'Volumen final (V2)', 0.01]],
    nota: 'Deja vacío el dato que quieres calcular. Usa las mismas unidades en ambos lados.',
    calc(d) {
      const c1 = n(d.c1), v1 = n(d.v1), c2 = n(d.c2), v2 = n(d.v2);
      const vacios = [c1, v1, c2, v2].filter((x) => x == null).length;
      if (vacios !== 1) return null;
      const fx = (x) => (Math.round(x * 1000) / 1000).toLocaleString('es-EC');
      if (c1 == null) return { grande: `C1 = ${fx(c2 * v2 / v1)}`, c: 'verde', txt: '' };
      if (v1 == null) return { grande: `V1 = ${fx(c2 * v2 / c1)}`, c: 'verde', txt: v2 ? `Toma ${fx(c2 * v2 / c1)} y completa con diluyente hasta ${fx(v2)} (añadir ${fx(v2 - c2 * v2 / c1)}).` : '' };
      if (c2 == null) return { grande: `C2 = ${fx(c1 * v1 / v2)}`, c: 'verde', txt: '' };
      return { grande: `V2 = ${fx(c1 * v1 / c2)}`, c: 'verde', txt: `Añadir ${fx(c1 * v1 / c2 - v1)} de diluyente.` };
    },
  },
  balance: {
    nombre: 'Balance hídrico', cat: 'Enfermería', icono: '⚖️',
    campos: [['horas', 'Periodo (horas)'], ['peso', 'Peso (kg)', 0.1], ['vo', 'Ingresos vía oral (mL)'], ['iv', 'Ingresos IV (mL)'], ['otros_in', 'Otros ingresos (mL)'],
      ['diuresis', 'Diuresis (mL)'], ['heces', 'Heces / vómito (mL)'], ['drenajes', 'Drenajes / otros egresos (mL)'], ['temp', 'Temperatura máx. (°C)', 0.1]],
    calc(d) {
      const h = n(d.horas), p = n(d.peso); if (!h || !p) return null;
      const s = (...k) => k.reduce((a, x) => a + (n(d[x]) || 0), 0);
      const ingresos = s('vo', 'iv', 'otros_in');
      let insens = 0.5 * p * h;                                    // pérdidas insensibles del adulto
      const t = n(d.temp); if (t && t > 37) insens += 0.1 * insens * Math.ceil((t - 37) / 1) * 1;  // +10 % por cada °C sobre 37
      const egresos = s('diuresis', 'heces', 'drenajes') + insens;
      const bal = ingresos - egresos;
      const dh = n(d.diuresis) != null ? n(d.diuresis) / p / h : null;
      return { grande: `${bal >= 0 ? '+' : ''}${Math.round(bal)} mL`, c: Math.abs(bal) > 1000 ? 'naranja' : 'verde', txt: bal >= 0 ? 'Balance positivo' : 'Balance negativo',
        html: `<p>Ingresos ${Math.round(ingresos)} mL · Egresos ${Math.round(egresos)} mL (incluye pérdidas insensibles ${Math.round(insens)} mL)</p>${dh != null ? `<p>Diuresis horaria: <b>${dh.toFixed(2)} mL/kg/h</b> ${dh < 0.5 ? '<span class="t-rojo">(oliguria &lt; 0,5)</span>' : ''}</p>` : ''}`,
        detalle: 'Pérdidas insensibles del adulto: 0,5 mL/kg/h, +10 % por cada °C sobre 37 °C.' };
    },
  },
  // ───── Medicina ─────
  na_corr: {
    nombre: 'Sodio corregido por glucosa', cat: 'Laboratorio y líquidos', icono: '🧂', med: true,
    campos: [['na', 'Sodio medido (mmol/L)'], ['glu', 'Glucosa (mg/dL)']],
    calc(d) {
      const na = n(d.na), g = n(d.glu); if (!na || !g) return null;
      const k = na + 1.6 * (g - 100) / 100, h = na + 2.4 * (g - 100) / 100;
      const c = k < 135 ? 'naranja' : k > 145 ? 'naranja' : 'verde';
      return { grande: `${fx1(k)} mmol/L`, c, txt: k < 135 ? 'Hiponatremia verdadera' : k > 145 ? 'Hipernatremia' : 'Sodio corregido normal (135–145)', html: `<p>Con el factor de Hillier (2,4): <b>${fx1(h)} mmol/L</b></p>`, detalle: 'Katz 1973: +1,6 mmol/L por cada 100 mg/dL de glucosa sobre 100. Hillier 1999: +2,4.' };
    },
  },
  anion_gap: {
    nombre: 'Anion gap (brecha aniónica)', cat: 'Laboratorio y líquidos', icono: '⚗️', med: true,
    campos: [['na', 'Sodio (mmol/L)'], ['cl', 'Cloro (mmol/L)'], ['hco3', 'Bicarbonato (mmol/L)'], ['alb', 'Albúmina (g/dL, opcional)', 0.1]],
    calc(d) {
      const na = n(d.na), cl = n(d.cl), b = n(d.hco3), al = n(d.alb); if (!na || !cl || b == null) return null;
      const ag = na - (cl + b), agc = al ? ag + 2.5 * (4 - al) : null, v = agc ?? ag;
      return { grande: `${fx1(ag)} mmol/L`, c: v > 12 ? 'naranja' : 'verde', txt: v > 12 ? 'Anion gap elevado: cetoacidosis, acidosis láctica, insuficiencia renal, tóxicos (metanol, etilenglicol, salicilatos)' : 'Anion gap normal (8–12)', html: agc != null ? `<p>Corregido por albúmina: <b>${fx1(agc)} mmol/L</b></p>` : '', detalle: 'AG = Na − (Cl + HCO₃). Corrección: + 2,5 por cada g/dL de albúmina bajo 4 (Figge 1998).' };
    },
  },
  ca_corr: {
    nombre: 'Calcio corregido por albúmina', cat: 'Laboratorio y líquidos', icono: '🦴', med: true,
    campos: [['ca', 'Calcio total (mg/dL)', 0.1], ['alb', 'Albúmina (g/dL)', 0.1]],
    calc(d) {
      const ca = n(d.ca), al = n(d.alb); if (!ca || !al) return null;
      const c = ca + 0.8 * (4 - al);
      return { grande: `${fx1(c)} mg/dL`, c: c < 8.5 || c > 10.5 ? 'naranja' : 'verde', txt: c < 8.5 ? 'Hipocalcemia' : c > 10.5 ? 'Hipercalcemia' : 'Normal (8,5–10,5)', detalle: 'Payne 1973: Ca + 0,8 × (4 − albúmina). Si está disponible, el calcio iónico es más exacto.' };
    },
  },
  osmolaridad: {
    nombre: 'Osmolaridad sérica calculada', cat: 'Laboratorio y líquidos', icono: '💧', med: true,
    campos: [['na', 'Sodio (mmol/L)'], ['glu', 'Glucosa (mg/dL)'], ['urea', 'Urea (mg/dL)', 0.1], ['medida', 'Osmolalidad medida (opcional)']],
    calc(d) {
      const na = n(d.na), g = n(d.glu), u = n(d.urea), me = n(d.medida); if (!na || g == null || u == null) return null;
      const bun = u / 2.14, o = 2 * na + g / 18 + bun / 2.8, gap = me ? me - o : null;
      return { grande: `${Math.round(o)} mOsm/L`, c: o < 275 || o > 295 ? 'naranja' : 'verde', txt: o < 275 ? 'Hipoosmolar' : o > 295 ? 'Hiperosmolar (> 320 sugiere estado hiperosmolar si hay hiperglucemia)' : 'Normal (275–295)',
        html: gap != null ? `<p>Brecha osmolar: <b>${Math.round(gap)}</b> ${gap > 10 ? '<span class="t-rojo">(> 10: sospechar tóxicos como metanol o etilenglicol)</span>' : ''}</p>` : '', detalle: '2 × Na + glucosa/18 + BUN/2,8. BUN = urea ÷ 2,14.' };
    },
  },
  agua_libre: {
    nombre: 'Déficit de agua libre (hipernatremia)', cat: 'Laboratorio y líquidos', icono: '🚰', med: true,
    campos: [['na', 'Sodio (mmol/L)'], ['peso', 'Peso (kg)', 0.1]],
    extra: `<label class="check"><input type="checkbox" name="mujer"> Mujer</label><label class="check"><input type="checkbox" name="mayor"> 65 años o más</label>`,
    calc(d) {
      const na = n(d.na), p = n(d.peso); if (!na || !p) return null;
      if (na <= 145) return { grande: 'Sin déficit', c: 'verde', txt: 'Esta fórmula es para sodio > 145 mmol/L' };
      const f = d.mayor ? (d.mujer ? 0.45 : 0.5) : (d.mujer ? 0.5 : 0.6), act = f * p, def = act * (na / 140 - 1);
      return { grande: `${fx1(def)} L`, c: 'naranja', txt: 'Déficit de agua libre', html: `<p>Agua corporal total: ${fx1(act)} L (factor ${String(f).replace('.', ',')})</p><p>Corregir el sodio <b>máximo 10 mmol/L en 24 horas</b> (≈ 0,5 mmol/L por hora) para evitar edema cerebral. Controlar sodio cada 4–6 horas.</p>`, detalle: 'Déficit = ACT × (Na/140 − 1). Suma las pérdidas que continúan.' };
    },
  },
  parkland: {
    nombre: 'Parkland (líquidos en quemaduras)', cat: 'Laboratorio y líquidos', icono: '🔥', med: true,
    campos: [['peso', 'Peso (kg)', 0.1], ['scq', '% de superficie corporal quemada (2.º y 3.er grado)']],
    calc(d) {
      const p = n(d.peso), q = n(d.scq); if (!p || !q) return null;
      const t = 4 * p * q, f = (x) => Math.round(x).toLocaleString('es-EC');
      return { grande: `${f(t)} mL en 24 h`, c: q >= 20 ? 'rojo' : 'naranja', txt: 'Lactato de Ringer',
        html: `<ul class="clave-lista"><li>Primeras 8 horas (desde la hora de la quemadura): <b>${f(t / 2)} mL</b> ≈ ${f(t / 2 / 8)} mL/h</li><li>Siguientes 16 horas: <b>${f(t / 2)} mL</b> ≈ ${f(t / 2 / 16)} mL/h</li></ul><p>Meta de diuresis: <b>0,5 mL/kg/h</b> en adultos (${fx1(0.5 * p)} mL/h) y 1 mL/kg/h en niños; ajustar el goteo según la diuresis. En niños añadir líquidos de mantenimiento con dextrosa.</p>${q >= 20 ? '<p class="t-rojo"><b>≥ 20 % de SCQ: quemadura mayor, referir a una unidad de quemados.</b></p>' : ''}`,
        detalle: 'Baxter 1968. No contar las quemaduras de primer grado.' };
    },
  },
  pam: {
    nombre: 'Presión arterial media', cat: 'Cardiovascular', icono: '🩺', med: true,
    campos: [['pas', 'PA sistólica (mmHg)'], ['pad', 'PA diastólica (mmHg)']],
    calc(d) {
      const s1 = n(d.pas), d1 = n(d.pad); if (!s1 || !d1) return null;
      const m = (s1 + 2 * d1) / 3;
      return { grande: `${Math.round(m)} mmHg`, c: m < 65 ? 'rojo' : 'verde', txt: m < 65 ? 'PAM < 65 mmHg: hipoperfusión — en sepsis es la meta mínima' : 'PAM ≥ 65 mmHg', detalle: 'PAM = (PAS + 2 × PAD) / 3.' };
    },
  },
  qtc: {
    nombre: 'QT corregido (QTc)', cat: 'Cardiovascular', icono: '📈', med: true,
    campos: [['qt', 'QT medido (ms)'], ['fc', 'Frecuencia cardiaca (lpm)']],
    extra: '<label class="check"><input type="checkbox" name="mujer"> Mujer</label>',
    calc(d) {
      const qt = n(d.qt), fc = n(d.fc); if (!qt || !fc) return null;
      const rr = 60 / fc, baz = qt / Math.sqrt(rr), fri = qt / Math.cbrt(rr), lim = d.mujer ? 460 : 450;
      return { grande: `${Math.round(baz)} ms`, c: baz > 500 ? 'rojo' : baz > lim ? 'naranja' : 'verde', txt: baz > 500 ? '> 500 ms: alto riesgo de torsades de pointes — suspender fármacos que alargan el QT y corregir K y Mg' : baz > lim ? `QT prolongado (> ${lim} ms)` : 'QTc normal',
        html: `<p>Fridericia: <b>${Math.round(fri)} ms</b> (más exacta con FC > 100 o < 60)</p>`, detalle: 'Bazett: QT / √RR. Fridericia: QT / ∛RR (RR en segundos).' };
    },
  },
  ldl: {
    nombre: 'LDL calculado (Friedewald) y colesterol no-HDL', cat: 'Diabetes y metabolismo', icono: '🧈', med: true,
    campos: [['ct', 'Colesterol total (mg/dL)'], ['hdl', 'HDL (mg/dL)'], ['tg', 'Triglicéridos (mg/dL)']],
    calc(d) {
      const ct = n(d.ct), hdl = n(d.hdl), tg = n(d.tg); if (!ct || !hdl || !tg) return null;
      const noHdl = ct - hdl;
      if (tg >= 400) return { grande: `No-HDL ${Math.round(noHdl)} mg/dL`, c: 'amarillo', txt: 'Con triglicéridos ≥ 400 mg/dL la fórmula de Friedewald no es válida: usa el no-HDL o pide LDL directo' };
      const ldl = ct - hdl - tg / 5;
      return { grande: `LDL ${Math.round(ldl)} mg/dL`, c: ldl >= 190 ? 'rojo' : ldl >= 130 ? 'naranja' : 'verde', txt: ldl >= 190 ? '≥ 190: hipercolesterolemia severa — estatina de alta intensidad' : ldl >= 130 ? 'LDL elevado' : 'LDL en rango deseable para la mayoría (< 130)',
        html: `<p>Colesterol no-HDL: <b>${Math.round(noHdl)} mg/dL</b></p>`, detalle: 'Friedewald 1972: CT − HDL − TG/5. La meta de LDL depende del riesgo cardiovascular (ver HEARTS).' };
    },
  },
  // ───── Enfermería ─────
  sc: {
    nombre: 'Superficie corporal (Mosteller)', cat: 'Cálculos', icono: '📐', carr: 'enfermeria',
    campos: [['peso', 'Peso (kg)', 0.1], ['talla', 'Talla (cm)', 0.1]],
    calc(d) {
      const p = n(d.peso), t = n(d.talla); if (!p || !t) return null;
      const sc = Math.sqrt(p * t / 3600);
      return { grande: `${(Math.round(sc * 100) / 100).toLocaleString('es-EC')} m²`, c: 'verde', txt: 'Superficie corporal', detalle: 'Mosteller RD, N Engl J Med 1987: √(peso × talla / 3600). Se usa para dosis por m² y líquidos.' };
    },
  },
  holliday: {
    nombre: 'Líquidos de mantenimiento en niños (Holliday-Segar)', cat: 'Cálculos', icono: '🍼', carr: 'enfermeria',
    campos: [['peso', 'Peso (kg)', 0.1]],
    calc(d) {
      const p = n(d.peso); if (!p) return null;
      const dia = p <= 10 ? 100 * p : p <= 20 ? 1000 + 50 * (p - 10) : 1500 + 20 * (p - 20);
      const hora = p <= 10 ? 4 * p : p <= 20 ? 40 + 2 * (p - 10) : 60 + (p - 20);
      const tope = Math.min(dia, 2400);
      return { grande: `${Math.round(tope).toLocaleString('es-EC')} mL/día`, c: 'verde', txt: `≈ ${Math.round(Math.min(hora, 100))} mL/h (regla 4-2-1)`,
        html: `<p>Microgotas/min = mL/h → <b>${Math.round(Math.min(hora, 100))} microgotas/min</b></p>${dia > 2400 ? '<p class="peq">Se limita al máximo del adulto: 2 400 mL/día (100 mL/h).</p>' : ''}<p class="peq">En niños hospitalizados se recomiendan soluciones isotónicas con dextrosa. Ajustar si hay deshidratación, fiebre, pérdidas o restricción hídrica, y vigilar diuresis y sodio.</p>`,
        detalle: 'Holliday MA, Segar WE, Pediatrics 1957: 100 mL/kg los primeros 10 kg, 50 mL/kg los siguientes 10 y 20 mL/kg por cada kg sobre 20. Soluciones isotónicas: guía AAP 2018.' };
    },
  },
  // ───── Odontología ─────
  pa_odo: {
    nombre: 'Presión arterial antes de la atención', cat: 'Riesgo antes de atender', icono: '🩺', carr: 'odontologia',
    campos: [['pas', 'PA sistólica (mmHg)'], ['pad', 'PA diastólica (mmHg)']],
    extra: '<label class="check"><input type="checkbox" name="sintomas"> Tiene dolor de pecho, dolor de cabeza intenso, visión borrosa, falta de aire o confusión</label>',
    calc(d) {
      const a = n(d.pas), b = n(d.pad); if (!a || !b) return null;
      if (d.sintomas && (a >= 180 || b >= 110)) return { grande: `${a}/${b} mmHg`, c: 'rojo', txt: 'Posible emergencia hipertensiva: no atender, activar la referencia de emergencia (ECU 911)' };
      if (a >= 180 || b >= 110) return { grande: `${a}/${b} mmHg`, c: 'rojo', txt: '≥ 180/110: diferir el tratamiento electivo y referir a control médico. Solo manejo del dolor o la infección sin procedimientos invasivos', html: '<p class="peq">Repite la toma tras 5 minutos de reposo antes de decidir.</p>' };
      if (a >= 160 || b >= 100) return { grande: `${a}/${b} mmHg`, c: 'naranja', txt: '160–179 / 100–109: se puede atender con precaución — citas cortas, control del dolor, poco vasoconstrictor; referir a control médico' };
      if (a >= 140 || b >= 90) return { grande: `${a}/${b} mmHg`, c: 'amarillo', txt: '140–159 / 90–99: atención habitual; recomendar control de la presión' };
      return { grande: `${a}/${b} mmHg`, c: 'verde', txt: '< 140/90: atención habitual' };
    },
    nota: 'Umbral de 180/110 mmHg para diferir la atención electiva: American Dental Association (Oral Health Topics: Hypertension).',
  },
  inr_odo: {
    nombre: 'INR y extracciones (pacientes con warfarina)', cat: 'Riesgo antes de atender', icono: '🩸', carr: 'odontologia',
    campos: [['inr', 'INR (tomado en las últimas 72 horas)', 0.1]],
    calc(d) {
      const i = n(d.inr); if (!i) return null;
      if (i >= 4) return { grande: `INR ${i.toLocaleString('es-EC')}`, c: 'rojo', txt: '≥ 4: no hacer extracciones ni procedimientos que sangren. Referir al médico que controla la anticoagulación' };
      return { grande: `INR ${i.toLocaleString('es-EC')}`, c: 'verde', txt: '< 4: se puede hacer la extracción sin suspender la warfarina',
        html: '<ul class="clave-lista"><li>Atender temprano en el día y al inicio de la semana.</li><li>Empezar por un área limitada (pocas piezas) y medir el sangrado.</li><li>Medidas locales: hemostático en el alvéolo (celulosa oxidada o gelatina), sutura y gasa con presión 20 minutos.</li><li>Analgesia con paracetamol; evitar AINE.</li></ul>' };
    },
    nota: 'Scottish Dental Clinical Effectiveness Programme (SDCEP), Management of Dental Patients Taking Anticoagulants or Antiplatelet Drugs, 2015.',
  },
  glu_odo: {
    nombre: 'Glucemia antes de la atención (diabetes)', cat: 'Riesgo antes de atender', icono: '🍬', carr: 'odontologia',
    campos: [['glu', 'Glucemia capilar (mg/dL)']],
    calc(d) {
      const g = n(d.glu); if (!g) return null;
      if (g < 70) return { grande: `${g} mg/dL`, c: 'rojo', txt: '< 70: hipoglucemia — dar 15 g de azúcar (3 cucharaditas en agua o jugo), repetir la glucemia en 15 minutos y no atender hasta corregir' };
      if (g > 300) return { grande: `${g} mg/dL`, c: 'rojo', txt: '> 300: diferir el tratamiento electivo y referir a control médico; si hay infección, manejo de urgencia y referencia' };
      if (g > 200) return { grande: `${g} mg/dL`, c: 'naranja', txt: '201–300: solo procedimientos no invasivos o de urgencia; recomendar control médico' };
      return { grande: `${g} mg/dL`, c: 'verde', txt: '70–200: se puede atender. Que haya comido y tomado su medicación; citas por la mañana' };
    },
    nota: 'Little JW et al., Dental Management of the Medically Compromised Patient (Elsevier). Usar como orientación junto con la evaluación clínica.',
  },
};

// ───────── Dosis pediátricas (por peso) ─────────
// mg/kg por dosis o por día, intervalo, dosis máxima y presentaciones habituales (mg por 5 mL)
export const DOSIS = [
  { id: 'paracetamol', n: 'Paracetamol', ind: 'Fiebre / dolor', mgkg: [10, 15], por: 'dosis', cada: 6, maxDosis: 1000, maxDia: 75, pres: [[120, 5], [160, 5], [150, 5]] },
  { id: 'ibuprofeno', n: 'Ibuprofeno', ind: 'Fiebre / dolor (≥ 6 meses)', mgkg: [5, 10], por: 'dosis', cada: 8, maxDosis: 400, maxDia: 40, pres: [[100, 5], [200, 5]] },
  { id: 'amox_alta', n: 'Amoxicilina dosis alta', ind: 'Otitis media aguda, neumonía', mgkg: [80, 90], por: 'dia', cada: 12, maxDosis: 2000, pres: [[250, 5], [500, 5]] },
  { id: 'amox', n: 'Amoxicilina', ind: 'Faringoamigdalitis estreptocócica, otras', mgkg: [40, 50], por: 'dia', cada: 8, maxDosis: 1000, pres: [[250, 5], [500, 5]] },
  { id: 'amoxclav', n: 'Amoxicilina + ácido clavulánico', ind: 'Calculado sobre la amoxicilina', mgkg: [80, 90], por: 'dia', cada: 12, maxDosis: 2000, pres: [[400, 5], [250, 5]] },
  { id: 'azitro', n: 'Azitromicina', ind: '10 mg/kg/día por 3 días', mgkg: [10, 10], por: 'dia', cada: 24, maxDosis: 500, pres: [[200, 5]] },
  { id: 'cefalexina', n: 'Cefalexina', ind: 'Infección de piel y partes blandas', mgkg: [25, 50], por: 'dia', cada: 6, maxDosis: 1000, pres: [[250, 5]] },
  { id: 'tmp', n: 'Trimetoprim-sulfametoxazol', ind: 'Calculado sobre el trimetoprim', mgkg: [8, 12], por: 'dia', cada: 12, maxDosis: 160, pres: [[40, 5]] },
  { id: 'prednisolona', n: 'Prednisolona', ind: 'Crisis asmática', mgkg: [1, 2], por: 'dia', cada: 24, maxDosis: 40, pres: [[15, 5]] },
  { id: 'ondansetron', n: 'Ondansetrón', ind: 'Vómito (≥ 6 meses)', mgkg: [0.15, 0.15], por: 'dosis', cada: 8, maxDosis: 4, pres: [[4, 5]] },
  { id: 'hierro_trat', n: 'Hierro elemental (tratamiento)', ind: 'Anemia ferropénica', mgkg: [3, 3], por: 'dia', cada: 24, maxDosis: 60, pres: [] },
];

function calcDosis(x, peso) {
  const [a, b] = x.mgkg;
  const porDosis = x.por === 'dosis' ? [a * peso, b * peso] : [a * peso / (24 / x.cada), b * peso / (24 / x.cada)];
  const lim = (v) => Math.min(v, x.maxDosis);
  const d1 = lim(porDosis[0]), d2 = lim(porDosis[1]);
  const fx = (v) => (Math.round(v * 10) / 10).toLocaleString('es-EC');
  const tope = porDosis[1] > x.maxDosis;
  const ml = x.pres.map(([mg, v]) => `${mg} mg/${v} mL → <b>${fx(d1 * v / mg)}${d2 !== d1 ? '–' + fx(d2 * v / mg) : ''} mL</b>`).join('<br>');
  return `<div class="dosis-it"><b>${x.n}</b><span>${esc(x.ind)} · ${a}${b !== a ? '–' + b : ''} mg/kg/${x.por === 'dosis' ? 'dosis' : 'día'} cada ${x.cada} h</span>
    <div class="dosis-mg">${fx(d1)}${d2 !== d1 ? '–' + fx(d2) : ''} mg por dosis, cada ${x.cada} h${tope ? ` <small class="t-rojo">(tope ${x.maxDosis} mg/dosis)</small>` : ''}</div>
    ${ml ? `<div class="dosis-ml">${ml}</div>` : ''}${x.maxDia ? `<small class="muted">Máximo ${x.maxDia} mg/kg/día</small>` : ''}</div>`;
}

// ───────── Vistas ─────────
const TODAS = () => ({ ...Object.fromEntries(Object.entries(ESCALAS).map(([k, v]) => [k, { ...v, k, es: 'escala' }])), ...Object.fromEntries(Object.entries(CALCULOS).map(([k, v]) => [k, { ...v, k, es: 'calc' }])),
  dosis: { k: 'dosis', nombre: 'Dosis pediátricas por peso', cat: 'Pediatría', icono: '💊', es: 'dosis' } });

// Herramientas propias de cada carrera: med: true (Medicina) o carr: 'enfermeria' | 'odontologia'
const deCarrera = (x) => (x.med ? 'medicina' : x.carr || '');
const GRUPOS_CALC = {
  medicina: { titulo: '🧮 Calculadoras de Medicina', buscar: 'Buscar: Wells, Centor, sodio…' },
  enfermeria: { titulo: '🧮 Calculadoras de Enfermería', buscar: 'Buscar: FLACC, Morse, flebitis…' },
  odontologia: { titulo: '🧮 Calculadoras de Odontología', buscar: 'Buscar: ASA, INR, ansiedad…' },
};
const grupoDe = (params) => (params.get('med') === '1' ? 'medicina' : GRUPOS_CALC[params.get('carr')] ? params.get('carr') : '');
const paramGrupo = (g) => (g === 'medicina' ? 'med=1' : 'carr=' + g);

export function vistaEscalas(root, ctx, params) {
  const pid = params.get('paciente') || '', grupo = grupoDe(params);
  const carrera = ctx.perfil?.carrera || 'medicina';
  const todas = Object.fromEntries(Object.entries(TODAS()).filter(([, x]) => grupo ? deCarrera(x) === grupo : (!deCarrera(x) || deCarrera(x) === carrera)));
  const cats = [...new Set(Object.values(todas).map((x) => x.cat))];
  const G = GRUPOS_CALC[grupo];
  root.innerHTML = `<h1>${G ? G.titulo : '📏 Escalas y cálculos'}</h1>${G ? '<p class="muted peq">Cada una indica su fuente. Son apoyo a tu criterio clínico.</p>' : ''}<input id="q" class="buscar" type="search" placeholder="${G ? G.buscar : 'Buscar: Glasgow, Barthel, dosis…'}" value="${esc(params.get('q') || '')}"><div id="l"></div>`;
  const pintar = () => {
    const norm = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const q = norm(root.querySelector('#q').value);
    root.querySelector('#l').innerHTML = cats.map((c) => {
      const xs = Object.values(todas).filter((x) => x.cat === c && (!q || norm(x.nombre + ' ' + x.cat).includes(q)));
      return xs.length ? `<h2 class="peq">${esc(c)}</h2><div class="herrs">${xs.map((x) => `<a class="herr listo" href="#/escala?id=${x.k}${pid ? '&paciente=' + pid : ''}${grupo ? '&' + paramGrupo(grupo) : ''}"><b>${x.icono} ${esc(x.nombre)}</b></a>`).join('')}</div>` : '';
    }).join('');
  };
  root.querySelector('#q').oninput = pintar; pintar();
}

export async function vistaEscala(root, ctx, params) {
  const id = params.get('id');
  const x = TODAS()[id];
  if (!x) return ctx.navegar('#/escalas', true);
  registrarUso('escala:' + id);
  const pid = params.get('paciente') || '';
  const p = pid ? await obtener('pacientes', pid) : null;
  const grupo = grupoDe(params);
  const volver = grupo ? '#/escalas?' + paramGrupo(grupo) : `#/escalas${pid ? '?paciente=' + pid : ''}`;
  const cab = `<a href="${volver}" class="volver">← ${grupo ? 'Calculadoras' : 'Escalas'}</a><h1>${x.icono} ${esc(x.nombre)}</h1>${p ? `<p class="muted">${esc(nombreP(p))}</p>` : ''}`;

  if (x.es === 'dosis') {
    root.innerHTML = `${cab}<form class="form" onsubmit="return false"><label>Peso (kg)<input id="peso" type="number" step="0.1" inputmode="decimal" autofocus></label></form>
      <div id="res"></div><p class="muted peq">Dosis habituales de referencia: verifica la indicación, alergias, función renal y el CNMB vigente antes de prescribir.</p>`;
    const res = root.querySelector('#res');
    root.querySelector('#peso').oninput = (e) => { const pe = n(e.target.value); res.innerHTML = pe > 0 && pe < 80 ? DOSIS.map((d) => calcDosis(d, pe)).join('') : ''; };
    return;
  }

  if (x.es === 'calc') {
    root.innerHTML = `${cab}<form id="fc" class="form" onsubmit="return false">${x.campos.map(([k, et, paso]) => `<label>${esc(et)}<input name="${k}" type="number" step="${paso || 1}" inputmode="decimal"></label>`).join('')}${x.extra || ''}</form>
      ${x.nota ? `<p class="muted peq">${esc(x.nota)}</p>` : ''}<div id="res"></div>`;
    const f = root.querySelector('#fc'), res = root.querySelector('#res');
    const pintar = () => {
      const d = Object.fromEntries([...f.elements].filter((e) => e.name).map((e) => [e.name, e.type === 'checkbox' ? e.checked : e.value]));
      const o = x.calc(d);
      res.innerHTML = o ? `<div class="card resultado esc-res esc-${o.c}"><div class="res-grande">${esc(o.grande)}</div>${o.txt ? `<p><b>${esc(o.txt)}</b></p>` : ''}${o.html || ''}${o.detalle ? `<p class="muted peq">${esc(o.detalle)}</p>` : ''}</div>` : '';
    };
    f.addEventListener('input', pintar); f.addEventListener('change', pintar);
    return;
  }

  // Escala por ítems
  const multi = x.tipo === 'multi';
  const sel = x.items.map(() => multi ? new Set() : null);
  root.innerHTML = `${cab}${x.intro ? `<p class="muted">${esc(x.intro)}</p>` : ''}
    <div id="items">${x.items.map((it, i) => `<section class="ck-grupo"><h2 class="ck-tit">${i + 1}. ${esc(it.t)}</h2><div class="ck-items">${it.ops.map((o, j) => `<button type="button" class="ck-it esc-op" data-i="${i}" data-j="${j}"><span class="ck-box ${multi ? 'cuadro' : ''}"></span><span class="ck-lbl">${esc(o.t)}</span><span class="esc-pts">${o.v}</span></button>`).join('')}</div></section>`).join('')}</div>
    <div class="esc-barra" id="barra"></div>${x.nota ? `<p class="muted peq">${esc(x.nota)}</p>` : ''}`;
  const barra = root.querySelector('#barra');
  const pintar = () => {
    root.querySelectorAll('.esc-op').forEach((b) => { const i = +b.dataset.i, j = +b.dataset.j; b.classList.toggle('on', multi ? sel[i].has(j) : sel[i] === j); });
    const total = x.items.reduce((a, it, i) => a + (multi ? [...sel[i]].reduce((s, j) => s + it.ops[j].v, 0) : sel[i] != null ? it.ops[sel[i]].v : 0), 0);
    const faltan = multi ? 0 : sel.filter((v) => v == null).length;
    const res = x.interp(total);
    const al = x.alerta ? x.alerta(sel.map((v, i) => v == null ? 0 : x.items[i].ops[v].v)) : '';
    barra.className = 'esc-barra esc-' + (faltan ? 'gris' : res.c);
    barra.innerHTML = `<div><b>${total.toLocaleString('es-EC')}${x.max ? '/' + x.max : ''}</b><span>${faltan ? `Faltan ${faltan} ítem(s)` : esc(res.txt)}</span></div>
      ${!faltan && p ? '<button class="btn btn-sm" id="guardar">Guardar</button>' : ''}${!faltan ? '<button class="btn btn-sm btn-borde" id="copiar">Copiar</button>' : ''}
      ${al ? `<p class="esc-alerta">${esc(al)}</p>` : ''}`;
    const texto = `${x.nombre.toUpperCase()}: ${total.toLocaleString('es-EC')}${x.max ? '/' + x.max : ''} PUNTOS. ${res.txt.toUpperCase()}.`;
    barra.querySelector('#copiar')?.addEventListener('click', async () => { try { await navigator.clipboard.writeText(texto); } catch {} toast('Copiado'); });
    barra.querySelector('#guardar')?.addEventListener('click', async () => {
      await guardar('registros', { paciente_id: p.id, tipo: 'escala', fecha: hoyISO(), datos: { escala: id, nombre: x.nombre, puntaje: total, interpretacion: res.txt } });
      toast('Guardado en la ficha'); ctx.navegar('#/seguimiento?id=' + p.id);
    });
  };
  root.querySelector('#items').addEventListener('click', (e) => {
    const b = e.target.closest('.esc-op'); if (!b) return;
    const i = +b.dataset.i, j = +b.dataset.j;
    if (multi) sel[i].has(j) ? sel[i].delete(j) : sel[i].add(j); else sel[i] = sel[i] === j ? null : j;
    navigator.vibrate?.(8); pintar();
  });
  pintar();
}
