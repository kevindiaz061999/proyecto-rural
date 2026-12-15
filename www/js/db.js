// Almacenamiento local (IndexedDB). Todo se guarda primero aquí; sync.js lo sube a Supabase.
const DB_NAME = 'rural360';
const DB_VER = 4;
export const TABLAS = ['pacientes', 'citas', 'registros', 'bitacora', 'frio', 'turnos'];

let dbp;
function abrir() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, DB_VER);
    r.onupgradeneeded = () => {
      const db = r.result;
      for (const t of TABLAS) if (!db.objectStoreNames.contains(t)) db.createObjectStore(t, { keyPath: 'id' });
      if (!db.objectStoreNames.contains('outbox')) db.createObjectStore('outbox', { keyPath: 'key' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}

function tx(store, mode, fn) {
  return abrir().then((db) => new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let out;
    Promise.resolve(fn(s)).then((v) => { out = v; });
    t.oncomplete = () => res(out);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  }));
}
const req2p = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export const kv = {
  get: (k) => tx('kv', 'readonly', (s) => req2p(s.get(k))),
  set: (k, v) => tx('kv', 'readwrite', (s) => { s.put(v, k); }),
  del: (k) => tx('kv', 'readwrite', (s) => { s.delete(k); }),
  claves: () => tx('kv', 'readonly', (s) => req2p(s.getAllKeys())),
};

export const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    }));

// Lista registros no borrados
export async function listar(tabla) {
  const todos = await tx(tabla, 'readonly', (s) => req2p(s.getAll()));
  return todos.filter((r) => !r.deleted);
}
export const obtener = (tabla, id) => tx(tabla, 'readonly', (s) => req2p(s.get(id)));

// Guarda (crea o edita) y deja el cambio en la cola de sincronización
export async function guardar(tabla, datos) {
  const ahora = new Date().toISOString();
  const previo = datos.id ? await obtener(tabla, datos.id) : null;
  const reg = { ...(previo || {}), ...datos, id: datos.id || uuid(), updated_at: ahora, deleted: datos.deleted ?? previo?.deleted ?? false };
  if (!previo) reg.created_at = ahora;
  const db = await abrir();
  await new Promise((res, rej) => {
    const t = db.transaction([tabla, 'outbox'], 'readwrite');
    t.objectStore(tabla).put(reg);
    t.objectStore('outbox').put({ key: `${tabla}:${reg.id}`, tabla, id: reg.id, at: ahora });
    t.oncomplete = res; t.onerror = () => rej(t.error);
  });
  window.dispatchEvent(new CustomEvent('rural360:cambio', { detail: { tabla } }));
  return reg;
}
export const borrar = (tabla, id) => guardar(tabla, { id, deleted: true });

// Usado por sync.js
export const outbox = {
  todos: () => tx('outbox', 'readonly', (s) => req2p(s.getAll())),
  quitar: (key, at) => tx('outbox', 'readwrite', async (s) => {
    const it = await req2p(s.get(key));
    if (it && it.at === at) s.delete(key);   // si cambió mientras subía, se queda
  }),
};
export async function aplicarRemoto(tabla, filas) {
  const pendientes = new Set((await outbox.todos()).filter((o) => o.tabla === tabla).map((o) => o.id));
  await tx(tabla, 'readwrite', async (s) => {
    for (const f of filas) {
      if (pendientes.has(f.id)) continue;      // cambio local sin subir: gana el local
      s.put(f);
    }
  });
}

export async function exportarTodo() {
  const out = { exportado: new Date().toISOString(), perfil: await kv.get('perfil') };
  for (const t of TABLAS) out[t] = await listar(t);
  return out;
}

export async function borrarTodoLocal() {
  const db = await abrir();
  db.close(); dbp = null;
  await new Promise((res) => { const r = indexedDB.deleteDatabase(DB_NAME); r.onsuccess = r.onerror = r.onblocked = res; });
}
