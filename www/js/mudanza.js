// Mudanza de dominio: rural360.meducators.study → rural360.meducators.pro.
// El navegador guarda los datos del celular separados por dominio, así que antes de mudar a alguien:
// 1) se sube a Supabase todo lo pendiente (pacientes, citas, registros… de la cola),
// 2) lo que solo vive en el celular (informes, borradores, favoritos, atajos) se guarda en su cuenta (tabla traspasos),
// 3) recién entonces se le lleva al dominio nuevo, donde al iniciar sesión se le devuelve todo.
// Si no hay señal o falta sincronizar algo, NO se le mueve: sigue trabajando normal.
import { supa, sincronizar } from './sync.js';
import { kv, outbox } from './db.js';
import { esc } from './ui.js';

export const VIEJO = 'rural360.meducators.study';
export const NUEVO = 'rural360.meducators.pro';
const PREFIJOS = ['informe:', 'notaVoz:', 'plantillaVoz:', 'ck:', 'examenBorrador:'];
const CLAVES = ['cieFavoritos', 'cieRecientes', 'atajos', 'tramites:destinatario', 'avisosVistos', 'avisosNotificados',
  'cronogramaVisto', 'clases:prog', 'clases:pend', 'perfilPendiente', 'sugerencias'];
const llevar = (k) => typeof k === 'string' && (CLAVES.includes(k) || PREFIJOS.some((p) => k.startsWith(p)));

export async function datosLocales() {
  const out = {};
  for (const k of await kv.claves()) {
    if (!llevar(k)) continue;
    const v = await kv.get(k);
    if (v != null && v !== '' && !(Array.isArray(v) && !v.length)) out[k] = v;
  }
  return out;
}

function aviso(html) {
  let b = document.getElementById('mudanza-aviso');
  if (!b) { b = document.createElement('div'); b.id = 'mudanza-aviso'; b.className = 'mudanza-aviso'; document.body.appendChild(b); }
  b.innerHTML = html;
}

async function nuevoResponde() {
  // Debe responder la app de verdad (no una página de error o de estacionamiento del dominio)
  try {
    const r = await fetch(`https://${NUEVO}/version.json?m=${Date.now()}`, { cache: 'no-store' });
    const v = r.ok ? await r.json() : null;
    return !!(v && v.version);
  } catch { return false; }
}

let reintento = null, enCurso = false;
const reintentar = (ms) => { clearTimeout(reintento); reintento = setTimeout(() => mudarDesdeViejo(), ms); };

// En el dominio viejo: preparar y llevar al nuevo
export async function mudarDesdeViejo({ host = location.hostname } = {}) {
  if (host !== VIEJO || !supa || enCurso) return 'no-aplica';
  enCurso = true;
  try {
    if (!navigator.onLine) {
      aviso('📦 <b>Rural360 se muda a una nueva dirección.</b> Conéctate a internet para guardar tus datos y pasarte.');
      addEventListener('online', () => mudarDesdeViejo(), { once: true });
      return 'sin-senal';
    }
    if (!(await nuevoResponde())) return 'nuevo-no-responde';     // nunca mandar a alguien a un sitio caído
    const { data: { session } } = await supa.auth.getSession();
    if (session) await sincronizar();
    const pendientes = (await outbox.todos()).length;
    if (pendientes) {
      aviso(session
        ? `📦 <b>Rural360 se muda a una nueva dirección.</b> Guardando ${pendientes} cambio(s) en la nube antes de pasarte…`
        : '📦 <b>Rural360 se muda a una nueva dirección.</b> Inicia sesión para guardar tus datos antes de pasarte.');
      if (session) reintentar(30000);
      return 'pendientes';
    }
    if (session) {
      const datos = await datosLocales();
      if (Object.keys(datos).length) {
        const { error } = await supa.from('traspasos').upsert({ user_id: session.user.id, datos, aplicado: false, updated_at: new Date().toISOString() });
        if (error) { reintentar(60000); return 'error-traspaso'; }
      }
    }
    const destino = `https://${NUEVO}/${location.hash || ''}`;
    // Ya vio el aviso antes (ícono viejo en el celular): pasar directo, sin esperar
    if (await kv.get('mudanzaHecha')) { location.replace(destino); return 'mudado'; }
    await kv.set('mudanzaHecha', true);
    document.getElementById('mudanza-aviso')?.remove();
    const o = document.createElement('div');
    o.className = 'mudanza-pantalla';
    o.innerHTML = `<div class="card"><div class="mudanza-ico">🏠➡️</div><h1>Rural360 tiene nueva dirección</h1>
      <p><b>${esc(NUEVO)}</b></p>
      <p>Tus pacientes, informes y avances ya están guardados en tu cuenta. Al entrar, <b>inicia sesión con tu mismo correo y contraseña</b> y todo aparecerá.</p>
      <p class="muted">Si tenías Rural360 instalada en la pantalla de inicio, instálala de nuevo desde la nueva dirección y borra el ícono anterior.</p>
      <a class="btn btn-cta" href="${destino}">Ir a la nueva dirección</a></div>`;
    document.body.appendChild(o);
    setTimeout(() => location.replace(destino), 6000);
    return 'mudado';
  } finally { enCurso = false; }
}

// En el dominio nuevo (o cualquier otro): devolver al celular lo que se guardó al mudarse
export async function recibirTraspaso() {
  if (!supa || !navigator.onLine) return 0;
  const { data: { session } } = await supa.auth.getSession();
  if (!session) return 0;
  const { data, error } = await supa.from('traspasos').select('datos,aplicado').eq('user_id', session.user.id).maybeSingle();
  if (error || !data || data.aplicado) return 0;
  let n = 0;
  for (const [k, v] of Object.entries(data.datos || {})) {
    if (!llevar(k)) continue;
    const actual = await kv.get(k);
    if (actual == null || actual === '' || (Array.isArray(actual) && !actual.length)) { await kv.set(k, v); n++; }
  }
  await supa.from('traspasos').update({ aplicado: true }).eq('user_id', session.user.id);
  return n;
}
