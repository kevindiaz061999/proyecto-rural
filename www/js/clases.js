// Clases grabadas de Meducators: catálogo estilo Netflix con videos de YouTube y progreso por estudiante.
import { supa } from './sync.js';
import { kv } from './db.js';
import { esc, toast } from './ui.js';
import { proximaSesion } from './cronograma.js';
import { materialesDeClase, tarjetaDoc, conectarBotones } from './biblioteca.js';

const K_CAT = 'clases:cat', K_PROG = 'clases:prog', K_PEND = 'clases:pend';
// youtube_id guarda el video: 11 caracteres = YouTube · 'drive:<id>' = video de Google Drive (compartido con el enlace).
export const esDrive = (v) => String(v || '').startsWith('drive:');
const idDrive = (v) => String(v).slice(6);
export const miniatura = (v, alta = false) => esDrive(v) ? `https://drive.google.com/thumbnail?id=${idDrive(v)}&sz=w${alta ? 1280 : 640}` : `https://i.ytimg.com/vi/${v}/${alta ? 'hq720' : 'hqdefault'}.jpg`;
export const linkVideo = (v, inicio = 0) => esDrive(v) ? `https://drive.google.com/file/d/${idDrive(v)}/view` : `https://www.youtube.com/watch?v=${v}${inicio ? `&t=${inicio}s` : ''}`;

// Saca el ID de 11 caracteres de cualquier link de YouTube (watch, youtu.be, shorts, embed, live) o del ID suelto.
export function idYouTube(txt) {
  const s = String(txt || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  const m = s.match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live|v)\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}
// YouTube o Google Drive (drive.google.com/file/d/ID/…, open?id=ID, uc?id=ID). Devuelve el valor para youtube_id.
export function idVideo(txt) {
  const s = String(txt || '').trim();
  if (/^drive:[A-Za-z0-9_-]{20,}$/.test(s)) return s;
  const d = s.match(/drive\.google\.com\/(?:file\/d\/|(?:open|uc)\?(?:[^#]*&)?id=)([A-Za-z0-9_-]{20,})/);
  if (d) return 'drive:' + d[1];
  return idYouTube(s);
}

const durTxt = (min) => !min ? '' : min >= 60 ? `${Math.floor(min / 60)} h ${min % 60 ? (min % 60) + ' min' : ''}`.trim() : `${min} min`;
const pct = (p) => p ? (p.v ? 100 : p.d ? Math.min(100, Math.round(100 * p.s / p.d)) : 0) : 0;

// ───────── Datos ─────────
export async function cargarCatalogo({ forzar = false } = {}) {
  let cat = await kv.get(K_CAT);
  if (supa && navigator.onLine && (forzar || !cat || Date.now() - (cat.at || 0) > 60e3)) {
    try {
      const [m, c, p, x] = await Promise.all([
        supa.from('clases_modulos').select('*').order('orden').order('created_at'),
        supa.from('clases').select('*').order('orden').order('created_at'),
        supa.from('clases_progreso').select('clase_id,segundos,duracion,visto,updated_at'),
        supa.from('examenes').select('id,clase_id,titulo,preguntas,publicado'),
      ]);
      if (m.error || c.error) throw m.error || c.error;
      const uid = (await supa.auth.getSession()).data?.session?.user?.id;
      const ints = x.error || !uid ? null : await supa.from('examenes_intentos').select('examen_id,correctas,total,created_at').eq('user_id', uid).order('created_at');
      cat = { at: Date.now(), modulos: m.data, clases: c.data,
        examenes: (x.data || []).map((e) => ({ id: e.id, clase_id: e.clase_id, titulo: e.titulo, n: e.preguntas?.length || 0, publicado: e.publicado })),
        notas: Object.fromEntries((ints?.data || []).map((r) => [r.examen_id, null])) };
      for (const r of ints?.data || []) { const v = cat.notas[r.examen_id]; const pc = Math.round(100 * r.correctas / r.total); cat.notas[r.examen_id] = { ultimo: pc, mejor: Math.max(v?.mejor || 0, pc), n: (v?.n || 0) + 1 }; }
      await kv.set(K_CAT, cat);
      if (!p.error) {
        const local = (await kv.get(K_PROG)) || {};
        for (const r of p.data) {
          const l = local[r.clase_id];
          if (!l || (l.at || '') < r.updated_at) local[r.clase_id] = { s: r.segundos, d: r.duracion, v: r.visto, at: r.updated_at };
        }
        await kv.set(K_PROG, local);
      }
      subirProgreso();
    } catch (e) { console.warn('clases', e); }
  }
  return cat || { modulos: [], clases: [] };
}

export async function progreso() { return (await kv.get(K_PROG)) || {}; }

async function guardarProgreso(id, cambios) {
  const todo = await progreso();
  const p = { ...(todo[id] || { s: 0 }), ...cambios, at: new Date().toISOString() };
  if (p.d && p.s >= p.d * 0.92) p.v = true;
  todo[id] = p;
  await kv.set(K_PROG, todo);
  const pend = new Set((await kv.get(K_PEND)) || []); pend.add(id); await kv.set(K_PEND, [...pend]);
  subirProgreso();
  return p;
}

let subiendo = false;
async function subirProgreso() {
  if (!supa || !navigator.onLine || subiendo) return;
  const pend = (await kv.get(K_PEND)) || [];
  if (!pend.length) return;
  subiendo = true;
  try {
    const todo = await progreso();
    const filas = pend.filter((id) => todo[id]).map((id) => ({ clase_id: id, segundos: Math.round(todo[id].s || 0), duracion: todo[id].d ? Math.round(todo[id].d) : null, visto: !!todo[id].v, updated_at: todo[id].at }));
    const { error } = await supa.from('clases_progreso').upsert(filas, { onConflict: 'user_id,clase_id' });
    if (!error) await kv.set(K_PEND, ((await kv.get(K_PEND)) || []).filter((id) => !pend.includes(id)));
  } catch { /* se reintenta en la próxima carga */ } finally { subiendo = false; }
}

function ordenar(cat) {
  const modulos = [...cat.modulos].sort((a, b) => a.orden - b.orden || a.created_at.localeCompare(b.created_at));
  const porMod = {};
  for (const c of cat.clases) (porMod[c.modulo_id] ||= []).push(c);
  for (const k in porMod) porMod[k].sort((a, b) => a.orden - b.orden || a.created_at.localeCompare(b.created_at));
  const conClases = modulos.filter((m) => porMod[m.id]?.length);
  return { modulos: conClases, porMod, todas: conClases.flatMap((m) => porMod[m.id]) };
}

// Para la tarjeta de Inicio
export async function resumenClases() {
  const cat = await kv.get(K_CAT);
  if (!cat?.clases?.length) return null;
  const { todas } = ordenar(cat);
  const prog = await progreso();
  const vistas = todas.filter((c) => prog[c.id]?.v).length;
  const seguir = todas.filter((c) => prog[c.id] && !prog[c.id].v && prog[c.id].s > 5).sort((a, b) => prog[b.id].at.localeCompare(prog[a.id].at))[0]
    || todas.find((c) => !prog[c.id]?.v);
  return { total: todas.length, vistas, seguir, enCurso: !!(seguir && prog[seguir.id]?.s > 5) };
}

// ───────── Catálogo (estilo Netflix) ─────────
export async function vistaClases(root, ctx, params) {
  let cat = await cargarCatalogo();
  const prox = await proximaSesion().catch(() => null);
  const pintar = async () => {
    const { modulos, porMod, todas } = ordenar(cat);
    const prog = await progreso();
    const nombreMod = Object.fromEntries(modulos.map((m) => [m.id, m]));
    if (!todas.length) {
      root.innerHTML = `<div class="nf">
        <h1 class="nf-h1">🎬 Clases</h1>
        <a class="nf-crono" href="#/cronograma"><span>📅</span><div><b>Cronograma de clases en vivo</b><small>${prox ? esc(prox.titulo) : 'Temas, fechas y enlace de Meet o Zoom'}</small></div><i>→</i></a>
        <a class="nf-crono" href="#/biblioteca"><span>📚</span><div><b>Biblioteca: diapositivas y plantillas</b><small>Word, PowerPoint y PDF para ver o descargar</small></div><i>→</i></a>
        <div class="nf-vacio"><div>🎬</div><p><b>Muy pronto aquí estarán las clases grabadas del curso RURAL.</b></p>
        <p>${!supa ? 'Las clases necesitan la conexión a la base de datos.' : !navigator.onLine ? 'Conéctate a internet para cargarlas.' : ctx.perfil.rol === 'admin' ? 'Agrega la primera desde el Panel del docente.' : 'Te avisaremos cuando se publiquen.'}</p>
        ${ctx.perfil.rol === 'admin' ? '<a class="nf-btn nf-btn-play" href="#/admin?tab=clases">＋ Agregar clases</a>' : ''}</div></div>`;
      return;
    }
    const enCurso = todas.filter((c) => prog[c.id] && !prog[c.id].v && prog[c.id].s > 5).sort((a, b) => prog[b.id].at.localeCompare(prog[a.id].at));
    const hero = enCurso[0] || todas.find((c) => !prog[c.id]?.v) || todas[0];
    const vistas = todas.filter((c) => prog[c.id]?.v).length;
    const tarjeta = (c, i) => {
      const p = prog[c.id], pc = pct(p);
      return `<a class="nf-card" href="#/clase?id=${c.id}" data-titulo="${esc((c.titulo + ' ' + (c.descripcion || '') + ' ' + (nombreMod[c.modulo_id]?.titulo || '')).toLowerCase())}">
        <div class="nf-thumb"><img loading="lazy" src="${miniatura(c.youtube_id)}" alt="">
          ${i != null ? `<span class="nf-num">${i + 1}</span>` : ''}
          ${p?.v ? '<span class="nf-visto">✓ Vista</span>' : ''}
          ${c.duracion_min ? `<span class="nf-dur">${durTxt(c.duracion_min)}</span>` : ''}
          <span class="nf-playico">▶</span>
          ${pc && !p?.v ? `<div class="nf-prog"><i style="width:${pc}%"></i></div>` : ''}
        </div>
        <b>${esc(c.titulo)}</b>
      </a>`;
    };
    const fila = (titulo, sub, lista, numerar) => `<section class="nf-fila">
      <div class="nf-fila-tit"><h2>${titulo}</h2>${sub ? `<span>${sub}</span>` : ''}</div>
      <div class="nf-carrusel">${lista.map((c, i) => tarjeta(c, numerar ? i : null)).join('')}</div></section>`;
    const pHero = prog[hero.id];
    root.innerHTML = `<div class="nf">
      <div class="nf-arriba"><h1 class="nf-h1">🎬 Clases</h1>
        <label class="nf-buscar"><span>🔍</span><input id="nf-q" type="search" placeholder="Buscar clase o tema" autocomplete="off"></label></div>
      <a class="nf-crono" href="#/cronograma"><span>📅</span><div><b>Cronograma de clases en vivo</b><small>${prox ? esc(prox.titulo) + ' · ' + new Date(prox.inicio).toLocaleString('es-EC', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Temas, fechas y enlace de Meet o Zoom'}</small></div><i>→</i></a>
      <a class="nf-crono" href="#/biblioteca"><span>📚</span><div><b>Biblioteca: diapositivas y plantillas</b><small>Word, PowerPoint y PDF para ver o descargar</small></div><i>→</i></a>
      <section class="nf-hero" style="--img:url('${miniatura(hero.youtube_id, true)}')">
        <div class="nf-hero-txt">
          <small>${esc(nombreMod[hero.modulo_id]?.titulo || '')}</small>
          <h2>${esc(hero.titulo)}</h2>
          ${hero.descripcion ? `<p>${esc(hero.descripcion.slice(0, 160))}${hero.descripcion.length > 160 ? '…' : ''}</p>` : ''}
          ${pct(pHero) && !pHero?.v ? `<div class="nf-prog nf-prog-hero"><i style="width:${pct(pHero)}%"></i></div>` : ''}
          <div class="nf-hero-btns">
            <a class="nf-btn nf-btn-play" href="#/clase?id=${hero.id}">▶ ${pHero?.s > 5 && !pHero?.v ? 'Continuar' : 'Reproducir'}</a>
            <span class="nf-avance">${vistas} de ${todas.length} clases vistas</span>
          </div>
        </div>
      </section>
      <div id="nf-busq" hidden><section class="nf-fila"><div class="nf-fila-tit"><h2>Resultados</h2></div><div class="nf-rejilla"></div></section></div>
      ${(() => { const exs = (cat.examenes || []).filter((e) => e.n && todas.some((c) => c.id === e.clase_id));
        if (!exs.length) return '';
        const clase = Object.fromEntries(todas.map((c) => [c.id, c]));
        return `<section class="nf-fila"><div class="nf-fila-tit"><h2>📝 Exámenes de casos clínicos</h2><span>${exs.filter((e) => cat.notas?.[e.id]).length}/${exs.length} hechos</span></div>
          <div class="nf-carrusel">${exs.map((e) => { const nt = cat.notas?.[e.id]; return `<a class="nf-card nf-ex" href="#/examen?id=${e.id}">
            <div class="nf-thumb"><img loading="lazy" src="${miniatura(clase[e.clase_id].youtube_id)}" alt=""><span class="nf-exbadge ${nt ? (nt.mejor >= 80 ? 'ok' : nt.mejor >= 60 ? 'medio' : 'bajo') : ''}">${nt ? `Mejor ${nt.mejor}%` : `📝 ${e.n} casos`}</span></div>
            <b>${esc(clase[e.clase_id].titulo)}</b></a>`; }).join('')}</div></section>`; })()}
      <div id="nf-filas">
        ${enCurso.length ? fila('Continuar viendo', '', enCurso, false) : ''}
        ${modulos.map((m) => { const l = porMod[m.id]; const v = l.filter((c) => prog[c.id]?.v).length;
          return fila(esc(m.titulo), `${v}/${l.length} vistas`, l, true); }).join('')}
      </div>
      ${!navigator.onLine ? '<p class="nf-off">Sin internet: puedes ver la lista, pero los videos necesitan conexión.</p>' : ''}
    </div>`;
    const q = root.querySelector('#nf-q'), busq = root.querySelector('#nf-busq'), filas = root.querySelector('#nf-filas');
    q.addEventListener('input', () => {
      const t = q.value.trim().toLowerCase();
      busq.hidden = !t; filas.hidden = !!t;
      if (!t) return;
      const res = todas.filter((c) => (c.titulo + ' ' + (c.descripcion || '') + ' ' + (nombreMod[c.modulo_id]?.titulo || '')).toLowerCase().includes(t));
      busq.querySelector('.nf-rejilla').innerHTML = res.map((c) => tarjeta(c)).join('') || '<p class="nf-off">No hay clases con ese nombre.</p>';
    });
  };
  await pintar();
  // Si los datos venían del caché, refrescar en segundo plano
  if (supa && navigator.onLine && Date.now() - (cat.at || 0) > 5e3) {
    const nuevo = await cargarCatalogo({ forzar: true });
    if (root.isConnected && location.hash.startsWith('#/clases') && JSON.stringify(nuevo) !== JSON.stringify(cat) && !root.querySelector('#nf-q')?.value) { cat = nuevo; await pintar(); }
  }
}

// ───────── Reproductor ─────────
let apiYT = null;
function cargarApiYT() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiYT) return apiYT;
  apiYT = new Promise((ok, mal) => {
    const previo = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { previo?.(); ok(window.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { apiYT = null; mal(new Error('No cargó YouTube')); };
    document.head.appendChild(s);
    setTimeout(() => { if (!window.YT?.Player) { apiYT = null; mal(new Error('YouTube tardó demasiado')); } }, 10000);
  });
  return apiYT;
}

export async function vistaClase(root, ctx, params) {
  const cat = await cargarCatalogo();
  const { modulos, porMod, todas } = ordenar(cat);
  const c = todas.find((x) => x.id === params.get('id'));
  if (!c) { root.innerHTML = `<div class="nf"><div class="nf-vacio"><div>🎬</div><p>Esta clase ya no está disponible.</p><a class="nf-btn nf-btn-play" href="#/clases">Ver todas las clases</a></div></div>`; return; }
  const mod = modulos.find((m) => m.id === c.modulo_id);
  const lista = porMod[c.modulo_id];
  const idx = lista.indexOf(c);
  const sig = lista[idx + 1] || todas[todas.indexOf(c) + 1] || null;
  let prog = await progreso();
  const p0 = prog[c.id];
  const inicio = p0 && !p0.v && p0.s > 10 ? Math.floor(p0.s - 3) : 0;
  const linkYT = linkVideo(c.youtube_id, inicio), drive = esDrive(c.youtube_id);

  const episodios = () => lista.map((e, i) => { const p = prog[e.id], pc = pct(p);
    return `<a class="nf-ep ${e.id === c.id ? 'on' : ''}" href="#/clase?id=${e.id}">
      <span class="nf-ep-n">${i + 1}</span>
      <div class="nf-thumb"><img loading="lazy" src="${miniatura(e.youtube_id)}" alt="">${pc && !p?.v ? `<div class="nf-prog"><i style="width:${pc}%"></i></div>` : ''}${e.id === c.id ? '<span class="nf-ahora">Viendo</span>' : ''}</div>
      <div class="nf-ep-txt"><b>${esc(e.titulo)}</b><small>${[durTxt(e.duracion_min), p?.v ? '✓ Vista' : ''].filter(Boolean).join(' · ')}</small>${e.descripcion ? `<p>${esc(e.descripcion.slice(0, 120))}${e.descripcion.length > 120 ? '…' : ''}</p>` : ''}</div>
    </a>`; }).join('');

  root.innerHTML = `<div class="nf nf-ver">
    <div class="nf-player"><div id="yt"></div>
      ${!navigator.onLine ? '<div class="nf-player-msg">📡 Necesitas internet para ver la clase.</div>' : ''}
    </div>
    <div class="nf-info">
      <small class="nf-mod">${esc(mod?.titulo || '')} · Clase ${idx + 1} de ${lista.length}</small>
      <h1>${esc(c.titulo)}</h1>
      <div class="nf-acciones">
        <button id="visto" class="nf-btn ${p0?.v ? 'nf-btn-ok' : 'nf-btn-sec'}">${p0?.v ? '✓ Vista' : '✓ Marcar como vista'}</button>
        ${sig ? `<a class="nf-btn nf-btn-play" href="#/clase?id=${sig.id}">Siguiente ▶</a>` : ''}
        <a class="nf-btn nf-btn-sec" href="${linkYT}" target="_blank" rel="noopener">${drive ? 'Abrir en Drive ↗' : 'Abrir en YouTube ↗'}</a>
      </div>
      ${(() => { const e = (cat.examenes || []).find((x) => x.clase_id === c.id && x.n); if (!e) return ''; const nt = cat.notas?.[e.id];
        return `<a class="nf-exboton" href="#/examen?id=${e.id}"><span>📝</span><div><b>Examen de esta clase · ${e.n} casos clínicos</b><small>${nt ? `Tu mejor nota: ${nt.mejor}% · ${nt.n} intento(s)` : '¿Entendiste el manejo? Ponte a prueba con casos del rural.'}${e.publicado === false ? ' · (borrador, solo tú lo ves)' : ''}</small></div><i>→</i></a>`; })()}
      ${c.descripcion ? `<p class="nf-desc">${esc(c.descripcion).replace(/\n/g, '<br>')}</p>` : ''}
      <div id="mat"></div>
    </div>
    <section class="nf-eps"><h2>${esc(mod?.titulo || 'Episodios')}</h2><div id="eps">${episodios()}</div></section>
    <div id="nf-auto" class="nf-auto" hidden></div>
  </div>`;

  const bVisto = root.querySelector('#visto');
  bVisto.addEventListener('click', async () => {
    const ya = (await progreso())[c.id]?.v;
    await guardarProgreso(c.id, { v: !ya });
    prog = await progreso();
    bVisto.className = 'nf-btn ' + (!ya ? 'nf-btn-ok' : 'nf-btn-sec');
    bVisto.textContent = !ya ? '✓ Vista' : '✓ Marcar como vista';
    root.querySelector('#eps').innerHTML = episodios();
    toast(!ya ? 'Clase marcada como vista' : 'Marca quitada');
  });

  materialesDeClase(c.youtube_id).then((docs) => {
    const m = root.querySelector('#mat');
    if (!docs.length || !m?.isConnected) return;
    m.innerHTML = `<section class="nf-mat"><h2>📎 Materiales de esta clase</h2><ul class="bib-lista">${docs.map((d) => tarjetaDoc(d, {}, false)).join('')}</ul></section>`;
    conectarBotones(m, docs);
  }).catch(() => {});

  if (!navigator.onLine) return;
  const caja = root.querySelector('#yt');
  let jugador = null, timer = null, durac = p0?.d || null;
  const vivo = () => root.isConnected && location.hash.includes(c.id);
  const guardarPos = async () => {
    if (!jugador?.getCurrentTime) return;
    const s = jugador.getCurrentTime(), d = jugador.getDuration?.() || durac;
    if (d) durac = d;
    if (s > 1) await guardarProgreso(c.id, { s, d: durac });
  };
  const limpiar = () => { clearInterval(timer); window.removeEventListener('hashchange', alSalir); };
  const alSalir = () => { guardarPos(); limpiar(); try { jugador?.destroy?.(); } catch { /* nada */ } };
  window.addEventListener('hashchange', alSalir);

  const finDeClase = async () => {
    await guardarProgreso(c.id, { s: durac || 0, d: durac, v: true });
    prog = await progreso();
    bVisto.className = 'nf-btn nf-btn-ok'; bVisto.textContent = '✓ Vista';
    root.querySelector('#eps').innerHTML = episodios();
    if (!sig || !vivo()) return;
    const auto = root.querySelector('#nf-auto');
    let n = 8;
    auto.hidden = false;
    const pintarAuto = () => { auto.innerHTML = `<img src="${miniatura(sig.youtube_id)}" alt=""><div><small>Siguiente clase en ${n} s</small><b>${esc(sig.titulo)}</b><div class="nf-auto-btns"><button data-a="ya">▶ Ver ahora</button><button data-a="no">Cancelar</button></div></div>`; };
    pintarAuto();
    const t = setInterval(() => { n--; if (!vivo()) return clearInterval(t); if (n <= 0) { clearInterval(t); location.hash = `#/clase?id=${sig.id}`; } else pintarAuto(); }, 1000);
    auto.onclick = (e) => { const a = e.target.closest('button')?.dataset.a; if (!a) return; clearInterval(t); auto.hidden = true; if (a === 'ya') location.hash = `#/clase?id=${sig.id}`; };
  };

  if (drive) {
    // Google Drive: su propio reproductor (no avisa el minuto; se marca como empezada y el estudiante marca "vista").
    caja.outerHTML = `<iframe src="https://drive.google.com/file/d/${idDrive(c.youtube_id)}/preview" title="${esc(c.titulo)}" allow="autoplay; fullscreen" allowfullscreen></iframe>`;
    root.querySelector('.nf-player').insertAdjacentHTML('afterend', `<p class="muted peq nf-drive-nota">Si el video no carga, usa <a href="${linkYT}" target="_blank" rel="noopener">Abrir en Drive ↗</a>.</p>`);
    if (!p0) guardarProgreso(c.id, { s: 1 });
    limpiar();
    return;
  }
  try {
    const YT = await cargarApiYT();
    if (!vivo()) return limpiar();
    jugador = new YT.Player(caja, {
      videoId: c.youtube_id,
      host: 'https://www.youtube-nocookie.com',
      playerVars: { start: inicio, rel: 0, modestbranding: 1, playsinline: 1, iv_load_policy: 3, origin: location.origin },
      events: {
        onReady: (e) => { durac = e.target.getDuration?.() || durac; },
        onStateChange: (e) => {
          if (e.data === YT.PlayerState.PLAYING) { clearInterval(timer); timer = setInterval(() => vivo() ? guardarPos() : limpiar(), 15000); }
          else if (e.data === YT.PlayerState.PAUSED) { clearInterval(timer); guardarPos(); }
          else if (e.data === YT.PlayerState.ENDED) { clearInterval(timer); finDeClase(); }
        },
        onError: () => { root.querySelector('.nf-player').insertAdjacentHTML('beforeend', `<div class="nf-player-msg">No se pudo reproducir aquí. <a href="${linkYT}" target="_blank" rel="noopener">Ábrela en YouTube ↗</a></div>`); },
      },
    });
  } catch {
    // Sin la API de YouTube: reproductor simple (sin guardar el minuto exacto)
    caja.outerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${c.youtube_id}?rel=0&playsinline=1&modestbranding=1${inicio ? `&start=${inicio}` : ''}" title="${esc(c.titulo)}" allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
    guardarProgreso(c.id, { s: Math.max(1, p0?.s || 1) });
    limpiar();
  }
}
