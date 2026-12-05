// Buscador CIE-10 (OMS, en español) sin internet: 14 484 códigos con favoritos y recientes.
import { kv } from './db.js';
import { registrarUso } from './sync.js';
import { esc, toast, modal } from './ui.js';

let LISTA = null;
const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export async function cargarCie() {
  if (!LISTA) {
    const txt = await (await fetch('/data/cie10.txt')).text();
    LISTA = txt.split('\n').filter(Boolean).map((l) => { const [c, d] = l.split('\t'); return { c, d, n: norm(c + ' ' + d) }; });
  }
  return LISTA;
}
export async function descripcionCie(codigo) {
  const l = await cargarCie();
  return l.find((x) => x.c === codigo.replace('.', '').toUpperCase())?.d || '';
}

// Búsqueda: código (con o sin punto) o palabras en cualquier orden, sin tildes
export async function buscarCie(q, max = 60) {
  const l = await cargarCie();
  const t = norm(q.trim()).replace(/(^[a-z]\d{2})\./, '$1');
  if (!t) return [];
  if (/^[a-z]\d{1,3}[a-z0-9]?$/.test(t)) {
    const T = t.toUpperCase();
    return l.filter((x) => x.c.startsWith(T)).slice(0, max);
  }
  const ps = t.split(/\s+/).filter((p) => p.length > 1);
  const r = l.filter((x) => ps.every((p) => x.n.includes(p)));
  // primero las categorías de 3 caracteres y las que empiezan con la palabra
  r.sort((a, b) => (norm(b.d).startsWith(ps[0]) - norm(a.d).startsWith(ps[0])) || (a.c.length - b.c.length) || a.c.localeCompare(b.c));
  return r.slice(0, max);
}

const conPunto = (c) => c.length > 3 ? c.slice(0, 3) + '.' + c.slice(3) : c;
async function copiar(t) {
  try { await navigator.clipboard.writeText(t); } catch { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); }
}
async function recordar(c) {
  const rec = ((await kv.get('cieRecientes')) || []).filter((x) => x !== c);
  await kv.set('cieRecientes', [c, ...rec].slice(0, 15));
}

const fila = (x, favs) => `<li class="cie-fila" data-c="${x.c}"><button class="cie-cod" data-copiar="${x.c}"><b>${conPunto(x.c)}</b><span>${esc(x.d)}</span></button>
  <button class="cie-fav ${favs.includes(x.c) ? 'on' : ''}" data-fav="${x.c}" aria-label="Favorito">${favs.includes(x.c) ? '★' : '☆'}</button></li>`;

export async function vistaCie10(root) {
  registrarUso('cie10');
  root.innerHTML = `<h1>🔎 CIE-10</h1>
    <input id="q" class="buscar" type="search" placeholder="Ej.: faringitis, J02, infección urinaria…" autocomplete="off">
    <p class="muted peq">Toca un código para copiarlo. ⭐ para guardarlo en favoritos. Funciona sin internet.</p>
    <div id="res"><p class="muted">Cargando…</p></div>`;
  const lista = await cargarCie();
  const res = root.querySelector('#res'), q = root.querySelector('#q');
  const pintar = async () => {
    const favs = (await kv.get('cieFavoritos')) || [];
    if (!q.value.trim()) {
      const rec = (await kv.get('cieRecientes')) || [];
      const por = (cs) => cs.map((c) => lista.find((x) => x.c === c)).filter(Boolean);
      res.innerHTML = `${favs.length ? `<h2 class="peq">⭐ Favoritos</h2><ul class="cie-lista">${por(favs).map((x) => fila(x, favs)).join('')}</ul>` : ''}
        ${rec.length ? `<h2 class="peq">🕘 Recientes</h2><ul class="cie-lista">${por(rec).map((x) => fila(x, favs)).join('')}</ul>` : ''}
        ${!favs.length && !rec.length ? '<div class="vacio"><div class="vacio-ico">🔎</div><p>Escribe un diagnóstico o un código.</p></div>' : ''}`;
      return;
    }
    const r = await buscarCie(q.value);
    res.innerHTML = r.length ? `<ul class="cie-lista">${r.map((x) => fila(x, favs)).join('')}</ul>${r.length === 60 ? '<p class="muted peq">Mostrando los primeros 60. Escribe más para afinar.</p>' : ''}`
      : '<div class="vacio"><p>Sin resultados. Prueba con otra palabra.</p></div>';
  };
  let tmr; q.oninput = () => { clearTimeout(tmr); tmr = setTimeout(pintar, 120); };
  res.onclick = async (e) => {
    const cp = e.target.closest('[data-copiar]'), fv = e.target.closest('[data-fav]');
    if (cp) { const x = lista.find((y) => y.c === cp.dataset.copiar); await copiar(`${x.c} ${x.d}`); await recordar(x.c); toast(`Copiado ${conPunto(x.c)}`); }
    if (fv) {
      const favs = (await kv.get('cieFavoritos')) || [];
      const c = fv.dataset.fav;
      await kv.set('cieFavoritos', favs.includes(c) ? favs.filter((x) => x !== c) : [c, ...favs]);
      pintar();
    }
  };
  pintar(); q.focus();
}

// Selector en ventana (para plantillas y atenciones): devuelve una promesa con { c, d } o null
export function elegirCie() {
  return new Promise((ok) => {
    let listo = false;
    modal(`<h2>Buscar CIE-10</h2><input id="mq" class="buscar" type="search" placeholder="Diagnóstico o código" autocomplete="off"><ul class="cie-lista" id="mres"></ul>
      <div class="modal-acciones"><button type="button" class="btn btn-borde" data-cerrar>Cerrar</button></div>`, { onMount: (m, cerrar) => {
      const q = m.querySelector('#mq'), r = m.querySelector('#mres');
      let tmr; q.oninput = () => { clearTimeout(tmr); tmr = setTimeout(async () => { const xs = await buscarCie(q.value, 30); r.innerHTML = xs.map((x) => `<li class="cie-fila"><button class="cie-cod" data-c="${x.c}"><b>${conPunto(x.c)}</b><span>${esc(x.d)}</span></button></li>`).join(''); }, 120); };
      r.onclick = async (e) => { const b = e.target.closest('[data-c]'); if (!b) return; const x = (await cargarCie()).find((y) => y.c === b.dataset.c); await recordar(x.c); listo = true; cerrar(); ok({ c: x.c, d: x.d }); };
      m.querySelector('[data-cerrar]').addEventListener('click', () => { if (!listo) ok(null); });
      setTimeout(() => q.focus(), 50);
    } });
  });
}
