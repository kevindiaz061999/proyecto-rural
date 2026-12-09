// Sincronización con Supabase: sube la cola local y baja cambios de otros dispositivos.
import { TABLAS, outbox, obtener, aplicarRemoto, kv } from './db.js';

const cfg = window.RURAL360_CONFIG;
export const supa = cfg.SUPABASE_URL && window.supabase
  ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true } })
  : null;
export const modoLocal = !supa;

const CAMPOS = {
  pacientes: ['id','user_id','nombres','apellidos','cedula','fecha_nac','sexo','telefono','comunidad','direccion','grupos','lat','lng','notas','datos','deleted','created_at','updated_at'],
  citas: ['id','user_id','paciente_id','tipo','fecha','estado','notas','deleted','created_at','updated_at'],
  registros: ['id','user_id','paciente_id','tipo','fecha','datos','deleted','created_at','updated_at'],
  bitacora: ['id','user_id','fecha','tipo','descripcion','cantidad','deleted','created_at','updated_at'],
  frio: ['id','user_id','fecha','turno','equipo','temp','minima','maxima','notas','deleted','created_at','updated_at'],
  turnos: ['id','user_id','fecha','inicio','fin','tipo','lugar','notas','deleted','created_at','updated_at'],
};
const limpiar = (t, r, uid) => {
  const o = {};
  for (const c of CAMPOS[t]) if (r[c] !== undefined) o[c] = r[c] === '' ? null : r[c];
  o.user_id = uid;
  return o;
};

let corriendo = false;
export const estado = { pendientes: 0, ultima: null, error: null };

export async function contarPendientes() {
  estado.pendientes = (await outbox.todos()).length;
  window.dispatchEvent(new CustomEvent('rural360:sync', { detail: estado }));
  return estado.pendientes;
}

export async function sincronizar() {
  if (!supa || corriendo || !navigator.onLine) return contarPendientes();
  const { data: { session } } = await supa.auth.getSession();
  if (!session) return contarPendientes();
  corriendo = true;
  const uid = session.user.id;
  try {
    // 1) Subir (pacientes antes que citas por la llave foránea)
    const cola = (await outbox.todos()).sort((a, b) => TABLAS.indexOf(a.tabla) - TABLAS.indexOf(b.tabla));
    for (const it of cola) {
      const reg = await obtener(it.tabla, it.id);
      if (!reg) { await outbox.quitar(it.key, it.at); continue; }
      const { error } = await supa.from(it.tabla).upsert(limpiar(it.tabla, reg, uid));
      if (error) throw error;
      await outbox.quitar(it.key, it.at);
    }
    // 2) Bajar cambios
    for (const t of TABLAS) {
      const desde = (await kv.get('pull:' + t)) || '1970-01-01T00:00:00Z';
      let max = desde;
      for (let pag = 0; ; pag++) {
        const { data, error } = await supa.from(t).select('*').gt('updated_at', desde)
          .order('updated_at', { ascending: true }).range(pag * 500, pag * 500 + 499);
        if (error) throw error;
        if (data.length) { await aplicarRemoto(t, data); max = data[data.length - 1].updated_at; }
        if (data.length < 500) break;
      }
      await kv.set('pull:' + t, max);
    }
    estado.ultima = new Date().toISOString();
    estado.error = null;
    await kv.set('ultimaSync', estado.ultima);
  } catch (e) {
    estado.error = e.message || String(e);
  } finally {
    corriendo = false;
    await contarPendientes();
  }
}

let timer;
export function programarSync(ms = 1500) {
  clearTimeout(timer);
  timer = setTimeout(sincronizar, ms);
}

export function iniciarSync() {
  window.addEventListener('online', () => sincronizar());
  window.addEventListener('rural360:cambio', () => { contarPendientes(); programarSync(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sincronizar(); });
  setInterval(sincronizar, 60_000);
  sincronizar();
}

// Errores y uso: se guardan localmente y se envían cuando hay señal
export async function registrarError(err) {
  const lista = (await kv.get('errores')) || [];
  lista.push({ ...err, version_app: cfg.VERSION, dispositivo: navigator.userAgent.slice(0, 200), pantalla: location.hash, created_at: new Date().toISOString() });
  await kv.set('errores', lista.slice(-50));
  enviarPendientesAdmin();
}
export async function registrarUso(herramienta) {
  const lista = (await kv.get('uso')) || [];
  lista.push({ herramienta, created_at: new Date().toISOString() });
  await kv.set('uso', lista.slice(-500));
}
export async function enviarPendientesAdmin() {
  if (!supa || !navigator.onLine) return;
  const { data: { session } } = await supa.auth.getSession();
  if (!session) return;
  const errores = (await kv.get('errores')) || [];
  if (errores.length) {
    const { error } = await supa.from('errores').insert(errores.map((e) => ({ ...e, user_id: session.user.id })));
    if (!error) await kv.set('errores', []);
  }
  const uso = (await kv.get('uso')) || [];
  if (uso.length) {
    const { error } = await supa.from('uso_eventos').insert(uso.map((u) => ({ ...u, user_id: session.user.id })));
    if (!error) await kv.set('uso', []);
  }
}
