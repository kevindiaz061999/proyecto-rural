// Notificaciones en el celular (solo app nativa): resumen diario de pendientes a las 7:30.
// Se reprograman cada vez que cambian los datos, así el mensaje refleja lo último registrado.
import { listar, kv } from './db.js';
import { calcularAlertas } from './clinica.js';

const IDS = [7301, 7302, 7303];   // próximas 3 mañanas
const LN = () => window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.LocalNotifications : null;

let timer;
export function programarAvisos(ms = 3000) {
  clearTimeout(timer);
  timer = setTimeout(() => reprogramar().catch(() => {}), ms);
}

async function reprogramar() {
  const ln = LN();
  if (!ln) return;
  const [pacientes, registros, citas] = await Promise.all([listar('pacientes'), listar('registros'), listar('citas')]);
  const al = calcularAlertas(pacientes, registros, citas);
  const rojo = new Set(al.filter((a) => a.nivel === 'rojo').map((a) => a.paciente?.id)).size;
  const amar = new Set(al.filter((a) => a.nivel === 'amarillo').map((a) => a.paciente?.id)).size;
  await ln.cancel({ notifications: IDS.map((id) => ({ id })) }).catch(() => {});
  if (!rojo && !amar) return;

  let perm = await ln.checkPermissions().catch(() => ({ display: 'denied' }));
  if (perm.display !== 'granted' && !(await kv.get('avisosPedidos'))) {
    await kv.set('avisosPedidos', true);
    perm = await ln.requestPermissions().catch(() => ({ display: 'denied' }));
  }
  if (perm.display !== 'granted') return;

  const partes = [];
  if (rojo) partes.push(`${rojo} paciente(s) con pendientes atrasados`);
  if (amar) partes.push(`${amar} con vacunas o controles que tocan ahora`);
  const ahora = new Date();
  const notifications = IDS.map((id, i) => {
    const at = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + i, 7, 30);
    if (at <= ahora) at.setDate(at.getDate() + IDS.length);
    return { id, title: 'Rural360 · Tus pendientes de hoy', body: partes.join(' y ') + '. Toca para ver las alertas.', schedule: { at, allowWhileIdle: true }, extra: { ruta: '#/alertas' } };
  });
  await ln.schedule({ notifications }).catch(() => {});
}

// Al tocar la notificación, abrir Alertas
export function escucharToques() {
  const ln = LN();
  ln?.addListener?.('localNotificationActionPerformed', (e) => {
    const ruta = e?.notification?.extra?.ruta;
    if (ruta) location.hash = ruta;
  });
}
