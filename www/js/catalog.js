// Catálogo de herramientas de Rural360. estado: 'listo' (tiene ruta) | 'pronto' (en desarrollo)
// carreras: null = todas · ['medicina','enfermeria','odontologia']
const M = 'medicina', E = 'enfermeria', O = 'odontologia';

export const CARRERAS = {
  medicina: { nombre: 'Medicina', icono: '🩺' },
  enfermeria: { nombre: 'Enfermería', icono: '💉' },
  odontologia: { nombre: 'Odontología', icono: '🦷' },
};

export const CATEGORIAS = [
  { id: 'midia', nombre: 'Mi día', color: '#0ea5e9', icono: '📅', items: [
    { id: 'agenda', nombre: 'Agenda', desc: 'Citas y controles: cumplido / no asistió', estado: 'listo', ruta: '#/agenda' },
    { id: 'bitacora', nombre: 'Bitácora diaria', desc: 'Lo que hiciste hoy, en segundos', estado: 'listo', ruta: '#/bitacora' },
    { id: 'produccion', nombre: 'Producción mensual', desc: 'Se arma sola con tu agenda y bitácora', estado: 'listo', ruta: '#/produccion' },
    { id: 'countdown', nombre: 'Countdown del rural', desc: 'Días, viernes y % completado', estado: 'listo', ruta: '#/inicio' },
    { id: 'alertas', nombre: 'Alertas al celular', desc: 'Pacientes que no llegaron a su vacuna o control', estado: 'listo', ruta: '#/alertas' },
    { id: 'turnos', nombre: 'Turnos y guardias', desc: 'Calendario con recordatorio', estado: 'pronto' },
  ]},
  { id: 'peldi', nombre: 'PELDI', color: '#16a34a', icono: '🌱', items: [
    { id: 'peldi-panel', nombre: 'Panel PELDI', desc: 'Embarazadas y menores de 2 años con semáforo de paquete completo', estado: 'listo', ruta: '#/peldi' },
    { id: 'peldi-embarazada', nombre: 'Seguimiento de embarazada', desc: 'Captación, controles, hierro + ácido fólico, Hb', estado: 'listo', ruta: '#/peldi?tab=gestantes' },
    { id: 'peldi-nino', nombre: 'Seguimiento niño < 2 años', desc: 'Crecimiento, vacunas, micronutrientes, lactancia, Registro Civil', estado: 'listo', ruta: '#/peldi?tab=ninos' },
    { id: 'peldi-matriz', nombre: 'Matriz PELDI para el distrito', desc: 'Exporta a Excel desde el panel (⬇️ Matriz)', estado: 'listo', ruta: '#/peldi' },
  ]},
  { id: 'pacientes', nombre: 'Pacientes y captación', color: '#6366f1', icono: '👥', items: [
    { id: 'pacientes', nombre: 'Mis pacientes', desc: 'Ficha, grupos prioritarios, historial', estado: 'listo', ruta: '#/pacientes' },
    { id: 'embarazadas', nombre: 'Embarazadas', desc: 'Captación y 8 contactos prenatales', estado: 'listo', ruta: '#/peldi?tab=gestantes' },
    { id: 'nino-sano', nombre: 'Niño sano', desc: 'Controles 0–15 años', estado: 'listo', ruta: '#/peldi?tab=ninos' },
    { id: 'ecnt', nombre: 'ECNT', desc: 'HTA (protocolo HEARTS) y diabetes: metas, control mensual y exámenes', estado: 'listo', ruta: '#/programas?p=ecnt' },
    { id: 'tamizajes', nombre: 'Tamizajes', desc: 'Prueba de VPH (30–65 años); neonatales dentro de PELDI', estado: 'listo', ruta: '#/programas?p=tamizaje' },
    { id: 'adulto-mayor', nombre: 'Adulto mayor', desc: 'Barthel, Lawton, caídas e influenza cada año', estado: 'listo', ruta: '#/programas?p=am' },
    { id: 'planificacion', nombre: 'Planificación familiar', desc: 'Método y próxima dosis con alerta', estado: 'listo', ruta: '#/programas?p=pf' },
    { id: 'tb', nombre: 'Tuberculosis', desc: 'Dosis observadas con un toque, baciloscopias y contactos', estado: 'listo', ruta: '#/programas?p=tb' },
    { id: 'mapa-pacientes', nombre: 'Mapa de mis pacientes', desc: 'Mapa parlante por riesgo', estado: 'pronto' },
  ]},
  { id: 'documentos', nombre: 'Documentos y generadores', color: '#2563eb', icono: '📄', items: [
    { id: 'recetas', nombre: 'Recetas', desc: 'PDF con cantidad en letras, listo para WhatsApp', estado: 'listo', ruta: '#/doc?t=receta' },
    { id: 'certificados', nombre: 'Certificados médicos', desc: 'De atención o con reposo, en PDF', estado: 'listo', ruta: '#/doc?t=certificado' },
    { id: 'f053', nombre: 'Referencia (053)', desc: 'Datos completos para la referencia', estado: 'listo', ruta: '#/doc?t=referencia' },
    { id: 'f010', nombre: 'Pedido de exámenes', desc: 'Con perfiles: prenatal, ECNT, TB, febril', estado: 'listo', ruta: '#/doc?t=examenes' },
    { id: 'plantillas', nombre: 'Plantillas de historia clínica', desc: '19 plantillas del curso, se llenan con los datos del paciente', estado: 'listo', ruta: '#/plantillas' },
    { id: 'informes', nombre: 'Informes del rural', desc: 'Mensual, trimestral y final', estado: 'pronto' },
    { id: 'tramites', nombre: 'Trámites', desc: 'Oficios, permisos, vacaciones', estado: 'pronto' },
    { id: 'matrices', nombre: 'Matrices de seguimiento', desc: 'Excel por grupo', estado: 'pronto' },
    { id: 'consentimientos', nombre: 'Consentimientos informados', desc: '', estado: 'pronto' },
    { id: 'asis', nombre: 'ASIS automático', desc: 'Pirámide, dispensarización, componentes y morbilidad con tus fichas', estado: 'listo', ruta: '#/asis' },
    { id: 'kardex', nombre: 'Kárdex de medicación', desc: 'Órdenes, horarios del día y administración con un toque', estado: 'listo', ruta: '#/enfermeria?tab=kardex', carreras: [E, M] },
    { id: 'soapie', nombre: 'Notas de enfermería SOAPIE', desc: 'Con signos vitales, listas para copiar', estado: 'listo', ruta: '#/enfermeria?tab=soapie', carreras: [E, M] },
  ]},
  { id: 'buscadores', nombre: 'Buscadores y fármacos', color: '#7c3aed', icono: '🔎', items: [
    { id: 'cie10', nombre: 'Buscador CIE-10', desc: '14 484 códigos sin internet, favoritos y copiar con un toque', estado: 'listo', ruta: '#/cie10' },
    { id: 'cie10-obl', nombre: 'Notificación obligatoria', desc: 'CIE-10 de reporte obligatorio', estado: 'pronto' },
    { id: 'vademecum', nombre: 'Vademécum clínico', desc: 'Adultos y niños, embarazo', estado: 'pronto' },
    { id: 'cnmb', nombre: 'CNMB', desc: 'Cuadro Nacional de Medicamentos Básicos', estado: 'pronto' },
    { id: 'interacciones', nombre: 'Interacciones', desc: '', estado: 'pronto' },
  ]},
  { id: 'calculadoras', nombre: 'Calculadoras', color: '#9333ea', icono: '🧮', items: [
    { id: 'imc', nombre: 'IMC', desc: 'Clasificación OMS', estado: 'listo', ruta: '#/calc?c=imc' },
    { id: 'tfg', nombre: 'Filtrado glomerular', desc: 'CKD-EPI 2021 y Cockcroft-Gault', estado: 'listo', ruta: '#/calc?c=tfg' },
    { id: 'hearts', nombre: 'Riesgo CV HEARTS', desc: 'OMS/OPS, el que usa el MSP', estado: 'pronto' },
    { id: 'goteo', nombre: 'Goteo IV', desc: 'Macro y microgotero', estado: 'listo', ruta: '#/calc?c=goteo' },
    { id: 'diluciones', nombre: 'Diluciones', desc: 'C1V1 = C2V2, calcula el dato que falte', estado: 'listo', ruta: '#/escala?id=diluciones' },
    { id: 'balance', nombre: 'Balance hídrico', desc: 'Con pérdidas insensibles y diuresis horaria', estado: 'listo', ruta: '#/escala?id=balance' },
    { id: 'insulina', nombre: 'Esquema de insulina', desc: '', estado: 'pronto' },
  ]},
  { id: 'pediatria', nombre: 'Pediatría', color: '#ea580c', icono: '👶', items: [
    { id: 'check-ped', nombre: 'Checklist de niño sano', desc: 'Por edad, del RN a la adolescencia', estado: 'listo', ruta: '#/checklist?tab=ped' },
    { id: 'dosis-ped', nombre: 'Dosis pediátricas', desc: 'mg y mL por peso e indicación', estado: 'listo', ruta: '#/escala?id=dosis' },
    { id: 'aiepi', nombre: 'Consulta AIEPI guiada', desc: '2 meses a < 5 años: clasifica, trata y calcula dosis (MSP 2017)', estado: 'listo', ruta: '#/aiepi' },
    { id: 'rehidratacion', nombre: 'Rehidratación A/B/C', desc: 'Volúmenes OMS por peso y edad', estado: 'listo', ruta: '#/escala?id=rehidratacion' },
    { id: 'nutricional', nombre: 'Estado nutricional', desc: 'Puntaje z y curvas OMS de 0 a 5 años', estado: 'listo', ruta: '#/crecimiento' },
    { id: 'holliday', nombre: 'Holliday-Segar', desc: '', estado: 'listo', ruta: '#/calc?c=holliday' },
    { id: 'ictericia', nombre: 'Ictericia neonatal', desc: '', estado: 'pronto' },
  ]},
  { id: 'obstetricia', nombre: 'Obstetricia', color: '#db2777', icono: '🤰', items: [
    { id: 'check-pren', nombre: 'Checklist de control prenatal', desc: 'Captación, trimestres y puerperio', estado: 'listo', ruta: '#/checklist?tab=prenatal' },
    { id: 'preeclampsia', nombre: 'Riesgo de preeclampsia', desc: 'ASA y calcio, desde la ficha de la gestante', estado: 'listo', ruta: '#/peldi?tab=gestantes' },
    { id: 'fpp', nombre: 'FPP y edad gestacional', desc: '', estado: 'listo', ruta: '#/calc?c=fpp' },
    { id: 'prenatal', nombre: 'Plan de controles prenatales', desc: '8 contactos con fechas', estado: 'listo', ruta: '#/calc?c=fpp' },
    { id: 'score-mama', nombre: 'Score MAMÁ 2025', desc: 'Puntaje y pasos a seguir según el protocolo 2025', estado: 'listo', ruta: '#/scoremama' },
    { id: 'claves', nombre: 'Claves obstétricas 2025', desc: 'Roja, azul y amarilla con dosis del protocolo', estado: 'listo', ruta: '#/claves' },
    { id: 'riesgo-obs', nombre: 'Riesgo obstétrico', desc: '', estado: 'pronto' },
    { id: 'elegibilidad', nombre: 'Criterios de elegibilidad OMS', desc: 'Anticoncepción', estado: 'pronto' },
  ]},
  { id: 'vacunas', nombre: 'Vacunación', color: '#15803d', icono: '💉', items: [
    { id: 'esquema', nombre: 'Esquema oficial vigente', desc: '', estado: 'listo', ruta: '#/vacunas?tab=esquema' },
    { id: 'tarjetero', nombre: 'Tarjetero digital', desc: 'Próxima dosis y aviso de inasistencia', estado: 'listo', ruta: '#/vacunas' },
    { id: 'tardia', nombre: 'Puesta al día / vacunación tardía', desc: 'Qué puede recibir hoy según edad e intervalos (Manual MSP 2026)', estado: 'listo', ruta: '#/inmuno?tab=aldia' },
    { id: 'fichas-vac', nombre: 'Fichas técnicas de vacunas', desc: 'Vía, sitio, aguja, esquema y frasco abierto', estado: 'listo', ruta: '#/inmuno?tab=fichas' },
    { id: 'cadena-frio', nombre: 'Cadena de frío', desc: 'Temperatura mañana y tarde con alerta y Excel mensual', estado: 'listo', ruta: '#/inmuno?tab=frio' },
    { id: 'frasco', nombre: 'Frasco abierto', desc: 'Hasta cuándo puedes usar el frasco', estado: 'listo', ruta: '#/inmuno?tab=frasco' },
  ]},
  { id: 'enfermeria', nombre: 'Enfermería', color: '#0891b2', icono: '🩹', items: [
    { id: 'pae', nombre: 'Proceso de atención (PAE)', desc: 'Valoración por patrones de Gordon, diagnósticos PES, NOC y NIC', estado: 'listo', ruta: '#/enfermeria?tab=pae', carreras: [E] },
    { id: 'kardex-e', nombre: 'Kárdex y SOAPIE', desc: 'Medicación del día y notas de enfermería', estado: 'listo', ruta: '#/enfermeria?tab=kardex', carreras: [E] },
    { id: 'puesta-dia-e', nombre: 'Puesta al día de vacunas', desc: 'Esquema atrasado por edad', estado: 'listo', ruta: '#/inmuno?tab=aldia', carreras: [E] },
    { id: 'braden', nombre: 'Braden / Norton / Downton', desc: 'Úlceras por presión y caídas', estado: 'listo', ruta: '#/escalas?q=enfermer', carreras: [E, M] },
    { id: 'signos', nombre: 'Signos vitales por edad', desc: 'Rangos normales e hipotensión', estado: 'listo', ruta: '#/escala?id=vitales' },
  ]},
  { id: 'odontologia', nombre: 'Odontología', color: '#b45309', icono: '🦷', items: [
    { id: 'odontograma', nombre: 'Odontograma + 033', desc: 'CPOD/ceod automático e higiene oral simplificada', estado: 'listo', ruta: '#/odonto?tab=odontograma', carreras: [O] },
    { id: 'anest-dental', nombre: 'Anestésicos dentales', desc: 'Máximo de cartuchos por peso', estado: 'listo', ruta: '#/odonto?tab=anestesia', carreras: [O] },
    { id: 'preventivo', nombre: 'Calendario preventivo dental', desc: 'Flúor barniz, profilaxis y sellantes, agendados', estado: 'listo', ruta: '#/odonto?tab=preventivo', carreras: [O] },
    { id: 'proc-odonto', nombre: 'Procedimientos odontológicos', desc: 'Registra la atención en un toque', estado: 'listo', ruta: '#/odonto?tab=proc', carreras: [O] },
    { id: 'prod-odonto', nombre: 'Producción odontológica', desc: 'Mensual con CPOD, ceod e IHOS promedio', estado: 'listo', ruta: '#/odonto?tab=produccion', carreras: [O] },
  ]},
  { id: 'urgencias', nombre: 'Urgencias rurales', color: '#dc2626', icono: '🚑', items: [
    { id: 'ofidismo', nombre: 'Mordedura de serpiente', desc: '', estado: 'pronto' },
    { id: 'rabia', nombre: 'Profilaxis antirrábica', desc: '', estado: 'pronto' },
    { id: 'organofosforados', nombre: 'Intoxicación por organofosforados', desc: '', estado: 'pronto' },
    { id: 'dengue', nombre: 'Dengue', desc: 'Clasificación y manejo', estado: 'pronto' },
  ]},
  { id: 'escalas', nombre: 'Escalas clínicas', color: '#be123c', icono: '📊', items: [
    { id: 'escalas', nombre: 'Escalas clínicas', desc: 'Glasgow, NEWS2, qSOFA, APGAR, Barthel, PHQ-9, Edimburgo… guardadas en la ficha', estado: 'listo', ruta: '#/escalas' },
    { id: 'news2', nombre: 'NEWS2', desc: 'Alerta temprana en adultos', estado: 'listo', ruta: '#/escala?id=news2' },
    { id: 'salud-mental', nombre: 'PHQ-9 / GAD-7 / Edimburgo', desc: 'Tamizaje de depresión y ansiedad', estado: 'listo', ruta: '#/escalas?q=salud' },
  ]},
  { id: 'rural', nombre: 'Año rural', color: '#65a30d', icono: '📍', items: [
    { id: 'plaza', nombre: 'Mi plaza rural', desc: 'Unidad, distrito y fechas', estado: 'listo', ruta: '#/perfil' },
    { id: 'mapa-plazas', nombre: 'Mapa de plazas', desc: 'Con experiencias del curso', estado: 'pronto' },
    { id: 'primer-dia', nombre: 'Guía del primer día', desc: '', estado: 'pronto' },
    { id: 'pras', nombre: 'PRAS detector', desc: 'Sube tu Excel y revisa', estado: 'pronto' },
  ]},
  { id: 'aprendizaje', nombre: 'Aprendizaje', color: '#0f766e', icono: '🎓', items: [
    { id: 'biblioteca', nombre: 'Clases del curso', desc: 'Módulos en video por carrera', estado: 'listo', ruta: '#/clases' },
    { id: 'simulacros', nombre: 'Simulacros Meducators', desc: '', estado: 'pronto' },
    { id: 'flashcards', nombre: 'Flashcards', desc: '', estado: 'pronto' },
  ]},
];

export function itemsPara(carrera) {
  return CATEGORIAS.map((c) => ({ ...c, items: c.items.filter((i) => !i.carreras || !carrera || i.carreras.includes(carrera)) }))
    .filter((c) => c.items.length);
}
