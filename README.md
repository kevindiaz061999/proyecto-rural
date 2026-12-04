# Rural360 Meducators

App instalable (PWA) para los estudiantes del curso RURAL de Meducators: Medicina, Enfermería y Odontología.
Funciona sin internet (IndexedDB) y se respalda en Supabase cuando hay señal.

- Netlify: proyecto `rural360-meducators` → https://rural360-meducators.netlify.app
- Plan y catálogo: `docs/PLAN-APP-RURAL.md`, `docs/CATALOGO-HERRAMIENTAS.md`

## Estructura
| Archivo | Qué es |
|---|---|
| `index.html`, `manifest.webmanifest`, `sw.js` | App instalable y funcionamiento sin internet |
| `js/config.js` | URL y llave pública de Supabase (vacío = modo de prueba local, código `DEMO-360`) |
| `js/db.js` / `js/sync.js` | Guardado local + sincronización con Supabase |
| `js/views.js` | Pantallas: portada, acceso, inicio, pacientes, agenda, bitácora, producción, herramientas, perfil |
| `js/admin.js` | Panel del docente: estudiantes, códigos, errores, sugerencias, versiones, avisos |
| `js/catalog.js` | Catálogo de herramientas (listo / próximamente) |
| `supabase/migrations/001_base.sql` | Base de datos con seguridad por usuario (RLS) |
| `assets/logo.svg` | Logo provisional → reemplazar por el logo oficial de Meducators |

## Publicar una versión nueva
1. Subir la versión en `js/config.js` (`VERSION`), `sw.js` (`VERSION`) y `version.json`.
2. Desplegar en Netlify (carpeta base: raíz del repositorio, sin comando de build).
3. En el panel del docente → Versiones, escribir las notas: los estudiantes verán "Hay una actualización".

## Conectar la base de datos
1. Crear el proyecto Supabase "Rural360 Meducators" y aplicar `supabase/migrations/001_base.sql`.
2. Poner `SUPABASE_URL` y la llave pública en `js/config.js`.
3. Crear la cuenta del docente y marcarla como admin:
   `update perfiles set rol = 'admin', activo = true where correo = '<correo del docente>';`
4. En Supabase → Authentication → URL configuration: Site URL = la URL de Netlify.
