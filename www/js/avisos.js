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

const ID_TURNO = 8000, MAX_TURNOS = 20;   // 2 avisos por turno: 8000–8039

async function permiso(ln) {
  let perm = await ln.checkPermissions().catch(() => ({ display: 'denied' }));
  if (perm.display !== 'granted' && !(await kv.get('avisosPedidos'))) {
    await kv.set('avisosPedidos', true);
    perm = await ln.requestPermissions().catch(() => ({ display: 'denied' }));
  }
  return perm.display === 'granted';
}

async function reprogramar() {
  const ln = LN();
  if (!ln) return;
  const [pacientes, registros, citas, turnos] = await Promise.all([listar('pacientes'), listar('registros'), listar('citas'), listar('turnos')]);
  const notifications = [...avisosPendientes(pacientes, registros, citas), ...avisosTurnos(turnos)];
  await ln.cancel({ notifications: [...IDS, ...Array.from({ length: MAX_TURNOS * 2 }, (_, i) => ID_TURNO + i)].map((id) => ({ id })) }).catch(() => {});
  if (!notifications.length || !(await permiso(ln))) return;
  await ln.schedule({ notifications }).catch(() => {});
}

// Resumen de pendientes clínicos: 7:30 de las próximas 3 mañanas
function avisosPendientes(pacientes, registros, citas) {
  const al = calcularAlertas(pacientes, registros, citas);
  const rojo = new Set(al.filter((a) => a.nivel === 'rojo').map((a) => a.paciente?.id)).size;
  const amar = new Set(al.filter((a) => a.nivel === 'amarillo').map((a) => a.paciente?.id)).size;
  if (!rojo && !amar) return [];
  const partes = [];
  if (rojo) partes.push(`${rojo} paciente(s) con pendientes atrasados`);
  if (amar) partes.push(`${amar} con vacunas o controles que tocan ahora`);
  const ahora = new Date();
  return IDS.map((id, i) => {
    const at = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + i, 7, 30);
    if (at <= ahora) at.setDate(at.getDate() + IDS.length);
    return { id, title: 'Rural360 · Tus pendientes de hoy', body: partes.join(' y ') + '. Toca para ver las alertas.', schedule: { at, allowWhileIdle: true }, extra: { ruta: '#/alertas' } };
  });
}

// Turnos: aviso la noche anterior (19:00) y 1 hora antes del inicio
const NOMBRE_TURNO = { turno: 'Turno', guardia: 'Guardia', extramural: 'Salida extramural', brigada: 'Brigada', capacitacion: 'Capacitación', otro: 'Actividad' };
export function avisosTurnos(turnos, ahora = new Date()) {
  const out = [];
  const prox = turnos.filter((t) => !t.deleted && t.inicio && NOMBRE_TURNO[t.tipo])
    .map((t) => { const [y, m, d] = t.fecha.split('-').map(Number), [h, mi] = t.inicio.split(':').map(Number); return { t, ini: new Date(y, m - 1, d, h, mi) }; })
    .filter((x) => x.ini > ahora).sort((a, b) => a.ini - b.ini).slice(0, MAX_TURNOS);
  prox.forEach(({ t, ini }, i) => {
    const nombre = NOMBRE_TURNO[t.tipo], lugar = t.lugar ? ` en ${t.lugar}` : '';
    const hora = `${t.inicio}${t.fin ? '–' + t.fin : ''}`;
    const noche = new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() - 1, 19, 0);
    if (noche > ahora) out.push({ id: ID_TURNO + i * 2, title: `Mañana: ${nombre.toLowerCase()} ${hora}`, body: `Tienes ${nombre.toLowerCase()}${lugar}. Toca para ver tus turnos.`, schedule: { at: noche, allowWhileIdle: true }, extra: { ruta: '#/turnos' } });
    const antes = new Date(ini.getTime() - 60 * 60 * 1000);
    if (antes > ahora) out.push({ id: ID_TURNO + i * 2 + 1, title: `${nombre} en 1 hora (${t.inicio})`, body: `Empieza a las ${t.inicio}${lugar}.`, schedule: { at: antes, allowWhileIdle: true }, extra: { ruta: '#/turnos' } });
  });
  return out;
}

// Al tocar la notificación, abrir Alertas
export function escucharToques() {
  const ln = LN();
  ln?.addListener?.('localNotificationActionPerformed', (e) => {
    const ruta = e?.notification?.extra?.ruta;
    if (ruta) location.hash = ruta;
  });
}
