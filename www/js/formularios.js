// Formularios de la historia clínica del MSP (SNS-MSP/HCU) en versión propia de Rural360:
// se llenan solos con la ficha del paciente, la última consulta o lo que el profesional escriba o dicte,
// y se descargan en Word (.docx), Excel (.xlsx) o PDF para imprimir.
// Los campos siguen la estructura de los formularios oficiales del MSP; el diseño es propio.
import { listar, obtener, guardar } from './db.js';
import { registrarUso } from './sync.js';
import { esc, toast, hoyISO, edad, compartirArchivo } from './ui.js';
import { ordenarNota, sugerirCie } from './dictado.js';
import { zip } from './xlsx.js';
import { cargarJsPDF } from './documentos.js';

// ───────── Definición de los formularios ─────────
// Campo: [clave, etiqueta, tipo, extra]   tipo: l = línea corta (2 por fila) · L = línea completa · a = texto largo (extra = líneas)
//                                          o = una opción (extra = opciones) · c = casillas (extra = opciones)
export const FORMULARIOS = {
  '001': { n: 'Admisión y alta / egreso', g: 'adm', c: 'meo', s: [
    ['Datos de admisión', [['fecha_adm', 'Fecha de admisión', 'l'], ['seguro', 'Seguro / cobertura', 'l'], ['estado_civil', 'Estado civil', 'l'], ['instruccion', 'Nivel de instrucción', 'l'], ['ocupacion', 'Ocupación', 'l'], ['etnia', 'Autoidentificación étnica', 'l'], ['nacionalidad', 'Nacionalidad', 'l'], ['zona', 'Zona', 'o', ['Urbana', 'Rural']], ['direccion', 'Dirección de residencia', 'L'], ['telefono', 'Teléfono', 'l'], ['comunidad', 'Comunidad / barrio', 'l']]],
    ['En caso de emergencia avisar a', [['contacto', 'Nombre', 'l'], ['parentesco', 'Parentesco', 'l'], ['tel_contacto', 'Teléfono', 'l'], ['dir_contacto', 'Dirección', 'l']]],
    ['Alta / egreso', [['fecha_alta', 'Fecha de alta', 'l'], ['dias', 'Días de estancia', 'l'], ['condicion', 'Condición al egreso', 'o', ['Vivo', 'Fallecido < 48 h', 'Fallecido > 48 h']], ['tipo_alta', 'Tipo de alta', 'o', ['Definitiva', 'Transitoria', 'Voluntaria', 'Referencia']], ['dx', 'Diagnóstico de egreso (CIE-10)', 'a', 2]]],
  ] },
  '002': { n: 'Consulta externa: anamnesis y examen físico', g: 'cons', c: 'meo', s: [
    ['Motivo de consulta', [['tipo_at', 'Tipo de atención', 'o', ['Primera', 'Subsecuente']], ['motivo', 'Motivo de consulta', 'a', 2]]],
    ['Antecedentes', [['antecedentes', 'Personales (patológicos, quirúrgicos, alergias, gineco-obstétricos)', 'a', 3], ['ant_fam', 'Familiares', 'a', 2]]],
    ['Enfermedad o problema actual', [['actual', 'Cronología, localización, características, intensidad, causa aparente, síntomas asociados, evolución', 'a', 5]]],
    ['Revisión actual de órganos y sistemas', [['revision', 'Revisión por sistemas', 'a', 3]]],
    ['Signos vitales y antropometría', [['ta', 'Presión arterial (mmHg)', 'l'], ['fc', 'Frecuencia cardiaca (lpm)', 'l'], ['fr', 'Frecuencia respiratoria (rpm)', 'l'], ['temp', 'Temperatura (°C)', 'l'], ['sat', 'Saturación O₂ (%)', 'l'], ['peso', 'Peso (kg)', 'l'], ['talla', 'Talla (cm)', 'l'], ['imc', 'IMC (kg/m²)', 'l']]],
    ['Examen físico', [['examen', 'Examen físico regional y por sistemas', 'a', 5]]],
    ['Diagnóstico', [['dx', 'Diagnósticos (CIE-10) · presuntivo / definitivo', 'a', 3]]],
    ['Planes de tratamiento', [['plan', 'Diagnóstico, terapéutico y educacional', 'a', 4]]],
  ] },
  '003': { n: 'Hospitalización: anamnesis y examen físico', g: 'hosp', c: 'm', s: [
    ['Ingreso', [['servicio', 'Servicio / sala', 'l'], ['cama', 'Cama', 'l'], ['motivo', 'Motivo de ingreso', 'a', 2], ['actual', 'Enfermedad actual', 'a', 5]]],
    ['Antecedentes y revisión por sistemas', [['antecedentes', 'Antecedentes personales y familiares', 'a', 3], ['revision', 'Revisión actual de órganos y sistemas', 'a', 3]]],
    ['Signos vitales', [['ta', 'Presión arterial', 'l'], ['fc', 'Frecuencia cardiaca', 'l'], ['fr', 'Frecuencia respiratoria', 'l'], ['temp', 'Temperatura', 'l'], ['sat', 'Saturación O₂', 'l'], ['peso', 'Peso / talla', 'l']]],
    ['Examen físico y diagnóstico', [['examen', 'Examen físico', 'a', 5], ['dx', 'Diagnósticos de ingreso (CIE-10)', 'a', 3], ['plan', 'Plan de manejo', 'a', 4]]],
  ] },
  '005': { n: 'Evolución y prescripciones', g: 'hosp', c: 'me', s: [
    ['Evolución', [['servicio', 'Servicio / sala / cama', 'l'], ['dia', 'Día de estancia o control', 'l'], ['actual', 'S · Subjetivo', 'a', 3], ['examen', 'O · Objetivo (signos vitales, examen, resultados)', 'a', 3], ['dx', 'A · Análisis y diagnóstico', 'a', 3], ['plan', 'P · Plan', 'a', 3]]],
    ['Prescripciones', [['prescripcion', 'Farmacoterapia e indicaciones (medicamento, dosis, vía, frecuencia)', 'a', 6]]],
  ] },
  '006': { n: 'Epicrisis', g: 'hosp', c: 'm', s: [
    ['Estancia', [['fecha_ing', 'Fecha de ingreso', 'l'], ['fecha_alta', 'Fecha de alta', 'l'], ['actual', 'Resumen del cuadro clínico y motivo de ingreso', 'a', 4], ['evolucion', 'Evolución y complicaciones', 'a', 4], ['hallazgos', 'Hallazgos relevantes de exámenes y procedimientos', 'a', 3]]],
    ['Egreso', [['dx', 'Diagnósticos de ingreso y de egreso (CIE-10)', 'a', 3], ['tratamiento', 'Tratamiento recibido', 'a', 3], ['plan', 'Indicaciones de alta y seguimiento', 'a', 3], ['condicion', 'Condición al egreso', 'o', ['Alta', 'Referencia', 'Alta voluntaria', 'Fallecido']]]],
  ] },
  '007': { n: 'Interconsulta: solicitud e informe', g: 'cons', c: 'meo', s: [
    ['Solicitud', [['servicio', 'Servicio / especialidad consultada', 'l'], ['prioridad', 'Prioridad', 'o', ['Normal', 'Urgente']], ['actual', 'Cuadro clínico y motivo de la interconsulta', 'a', 4], ['hallazgos', 'Resultados de exámenes y tratamiento actual', 'a', 3], ['dx', 'Diagnóstico presuntivo (CIE-10)', 'a', 2], ['pregunta', 'Qué se solicita al consultor', 'a', 2]]],
    ['Informe del consultor', [['informe', 'Criterio clínico', 'a', 4], ['dx_cons', 'Diagnóstico (CIE-10)', 'a', 2], ['plan_cons', 'Plan sugerido', 'a', 3]]],
  ] },
  '008': { n: 'Emergencia', g: 'emerg', c: 'me', s: [
    ['Llegada y triaje', [['hora_llegada', 'Hora de llegada', 'l'], ['forma', 'Forma de llegada', 'o', ['Ambulatorio', 'Ambulancia', 'Otro transporte']], ['triaje', 'Prioridad (triaje)', 'o', ['Rojo', 'Naranja', 'Amarillo', 'Verde', 'Azul']], ['motivo', 'Motivo de atención', 'a', 2], ['evento', 'Accidente, violencia, intoxicación (lugar, hora, mecanismo)', 'a', 2]]],
    ['Antecedentes y enfermedad actual', [['antecedentes', 'Antecedentes, alergias y medicación habitual', 'a', 2], ['actual', 'Enfermedad actual', 'a', 4]]],
    ['Signos vitales', [['ta', 'Presión arterial', 'l'], ['fc', 'Frecuencia cardiaca', 'l'], ['fr', 'Frecuencia respiratoria', 'l'], ['temp', 'Temperatura', 'l'], ['sat', 'Saturación O₂', 'l'], ['glasgow', 'Glasgow', 'l'], ['glucemia', 'Glucemia capilar', 'l'], ['peso', 'Peso', 'l']]],
    ['Examen, diagnóstico y manejo', [['examen', 'Examen físico y lesiones', 'a', 4], ['dx', 'Diagnósticos (CIE-10)', 'a', 2], ['plan', 'Tratamiento e indicaciones', 'a', 4], ['destino', 'Destino', 'o', ['Alta', 'Observación', 'Hospitalización', 'Referencia', 'Fallecido']]]],
  ] },
  '010A': { n: 'Laboratorio clínico: solicitud', g: 'lab', c: 'meo', s: [
    ['Solicitud', [['servicio', 'Servicio que solicita', 'l'], ['prioridad', 'Prioridad', 'o', ['Rutina', 'Urgente', 'Control']], ['dx', 'Diagnóstico presuntivo (CIE-10)', 'a', 2]]],
    ['Exámenes', [['hema', 'Hematología y coagulación', 'c', ['Biometría hemática', 'Plaquetas', 'Grupo y factor', 'TP / TTP', 'VSG', 'Gota gruesa']], ['orina', 'Orina y heces', 'c', ['EMO', 'Urocultivo', 'Coproparasitario', 'Sangre oculta', 'Prueba de embarazo en orina']], ['quim', 'Química sanguínea', 'c', ['Glucosa', 'HbA1c', 'Urea', 'Creatinina', 'Ácido úrico', 'Perfil lipídico', 'TGO / TGP', 'Bilirrubinas', 'Electrolitos']], ['sero', 'Serología e inmunología', 'c', ['VIH', 'VDRL / RPR', 'Hepatitis B (HBsAg)', 'PCR', 'Beta-HCG', 'Dengue NS1 / IgM', 'TSH / T4']], ['otros', 'Otros exámenes o indicaciones (ayuno, toma de muestra)', 'a', 2]]],
  ] },
  '010B': { n: 'Laboratorio clínico: informe', g: 'lab', c: 'm', s: [
    ['Muestra', [['codigo', 'Código de muestra', 'l'], ['fecha_proc', 'Fecha de procesamiento', 'l'], ['muestra', 'Tipo de muestra', 'L']]],
    ['Resultados', [['r_hema', 'Hematología / coagulación', 'a', 4], ['r_quim', 'Química sanguínea / serología', 'a', 4], ['r_orina', 'Orina / heces / microbiología', 'a', 4], ['obs', 'Observaciones', 'a', 2]]],
  ] },
  '012A': { n: 'Imagenología: solicitud', g: 'lab', c: 'mo', s: [
    ['Estudio', [['prioridad', 'Prioridad', 'o', ['Rutina', 'Urgente', 'Portátil']], ['movil', 'El paciente', 'o', ['Camina', 'En silla o camilla', 'Embarazada']], ['modalidad', 'Modalidad', 'c', ['Radiografía', 'Ecografía', 'Tomografía', 'Resonancia', 'Mamografía', 'Panorámica dental']], ['region', 'Región, proyecciones y detalle del estudio', 'a', 2]]],
    ['Justificación', [['actual', 'Resumen clínico', 'a', 4], ['dx', 'Diagnóstico presuntivo (CIE-10)', 'a', 2]]],
  ] },
  '012B': { n: 'Imagenología: informe', g: 'lab', c: 'm', s: [
    ['Informe', [['estudio', 'Estudio realizado', 'l'], ['fecha_est', 'Fecha', 'l'], ['tecnica', 'Técnica', 'L'], ['hallazgos', 'Hallazgos', 'a', 6], ['conclusion', 'Conclusión y recomendaciones', 'a', 3]]],
  ] },
  '013A': { n: 'Anatomía patológica: solicitud', g: 'lab', c: 'mo', s: [
    ['Muestra', [['tipo_est', 'Tipo de estudio', 'o', ['Biopsia', 'Citología cervicouterina', 'Pieza quirúrgica', 'Citología de líquidos']], ['sitio', 'Sitio anatómico', 'l'], ['toma', 'Fecha y hora de toma', 'l'], ['actual', 'Resumen clínico y hallazgos', 'a', 4], ['dx', 'Diagnóstico presuntivo (CIE-10)', 'a', 2]]],
  ] },
  '013B': { n: 'Anatomía patológica: informe', g: 'lab', c: 'm', s: [
    ['Informe', [['codigo', 'Código del estudio', 'l'], ['fecha_inf', 'Fecha de emisión', 'l'], ['macro', 'Descripción macroscópica', 'a', 4], ['micro', 'Descripción microscópica', 'a', 4], ['conclusion', 'Diagnóstico anatomopatológico', 'a', 3]]],
  ] },
  '016': { n: 'Atención del recién nacido', g: 'mat', c: 'me', s: [
    ['Nacimiento', [['nacimiento', 'Fecha y hora', 'l'], ['parto', 'Tipo de parto', 'o', ['Vaginal', 'Cesárea', 'Instrumentado']], ['apgar', 'Apgar 1 / 5 min', 'l'], ['eg', 'Edad gestacional (semanas)', 'l'], ['reanimacion', 'Reanimación', 'o', ['No', 'Pasos iniciales', 'Ventilación', 'Avanzada']]]],
    ['Antropometría y cuidados', [['peso_rn', 'Peso (g)', 'l'], ['talla_rn', 'Talla (cm)', 'l'], ['pc', 'Perímetro cefálico (cm)', 'l'], ['pt', 'Perímetro torácico (cm)', 'l'], ['cuidados', 'Cuidados inmediatos', 'c', ['Apego precoz', 'Lactancia en la primera hora', 'Pinzamiento oportuno del cordón', 'Vitamina K', 'Profilaxis ocular', 'Vacuna BCG / HB']]]],
    ['Examen y destino', [['examen', 'Examen físico', 'a', 4], ['dx', 'Diagnóstico (CIE-10)', 'a', 2], ['destino', 'Destino', 'o', ['Alojamiento conjunto', 'Neonatología', 'Referencia']]]],
  ] },
  '017': { n: 'Protocolo quirúrgico', g: 'hosp', c: 'm', s: [
    ['Equipo y diagnóstico', [['cirujano', 'Cirujano y ayudantes', 'l'], ['anest', 'Anestesiólogo e instrumentista', 'l'], ['dx_pre', 'Diagnóstico preoperatorio (CIE-10)', 'a', 2], ['dx_post', 'Diagnóstico postoperatorio (CIE-10)', 'a', 2], ['operacion', 'Operación realizada y tipo de anestesia', 'a', 2]]],
    ['Procedimiento', [['tiempos', 'Hora de inicio y fin', 'L'], ['tecnica', 'Descripción de la técnica', 'a', 6], ['hallazgos', 'Hallazgos', 'a', 3], ['complicaciones', 'Complicaciones, sangrado y muestras enviadas', 'a', 2]]],
  ] },
  '018': { n: 'Evaluación preanestésica', g: 'hosp', c: 'm', s: [
    ['Valoración', [['operacion', 'Procedimiento propuesto', 'L'], ['asa', 'ASA', 'o', ['I', 'II', 'III', 'IV', 'V', 'E']], ['via_aerea', 'Vía aérea (Mallampati, apertura bucal, cuello)', 'a', 2], ['ayuno', 'Ayuno y alergias', 'a', 2], ['antecedentes', 'Antecedentes y medicación', 'a', 2], ['plan', 'Plan anestésico y premedicación', 'a', 3]]],
  ] },
  '018A': { n: 'Registro transanestésico', g: 'hosp', c: 'm', s: [
    ['Registro', [['tecnica', 'Técnica anestésica', 'l'], ['tiempos', 'Inicio anestesia / cirugía / fin', 'l'], ['monitoreo', 'Monitoreo (PA, FC, SatO₂) por horario', 'a', 6], ['farmacos', 'Fármacos, dosis y líquidos', 'a', 4], ['incidentes', 'Incidentes', 'a', 2]]],
  ] },
  '019': { n: 'Cuidados postanestésicos', g: 'hosp', c: 'me', s: [
    ['Recuperación', [['hora_ing', 'Hora de ingreso', 'l'], ['aldrete', 'Aldrete ingreso / egreso', 'l'], ['controles', 'Dolor (EVA), náuseas, vómitos, diuresis y signos vitales', 'a', 5], ['destino', 'Condición y destino', 'a', 2]]],
  ] },
  '020': { n: 'Signos vitales y balance hídrico', g: 'enf', c: 'em', s: [
    ['Signos vitales', [['servicio', 'Servicio / cama', 'l'], ['turno', 'Fecha / turno', 'l'], ['controles', 'Controles (hora · PA · FC · FR · T · SatO₂)', 'a', 8]]],
    ['Balance hídrico (mL)', [['ingresos', 'Ingresos (oral + parenteral)', 'a', 3], ['egresos', 'Egresos (diuresis, drenajes, vómito, otros)', 'a', 3], ['balance', 'Balance total y observaciones', 'a', 2]]],
  ] },
  '022': { n: 'Administración de medicamentos', g: 'enf', c: 'em', s: [
    ['Registro', [['alergias', 'Alergias conocidas', 'L'], ['meds', 'Medicamento · dosis · vía · frecuencia · horas administradas', 'a', 10], ['reacciones', 'Reacciones adversas o novedades', 'a', 2]]],
  ] },
  '024': { n: 'Consentimiento informado', g: 'cons', c: 'meo', s: [
    ['Información al paciente', [['procedimiento', 'Procedimiento propuesto', 'L'], ['dx', 'Diagnóstico que lo motiva (CIE-10)', 'L'], ['beneficios', 'Beneficios', 'a', 2], ['riesgos', 'Riesgos frecuentes y graves', 'a', 3], ['alternativas', 'Alternativas', 'a', 2], ['consecuencias', 'Consecuencias de no realizarlo', 'a', 2]]],
    ['Declaración', [['decision', 'Decisión', 'o', ['Acepto el procedimiento', 'No acepto el procedimiento', 'Revoco el consentimiento']], ['representante', 'Representante legal o testigo', 'l'], ['ced_rep', 'Cédula y parentesco', 'l'], ['firma_pac', 'Firma o huella del paciente / representante', 'a', 2]]],
  ] },
  '033': { n: 'Odontología', g: 'odo', c: 'o', s: [
    ['Motivo y anamnesis', [['motivo', 'Motivo de consulta', 'a', 2], ['actual', 'Enfermedad o problema actual', 'a', 3], ['antecedentes', 'Antecedentes personales y familiares', 'a', 2]]],
    ['Signos vitales', [['ta', 'Presión arterial', 'l'], ['fc', 'Frecuencia cardiaca', 'l'], ['fr', 'Frecuencia respiratoria', 'l'], ['temp', 'Temperatura', 'l']]],
    ['Examen del sistema estomatognático', [['examen', 'Labios, mejillas, maxilares, paladar, piso de boca, lengua, glándulas, orofaringe, ATM, ganglios', 'a', 4], ['odontograma', 'Odontograma (piezas y hallazgos)', 'a', 4], ['indices', 'Indicadores de salud bucal (IHOS, CPOD / ceod, enfermedad periodontal, maloclusión, fluorosis)', 'a', 3]]],
    ['Diagnóstico y tratamiento', [['dx', 'Diagnósticos (CIE-10)', 'a', 3], ['plan', 'Planes (diagnóstico, terapéutico, educacional)', 'a', 3], ['proc', 'Procedimientos realizados por sesión', 'a', 4]]],
  ] },
  '038': { n: 'Trabajo social', g: 'cons', c: 'me', s: [
    ['Evaluación', [['familia', 'Composición familiar y cuidador principal', 'a', 3], ['vivienda', 'Vivienda, servicios básicos e ingresos', 'a', 3], ['riesgos', 'Factores de riesgo o vulnerabilidad', 'a', 3], ['gestiones', 'Gestiones realizadas y articulación con otras instituciones', 'a', 3]]],
  ] },
  '051': { n: 'Historia clínica materna perinatal', g: 'mat', c: 'me', s: [
    ['Antecedentes obstétricos', [['formula', 'Gestas / partos / cesáreas / abortos / hijos vivos', 'L'], ['fum', 'FUM', 'l'], ['fpp', 'FPP', 'l'], ['eg', 'Edad gestacional (semanas)', 'l'], ['grupo', 'Grupo y factor', 'l'], ['score', 'Score MAMÁ y riesgo', 'L']]],
    ['Control prenatal', [['tamizajes', 'Tamizajes y vacunas', 'c', ['VIH', 'Sífilis', 'Hepatitis B', 'EMO / urocultivo', 'Hemoglobina', 'Glucosa', 'dT', 'Influenza']], ['ta', 'Presión arterial', 'l'], ['peso', 'Peso', 'l'], ['examen', 'Altura uterina, FCF, presentación, movimientos fetales, edema', 'a', 3], ['dx', 'Diagnóstico (CIE-10)', 'a', 2], ['plan', 'Plan de parto, signos de alarma y próxima cita', 'a', 3]]],
  ] },
  '053': { n: 'Referencia, derivación y contrarreferencia', g: 'cons', c: 'meo', s: [
    ['Tipo y destino', [['tipo_ref', 'Tipo', 'o', ['Referencia', 'Derivación', 'Contrarreferencia', 'Referencia inversa']], ['destino', 'Establecimiento de destino', 'L'], ['servicio', 'Servicio / especialidad', 'l'], ['prioridad', 'Prioridad', 'o', ['Emergencia', 'Urgente', 'Prioritaria', 'No prioritaria']], ['motivo', 'Motivo de la referencia', 'a', 2]]],
    ['Resumen clínico', [['actual', 'Resumen del cuadro clínico', 'a', 4], ['examen', 'Hallazgos relevantes: examen físico, signos vitales y exámenes', 'a', 3], ['ta', 'Presión arterial', 'l'], ['fc', 'Frecuencia cardiaca', 'l'], ['fr', 'Frecuencia respiratoria', 'l'], ['temp', 'Temperatura', 'l'], ['tratamiento', 'Tratamiento administrado', 'a', 2], ['dx', 'Diagnósticos (CIE-10) presuntivo / definitivo', 'a', 2]]],
  ] },
  '054': { n: 'Concentrado de laboratorio', g: 'lab', c: 'm', s: [
    ['Registro seriado', [['servicio', 'Servicio / control', 'l'], ['periodo', 'Periodo', 'l'], ['hema', 'Hematología (fecha · Hb · Hto · leucocitos · plaquetas)', 'a', 5], ['quim', 'Química y electrolitos (fecha · glucosa · urea · creatinina · Na · K)', 'a', 5]]],
  ] },
  '055': { n: 'Concentrado de exámenes especiales', g: 'lab', c: 'm', s: [
    ['Registro', [['incluidos', 'Exámenes incluidos', 'L'], ['resumen', 'Fecha · estudio · conclusión', 'a', 10]]],
  ] },
  'EPI-1': { n: 'Notificación individual de vigilancia (EPI-1)', g: 'vig', c: 'me', s: [
    ['Evento', [['clasif', 'Clasificación', 'o', ['Sospechoso', 'Probable', 'Confirmado']], ['semana', 'Semana epidemiológica', 'l'], ['evento', 'Evento / diagnóstico (CIE-10)', 'L'], ['inicio', 'Fecha de inicio de síntomas', 'l'], ['muestra', 'Toma de muestra', 'o', ['Sí', 'No']], ['actual', 'Signos, síntomas y evolución', 'a', 4], ['direccion', 'Dirección de residencia', 'L'], ['telefono', 'Teléfono', 'l']]],
  ] },
  'ANEXO-2': { n: 'Atención prehospitalaria', g: 'emerg', c: 'me', s: [
    ['Despacho y escena', [['unidad', 'Unidad móvil', 'l'], ['ficha', 'Código ECU 911', 'l'], ['lugar', 'Lugar del evento', 'L'], ['incidente', 'Tipo de incidente', 'L']]],
    ['Evaluación', [['abcde', 'Evaluación ABCDE y Glasgow', 'a', 3], ['lesiones', 'Lesiones encontradas', 'a', 3], ['vitales', 'Signos vitales (escena · traslado · entrega)', 'a', 3], ['plan', 'Procedimientos y medicación', 'a', 3], ['receptor', 'Establecimiento y responsable que recibe', 'L']]],
  ] },
};
const GRUPOS = { cons: 'Consulta, referencia y consentimiento', emerg: 'Emergencia', mat: 'Materno y recién nacido', enf: 'Enfermería', odo: 'Odontología', lab: 'Laboratorio, imagen y patología', hosp: 'Hospitalización y quirófano', adm: 'Admisión', vig: 'Vigilancia epidemiológica' };
const titulo = (k) => `Formulario ${k === 'ANEXO-2' ? 'Anexo 2' : k} · ${FORMULARIOS[k].n}`;

// ───────── Llenado automático ─────────
const nombreP = (p) => p ? `${p.nombres || ''} ${p.apellidos || ''}`.trim() : '';
const sexoTxt = (s) => ({ F: 'Mujer', M: 'Hombre', f: 'Mujer', m: 'Hombre' })[s] || s || '';
const VMAP = { TA: 'ta', FC: 'fc', FR: 'fr', T: 'temp', SatO2: 'sat', Peso: 'peso', Talla: 'talla', IMC: 'imc', Glucemia: 'glucemia' };

// Convierte un texto (dictado, nota de la última consulta o escrito a mano) en valores para los campos
export async function desdeTexto(texto, carrera = 'medicina') {
  const r = ordenarNota(texto, carrera === 'enfermeria' ? 'enfermeria' : carrera === 'odontologia' ? 'odontologia' : 'medicina');
  const s = r.sec, v = {};
  if (carrera === 'enfermeria') Object.assign(v, { actual: s.s, examen: s.o, dx: s.a, plan: [s.p, s.i].filter(Boolean).join(' '), evolucion: s.e });
  else Object.assign(v, { motivo: s.motivo, actual: s.actual, antecedentes: s.antecedentes, examen: s.examen, dx: s.dx, plan: s.plan, proc: s.proc });
  for (const [k, val] of r.vitales) if (VMAP[k]) v[VMAP[k]] = val;
  if (r.vitales.length) v.vitales = r.vitales.map(([k, x]) => `${k} ${x}`).join(' · ');
  if (r.dx) {
    try { const c = await sugerirCie(r.dx); if (c.length) v.dx = `${r.dx} (CIE-10: ${c[0].c})`; } catch { /* sin CIE local */ }
  }
  return Object.fromEntries(Object.entries(v).filter(([, x]) => x));
}

function desdePaciente(p) {
  if (!p) return {};
  const ant = [p.d_hta && 'Hipertensión arterial', p.d_dm && 'Diabetes mellitus', p.d_erc && 'Enfermedad renal crónica', p.d_cardiopatia && 'Cardiopatía'].filter(Boolean);
  return Object.fromEntries(Object.entries({
    direccion: p.direccion, telefono: p.telefono, comunidad: p.comunidad, etnia: p.d_etnia, fum: p.d_fum,
    formula: p.d_gestas ? `G${p.d_gestas || 0} P${p.d_partos || 0} C${p.d_cesareas || 0} A${p.d_abortos || 0}` : '',
    antecedentes: ant.length ? ant.join(', ') + '.' : '', zona: 'Rural',
  }).filter(([, x]) => x));
}

async function ultimaConsulta(pid) {
  const regs = (await listar('registros')).filter((r) => r.paciente_id === pid && !r.deleted && ['consulta', 'soapie'].includes(r.tipo)).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || (b.creado || b.updated_at || '').localeCompare(a.creado || a.updated_at || ''));
  return regs[0] || null;
}
const textoRegistro = (r) => r?.datos?.nota || r?.datos?.texto || '';
const cieRegistro = (r) => (r?.datos?.cie10 || []).map((c) => (typeof c === 'string' ? c : `${c.codigo || c.c || ''} ${c.desc || c.d || ''}`.trim())).filter(Boolean);

// ───────── Modelo común: lo que se imprime en Word, Excel y PDF ─────────
function marcar(tipo, ops, val) {
  const sel = tipo === 'c' ? new Set(val || []) : new Set([val]);
  return ops.map((o) => `${tipo === 'c' ? (sel.has(o) ? '[X]' : '[  ]') : (sel.has(o) ? '(X)' : '(  )')} ${o}`).join('    ');
}
export function modelo(k, perfil, p, v) {
  const F = FORMULARIOS[k], filas = [];
  const sec = (t) => filas.push({ t: 'sec', txt: t.toUpperCase() });
  const par = (a, b) => filas.push({ t: 'par', c: [a, b] });
  sec('Establecimiento');
  par(['Institución del sistema', v.institucion || 'MSP'], ['Unidad operativa', v.unidad || perfil.unidad_salud || '']);
  par(['Código UO', v.cod_uo || ''], ['Parroquia', v.parroquia || '']);
  par(['Cantón', v.canton || perfil.canton || ''], ['Provincia', v.provincia || perfil.provincia || '']);
  sec('Paciente');
  par(['Apellidos', v.apellidos || ''], ['Nombres', v.nombres || '']);
  par(['Cédula', v.cedula || ''], ['N.° de historia clínica', v.hcu || '']);
  par(['Sexo', v.sexo || ''], ['Edad', v.edad || '']);
  par(['Fecha', v.fecha || ''], ['Hora', v.hora || '']);
  for (const [st, campos] of F.s) {
    sec(st);
    let pend = null;
    for (const [key, lab, tipo, extra] of campos) {
      const val = tipo === 'o' || tipo === 'c' ? marcar(tipo, extra, v[key]) : (v[key] || '');
      if (tipo === 'l') { if (pend) { par(pend, [lab, val]); pend = null; } else pend = [lab, val]; continue; }
      if (pend) { par(pend, ['', '']); pend = null; }
      filas.push({ t: 'full', lab, val, lineas: tipo === 'a' ? extra : 1 });
    }
    if (pend) par(pend, ['', '']);
  }
  sec('Profesional responsable');
  const cargo = { medicina: 'Médico/a de salud rural', enfermeria: 'Enfermero/a de salud rural', odontologia: 'Odontólogo/a de salud rural' }[perfil.carrera] || 'Profesional de salud rural';
  par(['Nombre', perfil.nombre || ''], ['Cargo', cargo]);
  par(['Cédula / registro', [perfil.cedula, perfil.registro_profesional].filter(Boolean).join(' · ')], ['Firma y sello', '']);
  return { titulo: titulo(k), codigo: `SNS-MSP / HCU-form. ${k}`, filas };
}

// ───────── Word (.docx) ─────────
const x = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const enc = new TextEncoder();
const runs = (t, { b = false, sz = 18, color = '0F172A' } = {}) => String(t ?? '').split('\n').map((l, i) => `<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>${b ? '<w:b/>' : ''}<w:color w:val="${color}"/><w:sz w:val="${sz}"/></w:rPr>${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${x(l)}</w:t></w:r>`).join('');
const parr = (t, o = {}, jc = '') => `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/>${jc ? `<w:jc w:val="${jc}"/>` : ''}</w:pPr>${runs(t, o)}</w:p>`;
export function docx(M) {
  const ANCHO = [1950, 3150, 1950, 3150], total = 10200;
  const celda = (cont, w, { span = 1, fill = '', alto = 0 } = {}) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : ''}</w:tcPr>${cont}</w:tc>`;
  const fila = (cells, alto = 0) => `<w:tr><w:trPr><w:cantSplit/>${alto ? `<w:trHeight w:val="${alto}"/>` : ''}</w:trPr>${cells}</w:tr>`;
  const rows = M.filas.map((f) => {
    if (f.t === 'sec') return fila(celda(parr(f.txt, { b: true, sz: 17, color: 'FFFFFF' }), total, { span: 4, fill: '003D8F' }));
    if (f.t === 'par') return fila(f.c.map(([l, v], i) => celda(parr(l, { b: true, sz: 15, color: '475569' }), ANCHO[i * 2], { fill: 'F1F5F9' }) + celda(parr(v, { sz: 18 }), ANCHO[i * 2 + 1])).join(''), 380);
    return fila(celda(parr(f.lab, { b: true, sz: 15, color: '475569' }) + parr(f.val, { sz: 18 }), total, { span: 4 }), 220 + f.lineas * 260);
  }).join('');
  const borde = (n) => `<w:${n} w:val="single" w:sz="4" w:space="0" w:color="94A3B8"/>`;
  const body = `${parr(M.codigo, { sz: 14, color: '64748B' }, 'right')}${parr('MINISTERIO DE SALUD PÚBLICA', { b: true, sz: 20, color: '003D8F' }, 'center')}${parr(M.titulo.toUpperCase(), { b: true, sz: 24 }, 'center')}<w:p/>
<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(borde).join('')}</w:tblBorders><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr>
<w:tblGrid>${ANCHO.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows}</w:tbl>
${parr('Documento generado con Rural360 Meducators. Formato de trabajo basado en la estructura de los formularios del MSP.', { sz: 13, color: '94A3B8' })}
<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="720" w:right="850" w:bottom="720" w:left="850" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr>`;
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`;
  const A = (nombre, s) => ({ nombre, datos: enc.encode(s) });
  return zip([
    A('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
    A('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    A('word/document.xml', doc),
  ], 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}

// ───────── Excel (.xlsx) ─────────
export function xlsxForm(M) {
  const col = 'ABCD';
  let r = 0; const rows = [], merges = [];
  const c = (ref, v, s) => `<c r="${ref}" t="inlineStr" s="${s}"><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  const add = (cells, ht) => { r++; rows.push(`<row r="${r}"${ht ? ` ht="${ht}" customHeight="1"` : ''}>${cells(r)}</row>`); };
  add((n) => c(`A${n}`, 'MINISTERIO DE SALUD PÚBLICA', 1) + c(`D${n}`, M.codigo, 6), 20); merges.push(`A${r}:C${r}`);
  add((n) => c(`A${n}`, M.titulo.toUpperCase(), 2), 24); merges.push(`A${r}:D${r}`);
  for (const f of M.filas) {
    if (f.t === 'sec') { add((n) => c(`A${n}`, f.txt, 3) + ['B', 'C', 'D'].map((l) => c(`${l}${n}`, '', 3)).join(''), 18); merges.push(`A${r}:D${r}`); continue; }
    if (f.t === 'par') { add((n) => f.c.map(([l, v], i) => c(`${col[i * 2]}${n}`, l, 4) + c(`${col[i * 2 + 1]}${n}`, v, 5)).join(''), 22); continue; }
    add((n) => c(`A${n}`, f.lab, 4) + ['B', 'C', 'D'].map((l) => c(`${l}${n}`, '', 4)).join(''), 16); merges.push(`A${r}:D${r}`);
    const lineas = Math.max(f.lineas, Math.ceil(String(f.val).length / 95) + String(f.val).split('\n').length - 1);
    add((n) => c(`A${n}`, f.val, 5) + ['B', 'C', 'D'].map((l) => c(`${l}${n}`, '', 5)).join(''), Math.max(18, lineas * 14)); merges.push(`A${r}:D${r}`);
  }
  add((n) => c(`A${n}`, 'Generado con Rural360 Meducators. Formato de trabajo basado en la estructura de los formularios del MSP.', 6)); merges.push(`A${r}:D${r}`);
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews>
<cols><col min="1" max="1" width="22" customWidth="1"/><col min="2" max="2" width="34" customWidth="1"/><col min="3" max="3" width="22" customWidth="1"/><col min="4" max="4" width="34" customWidth="1"/></cols>
<sheetData>${rows.join('')}</sheetData><mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>
<printOptions horizontalCentered="1"/><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/></worksheet>`;
  const b = '<border><left style="thin"><color rgb="FF94A3B8"/></left><right style="thin"><color rgb="FF94A3B8"/></right><top style="thin"><color rgb="FF94A3B8"/></top><bottom style="thin"><color rgb="FF94A3B8"/></bottom><diagonal/></border>';
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="6"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FF003D8F"/><name val="Arial"/></font><font><b/><sz val="13"/><name val="Arial"/></font><font><b/><sz val="9"/><color rgb="FFFFFFFF"/><name val="Arial"/></font><font><b/><sz val="8"/><color rgb="FF475569"/><name val="Arial"/></font><font><sz val="7"/><color rgb="FF64748B"/><name val="Arial"/></font></fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF003D8F"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/></patternFill></fill></fills>
<borders count="2"><border/>${b}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="4" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="right"/></xf></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const A = (nombre, s) => ({ nombre, datos: enc.encode(s) });
  const hoja = M.codigo.replace(/[^A-Za-z0-9 -]/g, '').slice(-20).trim() || 'Formulario';
  return zip([
    A('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'),
    A('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    A('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${x(hoja)}" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm.Print_Area" localSheetId="0">'${x(hoja)}'!$A$1:$D$${r}</definedName></definedNames></workbook>`),
    A('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'),
    A('xl/styles.xml', styles),
    A('xl/worksheets/sheet1.xml', sheet),
  ]);
}

// ───────── PDF ─────────
export async function pdfForm(M) {
  const { jsPDF } = await cargarJsPDF();
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, H = 297, m = 12, ancho = W - 2 * m, col = [ancho * 0.19, ancho * 0.31, ancho * 0.19, ancho * 0.31];
  const limpio = (t) => String(t ?? '').replace(/[≥]/g, '>=').replace(/[≤]/g, '<=').replace(/→/g, '->').replace(/₂/g, '2');
  let y = m;
  const cab = () => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(7); doc.setTextColor(100, 116, 139); doc.text(M.codigo, W - m, m, { align: 'right' });
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(0, 61, 143); doc.text('MINISTERIO DE SALUD PÚBLICA', W / 2, m + 4, { align: 'center' });
    doc.setFontSize(12); doc.setTextColor(15, 23, 42); doc.text(doc.splitTextToSize(limpio(M.titulo.toUpperCase()), ancho), W / 2, m + 10, { align: 'center' });
    y = m + 16;
  };
  const salto = (h) => { if (y + h > H - m - 6) { doc.addPage(); cab(); } };
  const lineas = (t, w, tam) => { doc.setFontSize(tam); return doc.splitTextToSize(limpio(t), w - 3); };
  cab();
  doc.setDrawColor(148, 163, 184); doc.setLineWidth(0.2);
  for (const f of M.filas) {
    if (f.t === 'sec') { salto(12); doc.setFillColor(0, 61, 143); doc.rect(m, y, ancho, 5, 'FD'); doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(255, 255, 255); doc.text(f.txt, m + 1.5, y + 3.6); y += 5; continue; }
    if (f.t === 'par') {
      const ls = f.c.flatMap(([l, v], i) => [lineas(l, col[i * 2], 6.5), lineas(v, col[i * 2 + 1], 8.5)]);
      const h = Math.max(6, ...ls.map((l, i) => (l.length * (i % 2 ? 3.5 : 2.8)) + 2.2));
      salto(h); let xx = m;
      ls.forEach((l, i) => {
        if (i % 2 === 0) { doc.setFillColor(241, 245, 249); doc.rect(xx, y, col[i], h, 'FD'); doc.setFont('helvetica', 'bold'); doc.setFontSize(6.5); doc.setTextColor(71, 85, 105); }
        else { doc.rect(xx, y, col[i], h); doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(15, 23, 42); }
        doc.text(l, xx + 1.5, y + (i % 2 ? 3.8 : 3.2)); xx += col[i];
      });
      y += h; continue;
    }
    const le = lineas(f.lab, ancho, 6.5), lv = lineas(f.val, ancho, 8.5);
    const h = Math.max(le.length * 2.8 + 1.5 + f.lineas * 4.2, le.length * 2.8 + 2.5 + lv.length * 3.6);
    if (h > H - 2 * m - 30) {   // texto muy largo: se parte en varias páginas
      salto(12); doc.setFont('helvetica', 'bold'); doc.setFontSize(6.5); doc.setTextColor(71, 85, 105); doc.text(le, m + 1.5, y + 3); y += le.length * 2.8 + 2;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(15, 23, 42);
      for (const l of lv) { salto(4); doc.text(l, m + 1.5, y + 3); y += 3.6; }
      y += 1.5; continue;
    }
    salto(h); doc.rect(m, y, ancho, h);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(6.5); doc.setTextColor(71, 85, 105); doc.text(le, m + 1.5, y + 3);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(15, 23, 42); doc.text(lv, m + 1.5, y + 3 + le.length * 2.8 + 0.8);
    y += h;
  }
  doc.setFontSize(6.5); doc.setTextColor(148, 163, 184); salto(6); doc.text('Generado con Rural360 Meducators. Formato de trabajo basado en la estructura de los formularios del MSP.', m, y + 4);
  return doc.output('blob');
}

// ───────── Vistas ─────────
const RECOM = { medicina: ['002', '053', '010A', '024', '008', '051', 'EPI-1'], enfermeria: ['020', '022', '005', '016', '053', 'EPI-1'], odontologia: ['033', '053', '024', '012A', '010A'] };

export async function vistaFormularios(root, ctx, params) {
  registrarUso('formularios');
  const carrera = ctx.perfil?.carrera || 'medicina', pid = params.get('paciente') || '';
  const q = (params.get('q') || '').toLowerCase();
  const tarjeta = (k) => `<a class="herr listo" href="#/formulario?f=${k}${pid ? '&paciente=' + pid : ''}"><b>${k === 'ANEXO-2' ? 'Anexo 2' : k}</b><span>${esc(FORMULARIOS[k].n)}</span></a>`;
  const todos = Object.keys(FORMULARIOS);
  const recom = (RECOM[carrera] || []).filter((k) => FORMULARIOS[k]);
  const filtro = (k) => !q || (k + ' ' + FORMULARIOS[k].n).toLowerCase().includes(q);
  root.innerHTML = `<h1>📑 Formularios MSP</h1>
    <p class="muted peq">Se llenan solos con la ficha del paciente, su última consulta o lo que escribas o dictes. Los descargas en <b>Word</b>, <b>Excel</b> o <b>PDF</b> para imprimir.</p>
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
    hora: `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`,
    ...desdePaciente(p),
  };
  const campo = ([key, lab, tipo, extra]) => {
    if (tipo === 'o') return `<label>${esc(lab)}<select name="${key}"><option value=""></option>${extra.map((o) => `<option>${esc(o)}</option>`).join('')}</select></label>`;
    if (tipo === 'c') return `<fieldset class="fm-checks"><legend>${esc(lab)}</legend>${extra.map((o) => `<label class="check"><input type="checkbox" name="${key}" value="${esc(o)}"> ${esc(o)}</label>`).join('')}</fieldset>`;
    if (tipo === 'a') return `<label>${esc(lab)}<textarea name="${key}" rows="${Math.min(6, Math.max(2, extra))}"></textarea></label>`;
    return `<label ${tipo === 'L' ? 'class="fm-full"' : ''}>${esc(lab)}<input name="${key}"></label>`;
  };
  root.innerHTML = `<a href="#/formularios${pid ? '?paciente=' + pid : ''}" class="volver">← Formularios</a>
    <h1>📑 ${esc(titulo(k))}</h1>
    <form id="ff" class="form" novalidate>
      <label>Paciente<select id="pac"><option value="">Escribir datos a mano</option>${pacientes.map((x) => `<option value="${x.id}" ${x.id === pid ? 'selected' : ''}>${esc(x.apellidos || '')} ${esc(x.nombres || '')}</option>`).join('')}</select></label>
      <div class="card fm-auto">
        <b>✍️ Llénalo con lo que escribas o dictes</b>
        <p class="peq muted">Ej.: "Motivo de consulta dolor de garganta. Enfermedad actual cuadro de 3 días de evolución… Presión 120/80, frecuencia cardiaca 88, temperatura 38,5. Al examen amígdalas hipertróficas con exudado. Diagnóstico faringoamigdalitis aguda. Plan amoxicilina…"</p>
        <textarea id="redaccion" rows="4" placeholder="Escribe o toca el micrófono para dictar lo del paciente"></textarea>
        <div class="fm-bts"><button type="button" class="btn btn-cta" id="llenar">Llenar formulario</button>${ult ? `<button type="button" class="btn btn-borde" id="ultima">Usar la última consulta (${esc((ult.fecha || '').split('-').reverse().join('/'))})</button>` : ''}</div>
      </div>
      <details class="fm-sec" open><summary>Establecimiento y paciente</summary>
        <div class="dos"><label>Unidad operativa<input name="unidad"></label><label>Código UO<input name="cod_uo"></label></div>
        <div class="dos"><label>Parroquia<input name="parroquia"></label><label>Cantón<input name="canton"></label></div>
        <label>Provincia<input name="provincia"></label>
        <div class="dos"><label>Apellidos<input name="apellidos"></label><label>Nombres<input name="nombres"></label></div>
        <div class="dos"><label>Cédula<input name="cedula" inputmode="numeric"></label><label>N.° historia clínica<input name="hcu"></label></div>
        <div class="dos"><label>Sexo<input name="sexo"></label><label>Edad<input name="edad"></label></div>
        <div class="dos"><label>Fecha<input name="fecha"></label><label>Hora<input name="hora"></label></div>
      </details>
      ${F.s.map(([st, campos]) => `<details class="fm-sec" open><summary>${esc(st)}</summary><div class="fm-grid">${campos.map(campo).join('')}</div></details>`).join('')}
      <div class="fm-desc">
        <button type="button" class="btn btn-grande" data-fmt="docx">📝 Word</button>
        <button type="button" class="btn btn-grande" data-fmt="xlsx">📊 Excel</button>
        <button type="button" class="btn btn-grande" data-fmt="pdf">📄 PDF</button>
      </div>
      <p class="peq muted">Revisa los datos antes de imprimir. El formato sigue la estructura de los formularios del MSP; si tu unidad exige el formulario oficial impreso, úsalo para copiar.</p>
    </form>`;
  const f = root.querySelector('#ff');
  const poner = (v, soloVacios = false) => {
    for (const [key, val] of Object.entries(v)) {
      const els = f.querySelectorAll(`[name="${key}"]`);
      if (!els.length || val == null || val === '') continue;
      if (els[0].type === 'checkbox') { const set = new Set([].concat(val)); els.forEach((e) => { if (set.has(e.value)) e.checked = true; }); continue; }
      const e = els[0];
      if (soloVacios && e.value) continue;
      if (e.tagName === 'SELECT') { if ([...e.options].some((o) => o.value === val)) e.value = val; continue; }
      e.value = val;
    }
  };
  poner(base);
  root.querySelector('#pac').onchange = (e) => ctx.navegar(`#/formulario?f=${k}${e.target.value ? '&paciente=' + e.target.value : ''}`, true);
  root.querySelector('#llenar').onclick = async () => {
    const t = root.querySelector('#redaccion').value.trim();
    if (!t) return toast('Escribe o dicta primero lo del paciente', 'error');
    const v = await desdeTexto(t, carrera);
    poner(v); toast(`Listo: ${Object.keys(v).length} campos llenados. Revisa y descarga.`);
  };
  root.querySelector('#ultima')?.addEventListener('click', async () => {
    const v = await desdeTexto(textoRegistro(ult), ult.tipo === 'soapie' ? 'enfermeria' : carrera);
    const cies = cieRegistro(ult);
    if (cies.length) v.dx = [v.dx?.replace(/\s*\(CIE-10:[^)]*\)/, ''), `CIE-10: ${cies.join(', ')}`].filter(Boolean).join(' · ');
    poner(v); toast('Formulario llenado con la última consulta');
  });
  const leer = () => {
    const v = {};
    for (const e of f.querySelectorAll('[name]')) {
      if (e.type === 'checkbox') { (v[e.name] ||= []); if (e.checked) v[e.name].push(e.value); }
      else v[e.name] = e.value.trim();
    }
    return v;
  };
  root.querySelectorAll('[data-fmt]').forEach((b) => b.onclick = async () => {
    const v = leer(), M = modelo(k, perfil, p, v), fmt = b.dataset.fmt;
    const nom = `MSP_${k}_${(v.apellidos || 'paciente').split(' ')[0]}_${hoyISO()}`.replace(/[^\w.-]+/g, '_');
    try {
      b.disabled = true;
      const blob = fmt === 'docx' ? docx(M) : fmt === 'xlsx' ? xlsxForm(M) : await pdfForm(M);
      await compartirArchivo(`${nom}.${fmt}`, blob);
      if (p) await guardar('registros', { paciente_id: p.id, tipo: 'documento', fecha: hoyISO(), datos: { documento: 'form-' + k, resumen: titulo(k), cie: v.dx || '' } });
      toast('Formulario listo');
    } catch (e) { console.error(e); toast('No se pudo generar el archivo', 'error'); }
    finally { b.disabled = false; }
  });
}
