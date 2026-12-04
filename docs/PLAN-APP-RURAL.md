# App Rural — Plan de estructura (v0.4)

App para estudiantes/profesionales en su **año rural** de **Medicina, Enfermería y Odontología**.
Mismo patrón técnico que *granja-conejos-diaz*: **PWA en Netlify + Supabase**, funciona sin internet y sincroniza cuando hay señal.

---

> El catálogo completo de herramientas (≈180 + 120 escalas) está en [CATALOGO-HERRAMIENTAS.md](CATALOGO-HERRAMIENTAS.md).

## 1. Principios

1. **Offline primero.** En el subcentro casi nunca hay señal: todo se guarda primero en el dispositivo (IndexedDB) y se sincroniza con Supabase cuando vuelve el internet. Nada se pierde.
2. **Una app, tres carreras.** Al registrarse el usuario elige su carrera; el menú muestra las herramientas comunes + las de su carrera.
3. **Datos de pacientes protegidos.** Cada estudiante ve solo SUS pacientes (Row Level Security). Datos de salud = datos sensibles (LOPDP Ecuador): cifrado, mínimo necesario, consentimiento.
4. **Instalable en el celular** (PWA, "Agregar a pantalla de inicio") con notificaciones push.

---

## 2. Módulos

### A. Núcleo (todas las carreras) — menú principal

**Mi día**
| Módulo | Qué hace |
|---|---|
| Agenda | Citas y controles por paciente, vista día/semana/mes, estados: pendiente · cumplido · no asistió |
| Bitácora diaria | Registro rápido de lo hecho en el día (atenciones, extramural, charlas, reuniones, turnos) |
| Producción mensual | Se calcula sola con la agenda + bitácora: atenciones por grupo, primeras/subsecuentes, extramurales |
| **Alertas** ⭐ | Push + bandeja: paciente que no llegó a su vacuna/control, controles próximos (3 días antes), embarazadas sin control >30 días, crónicos sin control |

**Captación y seguimiento** (cada paciente captado entra solo a la agenda y a las alertas)
| Módulo | Qué hace |
|---|---|
| Mis pacientes | Ficha básica: nombres, cédula, fecha nac., sexo, comunidad, teléfono, grupo prioritario, ubicación GPS de la vivienda |
| Embarazadas | Captación + control prenatal (FUM → FPP, semanas, riesgo, próximos controles y exámenes) |
| Niño sano | Curvas OMS, hitos del desarrollo, próximo control |
| Vacunación (PAI) ⭐ | Esquema por edad, próximas dosis calculadas, aviso de inasistencia |
| ECNT | Hipertensos, diabéticos y otros crónicos: control mensual, metas (TA, glucosa), medicación |
| Tamizajes | Neonatal, auditivo, visual, cáncer de cuello uterino/mama, etc., con fecha de resultado y seguimiento |
| Visitas domiciliarias | Extramural / ficha familiar con riesgo |

**Generadores** (llenan los datos solos desde la ficha y producción; salen en PDF/Word)
| Módulo | Qué hace |
|---|---|
| Generador de informes | Informe mensual, trimestral y final del año rural |
| Generador de formularios | Formularios MSP (008, 053, 024…), recetas |
| Generador de trámites | Oficios, solicitudes de permiso/vacaciones, justificaciones |
| Generador de matrices | Matrices de seguimiento por grupo (embarazadas, ECNT, niños, vacunas) en Excel |
| Estadísticas / detector PRAS | Resumen para el PRAS y revisión de errores antes de subir |

**Mis recursos**
| Módulo | Qué hace |
|---|---|
| Estadísticas de atenciones | Gráficas de mi producción por mes, grupo y diagnóstico |
| Buscador CIE-10 + CIE-10 obligatorios | Búsqueda, favoritos y lista de códigos de notificación obligatoria |
| Certificados | Certificado médico, de reposo, de salud, odontológico |
| Mapa de plazas | Plazas rurales por provincia/distrito con experiencias de otros estudiantes |
| Biblioteca | Contenido del año rural por módulos (protocolos MSP, guías), por carrera |

**Ajustes**
| Módulo | Qué hace |
|---|---|
| Mi perfil | Nombre, carrera, cédula, registro (para que los generadores firmen solos) |
| Mi plaza rural | Unidad de salud, distrito, zona, fechas de inicio/fin, contactos |
| Respaldo | Estado de sincronización, exportar todo |

### B. Herramientas MEDICINA
- Buscador CIE-10
- Vademécum (buscador de fármacos)
- Calculadora de dosis pediátricas
- AIEPI: plan de rehidratación A/B/C
- Control niño sano (curvas OMS peso/talla/IMC, hitos del desarrollo)
- Control prenatal (FUM → FPP, semanas, controles y exámenes por trimestre, riesgo obstétrico)
- Dispensarización + riesgo familiar (ficha familiar)
- Generador de recetas y formularios (008, 053, 024…)
- Plantillas médicas (notas SOAP, certificados)
- Detector analítico PRAS (revisión de registros antes de subir)

### C. Herramientas ENFERMERÍA
- **Esquema de vacunación (PAI)** por edad con próximas dosis calculadas automáticamente → genera las alertas de inasistencia
- Tarjetero / seguimiento de vacunación por paciente
- Calculadora de goteo y dilución de medicamentos
- Signos vitales por edad (rangos normales)
- Control de cadena de frío (registro de temperatura 2 veces/día con alerta fuera de rango)
- Tamizaje neonatal / curvas de crecimiento
- Plantillas de notas de enfermería (SOAPIE)

### D. Herramientas ODONTOLOGÍA
- **Odontograma** digital por paciente
- Índices: CPOD / ceod, IHOS (higiene oral)
- Dosis de anestésicos locales (máx. cartuchos por peso)
- Profilaxis antibiótica y analgesia odontológica
- Calendario de erupción dentaria
- Programa de fluorización / sellantes escolares (seguimiento por escuela)
- Plantillas: consentimiento, historia clínica odontológica

### E. Panel docente (para ti)
- Ver a tus estudiantes, su producción (pacientes, controles, vacunas) y alertas pendientes — **sin** ver datos identificables del paciente si no hace falta
- Publicar contenido/avisos a todos o por carrera


### F. Frente a la competencia

La otra app tiene: Mi día (agenda, bitácora, producción), Captación (embarazadas, niño sano, ECNT, tamizajes), 5 generadores, recursos (CIE-10, certificados, mapa de plazas) y ajustes. **Todo eso ya está cubierto arriba.** Lo que nos diferencia:

1. **Tres carreras**, no solo medicina: enfermería y odontología tienen sus propias herramientas (vacunación, cadena de frío, odontograma…).
2. **Funciona sin internet** y sincroniza: nada se pierde aunque el subcentro no tenga señal.
3. **Avisos al celular** cuando un paciente no llega a su vacuna o control (la otra app registra; la nuestra avisa).
4. **Todo conectado:** captar a un paciente alimenta agenda → alertas → producción → informes/matrices/PRAS, sin escribir dos veces.
5. **Panel docente**: tú ves el avance de tus estudiantes.

---

## 3. Arquitectura

```
Celular (PWA)                         Nube
┌──────────────────────────┐          ┌──────────────────────────┐
│ UI (HTML/JS)             │          │ Netlify (hosting + func.)│
│ IndexedDB (todo local)   │◄──sync──►│ Supabase Postgres + RLS  │
│ Cola de cambios offline  │          │ Supabase Auth            │
│ Service Worker (caché)   │◄──push───│ Función programada diaria│
└──────────────────────────┘          │ que calcula alertas      │
                                      └──────────────────────────┘
```

- **Sincronización:** cada registro tiene `id` (UUID generado en el celular), `updated_at` y `deleted` (borrado lógico). Al reconectar: se suben los cambios pendientes y se bajan los cambios de otros dispositivos; gana el más reciente.
- **Alertas:** una función programada en Netlify corre cada mañana, busca citas/vacunas vencidas no cumplidas y envía push (tabla `suscripciones`, igual que en la granja). En el celular también se calculan localmente para que funcionen sin internet.
- **Datos de referencia** (CIE-10, vademécum, esquema PAI, curvas OMS) se descargan una vez y quedan en el celular.

## 4. Base de datos (Supabase, proyecto nuevo)

| Tabla | Campos clave |
|---|---|
| `perfiles` | user_id, nombre, carrera (medicina/enfermeria/odontologia), rol (estudiante/docente), unidad_salud, cohorte |
| `pacientes` | id, user_id, nombres, cedula, fecha_nac, sexo, comunidad, telefono, grupos_prioritarios[], lat/lng |
| `citas` | id, paciente_id, tipo (control_prenatal, niño_sano, vacuna, crónico, odonto…), fecha, estado, notas |
| `vacunas` | id, paciente_id, vacuna, dosis, fecha_programada, fecha_aplicada, lote |
| `atenciones` | id, paciente_id, fecha, motivo, cie10[], soap (json) |
| `controles_prenatales` | id, paciente_id, fum, fpp, sg, peso, ta, au, fcf, riesgo |
| `controles_nino` | id, paciente_id, peso, talla, pc, hitos (json) |
| `odontogramas` | id, paciente_id, piezas (json), cpod, ihos |
| `familias` | id, ficha familiar, riesgo, miembros |
| `alertas` | id, user_id, paciente_id, tipo, fecha, leida |
| `suscripciones` | push del dispositivo |
| `contenido` | módulos de biblioteca (por carrera) |

Todas con RLS: `user_id = auth.uid()`; el docente lee solo resúmenes.

## 5. Fases de desarrollo

| Fase | Entregable | Resultado |
|---|---|---|
| **1. Base** | Netlify + Supabase, login, perfil y plaza, PWA instalable, motor offline + sync, diseño y menú | La app abre sin internet y guarda |
| **2. Mi día + pacientes** | Ficha, agenda, bitácora, producción, countdown | Uso diario |
| **3. Captación + alertas** | Embarazadas, niño sano, ECNT, tamizajes, vacunación con aviso de inasistencia, push | El gran diferenciador |
| **4. Lo más usado** | CIE-10, dosis pediátricas, vademécum, AIEPI, rehidratación, recetas, certificados, 053, 010A | Igualar a la competencia en lo esencial |
| **5. Generadores** | Informes, formularios, trámites, matrices, PRAS | |
| **6. Calculadoras + escalas** | 22 calculadoras, +120 escalas guardadas en la ficha | |
| **7. Obstetricia, pediatría, vacunas completas** | | |
| **8. Enfermería + Odontología completas** | | |
| **9. Urgencias rurales, epidemiología, fichas familiares, ASIS** | | |
| **10. Aprendizaje, mi curso, panel docente, mapa de plazas** | | |

## 6. Decisiones tomadas

### PELDI — Ecuador Libre de Desnutrición Infantil (módulo central)
Seguimiento **nominal** (uno por uno, con nombre y cédula) de cada embarazada y cada niño menor de 2 años, desde la captación del embarazo hasta los 24 meses ("los 1.000 días").

- **Embarazada:** captación temprana (<12 semanas), controles prenatales, suplementación hierro + ácido fólico, tamizaje de hemoglobina/anemia, consejería en lactancia y nutrición. Al registrar el parto, la ficha de la madre crea automáticamente la del bebé.
- **Niño <2 años:** controles de crecimiento (peso, talla, longitud/edad, peso/talla, Hb), vacunas completas para la edad, suplementación (micronutrientes, hierro), lactancia materna exclusiva hasta 6 meses, consejería en alimentación complementaria, inscripción en el Registro Civil, agua segura en el hogar.
- **Semáforo por paciente:** verde = paquete completo para su edad · amarillo = algo próximo a vencer · rojo = atrasado (genera alerta push y entra en la lista de visita domiciliaria).
- **Panel PELDI:** cuántos niños/embarazadas tengo, % con paquete completo, quiénes están en rojo, desnutrición y anemia detectadas; exportable a matriz Excel para el distrito.
- ⚠️ La lista exacta del paquete priorizado, las metas y el formato de la matriz se validan con el documento oficial vigente (MSP / Secretaría Técnica Ecuador Crece Sin Desnutrición) antes de programarlo. **Pedirle a Kevin la matriz que hoy les piden en el distrito.**

### Acceso: solo estudiantes del curso RURAL (pago)
- No hay registro abierto: el estudiante entra con un **código de acceso** que genera el docente (uno por estudiante, ligado a su correo y cohorte).
- El cobro se hace por el curso (fuera de la app). Desde el panel el docente **activa, suspende o renueva** cada cuenta y define la fecha de vencimiento (ej. fin del año rural).
- Cuenta vencida = la app entra en solo lectura y permite exportar sus datos (no se pierden pacientes).
- Una sesión por estudiante con límite de dispositivos (ej. 2) para evitar que compartan la cuenta.

### Panel del docente (admin)
- **Uso:** estudiantes activos hoy/semana, herramientas más usadas, quién no entra hace X días, pacientes y producción registrada por estudiante (cifras, no datos identificables del paciente).
- **Errores:** la app captura sola los errores (pantalla, dispositivo, versión) + botón "Reportar un problema" con captura y comentario. Bandeja de errores con estado: nuevo · en revisión · resuelto.
- **Sugerencias:** botón "Quiero esta herramienta" para que los estudiantes pidan funciones.
- **Actualizaciones:** número de versión visible; cuando se publica una versión nueva la app avisa "Hay una actualización" y se recarga. Notas de versión ("Qué hay de nuevo"). Posibilidad de encender/apagar herramientas por carrera o cohorte.
- **Avisos:** enviar notificaciones push a todos, por carrera o por cohorte.
- **Cuentas:** códigos de acceso, vencimientos, dispositivos.

## 7. Pendiente de definir
- Nombre de la app y dominio.
- Supabase: qué hacer con el proyecto pausado (eliminar o pasar a plan Pro).
- Matriz/formatos oficiales que pide el distrito (PELDI, producción, informe final).
- Contenido del curso (PDF/videos) para la biblioteca.
