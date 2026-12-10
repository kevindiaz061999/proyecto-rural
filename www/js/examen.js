// Examen de casos clínicos de cada clase: una pregunta por pantalla, calificación en el servidor,
// retroalimentación con explicación y temas a reforzar.
import { supa } from './sync.js';
import { kv } from './db.js';
import { esc, toast } from './ui.js';
import { cargarCatalogo } from './clases.js';

const LETRAS = ['A', 'B', 'C', 'D', 'E'];
export const nivel = (pct) => pct >= 80 ? { t: 'Dominas el tema', c: 'ok', ico: '🏆' } : pct >= 60 ? { t: 'Vas bien, repasa lo que fallaste', c: 'medio', ico: '📘' } : { t: 'Hay que reforzar: vuelve a ver la clase', c: 'bajo', ico: '🔁' };

export async function cargarExamen(id) {
  const k = 'examen:' + id;
  if (supa && navigator.onLine) {
    try {
      const [e, i] = await Promise.all([
        supa.from('examenes').select('id,clase_id,titulo,instrucciones,preguntas,publicado,updated_at').eq('id', id).maybeSingle(),
        supa.from('examenes_intentos').select('id,correctas,total,created_at').eq('examen_id', id).order('created_at', { ascending: false }).limit(20),
      ]);
      if (e.data) { const v = { ex: e.data, intentos: i.data || [] }; await kv.set(k, v); return v; }
      if (!e.error) return null;
    } catch { /* usar lo guardado */ }
  }
  return (await kv.get(k)) || null;
}

// Temas fallados (para "reforzar")
export function temasFallados(preguntas, detalle) {
  const m = {};
  preguntas.forEach((p, i) => { const t = p.tema || 'General'; m[t] ||= { ok: 0, n: 0 }; m[t].n++; if (detalle[i]?.ok) m[t].ok++; });
  return Object.entries(m).map(([tema, v]) => ({ tema, ...v, pct: Math.round(100 * v.ok / v.n) })).sort((a, b) => a.pct - b.pct);
}

export async function vistaExamen(root, ctx, params) {
  const id = params.get('id');
  const data = await cargarExamen(id);
  if (!data) {
    root.innerHTML = `<div class="vacio"><div class="vacio-ico">📝</div><p>${navigator.onLine ? 'Este examen no está disponible para tu cuenta.' : 'Conéctate a internet para abrir el examen.'}</p><a class="btn btn-sm" href="#/clases">Ir a Clases</a></div>`;
    return;
  }
  const { ex } = data;
  let intentos = data.intentos;
  const P = ex.preguntas, n = P.length;
  const borrador = 'examenBorrador:' + id;
  let resp = (await kv.get(borrador)) || Array(n).fill(null);
  if (resp.length !== n) resp = Array(n).fill(null);
  let i = Math.max(0, resp.findIndex((r) => r == null));

  const portada = () => {
    const ult = intentos[0], mejor = intentos.reduce((m, x) => Math.max(m, Math.round(100 * x.correctas / x.total)), 0);
    root.innerHTML = `<div class="ex">
      <a class="ex-volver" href="#/clase?id=${ex.clase_id}">← Volver a la clase</a>
      <h1>📝 ${esc(ex.titulo)}</h1>
      <p class="muted">${n} casos clínicos que te pueden llegar en el rural · unos ${Math.ceil(n * 1.5)} minutos</p>
      ${ex.instrucciones ? `<p class="ex-instr">${esc(ex.instrucciones)}</p>` : ''}
      ${ult ? `<section class="card ex-ult"><div><small>Tu último intento</small><b>${ult.correctas}/${ult.total} · ${Math.round(100 * ult.correctas / ult.total)}%</b><small>Mejor: ${mejor}% · ${intentos.length} intento(s)</small></div>
        <button class="btn btn-sm btn-borde" id="ex-rev">Ver respuestas</button></section>` : ''}
      <ul class="ex-reglas"><li>Lee el caso como si estuvieras en tu puesto de salud.</li><li>Elige la mejor conducta: una sola respuesta correcta.</li><li>Al final ves la explicación de cada caso y qué temas reforzar.</li></ul>
      ${ex.publicado === false ? '<p class="aviso">Vista previa del docente: el examen aún no está publicado.</p>' : ''}
      <button class="btn btn-cta" id="ex-ir">${resp.some((r) => r != null) ? 'Continuar examen' : ult ? 'Intentar de nuevo' : 'Empezar examen'}</button>
    </div>`;
    root.querySelector('#ex-ir').onclick = () => pregunta();
    root.querySelector('#ex-rev')?.addEventListener('click', async () => {
      if (!navigator.onLine) return toast('Necesitas internet para ver las respuestas', 'error');
      const { data: r, error } = await supa.rpc('revisar_intento', { p_intento: ult.id });
      if (error) return toast('No se pudo cargar', 'error');
      resultado(r, r.respuestas, true);
    });
  };

  const pregunta = () => {
    const p = P[i];
    root.innerHTML = `<div class="ex">
      <div class="ex-top"><button class="ex-x" id="ex-salir" aria-label="Salir">✕</button><div class="ex-barra"><i style="width:${Math.round(100 * (i + 1) / n)}%"></i></div><span>${i + 1}/${n}</span></div>
      ${p.tema ? `<small class="ex-tema">${esc(p.tema)}</small>` : ''}
      <div class="ex-caso">${esc(p.caso).replace(/\n/g, '<br>')}</div>
      <p class="ex-preg"><b>${esc(p.pregunta)}</b></p>
      <div class="ex-ops">${p.opciones.map((o, k) => `<button class="ex-op ${resp[i] === k ? 'on' : ''}" data-k="${k}"><span>${LETRAS[k]}</span><div>${esc(o)}</div></button>`).join('')}</div>
      <div class="ex-nav"><button class="btn btn-borde" id="ex-ant" ${i === 0 ? 'disabled' : ''}>← Anterior</button>
        ${i < n - 1 ? `<button class="btn" id="ex-sig" ${resp[i] == null ? 'disabled' : ''}>Siguiente →</button>` : `<button class="btn btn-cta" id="ex-env" ${resp.some((r) => r == null) ? 'disabled' : ''}>Enviar respuestas</button>`}</div>
      <div class="ex-puntos">${resp.map((r, k) => `<button class="${k === i ? 'act' : ''} ${r != null ? 'resp' : ''}" data-ir="${k}" aria-label="Caso ${k + 1}">${k + 1}</button>`).join('')}</div>
    </div>`;
    root.scrollTo?.(0, 0); window.scrollTo(0, 0);
    root.querySelectorAll('.ex-op').forEach((b) => b.onclick = async () => {
      resp[i] = +b.dataset.k; await kv.set(borrador, resp);
      root.querySelectorAll('.ex-op').forEach((x) => x.classList.toggle('on', x === b));
      const s = root.querySelector('#ex-sig'); if (s) s.disabled = false;
      const e = root.querySelector('#ex-env'); if (e) e.disabled = resp.some((r) => r == null);
      root.querySelector(`[data-ir="${i}"]`)?.classList.add('resp');
    });
    root.querySelector('#ex-ant').onclick = () => { i--; pregunta(); };
    root.querySelector('#ex-sig')?.addEventListener('click', () => { i++; pregunta(); });
    root.querySelector('#ex-salir').onclick = () => portada();
    root.querySelectorAll('[data-ir]').forEach((b) => b.onclick = () => { i = +b.dataset.ir; pregunta(); });
    root.querySelector('#ex-env')?.addEventListener('click', enviar);
  };

  const enviar = async () => {
    if (!supa || !navigator.onLine) return toast('Necesitas internet para enviar. Tus respuestas quedan guardadas.', 'error');
    const b = root.querySelector('#ex-env'); b.disabled = true; b.textContent = 'Calificando…';
    const { data: r, error } = await supa.rpc('enviar_examen', { p_examen: id, p_respuestas: resp });
    if (error) { b.disabled = false; b.textContent = 'Enviar respuestas'; return toast('No se pudo enviar: ' + error.message, 'error'); }
    const enviadas = [...resp];
    await kv.del(borrador);
    resp = Array(n).fill(null); i = 0;
    intentos = [{ id: null, correctas: r.correctas, total: r.total, created_at: new Date().toISOString() }, ...intentos];
    cargarExamen(id).then((d) => { if (d) intentos = d.intentos; });
    cargarCatalogo({ forzar: true }).catch(() => {});
    resultado(r, enviadas, false);
  };

  const resultado = (r, mias, revision) => {
    const pct = Math.round(100 * r.correctas / r.total), nv = nivel(pct);
    const temas = temasFallados(P, r.detalle).filter((t) => t.pct < 100);
    root.innerHTML = `<div class="ex">
      <a class="ex-volver" href="#/clase?id=${ex.clase_id}">← Volver a la clase</a>
      <section class="card ex-res ex-${nv.c}"><div class="ex-pct">${pct}%</div><div><b>${nv.ico} ${nv.t}</b><p>${r.correctas} de ${r.total} casos bien resueltos${revision ? ' (intento anterior)' : ''}</p></div></section>
      ${temas.length ? `<section class="card"><h2 class="peq">Temas para reforzar</h2><ul class="ex-temas">${temas.map((t) => `<li><span>${esc(t.tema)}</span><b class="${t.pct < 60 ? 'rojo' : ''}">${t.ok}/${t.n}</b></li>`).join('')}</ul>
        <a class="btn btn-sm btn-borde" href="#/clase?id=${ex.clase_id}">▶ Volver a ver la clase</a></section>` : ''}
      <h2 class="peq">Revisión caso por caso</h2>
      ${P.map((p, k) => { const d = r.detalle[k] || {}; return `<details class="card ex-rev ${d.ok ? 'bien' : 'mal'}" ${d.ok ? '' : 'open'}>
        <summary><span>${d.ok ? '✅' : '❌'}</span> Caso ${k + 1}${p.tema ? ` · ${esc(p.tema)}` : ''}</summary>
        <p class="ex-caso">${esc(p.caso).replace(/\n/g, '<br>')}</p><p><b>${esc(p.pregunta)}</b></p>
        <ul class="ex-ops-rev">${p.opciones.map((o, j) => `<li class="${j === d.correcta ? 'correcta' : ''} ${j === mias[k] && j !== d.correcta ? 'tuya' : ''}"><span>${LETRAS[j]}</span>${esc(o)}${j === d.correcta ? ' ✓' : j === mias[k] ? ' (tu respuesta)' : ''}</li>`).join('')}</ul>
        ${d.explicacion ? `<p class="ex-exp">💡 ${esc(d.explicacion)}</p>` : ''}${d.fuente ? `<small class="muted">Fuente: ${esc(d.fuente)}</small>` : ''}
      </details>`; }).join('')}
      <div class="ex-nav"><button class="btn btn-borde" id="ex-otra">🔁 Intentar de nuevo</button><a class="btn" href="#/clases">Ir a Clases</a></div>
    </div>`;
    window.scrollTo(0, 0);
    root.querySelector('#ex-otra').onclick = () => { resp = Array(n).fill(null); i = 0; pregunta(); };
  };

  portada();
}

// Simulacros: todos los exámenes de las clases de tu carrera, con tu nota y lo que falta.
export async function vistaSimulacros(root) {
  root.innerHTML = '<p class="muted">Cargando simulacros…</p>';
  const cat = await cargarCatalogo({ forzar: true }).catch(() => null);
  const clases = Object.fromEntries((cat?.clases || []).map((c) => [c.id, c]));
  const mods = Object.fromEntries((cat?.modulos || []).map((m) => [m.id, m]));
  const exs = (cat?.examenes || []).filter((e) => e.n && clases[e.clase_id]);
  if (!exs.length) {
    root.innerHTML = `<div class="vacio"><div class="vacio-ico">📝</div><p>${navigator.onLine ? 'Aún no hay simulacros para tu carrera. Cada clase grabada tendrá su examen de casos clínicos.' : 'Conéctate a internet para cargar los simulacros.'}</p><a class="btn btn-sm" href="#/clases">Ir a Clases</a></div>`;
    return;
  }
  const notas = cat.notas || {};
  const hechos = exs.filter((e) => notas[e.id]);
  const prom = hechos.length ? Math.round(hechos.reduce((s, e) => s + notas[e.id].mejor, 0) / hechos.length) : null;
  const grupos = {};
  for (const e of exs) { const m = clases[e.clase_id].modulo_id; (grupos[m] ||= []).push(e); }
  const orden = Object.keys(grupos).sort((a, b) => (mods[a]?.orden ?? 99) - (mods[b]?.orden ?? 99));
  const tarjeta = (e) => {
    const nt = notas[e.id], nv = nt ? nivel(nt.mejor) : null;
    return `<a class="card sim-item" href="#/examen?id=${e.id}">
      <div class="sim-nota ${nv ? 'ex-' + nv.c : 'sim-nueva'}">${nt ? nt.mejor + '%' : 'Nuevo'}</div>
      <div class="sim-txt"><b>${esc(e.titulo)}</b><small>${e.n} casos clínicos · ${esc(clases[e.clase_id].titulo)}</small>
        <small>${nt ? `${nv.ico} ${nv.t} · ${nt.n} intento(s)` : 'Aún no lo rindes'}${e.publicado === false ? ' · borrador' : ''}</small></div><i>→</i></a>`;
  };
  root.innerHTML = `<div class="ex">
    <h1>📝 Simulacros Meducators</h1>
    <p class="muted">Casos clínicos que te pueden llegar en el rural, armados de cada clase: manejo, CIE-10 y llenado de formularios.</p>
    <section class="card sim-res"><div><b>${hechos.length}/${exs.length}</b><small>rendidos</small></div>
      <div><b>${prom == null ? '—' : prom + '%'}</b><small>promedio (mejor nota)</small></div>
      <div><b>${hechos.filter((e) => notas[e.id].mejor < 60).length}</b><small>por reforzar</small></div></section>
    ${orden.map((m) => `<h2 class="peq">${esc(mods[m]?.titulo || 'Clases')}</h2><div class="sim-lista">${grupos[m].map(tarjeta).join('')}</div>`).join('')}
  </div>`;
}
