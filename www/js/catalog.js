// Catálogo de herramientas de Rural360. estado: 'listo' (tiene ruta) | 'pronto' (en desarrollo)
// carreras (en la categoría o en el ítem; el ítem manda): sin definir = todas · ['medicina','enfermeria','odontologia']
const M = 'medicina', E = 'enfermeria', O = 'odontologia';

// Ecuador: 24 provincias, cada una con su Dirección Provincial de Salud (MSP)
export const PROVINCIAS = ['Azuay', 'Bolívar', 'Cañar', 'Carchi', 'Chimborazo', 'Cotopaxi', 'El Oro', 'Esmeraldas', 'Galápagos', 'Guayas', 'Imbabura', 'Loja', 'Los Ríos', 'Manabí', 'Morona Santiago', 'Napo', 'Orellana', 'Pastaza', 'Pichincha', 'Santa Elena', 'Santo Domingo de los Tsáchilas', 'Sucumbíos', 'Tungurahua', 'Zamora Chinchipe'];

export const CARRERAS = {
  medicina: { nombre: 'Medicina', icono: '🩺' },
  enfermeria: { nombre: 'Enfermería', icono: '💉' },
  odontologia: { nombre: 'Odontología', icono: '🦷' },
};

export const CATEGORIAS = [
  { id: 'midia', nombre: 'Mi día', color: '#1A8FD1', icono: '📅', items: [
    { id: 'agenda', nombre: 'Agenda', desc: 'Citas y controles: cumplido / no asistió', estado: 'listo', ruta: '#/agenda' },
    { id: 'bitacora', nombre: 'Bitácora diaria', desc: 'Lo que hiciste hoy, en segundos', estado: 'listo', ruta: '#/bitacora' },
    { id: 'produccion', nombre: 'Producción mensual', desc: 'Se arma sola con tu agenda y bitácora', estado: 'listo', ruta: '#/produccion' },
    { id: 'countdown', nombre: 'Countdown del rural', desc: 'Días, viernes y % completado', estado: 'listo', ruta: '#/inicio' },
    { id: 'alertas', nombre: 'Alertas al celular', desc: 'Pacientes que no llegaron a su vacuna o control', estado: 'listo', ruta: '#/alertas' },
    { id: 'turnos', nombre: 'Turnos y guardias', desc: 'Calendario con recordatorio', estado: 'listo', ruta: '#/turnos' },
  ]},
  { id: 'peldi', carreras: [M, E], nombre: 'PELDI', color: '#16a34a', icono: '🌱', items: [
    { id: 'peldi-panel', nombre: 'Panel PELDI', desc: 'Embarazadas y menores de 2 años con semáforo de paquete completo', estado: 'listo', ruta: '#/peldi' },
    { id: 'peldi-embarazada', nombre: 'Seguimiento de embarazada', desc: 'Captación, controles, hierro + ácido fólico, Hb', estado: 'listo', ruta: '#/peldi?tab=gestantes' },
    { id: 'peldi-nino', nombre: 'Seguimiento niño < 2 años', desc: 'Crecimiento, vacunas, micronutrientes, lactancia, Registro Civil', estado: 'listo', ruta: '#/peldi?tab=ninos' },
    { id: 'peldi-matriz', nombre: 'Matriz PELDI para la Oficina Técnica', desc: 'Exporta a Excel desde el panel (⬇️ Matriz)', estado: 'listo', ruta: '#/peldi' },
  ]},
  { id: 'pacientes', nombre: 'Pacientes y captación', color: '#6366f1', icono: '👥', items: [
    { id: 'pacientes', nombre: 'Mis pacientes', desc: 'Ficha, grupos prioritarios, historial', estado: 'listo', ruta: '#/pacientes' },
    { id: 'embarazadas', nombre: 'Embarazadas', desc: 'Captación y 8 contactos prenatales', estado: 'listo', ruta: '#/peldi?tab=gestantes', carreras: [M, E] },
    { id: 'nino-sano', nombre: 'Niño sano', desc: 'Controles 0–15 años', estado: 'listo', ruta: '#/peldi?tab=ninos', carreras: [M, E] },
    { id: 'ecnt', nombre: 'ECNT', desc: 'HTA (protocolo HEARTS) y diabetes: metas, control mensual y exámenes', estado: 'listo', ruta: '#/programas?p=ecnt', carreras: [M, E] },
    { id: 'tamizajes', nombre: 'Tamizajes', desc: 'Prueba de VPH (30–65 años); neonatales dentro de PELDI', estado: 'listo', ruta: '#/programas?p=tamizaje', carreras: [M, E] },
    { id: 'adulto-mayor', nombre: 'Adulto mayor', desc: 'Barthel, Lawton, caídas e influenza cada año', estado: 'listo', ruta: '#/programas?p=am', carreras: [M, E] },
    { id: 'planificacion', nombre: 'Planificación familiar', desc: 'Método y próxima dosis con alerta', estado: 'listo', ruta: '#/programas?p=pf', carreras: [M, E] },
    { id: 'tb', nombre: 'Tuberculosis', desc: 'Dosis observadas con un toque, baciloscopias y contactos', estado: 'listo', ruta: '#/programas?p=tb', carreras: [M, E] },
    { id: 'mapa-pacientes', nombre: 'Mapa de mis pacientes', desc: 'Mapa parlante por riesgo', estado: 'listo', ruta: '#/mapa' },
  ]},
  { id: 'documentos', nombre: 'Documentos y generadores', color: '#2563eb', icono: '📄', items: [
    { id: 'recetas', nombre: 'Recetas', desc: 'PDF con cantidad en letras, listo para WhatsApp', estado: 'listo', ruta: '#/doc?t=receta', carreras: [M, O] },
    { id: 'certificados', nombre: 'Certificados médicos', desc: 'De atención o con reposo, en PDF', estado: 'listo', ruta: '#/doc?t=certificado', carreras: [M, O] },
    { id: 'f053', nombre: 'Referencia (053)', desc: 'Datos completos para la referencia', estado: 'listo', ruta: '#/doc?t=referencia' },
    { id: 'f010', nombre: 'Pedido de exámenes', desc: 'Con perfiles: prenatal, ECNT, TB, febril', estado: 'listo', ruta: '#/doc?t=examenes', carreras: [M, O] },
    { id: 'formularios', nombre: 'Formularios MSP en Word, Excel y PDF', desc: 'Los formatos oficiales (002, 053, 010A, 024, 033, 020…) llenos con los datos del paciente, listos para imprimir', estado: 'listo', ruta: '#/formularios' },
    { id: 'hojas', nombre: 'Hojas para el paciente', desc: 'Registro de presión y glucosa, señales de alarma, horario de medicinas, cuidados dentales', estado: 'listo', ruta: '#/hojas' },
    { id: 'nota-voz', nombre: 'Nota rápida por voz', desc: 'Dicta la atención y se ordena sola para el PRAS', estado: 'listo', ruta: '#/nota-voz' },
    { id: 'plantillas', nombre: 'Plantillas de historia clínica', desc: '19 plantillas del curso: dicta solo lo que cambia y se llenan solas, por pestaña del PRAS', estado: 'listo', ruta: '#/plantillas', carreras: [M] },
    { id: 'informes', nombre: 'Informes del rural', desc: 'Mensual, trimestral y final', estado: 'listo', ruta: '#/informes' },
    { id: 'tramites', nombre: 'Trámites', desc: 'Oficios, permisos, vacaciones', estado: 'listo', ruta: '#/tramites' },
    { id: 'matrices', nombre: 'Matrices de seguimiento', desc: 'Excel por grupo', estado: 'listo', ruta: '#/matrices' },
    { id: 'consentimientos', nombre: 'Consentimientos informados', desc: '', estado: 'pronto' },
    { id: 'asis', nombre: 'ASIS automático', desc: 'Pirámide, dispensarización, componentes y morbilidad con tus fichas', estado: 'listo', ruta: '#/asis', carreras: [M, E] },
  ]},
  { id: 'buscadores', nombre: 'Buscadores y fármacos', color: '#7c3aed', icono: '🔎', items: [
    { id: 'cie10', nombre: 'Buscador CIE-10', desc: '14 484 códigos sin internet, favoritos y copiar con un toque', estado: 'listo', ruta: '#/cie10' },
    { id: 'cie10-obl', nombre: 'Notificación obligatoria', desc: 'CIE-10 de reporte obligatorio', estado: 'pronto', carreras: [M, E] },
    { id: 'vademecum', nombre: 'Vademécum CNMB 2026', desc: '874 presentaciones del cuadro básico: quién prescribe y en qué nivel, sin internet', estado: 'listo', ruta: '#/vademecum' },
    { id: 'cnmb', nombre: 'CNMB de primer nivel', desc: 'Lo que hay en tu centro de salud', estado: 'listo', ruta: '#/vademecum?f=n1' },
    { id: 'interacciones', nombre: 'Interacciones', desc: '', estado: 'pronto', carreras: [M, O] },
  ]},
  { id: 'calculadoras', nombre: 'Calculadoras', color: '#9333ea', icono: '🧮', items: [
    { id: 'imc', nombre: 'IMC', desc: 'Clasificación OMS', estado: 'listo', ruta: '#/calc?c=imc' },
    { id: 'tfg', nombre: 'Filtrado glomerular', desc: 'CKD-EPI 2021 y Cockcroft-Gault', estado: 'listo', ruta: '#/calc?c=tfg', carreras: [M] },
    { id: 'hearts', nombre: 'Riesgo cardiovascular HEARTS', desc: 'Tablas OMS 2019 región andina, con o sin colesterol', estado: 'listo', ruta: '#/hearts', carreras: [M, E] },
    { id: 'goteo', nombre: 'Goteo IV', desc: 'Macro y microgotero', estado: 'listo', ruta: '#/calc?c=goteo', carreras: [M, E] },
    { id: 'diluciones', nombre: 'Diluciones', desc: 'C1V1 = C2V2, calcula el dato que falte', estado: 'listo', ruta: '#/escala?id=diluciones', carreras: [M, E] },
    { id: 'balance', nombre: 'Balance hídrico', desc: 'Con pérdidas insensibles y diuresis horaria', estado: 'listo', ruta: '#/escala?id=balance', carreras: [M, E] },
    { id: 'insulina', nombre: 'Esquema de insulina', desc: '', estado: 'pronto', carreras: [M, E] },
  ]},
  { id: 'pediatria', carreras: [M, E], nombre: 'Pediatría', color: '#ea580c', icono: '👶', items: [
    { id: 'check-ped', nombre: 'Checklist de niño sano', desc: 'Por edad, del RN a la adolescencia', estado: 'listo', ruta: '#/checklist?tab=ped' },
    { id: 'dosis-ped', nombre: 'Dosis pediátricas', desc: 'mg y mL por peso e indicación', estado: 'listo', ruta: '#/escala?id=dosis' },
    { id: 'aiepi', nombre: 'Consulta AIEPI guiada', desc: '2 meses a < 5 años: clasifica, trata y calcula dosis (MSP 2017)', estado: 'listo', ruta: '#/aiepi' },
    { id: 'rehidratacion', nombre: 'Rehidratación A/B/C', desc: 'Volúmenes OMS por peso y edad', estado: 'listo', ruta: '#/escala?id=rehidratacion' },
    { id: 'nutricional', nombre: 'Estado nutricional', desc: 'Puntaje z y curvas OMS de 0 a 5 años', estado: 'listo', ruta: '#/crecimiento' },
    { id: 'holliday', nombre: 'Holliday-Segar', desc: '', estado: 'listo', ruta: '#/calc?c=holliday' },
    { id: 'ictericia', nombre: 'Ictericia neonatal', desc: '', estado: 'pronto', carreras: [M] },
  ]},
  { id: 'obstetricia', carreras: [M, E], nombre: 'Obstetricia', color: '#db2777', icono: '🤰', items: [
    { id: 'check-pren', nombre: 'Checklist de control prenatal', desc: 'Captación, trimestres y puerperio', estado: 'listo', ruta: '#/checklist?tab=prenatal' },
    { id: 'preeclampsia', nombre: 'Riesgo de preeclampsia', desc: 'ASA y calcio, desde la ficha de la gestante', estado: 'listo', ruta: '#/peldi?tab=gestantes' },
    { id: 'fpp', nombre: 'FPP y edad gestacional', desc: '', estado: 'listo', ruta: '#/calc?c=fpp' },
    { id: 'prenatal', nombre: 'Plan de controles prenatales', desc: '8 contactos con fechas', estado: 'listo', ruta: '#/calc?c=fpp' },
    { id: 'score-mama', nombre: 'Score MAMÁ 2025', desc: 'Puntaje y pasos a seguir según el protocolo 2025', estado: 'listo', ruta: '#/scoremama' },
    { id: 'claves', nombre: 'Claves obstétricas 2025', desc: 'Roja, azul y amarilla con dosis del protocolo', estado: 'listo', ruta: '#/claves' },
    { id: 'riesgo-obs', nombre: 'Riesgo obstétrico', desc: '', estado: 'pronto' },
    { id: 'elegibilidad', nombre: 'Criterios de elegibilidad OMS', desc: 'Anticoncepción', estado: 'pronto', carreras: [M] },
  ]},
  { id: 'vacunas', carreras: [M, E], nombre: 'Vacunación', color: '#15803d', icono: '💉', items: [
    { id: 'esquema', nombre: 'Esquema oficial vigente', desc: '', estado: 'listo', ruta: '#/vacunas?tab=esquema' },
    { id: 'tarjetero', nombre: 'Tarjetero digital', desc: 'Próxima dosis y aviso de inasistencia', estado: 'listo', ruta: '#/vacunas' },
    { id: 'tardia', nombre: 'Puesta al día / vacunación tardía', desc: 'Qué puede recibir hoy según edad e intervalos (Manual MSP 2026)', estado: 'listo', ruta: '#/inmuno?tab=aldia' },
    { id: 'fichas-vac', nombre: 'Fichas técnicas de vacunas', desc: 'Vía, sitio, aguja, esquema y frasco abierto', estado: 'listo', ruta: '#/inmuno?tab=fichas' },
    { id: 'cadena-frio', nombre: 'Cadena de frío', desc: 'Temperatura mañana y tarde con alerta y Excel mensual', estado: 'listo', ruta: '#/inmuno?tab=frio' },
    { id: 'frasco', nombre: 'Frasco abierto', desc: 'Hasta cuándo puedes usar el frasco', estado: 'listo', ruta: '#/inmuno?tab=frasco' },
  ]},
  { id: 'enfermeria', carreras: [E, M], nombre: 'Enfermería', color: '#0891b2', icono: '🩹', items: [
    { id: 'pae', nombre: 'Proceso de atención (PAE)', desc: 'Valoración por patrones de Gordon, diagnósticos PES, NOC y NIC', estado: 'listo', ruta: '#/enfermeria?tab=pae', carreras: [E] },
    { id: 'kardex', nombre: 'Kárdex de medicación', desc: 'Órdenes, horarios del día y administración con un toque', estado: 'listo', ruta: '#/enfermeria?tab=kardex', carreras: [E, M] },
    { id: 'soapie', nombre: 'Notas de enfermería SOAPIE', desc: 'Con signos vitales, listas para copiar', estado: 'listo', ruta: '#/enfermeria?tab=soapie', carreras: [E, M] },
    { id: 'enf-tablas', nombre: 'Tablas de consulta', desc: 'Catéteres, vías de inyección, tubos de laboratorio, oxígeno, aislamiento y metas de seguridad', estado: 'listo', ruta: '#/enfermeria?tab=tablas', carreras: [E] },
    { id: 'enf-calc', nombre: 'Bomba de infusión y dosis', desc: 'mL/h, mL a administrar por presentación y conversiones', estado: 'listo', ruta: '#/enfermeria?tab=calc', carreras: [E] },
    { id: 'enf-proc', nombre: 'Procedimientos con checklist', desc: 'Higiene de manos, 10 correctos, sonda Foley, glucemia capilar', estado: 'listo', ruta: '#/enfermeria?tab=proc', carreras: [E] },
    { id: 'enf-practica', nombre: 'Práctica de cálculos', desc: '10 ejercicios de goteo, dosis, insulina y bomba que cambian cada vez', estado: 'listo', ruta: '#/enfermeria?tab=practica', carreras: [E] },
    { id: 'braden', nombre: 'Braden / Norton / Downton', desc: 'Úlceras por presión y caídas', estado: 'listo', ruta: '#/escalas?q=enfermer', carreras: [E, M] },
    { id: 'signos', nombre: 'Signos vitales por edad', desc: 'Rangos normales e hipotensión', estado: 'listo', ruta: '#/escala?id=vitales', carreras: [E, M] },
  ]},
  { id: 'odontologia', carreras: [O], nombre: 'Odontología', color: '#b45309', icono: '🦷', items: [
    { id: 'odontograma', nombre: 'Odontograma + 033', desc: 'CPOD/ceod automático e higiene oral simplificada', estado: 'listo', ruta: '#/odonto?tab=odontograma', carreras: [O] },
    { id: 'anest-dental', nombre: 'Anestésicos dentales', desc: 'Máximo de cartuchos por peso', estado: 'listo', ruta: '#/odonto?tab=anestesia', carreras: [O] },
    { id: 'preventivo', nombre: 'Calendario preventivo dental', desc: 'Flúor barniz, profilaxis y sellantes, agendados', estado: 'listo', ruta: '#/odonto?tab=preventivo', carreras: [O] },
    { id: 'proc-odonto', nombre: 'Procedimientos odontológicos', desc: 'Registra la atención en un toque', estado: 'listo', ruta: '#/odonto?tab=proc', carreras: [O] },
    { id: 'urg-odonto', nombre: 'Urgencias dentales', desc: 'Avulsión con cronómetro, fracturas y luxaciones, absceso, alveolitis y sangrado', estado: 'listo', ruta: '#/odonto?tab=urgencias', carreras: [O] },
    { id: 'farm-odonto', nombre: 'Analgésicos, antibióticos y profilaxis', desc: 'Dolor por peso, cuándo sí dar antibiótico y profilaxis AHA 2021', estado: 'listo', ruta: '#/odonto?tab=farmacos', carreras: [O] },
    { id: 'ind-odonto', nombre: "Índices: CPI/PSR, O'Leary, ICDAS", desc: 'Calculadoras y códigos con qué hacer', estado: 'listo', ruta: '#/odonto?tab=indices', carreras: [O] },
    { id: 'guia-odonto', nombre: 'Erupción y numeración FDI', desc: 'Tablas de erupción, FDI y clases de Black', estado: 'listo', ruta: '#/odonto?tab=guia', carreras: [O] },
    { id: 'prod-odonto', nombre: 'Producción odontológica', desc: 'Mensual con CPOD, ceod e IHOS promedio', estado: 'listo', ruta: '#/odonto?tab=produccion', carreras: [O] },
  ]},
  { id: 'urgencias', carreras: [M, E], nombre: 'Urgencias rurales', color: '#dc2626', icono: '🚑', items: [
    { id: 'ofidismo', nombre: 'Mordedura de serpiente', desc: 'Severidad y frascos de suero (MSP 2017)', estado: 'listo', ruta: '#/urgencias?tab=ofidismo' },
    { id: 'rabia', nombre: 'Profilaxis antirrábica', desc: 'Categoría, esquema con fechas e inmunoglobulina', estado: 'listo', ruta: '#/urgencias?tab=rabia' },
    { id: 'organofosforados', nombre: 'Intoxicación por organofosforados', desc: 'Atropina en dosis dobles y pralidoxima (OMS)', estado: 'listo', ruta: '#/urgencias?tab=organofosforados' },
    { id: 'dengue', nombre: 'Dengue', desc: 'Grupo A/B1/B2/C y líquidos por peso (OPS/MSP)', estado: 'listo', ruta: '#/urgencias?tab=dengue' },
  ]},
  { id: 'escalas', carreras: [M, E], nombre: 'Escalas clínicas', color: '#be123c', icono: '📊', items: [
    { id: 'calc-med', nombre: 'Calculadoras de Medicina', desc: 'CURB-65, Centor, Wells, PERC, Alvarado, FINDRISC, Bishop, CHA₂DS₂-VA, HAS-BLED, Child-Pugh, Westley, sodio y calcio corregidos, anion gap, osmolaridad, Parkland, QTc, LDL', estado: 'listo', ruta: '#/escalas?med=1', carreras: [M] },
    { id: 'calc-enf', nombre: 'Calculadoras de Enfermería', desc: 'FLACC, RASS, Morse, Aldrete, flebitis (VIP), superficie corporal y líquidos de mantenimiento en niños', estado: 'listo', ruta: '#/escalas?carr=enfermeria', carreras: [E] },
    { id: 'calc-odo', nombre: 'Calculadoras de Odontología', desc: 'ASA, presión arterial, INR, glucemia antes de atender, ansiedad dental (MDAS) y conducta del niño (Frankl)', estado: 'listo', ruta: '#/escalas?carr=odontologia', carreras: [O] },
    { id: 'escalas', nombre: 'Escalas clínicas', desc: 'Glasgow, NEWS2, qSOFA, APGAR, Barthel, PHQ-9, Edimburgo… guardadas en la ficha', estado: 'listo', ruta: '#/escalas' },
    { id: 'news2', nombre: 'NEWS2', desc: 'Alerta temprana en adultos', estado: 'listo', ruta: '#/escala?id=news2' },
    { id: 'salud-mental', nombre: 'PHQ-9 / GAD-7 / Edimburgo', desc: 'Tamizaje de depresión y ansiedad', estado: 'listo', ruta: '#/escalas?q=salud' },
  ]},
  { id: 'rural', nombre: 'Año rural', color: '#65a30d', icono: '📍', items: [
    { id: 'plaza', nombre: 'Mi plaza rural', desc: 'Unidad, Oficina Técnica y fechas', estado: 'listo', ruta: '#/perfil' },
    { id: 'mapa-plazas', nombre: 'Mapa de plazas', desc: 'Con experiencias del curso', estado: 'pronto' },
    { id: 'inicio-rural', nombre: 'Inicio del rural', desc: 'Checklist: requisitos del MSP, ingreso a tu plaza y primera semana', estado: 'listo', ruta: '#/inicio-rural' },
    { id: 'pras', nombre: 'PRAS detector', desc: 'Sube tu Excel y revisa', estado: 'pronto' },
  ]},
  { id: 'aprendizaje', nombre: 'Aprendizaje', color: '#0f766e', icono: '🎓', items: [
    { id: 'biblioteca', nombre: 'Clases del curso', desc: 'Módulos en video por carrera', estado: 'listo', ruta: '#/clases' },
    { id: 'simulacros', nombre: 'Simulacros Meducators', desc: 'Casos clínicos de cada clase con tu nota y temas a reforzar', estado: 'listo', ruta: '#/simulacros' },
    { id: 'docs', nombre: 'Biblioteca de documentos', desc: 'Diapositivas, documentos académicos y plantillas descargables (Word, PowerPoint, PDF)', estado: 'listo', ruta: '#/biblioteca' },
    { id: 'flashcards', nombre: 'Flashcards', desc: '', estado: 'pronto' },
  ]},
];

export function itemsPara(carrera) {
  return CATEGORIAS.map((c) => ({ ...c, items: c.items.filter((i) => { const cs = i.carreras || c.carreras; return !cs || !carrera || cs.includes(carrera); }) }))
    .filter((c) => c.items.length);
}
