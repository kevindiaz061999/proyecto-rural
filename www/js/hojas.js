// Hojas para el paciente: registros para llenar en casa y señales de alarma en lenguaje sencillo.
// Salen en PDF A4 con los datos del establecimiento y del profesional, para imprimir o enviar por WhatsApp.
// El contenido sigue las guías citadas al pie de cada hoja (MSP, AIEPI, OPS/OMS, ADA).
import { registrarUso } from './sync.js';
import { esc, toast, hoyISO, formData, compartirArchivo } from './ui.js';
import { cargarJsPDF, hoja } from './documentos.js';

const M = 'medicina', E = 'enfermeria', O = 'odontologia';
const ddmm = (iso) => iso ? iso.slice(0, 10).split('-').reverse().join('/') : '';

export const HOJAS = {
  presion: { icono: '❤️', nombre: 'Mi presión arterial', desc: 'Registro de 7 días en casa, cómo tomarla y cuándo acudir', carreras: [M, E],
    titulo: 'MI REGISTRO DE PRESIÓN ARTERIAL',
    campos: `<label>Meta de presión<input name="meta" value="Menos de 140/90"></label>`,
    fuente: 'Fuente: OPS/OMS, Iniciativa HEARTS en las Américas; MSP Ecuador, Guía de Práctica Clínica de Hipertensión arterial.' },
  glucosa: { icono: '🩸', nombre: 'Mi glucosa', desc: 'Registro de 7 días y qué hacer si baja el azúcar', carreras: [M, E],
    titulo: 'MI REGISTRO DE GLUCOSA (AZÚCAR EN LA SANGRE)',
    campos: `<label>Meta en ayunas<input name="meta" value="Entre 80 y 130 mg/dL"></label>`,
    fuente: 'Fuente: American Diabetes Association, Standards of Care in Diabetes; MSP Ecuador, Guía de Práctica Clínica de Diabetes mellitus tipo 2.' },
  embarazo: { icono: '🤰', nombre: 'Señales de alarma en el embarazo', desc: 'Cuándo ir de inmediato al centro de salud', carreras: [M, E],
    titulo: 'SEÑALES DE ALARMA EN EL EMBARAZO',
    campos: `<label>Semanas de embarazo (opcional)<input name="sg" inputmode="numeric"></label>`,
    fuente: 'Fuente: MSP Ecuador, Control prenatal (Guía de Práctica Clínica) y Score MAMÁ; OMS, Recomendaciones sobre atención prenatal.' },
  recien: { icono: '👶', nombre: 'Señales de peligro del recién nacido', desc: 'Cuidados en casa y cuándo volver', carreras: [M, E],
    titulo: 'CUIDADOS Y SEÑALES DE PELIGRO DEL RECIÉN NACIDO',
    campos: '',
    fuente: 'Fuente: MSP Ecuador, AIEPI clínico (atención integrada a las enfermedades prevalentes de la infancia); OMS, cuidados del recién nacido.' },
  diarrea: { icono: '💧', nombre: 'Niño con diarrea en casa', desc: 'Plan A: suero oral, zinc, comida y cuándo volver', carreras: [M, E],
    titulo: 'NIÑO O NIÑA CON DIARREA: CUIDADOS EN CASA (PLAN A)',
    campos: `<label>Edad del niño o niña<select name="edad"><option value="">Mostrar todas las edades</option><option value="m2">Menor de 2 años</option><option value="2a10">2 a 10 años</option><option value="m10">Más de 10 años</option></select></label>`,
    fuente: 'Fuente: MSP Ecuador, AIEPI clínico; OMS/UNICEF, tratamiento de la diarrea (Plan A).' },
  dengue: { icono: '🦟', nombre: 'Fiebre y dengue', desc: 'Cuidados en casa y signos de alarma', carreras: [M, E],
    titulo: 'FIEBRE O DENGUE: CUIDADOS EN CASA',
    campos: '',
    fuente: 'Fuente: OPS, Guías para la atención clínica de las enfermedades arbovirales (dengue); MSP Ecuador.' },
  medicinas: { icono: '💊', nombre: 'Horario de mis medicinas', desc: 'Tabla clara de qué tomar en la mañana, tarde y noche',
    titulo: 'HORARIO DE MIS MEDICINAS',
    campos: `<p class="muted peq">Escribe hasta 6 medicinas. Marca a qué hora del día se toma cada una.</p>
      ${[1, 2, 3, 4, 5, 6].map((i) => `<fieldset class="hj-med"><legend>Medicina ${i}</legend><div class="form">
        <div class="dos"><label>Nombre<input name="m${i}" placeholder="${i === 1 ? 'Ej. Losartán 50 mg' : ''}"></label><label>Cuánto<input name="c${i}" placeholder="${i === 1 ? 'Ej. 1 tableta' : ''}"></label></div>
        <div class="hj-hrs">${['Mañana', 'Mediodía', 'Tarde', 'Noche'].map((h, j) => `<label class="check"><input type="checkbox" name="h${i}_${j}"> ${h}</label>`).join('')}</div>
        <label>Para qué es<input name="p${i}" placeholder="${i === 1 ? 'Ej. la presión' : ''}"></label></div></fieldset>`).join('')}`,
    fuente: 'No deje de tomar sus medicinas sin consultar. Si se le acaban, acuda a su centro de salud antes de que se terminen.' },
  dientes: { icono: '🪥', nombre: 'Cepillado y pasta según la edad', desc: 'Cuánta pasta usar, cómo y cuándo cepillar',
    titulo: 'CUIDA TUS DIENTES: CEPILLADO SEGÚN LA EDAD',
    campos: '',
    fuente: 'Fuente: OMS, salud bucodental; Academia Americana de Odontopediatría (AAPD), uso de pasta con flúor; MSP Ecuador, protocolos odontológicos.' },
  extraccion: { icono: '🦷', nombre: 'Después de una extracción', desc: 'Cuidados de las primeras 24 a 72 horas', carreras: [O],
    titulo: 'CUIDADOS DESPUÉS DE UNA EXTRACCIÓN DENTAL',
    campos: '',
    fuente: 'Indicaciones generales posextracción. Siga además lo que le indicó su odontólogo/a.' },
};

export const hojasPara = (carrera) => Object.entries(HOJAS).filter(([, h]) => !h.carreras || !carrera || h.carreras.includes(carrera));

// ───────── Dibujo ─────────
function utiles(H) {
  const { doc, W, m } = H;
  const ancho = W - 2 * m;
  const necesita = (h) => H.saltar(h);
  return {
    // Lista con viñetas
    puntos(lista, { tam = 10.5 } = {}) { lista.forEach((t) => H.texto('•  ' + t, { tam, sangria: 1, esp: 1.8 })); H.espacio(1); },
    // Cajas de señales de alarma en dos columnas
    cajas(lista, color = [185, 28, 28], fondo = [254, 242, 242]) {
      const col = (ancho - 4) / 2, alto = 13;
      for (let i = 0; i < lista.length; i += 2) {
        necesita(alto + 2);
        [lista[i], lista[i + 1]].forEach((t, k) => {
          if (!t) return;
          const x = m + k * (col + 4), y = H.y - 4;
          doc.setFillColor(...fondo); doc.setDrawColor(...color); doc.setLineWidth(0.3); doc.roundedRect(x, y, col, alto, 2, 2, 'FD');
          doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...color);
          const [a, b = ''] = t.split('|');
          doc.text(doc.splitTextToSize(a, col - 6)[0], x + 3, y + 5.2);
          if (b) { doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(71, 85, 105); doc.text(doc.splitTextToSize(b, col - 6)[0], x + 3, y + 9.8); }
        });
        H.y += alto + 2.5;
      }
      H.espacio(1);
    },
    // Banda de "acuda de inmediato"
    urgente(t) {
      necesita(14);
      doc.setFillColor(220, 38, 38); doc.roundedRect(m, H.y - 4, ancho, 11, 2, 2, 'F');
      doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(255, 255, 255);
      doc.text(t, W / 2, H.y + 2.8, { align: 'center' });
      H.y += 12;
    },
    // Tabla para llenar a mano
    tabla(cabeza, filas, { altoFila = 9, anchos } = {}) {
      const ws = anchos || cabeza.map(() => ancho / cabeza.length);
      const fila = (celdas, y, alto, enc) => {
        let x = m;
        celdas.forEach((c, j) => {
          if (enc) { doc.setFillColor(0, 61, 143); doc.rect(x, y, ws[j], alto, 'F'); }
          doc.setDrawColor(148, 163, 184); doc.setLineWidth(0.2); doc.rect(x, y, ws[j], alto);
          if (c) {
            doc.setFont('helvetica', enc ? 'bold' : 'normal'); doc.setFontSize(enc ? 8 : 9); doc.setTextColor(...(enc ? [255, 255, 255] : [15, 23, 42]));
            const ls = doc.splitTextToSize(String(c), ws[j] - 2).slice(0, 2);
            doc.text(ls, x + ws[j] / 2, y + alto / 2 + (ls.length > 1 ? -0.6 : 1.2), { align: 'center' });
          }
          x += ws[j];
        });
      };
      necesita(12 + altoFila * 2);
      fila(cabeza, H.y - 4, 10, true); H.y += 10;
      filas.forEach((f) => { necesita(altoFila); fila(f, H.y - 4, altoFila, false); H.y += altoFila; });
      H.y += 4;
    },
  };
}

function datos(H, d) {
  H.par('Nombre', d.paciente || '_______________________________________');
  H.par('Fecha', ddmm(d.fecha) || '____/____/______', H.W / 2 - H.m + 30);
  H.espacio(10);
}

function pie(H, h, d) {
  if (d.proxima) { H.espacio(1); H.texto('Su próxima cita: ' + ddmm(d.proxima) + (d.hora ? ' a las ' + d.hora : '') + '. Traiga esta hoja.', { tam: 11, negrita: true, color: [0, 61, 143] }); }
  if (d.nota) { H.espacio(1); H.texto('Indicación de su profesional: ' + d.nota, { tam: 10.5 }); }
  H.espacio(2);
  H.texto('Emergencias: llame al 911 (ECU 911).', { tam: 9.5, negrita: true, color: [185, 28, 28] });
  H.texto(h.fuente, { tam: 7.5, color: [100, 116, 139], esp: 1 });
}

const CONTENIDO = {
  presion(H, U, d) {
    H.par('Meta de presión', d.meta || 'Menos de 140/90'); H.par('Brazo que usa', '____________', H.W / 2 - H.m + 30); H.espacio(10);
    U.tabla(['Día', 'Fecha', 'Mañana 1.ª', 'Mañana 2.ª', 'Noche 1.ª', 'Noche 2.ª', 'Cómo se sintió'],
      [1, 2, 3, 4, 5, 6, 7].map((i) => [String(i), '', '      /', '      /', '      /', '      /', '']), { altoFila: 10, anchos: [11, 22, 23, 23, 23, 23, 53] });
    H.seccion('Cómo tomarse bien la presión');
    U.puntos(['No tome café, no fume y no haga ejercicio 30 minutos antes.', 'Orine antes de tomarla.', 'Siéntese 5 minutos con la espalda apoyada, los pies en el piso y sin cruzar las piernas.',
      'Ponga el brazo apoyado sobre la mesa, a la altura del corazón, con el brazalete sobre la piel.', 'No hable mientras se la toma. Tome 2 medidas, con 1 minuto de diferencia, y anote las dos.',
      'Tómela en la mañana antes de sus medicinas y en la noche, por 7 días antes de su control.']);
    U.urgente('ACUDA DE INMEDIATO SI TIENE LA PRESIÓN MUY ALTA (180/110 O MÁS) Y ADEMÁS:');
    U.cajas(['Dolor en el pecho', 'Falta de aire', 'Dolor de cabeza muy fuerte', 'Visión borrosa', 'Debilidad o adormecimiento|de la cara, un brazo o una pierna', 'Dificultad para hablar|o confusión']);
  },
  glucosa(H, U, d) {
    H.par('Meta en ayunas', d.meta || 'Entre 80 y 130 mg/dL'); H.espacio(10);
    U.tabla(['Día', 'Fecha', 'En ayunas', 'Antes del almuerzo', '2 h después del almuerzo', 'Antes de dormir', 'Medicina / insulina'],
      [1, 2, 3, 4, 5, 6, 7].map((i) => [String(i), '', '', '', '', '', '']), { altoFila: 8.5, anchos: [11, 22, 24, 26, 28, 24, 43] });
    H.seccion('Si el azúcar está bajo (menos de 70 mg/dL)');
    H.texto('Puede sentir: temblor, sudor frío, hambre fuerte, mareo, palpitaciones o confusión.', { tam: 10.5 });
    U.puntos(['Tome enseguida 15 gramos de azúcar: 3 cucharaditas de azúcar disueltas en agua, o medio vaso de jugo o de cola normal (no de dieta).',
      'Espere 15 minutos y vuelva a medir. Si sigue bajo de 70, repita.', 'Cuando suba, coma algo (pan, galletas o su comida si ya es la hora).',
      'Si está muy dormido o no puede tragar, no le den nada por la boca: llamen al 911.']);
    H.seccion('Cuidados de todos los días');
    U.puntos(['Revise sus pies cada día: heridas, ampollas o cambios de color. No camine descalzo.', 'Tome sus medicinas a la misma hora y no las deje aunque se sienta bien.', 'Prefiera agua, verduras y comida casera; evite gaseosas, jugos con azúcar y dulces.']);
    U.urgente('ACUDA DE INMEDIATO SI:');
    U.cajas(['Azúcar muy alto (más de 300)|con mucha sed, orina mucho o vómito', 'Azúcar bajo que no mejora|después de dos intentos', 'Herida en el pie|roja, caliente o con pus', 'Desmayo o mucha somnolencia']);
  },
  embarazo(H, U, d) {
    if (d.sg) { H.par('Semanas de embarazo', d.sg); H.espacio(10); }
    U.urgente('NO ESPERE A SU CONTROL. VAYA DE INMEDIATO SI TIENE:');
    U.cajas(['Sangrado por la vagina', 'Salida de líquido por la vagina|aunque no le duela', 'Dolor de cabeza muy fuerte|que no se quita', 'Visión borrosa|o ve lucecitas', 'Zumbido en los oídos', 'Hinchazón de cara, manos o pies',
      'Dolor fuerte en la boca del estómago|o en el vientre', 'Contracciones antes de las 37 semanas', 'El bebé se mueve menos|o no se mueve', 'Fiebre o escalofríos', 'Convulsiones o desmayo', 'Ardor o dolor al orinar',
      'Vómitos que no paran', 'Falta de aire|o el corazón late muy rápido']);
    H.seccion('Para cuidarse y cuidar a su bebé');
    U.puntos(['Asista a todos sus controles (son al menos 8 durante el embarazo) y lleve su carné.', 'Tome el hierro y el ácido fólico que le dieron, todos los días.',
      'Coma variado: frutas, verduras, granos, carne, huevos o leche. Tome agua segura.', 'Póngase las vacunas que le indiquen en su centro de salud.',
      'Tenga listo su plan de parto: dónde dará a luz, quién la llevará y cómo, y quién cuidará a sus hijos.']);
  },
  recien(H, U) {
    U.urgente('LLEVE AL BEBÉ DE INMEDIATO SI:');
    U.cajas(['No puede mamar|o deja de mamar', 'Convulsiones|(movimientos raros o rígido)', 'Respira muy rápido|o se le hunde el pecho', 'Fiebre|o está muy frío al tocarlo', 'Está muy dormido|no se despierta o no se mueve',
      'Piel amarilla|en el primer día o hasta las manos y los pies', 'Ombligo rojo|con pus o mal olor', 'Vomita todo lo que toma', 'Muchas ampollas o granos con pus en la piel', 'Diarrea o sangre en las heces']);
    H.seccion('Cuidados en casa');
    U.puntos(['Dele solo leche materna hasta los 6 meses, de día y de noche, cada vez que la pida (al menos 8 veces al día). No le dé agua, aguas aromáticas ni otras leches.',
      'Mantenga el ombligo limpio y seco. No le ponga nada (ni monedas, ni fajas, ni cremas).', 'Abríguelo bien, pero sin taparle la cara. Póngalo a dormir boca arriba.',
      'Lávese las manos antes de tocarlo y después de cambiar el pañal.', 'Llévelo a su control de los primeros días y a sus vacunas. Inscríbalo en el Registro Civil.']);
  },
  diarrea(H, U, d) {
    H.seccion('1. Dele más líquidos de lo normal');
    H.texto('Dele suero oral después de cada deposición (cada vez que haga diarrea), en tacita o cuchara, poco a poco:', { tam: 10.5 });
    const filas = [['Menor de 2 años', '50 a 100 ml (un cuarto a media taza)'], ['2 a 10 años', '100 a 200 ml (media a una taza)'], ['Más de 10 años', 'Lo que quiera tomar']];
    const sel = { m2: 0, '2a10': 1, m10: 2 }[d.edad];
    U.tabla(['Edad', 'Cantidad de suero oral después de cada deposición'], sel == null ? filas : [filas[sel]], { anchos: [55, H.W - 2 * H.m - 55] });
    U.puntos(['Si vomita, espere 10 minutos y siga dándole más despacio.', 'Si toma pecho, dele pecho más seguido y por más tiempo.', 'Prepare el suero con agua hervida y fría, como dice el sobre. El suero preparado dura 24 horas.']);
    H.seccion('2. Dele zinc por 10 días');
    U.puntos(['Menor de 6 meses: 10 mg (media tableta) una vez al día.', 'De 6 meses en adelante: 20 mg (una tableta) una vez al día.', 'Termine los 10 días aunque la diarrea se quite antes.']);
    H.seccion('3. Siga dándole de comer');
    U.puntos(['No le quite la comida. Dele comidas suaves, en pocas cantidades y más veces al día.', 'No le dé gaseosas, jugos de caja ni bebidas con mucha azúcar. No le dé medicinas para cortar la diarrea.']);
    U.urgente('VUELVA DE INMEDIATO SI EL NIÑO O LA NIÑA:');
    U.cajas(['No puede beber ni mamar', 'Vomita todo', 'Tiene sangre en las heces', 'Tiene fiebre', 'Está muy decaído|o muy dormido', 'Tiene mucha sed|y bebe con desesperación', 'Tiene los ojos hundidos|u orina muy poco', 'No mejora en 2 días']);
  },
  dengue(H, U) {
    H.seccion('Qué hacer en casa');
    U.puntos(['Descanse y tome bastante líquido: agua, suero oral, jugos naturales, sopas.', 'Para la fiebre y el dolor tome solo paracetamol, en la dosis que le indicaron.',
      'NO tome ibuprofeno, diclofenaco, aspirina ni inyecciones para el dolor: pueden causar sangrado.', 'Duerma con mosquitero para no contagiar a su familia.',
      'Elimine el agua estancada: tape tanques, voltee baldes y llantas, cambie el agua de floreros cada 3 días.']);
    H.texto('El momento más peligroso es cuando se quita la fiebre (entre el día 3 y el día 7). Vigile las señales de abajo aunque se sienta mejor.', { tam: 10.5, negrita: true, color: [146, 64, 14] });
    H.espacio(1);
    U.urgente('ACUDA DE INMEDIATO SI TIENE:');
    U.cajas(['Dolor fuerte en el vientre', 'Vómitos que no paran', 'Sangrado|de encías, nariz, en el vómito o las heces', 'Mucho sueño|o está muy irritable', 'Manos y pies fríos|o se siente desmayar', 'Orina muy poco|en 6 horas o más',
      'Hinchazón|del vientre o falta de aire', 'Manchas moradas en la piel']);
    H.seccion('Controles');
    U.puntos(['Vuelva a su control cada día o cuando le indiquen, aunque se sienta bien, hasta 2 días después de que se quite la fiebre.']);
  },
  medicinas(H, U, d) {
    const filas = [];
    for (let i = 1; i <= 6; i++) {
      if (!d['m' + i]) continue;
      filas.push([d['m' + i], d['c' + i] || '', ...[0, 1, 2, 3].map((j) => d[`h${i}_${j}`] ? 'X' : ''), d['p' + i] || '']);
    }
    while (filas.length < 6) filas.push(['', '', '', '', '', '', '']);
    U.tabla(['Medicina', 'Cuánto', 'Mañana', 'Mediodía', 'Tarde', 'Noche', 'Para qué es'], filas, { altoFila: 13, anchos: [44, 26, 18, 19, 17, 17, 37] });
    H.seccion('Recuerde');
    U.puntos(['Tome sus medicinas todos los días a la misma hora, aunque se sienta bien.', 'Si se olvida una dosis, tómela apenas se acuerde; si ya casi es la hora de la siguiente, no tome doble.',
      'Guarde las medicinas en un lugar fresco, seco y fuera del alcance de los niños.', 'Traiga esta hoja y sus medicinas a cada control.']);
  },
  dientes(H, U) {
    H.seccion('Cuánta pasta dental con flúor usar');
    U.tabla(['Edad', 'Cantidad de pasta', 'Quién cepilla'], [['Desde el primer diente hasta los 3 años', 'Como un grano de arroz', 'Un adulto'], ['3 a 6 años', 'Como una arveja (alverja)', 'Un adulto, o el niño con ayuda'], ['Más de 6 años y adultos', 'Como una arveja o una franja pequeña', 'Cada persona; revisar a los niños hasta los 8 años']],
      { altoFila: 11, anchos: [62, 54, H.W - 2 * H.m - 116] });
    H.seccion('Cómo cepillarse');
    U.puntos(['Cepíllese 2 veces al día por 2 minutos. El cepillado de la noche, antes de dormir, es el más importante.', 'Cepille todas las caras de los dientes: por fuera, por dentro y donde se mastica. Cepille también la lengua.',
      'Escupa la pasta pero no se enjuague con mucha agua: así el flúor protege más tiempo.', 'Use hilo dental una vez al día, desde que los dientes se tocan entre sí.', 'Cambie el cepillo cada 3 meses o cuando las cerdas estén abiertas.']);
    H.seccion('Para evitar las caries');
    U.puntos(['Evite dulces, gaseosas y jugos entre comidas. Si los come, que sea con las comidas.', 'No acueste al bebé con biberón de leche o jugo.', 'Visite al odontólogo/a cada 6 meses, aunque no le duela nada.']);
  },
  extraccion(H, U) {
    H.seccion('El día de la extracción');
    U.puntos(['Muerda la gasa con fuerza por 30 a 45 minutos. No la cambie a cada rato.', 'No escupa, no se enjuague y no use sorbete (pajita) por 24 horas: se puede salir el coágulo.',
      'Póngase hielo envuelto en un paño por fuera de la cara: 15 minutos sí y 15 minutos no, durante las primeras horas.', 'Coma cosas suaves y frías o tibias (no calientes). Mastique del otro lado.',
      'No fume ni tome alcohol por lo menos 72 horas.', 'Descanse con la cabeza un poco levantada. No haga ejercicio fuerte ese día.']);
    H.seccion('Desde el día siguiente');
    U.puntos(['Haga enjuagues suaves con agua tibia y una pizca de sal después de comer.', 'Cepille sus dientes con cuidado, sin tocar la herida.', 'Tome solo las medicinas que le indicó su odontólogo/a.']);
    U.urgente('REGRESE O ACUDA DE INMEDIATO SI:');
    U.cajas(['Sangra mucho|y no para al morder una gasa 30 minutos', 'Dolor muy fuerte|que empeora a los 2 o 4 días', 'Hinchazón que aumenta|después del tercer día', 'Fiebre', 'Dificultad para abrir la boca,|tragar o respirar', 'Mal olor o sabor|en la herida']);
  },
};

async function generar(tipo, perfil, d) {
  const { jsPDF } = await cargarJsPDF();
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const h = HOJAS[tipo];
  const H = hoja(doc, perfil, h.titulo, 'a4', 8);
  const U = utiles(H);
  datos(H, d);
  CONTENIDO[tipo](H, U, d);
  pie(H, h, d);
  // Pie con el profesional en cada página
  const n = doc.getNumberOfPages();
  const prof = { medicina: 'Médico/a', enfermeria: 'Enfermero/a', odontologia: 'Odontólogo/a' }[perfil.carrera] || 'Profesional de salud';
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(100, 116, 139);
    doc.text(`Entregado por: ${perfil.nombre || '________________'} · ${prof}${perfil.unidad_salud ? ' · ' + perfil.unidad_salud : ''}`, H.m, H.H - 8);
    if (n > 1) doc.text(`${i} / ${n}`, H.W - H.m, H.H - 8, { align: 'right' });
  }
  return doc.output('blob');
}

export async function vistaHojas(root, ctx, params) {
  registrarUso('hojas');
  const perfil = ctx.perfil || {};
  const tipo = HOJAS[params.get('t')] ? params.get('t') : null;
  if (!tipo) {
    const lista = hojasPara(perfil.carrera);
    root.innerHTML = `<h1>Hojas para el paciente</h1>
    <p class="muted">Registros para llenar en casa y señales de alarma en palabras sencillas. Salen en PDF con tu nombre y tu unidad, para imprimir o mandar por WhatsApp.</p>
    <div class="herrs">${lista.map(([k, h]) => `<a class="herr listo" href="#/hojas?t=${k}" style="--c:#006192"><b>${h.icono} ${esc(h.nombre)}</b><span>${esc(h.desc)}</span></a>`).join('')}</div>
    ${!perfil.unidad_salud ? `<p class="aviso" style="margin-top:1rem">Completa tu unidad de salud en <a href="#/perfil">Mi perfil</a> para que salga en el encabezado.</p>` : ''}`;
    return;
  }
  const h = HOJAS[tipo];
  root.innerHTML = `<h1>${h.icono} ${esc(h.nombre)}</h1>
  <p class="muted">${esc(h.desc)}. Todo es opcional: si dejas el nombre vacío, sale una línea para llenarlo a mano.</p>
  <form id="f" class="form card">
    <div class="dos"><label>Nombre del paciente<input name="paciente" autocomplete="off"></label><label>Fecha<input type="date" name="fecha" value="${hoyISO()}"></label></div>
    ${h.campos}
    <div class="dos"><label>Próxima cita<input type="date" name="proxima"></label><label>Hora<input type="time" name="hora"></label></div>
    <label>Indicación extra (opcional)<input name="nota" placeholder="Ej. traer los exámenes de sangre"></label>
  </form>
  <div class="inf-acciones"><button class="btn btn-grande btn-cta" id="pdf">Descargar PDF</button></div>
  <p class="muted peq">${esc(h.fuente)}</p>`;
  const f = root.querySelector('#f');
  root.querySelector('#pdf').onclick = async (e) => {
    const b = e.currentTarget; b.disabled = true;
    try {
      const d = formData(f);
      const blob = await generar(tipo, perfil, d);
      const quien = (d.paciente || '').trim().split(/\s+/)[0];
      await compartirArchivo(`${h.nombre.replace(/[^\wáéíóúñ]+/gi, '_')}${quien ? '_' + quien : ''}.pdf`, blob);
      registrarUso('hoja:' + tipo);
      toast('PDF listo');
    } catch (err) { toast('No se pudo generar el PDF: ' + (err?.message || err), 'error'); }
    b.disabled = false;
  };
}
