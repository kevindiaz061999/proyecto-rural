# Rural360 Meducators

App instalable (PWA) para los estudiantes del curso RURAL de Meducators: Medicina, Enfermería y Odontología.
Funciona sin internet (IndexedDB) y se respalda en Supabase cuando hay señal.

- Cloudflare Pages: proyecto `proyecto-rural` → https://rural360.meducators.pro (CNAME `rural360` en Namecheap → proyecto-rural.pages.dev).
  La dirección vieja https://rural360.meducators.study (CNAME en Netlify DNS) sigue activa: `www/js/mudanza.js` sube los datos pendientes del celular (tabla `traspasos`) y lleva al estudiante a la nueva; no quitarla hasta que nadie entre por ahí.
- Plan y catálogo: `docs/PLAN-APP-RURAL.md`, `docs/CATALOGO-HERRAMIENTAS.md`

## Estructura
| Archivo | Qué es |
|---|---|
| `www/` | La app (web). Todo lo de abajo está dentro de `www/` |
| `android/`, `ios/` | Apps nativas (Capacitor) · ver `docs/APPS-NATIVAS.md` |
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
2. Subir a `main`: Cloudflare Pages publica `www/` y GitHub Actions compila Android e iPhone.
3. En el panel del docente → Versiones, escribir las notas: los estudiantes verán "Hay una actualización".

## Base de datos
- Supabase: proyecto **Rural360 Meducators** (organización PROYECTO RURAL, región São Paulo), ya conectado en `js/config.js`.
- Migraciones aplicadas: `supabase/migrations/001_base.sql` y `002_seguridad_y_docente.sql`.
- Docentes: se crean con un código de acceso con `rol = 'admin'` (desde SQL), o desde SQL:
  `update perfiles set rol = 'admin' where correo = '<correo del docente>';`
- En Supabase → Authentication → URL configuration: Site URL = https://rural360.meducators.pro (y en Redirect URLs, ambos dominios).
