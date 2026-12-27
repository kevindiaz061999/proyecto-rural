// Biblioteca de documentos: diapositivas y documentos de clases/académicos, y plantillas descargables (Word, PowerPoint, PDF, Excel).
import { supa } from './sync.js';
import { kv } from './db.js';
import { esc, toast, fmtFecha } from './ui.js';
import { CARRERAS } from './catalog.js';

export const TIPOS = {
  pdf: { ico: '📕', n: 'PDF', mime: 'application/pdf' },
  docx: { ico: '📘', n: 'Word', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  doc: { ico: '📘', n: 'Word', mime: 'application/msword' },
  pptx: { ico: '📙', n: 'PowerPoint', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' },
  ppt: { ico: '📙', n: 'PowerPoint', mime: 'application/vnd.ms-powerpoint' },
  xlsx: { ico: '📗', n: 'Excel', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  xls: { ico: '📗', n: 'Excel', mime: 'application/vnd.ms-excel' },
};
export const SECCIONES = { clases: 'De clases', academicos: 'Académicos', plantillas: 'Plantillas descargables' };
export const extDe = (nombre) => (nombre.split('.').pop() || '').toLowerCase();
export const pesoTxt = (b) => !b ? '' : b < 1024 * 1024 ? Math.max(1, Math.round(b / 1024)) + ' KB' : (b / 1024 / 1024).toFixed(1).replace('.', ',') + ' MB';

// Lista de documentos (y títulos de clases para agruparlos). Sin internet usa la última copia.
export async function cargarBiblioteca() {
  if (supa && navigator.onLine) {
    try {
      const [docs, clases] = await Promise.all([
        supa.from('biblioteca').select('*').order('created_at', { ascending: false }).limit(1000),
        supa.from('clases').select('titulo,youtube_id').limit(2000),
      ]);
      if (docs.error) throw docs.error;
      const titulos = Object.fromEntries((clases.data || []).map((c) => [c.youtube_id, c.titulo]));
      const r = { docs: docs.data, titulos };
      await kv.set('biblioteca', r);
      return r;
    } catch { /* sigue con la copia */ }
  }
  return (await kv.get('biblioteca')) || { docs: [], titulos: {} };
}

// Abrir (ver) o descargar con un enlace temporal. La ventana se abre antes de esperar, para que el navegador no la bloquee.
export async function abrirDoc(d, modo) {
  if (!navigator.onLine) return toast('Necesitas internet para abrir o descargar el documento', 'error');
  // Documento guardado en Google Drive (archivo = 'drive:<id>', compartido con "Cualquier persona con el enlace")
  if (String(d.archivo).startsWith('drive:')) {
    const id = d.archivo.slice(6);
    const url = modo === 'descargar' ? `https://drive.google.com/uc?export=download&id=${id}` : `https://drive.google.com/file/d/${id}/view`;
    if (!window.open(url, '_blank')) location.href = url;
    return;
  }
  if (!supa) return toast('Necesitas internet para abrir o descargar el documento', 'error');
  const ventana = window.open('', '_blank');   // también para descargar: en la app instalada del iPhone no saca al estudiante de Rural360
  const { data, error } = await supa.storage.from('biblioteca').createSignedUrl(d.archivo, 3600, modo === 'descargar' ? { download: d.nombre_archivo } : undefined);
  if (error || !data?.signedUrl) { ventana?.close(); return toast('No se pudo abrir el documento. Intenta de nuevo.', 'error'); }
  let url = data.signedUrl;
  if (modo === 'ver' && d.tipo !== 'pdf') url = 'https://view.officeapps.live.com/op/view.aspx?src=' + encodeURIComponent(url);
  if (ventana) ventana.location.href = url; else location.href = url;
}

export const tarjetaDoc = (d, titulos = {}, conClase = true) => {
  const t = TIPOS[d.tipo] || TIPOS.pdf;
  const meta = [t.n, pesoTxt(d.tamano), d.carreras ? d.carreras.map((k) => CARRERAS[k]?.nombre).join(', ') : '', fmtFecha(d.created_at?.slice(0, 10))].filter(Boolean).join(' · ');
  return `<li class="bib-doc" data-q="${esc((d.titulo + ' ' + (d.descripcion || '') + ' ' + d.nombre_archivo + ' ' + (titulos[d.clase_video] || '')).toLowerCase())}">
    <span class="bib-ico bt-${esc(d.tipo)}" aria-hidden="true">${t.ico}<i>${esc(d.tipo.toUpperCase())}</i></span>
    <div class="bib-txt"><b>${esc(d.titulo)}</b>${d.publicado === false ? ' <span class="rojo">(oculto)</span>' : ''}
      ${conClase && d.clase_video && titulos[d.clase_video] ? `<small class="bib-clase">🎬 ${esc(titulos[d.clase_video])}</small>` : ''}
      ${d.descripcion ? `<p>${esc(d.descripcion)}</p>` : ''}<small class="muted">${esc(meta)}</small></div>
    <div class="bib-btns"><button class="btn btn-sm btn-borde" data-ver="${d.id}">👁 Ver</button><button class="btn btn-sm" data-bajar="${d.id}">⬇ Descargar</button></div>
  </li>`;
};

export function conectarBotones(el, docs) {
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ver],[data-bajar]'); if (!b) return;
    const d = docs.find((x) => x.id === (b.dataset.ver || b.dataset.bajar));
    if (d) abrirDoc(d, b.dataset.ver ? 'ver' : 'descargar');
  });
}

export async function vistaBiblioteca(main, ctx, params) {
  // contenedor propio: los eventos no se acumulan en <main> al volver a esta pantalla
  const root = document.createElement('div');
  root.innerHTML = '<p class="muted">Cargando biblioteca…</p>';
  main.replaceChildren(root);
  const { docs, titulos } = await cargarBiblioteca();
  let tab = params.get('s') === 'plantillas' ? 'plantillas' : 'docs', sub = 'todos';
  const pintar = () => {
    const base = tab === 'plantillas' ? docs.filter((d) => d.seccion === 'plantillas') : docs.filter((d) => d.seccion !== 'plantillas' && (sub === 'todos' || d.seccion === sub));
    // Los documentos de clase se agrupan por clase; los demás van en una sola lista
    let cuerpo;
    if (!base.length) cuerpo = `<div class="vacio"><div class="vacio-ico">${tab === 'plantillas' ? '📄' : '📚'}</div><p>${!navigator.onLine && !docs.length ? 'Conéctate a internet para cargar la biblioteca.' : tab === 'plantillas' ? 'Aún no hay plantillas para tu carrera. Te avisaremos cuando se suban.' : 'Aún no hay documentos aquí. Te avisaremos cuando se suban.'}</p>${ctx.perfil.rol === 'admin' ? '<a class="btn btn-sm" href="#/admin?tab=biblioteca">＋ Subir documentos</a>' : ''}</div>`;
    else if (tab === 'docs' && sub === 'clases') {
      const grupos = {};
      for (const d of base) (grupos[titulos[d.clase_video] || 'Otros documentos de clase'] ||= []).push(d);
      cuerpo = Object.entries(grupos).map(([t, l]) => `<h2 class="bib-grupo">🎬 ${esc(t)}</h2><ul class="bib-lista">${l.map((d) => tarjetaDoc(d, titulos, false)).join('')}</ul>`).join('');
    } else cuerpo = `<ul class="bib-lista">${base.map((d) => tarjetaDoc(d, titulos)).join('')}</ul>`;
    root.innerHTML = `
    <h1>📚 Biblioteca</h1>
    <p class="muted">Diapositivas, documentos y plantillas del curso en Word, PowerPoint y PDF.</p>
    <div class="bib-tabs" role="tablist">
      <button role="tab" class="${tab === 'docs' ? 'on' : ''}" data-tab="docs">📚 Clases y académicos</button>
      <button role="tab" class="${tab === 'plantillas' ? 'on' : ''}" data-tab="plantillas">📄 Plantillas descargables</button>
    </div>
    ${tab === 'docs' ? `<div class="chips">${[['todos', 'Todos'], ['clases', 'De clases'], ['academicos', 'Académicos']].map(([k, v]) => `<button class="chip ${sub === k ? 'on' : ''}" data-sub="${k}">${v}</button>`).join('')}</div>` : ''}
    <label class="bib-buscar"><span>🔍</span><input id="bq" type="search" placeholder="Buscar documento" autocomplete="off"></label>
    <div id="bl">${cuerpo}</div>
    ${ctx.perfil.rol === 'admin' ? '<p><a class="btn btn-sm btn-borde" href="#/admin?tab=biblioteca">🎓 Administrar biblioteca</a></p>' : ''}`;
    root.querySelector('#bq').oninput = (e) => {
      const v = e.target.value.trim().toLowerCase();
      root.querySelectorAll('.bib-doc').forEach((li) => { li.hidden = !!v && !li.dataset.q.includes(v); });
      root.querySelectorAll('.bib-grupo').forEach((h) => { h.hidden = !!v && ![...h.nextElementSibling.children].some((li) => !li.hidden); });
    };
  };
  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab],[data-sub]'); if (!t) return;
    if (t.dataset.tab) { tab = t.dataset.tab; sub = 'todos'; history.replaceState(null, '', '#/biblioteca' + (tab === 'plantillas' ? '?s=plantillas' : '')); }
    else sub = t.dataset.sub;
    pintar();
  });
  conectarBotones(root, docs);
  pintar();
}

// Materiales de una clase (en la pantalla de la clase)
export async function materialesDeClase(youtubeId) {
  const { docs } = await cargarBiblioteca();
  return docs.filter((d) => d.clase_video === youtubeId);
}
