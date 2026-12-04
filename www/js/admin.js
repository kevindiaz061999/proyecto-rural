// Panel del docente: estudiantes, códigos de acceso, errores, sugerencias, versiones, avisos.
import { supa } from './sync.js';
import { CARRERAS } from './catalog.js';
import { esc, toast, fmtFecha, fmtHora, formData, descargar, csv, hoyISO } from './ui.js';

const TABS = { estudiantes: '👥 Estudiantes', codigos: '🔑 Códigos', errores: '🐞 Errores', sugerencias: '💡 Sugerencias', versiones: '🚀 Versiones', avisos: '📣 Avisos' };

export async function vistaAdmin(root, ctx, params) {
  if (ctx.perfil.rol !== 'admin') { root.innerHTML = '<p>Solo para docentes.</p>'; return; }
  if (!supa) { root.innerHTML = `<h1>Panel del docente</h1><p class="aviso">El panel funciona cuando la base de datos (Supabase) esté conectada.</p>`; return; }
  if (!navigator.onLine) { root.innerHTML = `<h1>Panel del docente</h1><p class="aviso">Necesitas internet para usar el panel.</p>`; return; }
  const tab = TABS[params.get('tab')] ? params.get('tab') : 'estudiantes';
  root.innerHTML = `
  <h1>Panel del docente</h1>
  <div class="chips scroll">${Object.entries(TABS).map(([k, v]) => `<a class="chip ${k === tab ? 'on' : ''}" href="#/admin?tab=${k}">${v}</a>`).join('')}</div>
  <div id="c"><p class="muted">Cargando…</p></div>`;
  const c = root.querySelector('#c');
  try { await ({ estudiantes, codigos, errores, sugerencias, versiones, avisos })[tab](c, ctx); }
  catch (e) { c.innerHTML = `<p class="aviso">Error: ${esc(e.message)}</p>`; }
}

const q = async (p) => { const { data, error } = await p; if (error) throw error; return data; };

async function estudiantes(c) {
  const [rows, uso] = await Promise.all([
    q(supa.rpc('resumen_estudiantes')),
    q(supa.from('uso_eventos').select('herramienta').gte('created_at', new Date(Date.now() - 30 * 864e5).toISOString()).limit(5000)),
  ]);
  const hace = (t) => t ? Math.floor((Date.now() - new Date(t)) / 864e5) : null;
  const activos7 = rows.filter((r) => hace(r.ultimo_acceso) !== null && hace(r.ultimo_acceso) <= 7).length;
  const top = Object.entries(uso.reduce((o, u) => { o[u.herramienta] = (o[u.herramienta] || 0) + 1; return o; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 8);
  c.innerHTML = `
  <section class="stats">
    <div class="stat"><b>${rows.length}</b><span>estudiantes</span></div>
    <div class="stat"><b>${activos7}</b><span>activos 7 días</span></div>
    <div class="stat"><b>${rows.reduce((n, r) => n + Number(r.pacientes), 0)}</b><span>pacientes</span></div>
    <div class="stat"><b>${rows.reduce((n, r) => n + Number(r.cumplidas_mes), 0)}</b><span>citas cumplidas (mes)</span></div>
    <div class="stat"><b>${rows.reduce((n, r) => n + Number(r.peldi || 0), 0)}</b><span>en seguimiento PELDI</span></div>
  </section>
  ${top.length ? `<section class="bloque"><h2 class="peq">Herramientas más usadas (30 días)</h2><div class="tags">${top.map(([h, n]) => `<i>${esc(h)} · ${n}</i>`).join('')}</div></section>` : ''}
  <div class="tabla-scroll"><table class="tabla"><thead><tr><th>Estudiante</th><th>Carrera</th><th>Último acceso</th><th>Pac.</th><th>Citas mes</th><th>✗ mes</th><th>PELDI</th><th>Reg. mes</th><th>Bitác.</th><th>Cuenta</th><th></th></tr></thead><tbody>
  ${rows.map((r) => { const d = hace(r.ultimo_acceso); return `<tr>
    <td><b>${esc(r.nombre)}</b><br><small>${esc(r.correo)}</small><br><small>${esc(r.unidad_salud || '')}</small></td>
    <td>${esc(CARRERAS[r.carrera]?.nombre || '')}<br><small>${esc(r.cohorte || '')}</small></td>
    <td class="${d === null || d > 7 ? 'rojo' : ''}">${d === null ? 'Nunca' : d === 0 ? 'Hoy' : `hace ${d} d`}<br><small>v${esc(r.version_app || '?')}</small></td>
    <td>${r.pacientes}</td><td>${r.citas_mes}</td><td>${r.no_asistio_mes}</td><td>${r.peldi ?? 0}</td><td>${r.registros_mes ?? 0}</td><td>${r.bitacora_mes}</td>
    <td>${r.activo ? 'Activa' : '<span class="rojo">Suspendida</span>'}${r.vence ? `<br><small>vence ${fmtFecha(r.vence)}</small>` : ''}</td>
    <td><button class="btn btn-sm btn-borde" data-toggle="${r.id}" data-activo="${r.activo}">${r.activo ? 'Suspender' : 'Activar'}</button></td></tr>`; }).join('')}
  </tbody></table></div>`;
  c.querySelectorAll('[data-toggle]').forEach((b) => b.onclick = async () => {
    const activo = b.dataset.activo !== 'true';
    let vence;
    if (activo) { vence = prompt('Fecha de vencimiento (AAAA-MM-DD), vacío = sin vencimiento', ''); if (vence === null) return; }
    await q(supa.from('perfiles').update({ activo, ...(activo ? { vence: vence || null } : {}) }).eq('id', b.dataset.toggle));
    toast(activo ? 'Cuenta activada' : 'Cuenta suspendida'); estudiantes(c);
  });
}

function genCodigo() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const r = crypto.getRandomValues(new Uint8Array(8));
  const s = [...r].map((n) => abc[n % abc.length]).join('');
  return `RURAL-${s.slice(0, 4)}-${s.slice(4)}`;
}

async function codigos(c) {
  const [lista, cohortes] = await Promise.all([
    q(supa.from('codigos_acceso').select('*').order('created_at', { ascending: false }).limit(500)),
    q(supa.from('cohortes').select('*').order('inicio', { ascending: false })),
  ]);
  c.innerHTML = `
  <form id="fc" class="card form">
    <h2 class="peq">Nueva cohorte</h2>
    <div class="dos"><label>Nombre<input name="nombre" placeholder="Rural sept 2026 – ago 2027" required></label>
    <label>Inicio<input type="date" name="inicio"></label></div>
    <label>Fin<input type="date" name="fin"></label>
    <button class="btn btn-sm">Crear cohorte</button>
  </form>
  <form id="fg" class="card form">
    <h2 class="peq">Generar códigos de acceso</h2>
    <div class="dos"><label>Cantidad<input name="n" type="number" min="1" max="200" value="10"></label>
    <label>Carrera<select name="carrera"><option value="">La elige el estudiante</option>${Object.entries(CARRERAS).map(([k, v]) => `<option value="${k}">${v.nombre}</option>`).join('')}</select></label></div>
    <div class="dos"><label>Cohorte<select name="cohorte_id"><option value="">—</option>${cohortes.map((x) => `<option value="${x.id}">${esc(x.nombre)}</option>`).join('')}</select></label>
    <label>Cuenta vence el<input name="vence" type="date"></label></div>
    <label>Correos (opcional, uno por línea: cada código queda ligado a ese correo)<textarea name="correos" rows="3"></textarea></label>
    <button class="btn">Generar</button>
  </form>
  <div class="tit-fila"><h2 class="peq">${lista.length} códigos · ${lista.filter((x) => !x.usado_por).length} sin usar</h2><button id="exp" class="btn btn-sm btn-borde">⬇️ CSV</button></div>
  <div class="tabla-scroll"><table class="tabla"><thead><tr><th>Código</th><th>Carrera</th><th>Correo</th><th>Vence</th><th>Estado</th></tr></thead><tbody>
  ${lista.map((x) => `<tr><td><code>${esc(x.codigo)}</code></td><td>${esc(CARRERAS[x.carrera]?.nombre || '—')}</td><td>${esc(x.correo || '—')}</td><td>${x.vence ? fmtFecha(x.vence) : '—'}</td><td>${x.usado_por ? `Usado ${fmtFecha(x.usado_en.slice(0, 10))}` : '<b>Disponible</b>'}</td></tr>`).join('')}
  </tbody></table></div>`;
  c.querySelector('#fc').onsubmit = async (e) => {
    e.preventDefault(); const d = formData(e.target);
    await q(supa.from('cohortes').insert({ nombre: d.nombre, inicio: d.inicio || null, fin: d.fin || null }));
    toast('Cohorte creada'); codigos(c);
  };
  c.querySelector('#fg').onsubmit = async (e) => {
    e.preventDefault(); const d = formData(e.target);
    const correos = d.correos.split(/\s+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
    const n = correos.length || Math.min(200, Math.max(1, +d.n || 1));
    const filas = Array.from({ length: n }, (_, i) => ({ codigo: genCodigo(), carrera: d.carrera || null, cohorte_id: d.cohorte_id || null, vence: d.vence || null, correo: correos[i] || null }));
    await q(supa.from('codigos_acceso').insert(filas));
    toast(`${n} códigos generados`); codigos(c);
  };
  c.querySelector('#exp').onclick = () => descargar(`codigos-rural360-${hoyISO()}.csv`, csv(lista.map((x) => ({ codigo: x.codigo, carrera: x.carrera || '', correo: x.correo || '', vence: x.vence || '', usado: x.usado_por ? 'sí' : 'no' }))), 'text/csv;charset=utf-8');
}

async function errores(c) {
  const lista = await q(supa.from('errores').select('*').order('created_at', { ascending: false }).limit(200));
  const pintar = (f) => lista.filter((x) => !f || x.estado === f);
  c.innerHTML = `
  <div class="chips">${['', 'nuevo', 'revision', 'resuelto'].map((e) => `<button class="chip ${e === 'nuevo' ? 'on' : ''}" data-f="${e}">${e || 'todos'} · ${pintar(e).length}</button>`).join('')}</div>
  <ul id="l" class="lista"></ul>`;
  const render = (f) => {
    c.querySelector('#l').innerHTML = pintar(f).map((x) => `<li class="card err">
      <div class="err-top"><b>${x.origen === 'reporte' ? '🙋 Reporte' : '⚙️ Automático'}</b><small>${fmtFecha(x.created_at.slice(0, 10))} ${fmtHora(x.created_at)} · v${esc(x.version_app || '?')} · ${esc(x.pantalla || '')}</small></div>
      <p>${esc(x.mensaje)}</p>${x.detalle ? `<details><summary>Detalle</summary><pre>${esc(x.detalle)}</pre></details>` : ''}
      <small class="muted">${esc(x.dispositivo || '')}</small>
      <div class="seg mini-seg">${['nuevo', 'revision', 'resuelto'].map((e) => `<button class="${x.estado === e ? 'on' : ''}" data-id="${x.id}" data-e="${e}">${e}</button>`).join('')}</div>
    </li>`).join('') || '<p class="muted">Nada por aquí 🎉</p>';
    c.querySelectorAll('[data-e]').forEach((b) => b.onclick = async () => { await q(supa.from('errores').update({ estado: b.dataset.e }).eq('id', b.dataset.id)); errores(c); });
  };
  c.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => { c.querySelectorAll('[data-f]').forEach((x) => x.classList.toggle('on', x === b)); render(b.dataset.f); });
  render('nuevo');
}

async function sugerencias(c) {
  const lista = await q(supa.from('sugerencias').select('*').order('created_at', { ascending: false }).limit(300));
  const conteo = {};
  for (const s of lista) { const m = s.texto.match(/^Prioridad: (.+)$/); if (m) conteo[m[1]] = (conteo[m[1]] || 0) + 1; }
  c.innerHTML = `
  ${Object.keys(conteo).length ? `<section class="bloque"><h2 class="peq">Herramientas más pedidas</h2><div class="tags">${Object.entries(conteo).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<i>${esc(k)} · ${n}</i>`).join('')}</div></section>` : ''}
  <ul class="lista">${lista.filter((s) => !s.texto.startsWith('Prioridad: ')).map((s) => `<li class="card"><p>${esc(s.texto)}</p>
    <div class="seg mini-seg">${['nueva', 'planificada', 'hecha', 'descartada'].map((e) => `<button class="${s.estado === e ? 'on' : ''}" data-id="${s.id}" data-e="${e}">${e}</button>`).join('')}</div></li>`).join('') || '<p class="muted">Sin sugerencias escritas.</p>'}</ul>`;
  c.querySelectorAll('[data-e]').forEach((b) => b.onclick = async () => { await q(supa.from('sugerencias').update({ estado: b.dataset.e }).eq('id', b.dataset.id)); sugerencias(c); });
}

async function versiones(c) {
  const lista = await q(supa.from('versiones').select('*').order('publicada_en', { ascending: false }));
  c.innerHTML = `
  <p class="muted">Versión instalada en este dispositivo: <b>${esc(window.RURAL360_CONFIG.VERSION)}</b>. Al publicar una versión nueva en Netlify, la app de cada estudiante muestra “Hay una actualización”. Aquí escribes las notas que verán en “Qué hay de nuevo”.</p>
  <form id="f" class="card form">
    <div class="dos"><label>Versión<input name="version" placeholder="0.2.0" required pattern="\\d+\\.\\d+\\.\\d+"></label>
    <label class="check"><input type="checkbox" name="obligatoria"> Actualización obligatoria</label></div>
    <label>Notas<textarea name="notas" rows="3" required></textarea></label>
    <button class="btn btn-sm">Publicar notas</button>
  </form>
  <ul class="lista">${lista.map((v) => `<li class="card"><b>v${esc(v.version)}</b> <small class="muted">${fmtFecha(v.publicada_en.slice(0, 10))}${v.obligatoria ? ' · obligatoria' : ''}</small><p>${esc(v.notas)}</p></li>`).join('')}</ul>`;
  c.querySelector('#f').onsubmit = async (e) => {
    e.preventDefault(); const d = formData(e.target);
    await q(supa.from('versiones').insert({ version: d.version, notas: d.notas, obligatoria: d.obligatoria }));
    toast('Notas publicadas'); versiones(c);
  };
}

async function avisos(c) {
  const [lista, cohortes] = await Promise.all([
    q(supa.from('avisos').select('*').order('created_at', { ascending: false }).limit(50)),
    q(supa.from('cohortes').select('id,nombre')),
  ]);
  c.innerHTML = `
  <form id="f" class="card form">
    <label>Título<input name="titulo" required></label>
    <label>Mensaje<textarea name="cuerpo" rows="3"></textarea></label>
    <div class="dos"><label>Para<select name="carrera"><option value="">Todas las carreras</option>${Object.entries(CARRERAS).map(([k, v]) => `<option value="${k}">${v.nombre}</option>`).join('')}</select></label>
    <label>Cohorte<select name="cohorte_id"><option value="">Todas</option>${cohortes.map((x) => `<option value="${x.id}">${esc(x.nombre)}</option>`).join('')}</select></label></div>
    <button class="btn btn-sm">Publicar aviso</button>
    <p class="muted">Los estudiantes lo ven al abrir la app. Las notificaciones push llegan en la fase de alertas.</p>
  </form>
  <ul class="lista">${lista.map((a) => `<li class="card"><b>${esc(a.titulo)}</b> <small class="muted">${fmtFecha(a.created_at.slice(0, 10))}${a.carrera ? ' · ' + esc(CARRERAS[a.carrera]?.nombre) : ''}</small><p>${esc(a.cuerpo || '')}</p></li>`).join('')}</ul>`;
  c.querySelector('#f').onsubmit = async (e) => {
    e.preventDefault(); const d = formData(e.target);
    await q(supa.from('avisos').insert({ titulo: d.titulo, cuerpo: d.cuerpo || null, carrera: d.carrera || null, cohorte_id: d.cohorte_id || null }));
    toast('Aviso publicado'); avisos(c);
  };
}
