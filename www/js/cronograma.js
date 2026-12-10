// Cronograma de clases en vivo (Google Meet / Zoom): temas, botón para unirse, calendario y recordatorios.
import { supa } from './sync.js';
import { kv } from './db.js';
import { esc, toast, descargar, MESES_LARGO } from './ui.js';

const K = 'cronograma';
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const ANTES_MIN = 15;   // el botón “Unirme” se destaca 15 min antes

export function plataformaDe(url) {
  const u = String(url || '');
  if (/zoom\.(us|com)/i.test(u)) return { nombre: 'Zoom', ico: '🎥', cls: 'zoom' };
  if (/meet\.google\./i.test(u)) return { nombre: 'Google Meet', ico: '📹', cls: 'meet' };
  if (/teams\.(microsoft|live)\./i.test(u)) return { nombre: 'Teams', ico: '💬', cls: 'teams' };
  return { nombre: 'enlace', ico: '🔗', cls: 'otro' };
}

export const finDe = (s) => new Date(new Date(s.inicio).getTime() + (s.duracion_min || 60) * 60000);
export function estadoSesion(s, ahora = new Date()) {
  if (s.cancelada) return 'cancelada';
  const ini = new Date(s.inicio), fin = finDe(s);
  if (ahora > fin) return 'pasada';
  if (ahora >= ini) return 'envivo';
  if (ini - ahora <= ANTES_MIN * 60000) return 'porempezar';
  return 'proxima';
}

const hora = (d) => d.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', hour12: false });
const fechaLarga = (d) => `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES_LARGO[d.getMonth()]}`;
function cuando(s, ahora = new Date()) {
  const d = new Date(s.inicio), hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
  const dias = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - hoy) / 864e5);
  const dia = dias === 0 ? 'Hoy' : dias === 1 ? 'Mañana' : dias > 1 && dias < 7 ? DIAS[d.getDay()][0].toUpperCase() + DIAS[d.getDay()].slice(1) : fechaLarga(d);
  return `${dia}${dias > 1 && dias < 7 ? ' ' + d.getDate() : ''} · ${hora(d)}–${hora(finDe(s))}`;
}
function faltan(s, ahora = new Date()) {
  const m = Math.round((new Date(s.inicio) - ahora) / 60000);
  if (m <= 0) return '';
  if (m < 60) return `empieza en ${m} min`;
  if (m < 24 * 60) return `en ${Math.floor(m / 60)} h ${m % 60 ? (m % 60) + ' min' : ''}`.trim();
  const d = Math.round(m / 1440); return `en ${d} día${d > 1 ? 's' : ''}`;
}

// ───────── Datos ─────────
export async function cargarSesiones({ forzar = false } = {}) {
  let c = await kv.get(K);
  if (supa && navigator.onLine && (forzar || !c || Date.now() - (c.at || 0) > 60e3)) {
    try {
      const desde = new Date(Date.now() - 120 * 864e5).toISOString();
      const { data, error } = await supa.from('clases_sesiones').select('*').gte('inicio', desde).order('inicio');
      if (error) throw error;
      c = { at: Date.now(), sesiones: data };
      await kv.set(K, c);
    } catch (e) { console.warn('cronograma', e); }
  }
  return c?.sesiones || [];
}

export async function proximaSesion(ahora = new Date()) {
  const l = ((await kv.get(K))?.sesiones || []).filter((s) => s.publicada !== false && !s.cancelada && finDe(s) > ahora);
  return l.sort((a, b) => a.inicio.localeCompare(b.inicio))[0] || null;
}

// ───────── Calendario ─────────
const utc = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const detalle = (s) => [s.temas ? 'Temas: ' + s.temas : '', s.enlace ? `Unirse (${plataformaDe(s.enlace).nombre}): ${s.enlace}` : '', 'Cronograma: https://rural360.meducators.study/#/cronograma'].filter(Boolean).join('\n\n');

export function linkGoogle(s) {
  const p = new URLSearchParams({ action: 'TEMPLATE', text: s.titulo + ' · Rural360', dates: `${utc(new Date(s.inicio))}/${utc(finDe(s))}`, details: detalle(s), location: s.enlace || 'Clase en vivo', ctz: 'America/Guayaquil' });
  return 'https://calendar.google.com/calendar/render?' + p.toString();
}

const icsTxt = (t) => String(t || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
export function ics(lista) {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Meducators//Rural360//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Clases Rural360'];
  const ahora = utc(new Date());
  for (const s of lista) {
    L.push('BEGIN:VEVENT', `UID:${s.id}@rural360.meducators.study`, `DTSTAMP:${ahora}`, `DTSTART:${utc(new Date(s.inicio))}`, `DTEND:${utc(finDe(s))}`,
      `SUMMARY:${icsTxt(s.titulo)}`, `DESCRIPTION:${icsTxt(detalle(s))}`, `LOCATION:${icsTxt(s.enlace || 'Clase en vivo')}`, ...(s.enlace ? [`URL:${s.enlace}`] : []),
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsTxt(s.titulo)}`, 'TRIGGER:-PT15M', 'END:VALARM', 'END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.join('\r\n') + '\r\n';
}

const urlFeed = (token) => `${window.RURAL360_CONFIG?.SUPABASE_URL}/functions/v1/calendario?t=${token}`;

// ───────── Tarjeta para Inicio ─────────
export async function tarjetaInicio() {
  const s = await proximaSesion();
  if (!s || new Date(s.inicio) - Date.now() > 7 * 864e5) return '';
  const st = estadoSesion(s), pf = plataformaDe(s.enlace);
  const vivo = st === 'envivo' || st === 'porempezar';
  return `<section class="card cr-inicio ${vivo ? 'vivo' : ''}">
    <a href="#/cronograma" class="cr-inicio-txt"><small>${vivo ? '🔴 ' + (st === 'envivo' ? 'EN VIVO AHORA' : 'POR EMPEZAR') : '📅 PRÓXIMA CLASE EN VIVO'}</small>
      <b>${esc(s.titulo)}</b><span>${esc(cuando(s))}${st === 'proxima' ? ' · ' + faltan(s) : ''}</span></a>
    ${s.enlace ? `<a class="btn btn-sm ${vivo ? 'cr-unirme' : 'btn-borde'}" href="${esc(s.enlace)}" target="_blank" rel="noopener">${pf.ico} Unirme</a>` : ''}
  </section>`;
}

// ───────── Vista ─────────
export async function vistaCronograma(root, ctx) {
  let lista = await cargarSesiones();
  const admin = ctx.perfil?.rol === 'admin';

  const pintar = () => {
    const ahora = new Date();
    const vis = lista.filter((s) => s.publicada !== false || admin);
    const futuras = vis.filter((s) => finDe(s) > ahora || s.cancelada && new Date(s.inicio) > ahora).sort((a, b) => a.inicio.localeCompare(b.inicio));
    const pasadas = vis.filter((s) => !futuras.includes(s)).sort((a, b) => b.inicio.localeCompare(a.inicio));
    const prox = futuras.find((s) => !s.cancelada);

    const fila = (s) => {
      const st = estadoSesion(s, ahora), pf = plataformaDe(s.enlace), d = new Date(s.inicio);
      const vivo = st === 'envivo' || st === 'porempezar';
      return `<li class="cr-item cr-${st}" data-id="${s.id}">
        <div class="cr-fecha"><b>${d.getDate()}</b><span>${DIAS[d.getDay()].slice(0, 3)}</span></div>
        <div class="cr-cuerpo">
          <small>${esc(cuando(s, ahora))}${st === 'proxima' ? ` · ${faltan(s, ahora)}` : ''}${s.publicada === false ? ' · <span class="rojo">oculta</span>' : ''}</small>
          <b>${st === 'cancelada' ? '❌ ' : vivo ? '🔴 ' : ''}${esc(s.titulo)}</b>
          ${s.temas ? `<p>${esc(s.temas).replace(/\n/g, '<br>')}</p>` : ''}
          <div class="cr-btns">
            ${st === 'cancelada' ? '<span class="cr-tag">Cancelada</span>'
              : st === 'pasada' ? (s.clase_id ? `<a class="btn btn-sm" href="#/clase?id=${s.clase_id}">▶ Ver grabación</a>` : '<span class="cr-tag">Grabación pronto</span>')
              : `${s.enlace ? `<a class="btn btn-sm ${vivo ? 'cr-unirme' : 'btn-borde'}" href="${esc(s.enlace)}" target="_blank" rel="noopener">${pf.ico} ${vivo ? 'Unirme ahora' : 'Unirme'} · ${pf.nombre}</a>` : '<span class="cr-tag">El enlace se publica antes de la clase</span>'}
                 <a class="btn btn-sm btn-borde" href="${linkGoogle(s)}" target="_blank" rel="noopener">＋ Google Calendar</a>
                 <button class="btn btn-sm btn-borde" data-ics="${s.id}">⬇ .ics</button>`}
          </div>
        </div></li>`;
    };
    const porMes = (l) => {
      const g = [];
      for (const s of l) { const d = new Date(s.inicio), k = `${MESES_LARGO[d.getMonth()]} ${d.getFullYear()}`; (g.at(-1)?.k === k ? g.at(-1).l : (g.push({ k, l: [] }), g.at(-1).l)).push(s); }
      return g.map(({ k, l }) => `<h3 class="cr-mes">${k}</h3><ul class="cr-lista">${l.map(fila).join('')}</ul>`).join('');
    };

    root.innerHTML = `<div class="cr">
      <h1>📅 Cronograma de clases</h1>
      <p class="muted">Clases en vivo por Google Meet o Zoom, con los temas que vamos a revisar. Te avisamos cuando haya una nueva o cambie el horario.</p>
      ${admin ? '<a class="btn btn-sm btn-borde" href="#/admin?tab=cronograma">🎓 Programar o editar clases</a>' : ''}
      ${prox ? `<section class="card cr-hero ${['envivo', 'porempezar'].includes(estadoSesion(prox, ahora)) ? 'vivo' : ''}">
        <small>${estadoSesion(prox, ahora) === 'envivo' ? '🔴 EN VIVO AHORA' : estadoSesion(prox, ahora) === 'porempezar' ? '🔴 POR EMPEZAR' : 'PRÓXIMA CLASE · ' + faltan(prox, ahora).toUpperCase()}</small>
        <h2>${esc(prox.titulo)}</h2><p>${esc(cuando(prox, ahora))}</p>
        ${prox.enlace ? `<a class="btn cr-unirme" href="${esc(prox.enlace)}" target="_blank" rel="noopener">${plataformaDe(prox.enlace).ico} Unirme por ${plataformaDe(prox.enlace).nombre}</a>` : '<p class="cr-sin">El enlace aparecerá aquí antes de la clase.</p>'}
      </section>` : ''}
      <section class="card cr-vincular">
        <b>🔗 Vincular con mi calendario</b>
        <p class="muted">Todas las clases aparecen solas en tu Google Calendar o en el calendario del iPhone, y se actualizan si cambia algo.</p>
        <div class="cr-btns"><button class="btn btn-sm" id="cr-sus">Vincular calendario</button><button class="btn btn-sm btn-borde" id="cr-todo" ${futuras.some((s) => !s.cancelada) ? '' : 'disabled'}>⬇ Descargar próximas (.ics)</button>
        ${'Notification' in window && !window.Capacitor?.isNativePlatform?.() && Notification.permission === 'default' ? '<button class="btn btn-sm btn-borde" id="cr-notif">🔔 Activar avisos</button>' : ''}</div>
        <div id="cr-feed"></div>
      </section>
      ${futuras.length ? `<h2 class="cr-sec">Próximas clases</h2>${porMes(futuras)}` : `<div class="vacio"><div class="vacio-ico">📅</div><p>${!supa ? 'El cronograma necesita la conexión a la base de datos.' : 'Aún no hay clases en vivo programadas. Te avisaremos cuando se publiquen.'}</p></div>`}
      ${pasadas.length ? `<details class="cr-pasadas"><summary>Temas ya revisados (${pasadas.length})</summary>${porMes(pasadas)}</details>` : ''}
      ${!navigator.onLine ? '<p class="muted">Sin internet: ves el último cronograma guardado.</p>' : ''}
    </div>`;

    root.querySelectorAll('[data-ics]').forEach((b) => b.onclick = () => {
      const s = lista.find((x) => x.id === b.dataset.ics);
      descargar(`clase-${s.inicio.slice(0, 10)}.ics`, ics([s]), 'text/calendar');
    });
    root.querySelector('#cr-todo').onclick = () => descargar('clases-rural360.ics', ics(futuras.filter((s) => !s.cancelada)), 'text/calendar');
    const bn = root.querySelector('#cr-notif');
    if (bn) bn.onclick = async () => { const p = await Notification.requestPermission(); toast(p === 'granted' ? 'Avisos activados' : 'No se activaron los avisos', p === 'granted' ? 'ok' : 'error'); bn.remove(); };
    root.querySelector('#cr-sus').onclick = async () => {
      const box = root.querySelector('#cr-feed');
      if (!supa || !navigator.onLine) return toast('Necesitas internet para vincular', 'error');
      const { data: token, error } = await supa.rpc('mi_token_calendario');
      if (error || !token) return toast('No se pudo generar el enlace', 'error');
      const url = urlFeed(token), webcal = url.replace(/^https:/, 'webcal:');
      box.innerHTML = `<ol class="cr-pasos">
        <li><b>Google Calendar</b> (Android o computadora): <a class="btn btn-sm" href="https://calendar.google.com/calendar/u/0/r?cid=${encodeURIComponent(webcal)}" target="_blank" rel="noopener">Agregar a Google Calendar</a></li>
        <li><b>iPhone</b>: <a class="btn btn-sm" href="${esc(webcal)}">Suscribirme en Calendario</a></li>
        <li>Otro calendario: copia este enlace y agrégalo como “calendario por URL”.<div class="cr-url"><input readonly value="${esc(url)}"><button class="btn btn-sm btn-borde" id="cr-copiar">Copiar</button></div></li></ol>
        <p class="muted">El enlace es personal: no lo compartas. Google puede tardar unas horas en mostrar cambios; los avisos de la app llegan al instante.</p>`;
      box.querySelector('#cr-copiar').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('Enlace copiado'); } catch { box.querySelector('input').select(); } };
    };
  };

  pintar();
  kv.set('cronogramaVisto', Date.now());
  if (supa && navigator.onLine) {
    const nuevo = await cargarSesiones({ forzar: true });
    if (root.isConnected && location.hash.startsWith('#/cronograma') && JSON.stringify(nuevo) !== JSON.stringify(lista)) { lista = nuevo; pintar(); }
  }
  // Refrescar estados (“en vivo”, cuenta regresiva) cada minuto mientras esté abierta
  const t = setInterval(() => { if (!root.isConnected || !location.hash.startsWith('#/cronograma')) return clearInterval(t); if (!root.querySelector('#cr-feed')?.innerHTML) pintar(); }, 60000);
}
