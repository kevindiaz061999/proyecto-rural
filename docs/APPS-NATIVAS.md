# Rural360 en App Store y Google Play

Rural360 es una sola app (carpeta `www/`) empaquetada con **Capacitor** como app nativa:

| | Carpeta | Se compila en |
|---|---|---|
| Web (Cloudflare Pages) | `www/` | Cloudflare Pages |
| Android | `android/` | GitHub Actions → workflow **App Android** |
| iPhone | `ios/` | GitHub Actions (Mac de GitHub) → workflow **App iPhone** |

Identificador de la app en ambas tiendas: **`com.meducators.rural360`** · Nombre: **Rural360**

## 1. Probar en Android ya mismo (sin cuenta de Google)
1. GitHub → repositorio → pestaña **Actions** → **App Android** → la última ejecución en verde.
2. Abajo, en **Artifacts**, descarga `rural360-android-prueba-…` (es un .zip con `app-debug.apk`).
3. Pasa el `.apk` al celular Android y ábrelo (acepta "instalar apps de origen desconocido").

## 2. Google Play (25 USD, pago único)
1. Crear la cuenta en https://play.google.com/console (cuenta de organización si es a nombre de Meducators).
2. Crear la **llave de firma** (una sola vez, guardarla para siempre: sin ella no se puede actualizar la app):
   ```
   keytool -genkeypair -v -keystore rural360.jks -alias rural360 -keyalg RSA -keysize 2048 -validity 10000
   ```
3. En GitHub → **Settings → Secrets and variables → Actions → New repository secret**, crear:
   - `ANDROID_KEYSTORE_BASE64`: el archivo `rural360.jks` en base64 (`base64 -w0 rural360.jks`)
   - `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (= `rural360`), `ANDROID_KEY_PASSWORD`
4. Volver a ejecutar **App Android**: aparece el artifact `rural360-android-google-play-…` con `app-release.aab`.
5. En Play Console: crear la app → subir el `.aab` en **Pruebas internas** → luego **Producción**.
   Google pide: política de privacidad (URL), capturas, descripción, clasificación de contenido y el formulario de "Seguridad de los datos" (la app guarda datos de salud).

## 3. App Store (99 USD al año)
1. Inscribirse en el **Apple Developer Program**: https://developer.apple.com/programs/ (como organización requiere número D-U-N-S).
2. En https://appstoreconnect.apple.com → **Apps → +** → nueva app con el identificador `com.meducators.rural360`.
3. **Users and Access → Integrations → App Store Connect API → +** (rol *App Manager*). Descargar la llave `.p8` (solo se descarga una vez).
4. En GitHub → Secrets, crear:
   - `APPSTORE_API_KEY_P8`: el contenido completo del archivo `.p8`
   - `APPSTORE_API_KEY_ID`: el *Key ID*
   - `APPSTORE_API_ISSUER_ID`: el *Issuer ID* (arriba en esa misma página)
   - `APPLE_TEAM_ID`: el *Team ID* (developer.apple.com → Membership)
5. Ejecutar **App iPhone** en Actions: compila, firma y sube la app a App Store Connect.
6. En **TestFlight** se instala en iPhones de prueba; luego **Enviar a revisión** para publicarla.
   Apple pide: política de privacidad, capturas de iPhone, descripción y una **cuenta de prueba** para el revisor (crear un código de acceso solo para Apple).

## Actualizar la app
1. Cambiar el código en `www/` y subir la versión en `www/js/config.js`, `www/sw.js` y `www/version.json`.
2. Al subir a `main`: Cloudflare Pages publica la web y GitHub compila Android e iPhone.
3. Subir el nuevo `.aab` a Google Play y enviar la nueva versión de TestFlight a revisión en App Store.

## Desarrollo local
```
npm ci
npx cap sync          # copia www/ a android/ e ios/ (necesita Node 24)
npm run assets        # regenera íconos y pantalla de inicio desde assets/
```
