// Notificaciones en el celular (solo app nativa): resumen diario de pendientes a las 7:30.
// Se reprograman cada vez que cambian los datos, así el mensaje refleja lo último registrado.
import { listar, kv } from './db.js';
import { calcularAlertas } from './clinica.js';
import { plataformaDe } from './cronograma.js';

const IDS = [7301, 7302, 7303];   // próximas 3 mañanas
const LN = () => window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins?.LocalNotifications : null;

let timer;
export function programarAvisos(ms = 3000) {
  clearTimeout(timer);
  timer = setTimeout(() => reprogramar().catch(() => {}), ms);
}

const ID_TURNO = 8000, MAX_TURNOS = 20;   // 2 avisos por turno: 8000–8039
const ID_SESION = 9000, MAX_SESIONES = 15; // 2 avisos por clase en vivo: 9000–9029
const ID_AVISO = 9500;                     // avisos del docente / clases nuevas (inmediatos)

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
  const [pacientes, registros, citas, turnos, crono] = await Promise.all([listar('pacientes'), listar('registros'), listar('citas'), listar('turnos'), kv.get('cronograma')]);
  const notifications = [...avisosPendientes(pacientes, registros, citas), ...avisosTurnos(turnos), ...avisosSesiones(crono?.sesiones || [])];
  await ln.cancel({ notifications: [...IDS, ...Array.from({ length: MAX_TURNOS * 2 }, (_, i) => ID_TURNO + i), ...Array.from({ length: MAX_SESIONES * 2 }, (_, i) => ID_SESION + i)].map((id) => ({ id })) }).catch(() => {});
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

// Clases en vivo: aviso el mismo día a las 8:00 (o la noche anterior a las 20:00 si empieza antes de las 10:00) y 15 min antes
export function avisosSesiones(sesiones, ahora = new Date()) {
  const out = [];
  const prox = sesiones.filter((s) => s.publicada !== false && !s.cancelada && new Date(s.inicio) > ahora)
    .sort((a, b) => a.inicio.localeCompare(b.inicio)).slice(0, MAX_SESIONES);
  prox.forEach((s, i) => {
    const ini = new Date(s.inicio), hh = ini.toTimeString().slice(0, 5), pf = plataformaDe(s.enlace);
    const temprano = ini.getHours() < 10;
    const dia = temprano ? new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() - 1, 20, 0) : new Date(ini.getFullYear(), ini.getMonth(), ini.getDate(), 8, 0);
    if (dia > ahora) out.push({ id: ID_SESION + i * 2, title: `${temprano ? 'Mañana' : 'Hoy'} a las ${hh}: clase en vivo`, body: `${s.titulo}${s.temas ? ' · ' + s.temas.slice(0, 90) : ''}`, schedule: { at: dia, allowWhileIdle: true }, extra: { ruta: '#/cronograma' } });
    const antes = new Date(ini.getTime() - 15 * 60000);
    if (antes > ahora) out.push({ id: ID_SESION + i * 2 + 1, title: `En 15 min: ${s.titulo}`, body: s.enlace ? `Toca para unirte por ${pf.nombre}.` : 'Toca para ver el enlace.', schedule: { at: antes, allowWhileIdle: true }, extra: { ruta: '#/cronograma' } });
  });
  return out;
}

// Avisos nuevos del docente (clase en vivo programada, clase grabada subida, cambios de horario):
// notificación inmediata en el celular. La primera vez solo se marcan como vistos, para no llenar de golpe.
export async function notificarAvisosNuevos(avisos) {
  const ya = await kv.get('avisosNotificados');
  const ids = avisos.map((a) => a.id);
  await kv.set('avisosNotificados', [...new Set([...(ya || []), ...ids])].slice(-200));
  if (!ya) return [];
  const nuevos = avisos.filter((a) => !ya.includes(a.id) && Date.now() - new Date(a.created_at) < 3 * 864e5).slice(0, 3);
  if (!nuevos.length) return [];
  const ln = LN();
  if (ln) {
    if (await permiso(ln)) await ln.schedule({ notifications: nuevos.map((a, i) => ({ id: ID_AVISO + ((Date.now() / 1000 | 0) + i) % 400, title: a.titulo, body: a.cuerpo || 'Toca para ver.', schedule: { at: new Date(Date.now() + 1500) }, extra: { ruta: a.ruta || '#/inicio' } })) }).catch(() => {});
  } else if ('Notification' in window && Notification.permission === 'granted') {
    const reg = await navigator.serviceWorker?.getRegistration?.().catch(() => null);
    for (const a of nuevos) {
      const op = { body: a.cuerpo || '', icon: '/assets/icons/icon-192.png', badge: '/assets/icons/icon-192.png', tag: a.id, data: { ruta: a.ruta || '#/inicio' } };
      try { reg ? await reg.showNotification(a.titulo, op) : new Notification(a.titulo, op); } catch { /* el navegador no lo permite */ }
    }
  }
  return nuevos;
}

// Al tocar la notificación, abrir Alertas
export function escucharToques() {
  const ln = LN();
  ln?.addListener?.('localNotificationActionPerformed', (e) => {
    const ruta = e?.notification?.extra?.ruta;
    if (ruta) location.hash = ruta;
  });
}
