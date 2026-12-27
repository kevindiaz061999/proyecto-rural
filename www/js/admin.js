// Panel del docente: estudiantes, códigos de acceso, errores, sugerencias, versiones, avisos.
import { supa } from './sync.js';
import { CARRERAS, PROVINCIAS } from './catalog.js';
import { esc, toast, fmtFecha, fmtHora, formData, descargar, csv, hoyISO, modal } from './ui.js';
import { idVideo, miniatura, linkVideo } from './clases.js';
import { plataformaDe, finDe } from './cronograma.js';
import { kv } from './db.js';
import { dinero } from './cuenta.js';
import { excel } from './xlsx.js';
import { TIPOS, SECCIONES, extDe, pesoTxt, abrirDoc } from './biblioteca.js';

const TABS = { pagos: '💰 Pagos', estudiantes: '👥 Estudiantes', clases: '🎬 Clases', biblioteca: '📚 Biblioteca', cronograma: '📅 Cronograma', examenes: '📝 Exámenes', codigos: '🔑 Códigos (antiguo)', errores: '🐞 Errores', sugerencias: '💡 Sugerencias', versiones: '🚀 Versiones', avisos: '📣 Avisos' };

export async function vistaAdmin(root, ctx, params) {
  if (ctx.perfil.rol !== 'admin') { root.innerHTML = '<p>Solo para docentes.</p>'; return; }
  if (!supa) { root.innerHTML = `<h1>Panel del docente</h1><p class="aviso">El panel funciona cuando la base de datos (Supabase) esté conectada.</p>`; return; }
  if (!navigator.onLine) { root.innerHTML = `<h1>Panel del docente</h1><p class="aviso">Necesitas internet para usar el panel.</p>`; return; }
  const tab = TABS[params.get('tab')] ? params.get('tab') : 'pagos';
  root.innerHTML = `
  <h1>Panel del docente</h1>
  <div class="chips scroll">${Object.entries(TABS).map(([k, v]) => `<a class="chip ${k === tab ? 'on' : ''}" href="#/admin?tab=${k}">${v}</a>`).join('')}</div>
  <div id="c"><p class="muted">Cargando…</p></div>`;
  const c = root.querySelector('#c');
  try { await ({ pagos, estudiantes, clases, biblioteca, cronograma, examenes, codigos, errores, sugerencias, versiones, avisos })[tab](c, ctx); }
  catch (e) { c.innerHTML = `<p class="aviso">Error: ${esc(e.message)}</p>`; }
}

const q = async (p) => { const { data, error } = await p; if (error) throw error; return data; };

// ───────── Pagos y finanzas ─────────
const MEDIO = { transferencia: 'Transferencia', deposito: 'Depósito', efectivo: 'Efectivo', otro: 'Otro' };
const MES = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('es-EC', { month: 'short', year: 'numeric' });
const masUnAnio = () => { const d = new Date(); d.setFullYear(d.getFullYear() + 1); return d.toISOString().slice(0, 10); };

async function pagos(c) {
  const [lista, cfg] = await Promise.all([
    q(supa.from('pagos').select('*').order('created_at', { ascending: false }).limit(2000)),
    q(supa.from('config').select('valor').eq('clave', 'pago').maybeSingle()),
  ]);
  const ids = [...new Set(lista.map((p) => p.user_id))];
  const perf = ids.length ? await q(supa.from('perfiles').select('id,nombre,correo,carrera,cedula,telefono,activo,vence').in('id', ids)) : [];
  const P = Object.fromEntries(perf.map((p) => [p.id, p]));
  const conf = cfg?.valor || {};
  const pend = lista.filter((p) => p.estado === 'pendiente');
  const ok = lista.filter((p) => p.estado === 'aprobado');
  const total = ok.reduce((n, p) => n + Number(p.monto), 0);
  const suma = (arr, k) => Object.entries(arr.reduce((o, p) => { const key = k(p); o[key] = (o[key] || 0) + Number(p.monto); return o; }, {}));
  const porMes = suma(ok, (p) => p.fecha_pago.slice(0, 7)).sort((a, b) => b[0].localeCompare(a[0]));
  const porCarrera = suma(ok, (p) => P[p.user_id]?.carrera || '—').sort((a, b) => b[1] - a[1]);
  const mesActual = hoyISO().slice(0, 7);
  const delMes = porMes.find(([m]) => m === mesActual)?.[1] || 0;
  const pagaron = new Set(ok.map((p) => p.user_id)).size;
  const fila = (p) => { const e = P[p.user_id] || {}; return `
    <article class="card pago-rev" data-id="${p.id}">
      <div class="pago-rev-cab"><div><b>${esc(e.nombre || 'Sin nombre')}</b> · ${esc(CARRERAS[e.carrera]?.nombre || '')}<br>
        <small>${esc(e.correo || '')}${e.telefono ? ` · <a href="https://wa.me/593${esc(String(e.telefono).replace(/\D/g, '').replace(/^0/, ''))}" target="_blank" rel="noopener">${esc(e.telefono)}</a>` : ''}${e.cedula ? ` · CI ${esc(e.cedula)}` : ''}</small></div>
        <strong class="pago-monto">${dinero(p.monto)}</strong></div>
      <p class="muted">Pagó el ${fmtFecha(p.fecha_pago)} · ${esc(MEDIO[p.medio] || p.medio || '')}${p.banco ? ' · ' + esc(p.banco) : ''}${p.referencia ? ' · N.º ' + esc(p.referencia) : ''} · enviado ${fmtFecha(p.created_at.slice(0, 10))}</p>
      ${p.estado === 'pendiente' ? `
      <div class="pago-acc">
        <button class="btn btn-sm btn-borde" data-ver="${esc(p.comprobante || '')}">🧾 Ver comprobante</button>
        <label>Monto real<input name="monto" type="number" step="0.01" value="${Number(p.monto).toFixed(2)}"></label>
        <label>Cuenta vence<input name="vence" type="date" value="${e.vence && e.vence > hoyISO() ? e.vence : masUnAnio()}"></label>
        <button class="btn btn-sm btn-cta" data-ok>Aprobar y habilitar</button>
        <button class="btn btn-sm btn-borde" data-no>Rechazar</button>
        <button class="btn btn-sm btn-borde peligro" data-borrar>🗑️ Eliminar</button>
      </div>` : `<p><span class="pago-estado ${p.estado}">${p.estado === 'aprobado' ? '✅ Aprobado' : '❌ Rechazado'}</span>${p.revisado_en ? ` <small>${fmtFecha(p.revisado_en.slice(0, 10))}</small>` : ''}${p.nota ? ` · <small>${esc(p.nota)}</small>` : ''} ${p.comprobante ? `<button class="btn-link" data-ver="${esc(p.comprobante)}">ver comprobante</button>` : ''}</p>
      <div class="pago-gestion"><button class="btn btn-sm btn-borde" data-editar>✏️ Editar</button><button class="btn btn-sm btn-borde peligro" data-borrar>🗑️ Eliminar pago</button></div>`}
    </article>`; };
  c.innerHTML = `
  <section class="stats">
    <div class="stat"><b>${dinero(total)}</b><span>ingreso total aprobado</span></div>
    <div class="stat"><b>${dinero(delMes)}</b><span>este mes</span></div>
    <div class="stat"><b>${pagaron}</b><span>estudiantes que pagaron</span></div>
    <div class="stat ${pend.length ? 'stat-alerta' : ''}"><b>${pend.length}</b><span>por revisar</span></div>
  </section>
  <h2 class="peq">Por revisar (${pend.length})</h2>
  ${pend.length ? pend.map(fila).join('') : '<p class="muted">No hay comprobantes pendientes. 🎉</p>'}
  <div class="dos-col">
    <section class="card"><h2 class="peq">Ingresos por mes</h2>${porMes.length ? `<table class="tabla">${porMes.map(([m, v]) => `<tr><td>${MES(m + '-01')}</td><td class="der"><b>${dinero(v)}</b></td></tr>`).join('')}</table>` : '<p class="muted">Aún no hay pagos aprobados.</p>'}</section>
    <section class="card"><h2 class="peq">Por carrera</h2>${porCarrera.length ? `<table class="tabla">${porCarrera.map(([k, v]) => `<tr><td>${esc(CARRERAS[k]?.nombre || k)}</td><td class="der"><b>${dinero(v)}</b></td></tr>`).join('')}</table>` : '<p class="muted">—</p>'}</section>
  </div>
  <form id="fcfg" class="card form">
    <h2 class="peq">Datos de pago que ven los estudiantes</h2>
    <label>Cuenta bancaria e instrucciones<textarea name="texto" rows="4" placeholder="Banco Pichincha · Cta. ahorros 22XXXXXXXX · A nombre de … · CI …">${esc(conf.texto || '')}</textarea></label>
    <label>Valor del curso (USD)<input name="valor" type="number" step="0.01" value="${conf.valor ?? ''}"></label>
    <button class="btn btn-sm">Guardar</button>
  </form>
  <div class="tit-fila"><h2 class="peq">Historial (${lista.length - pend.length})</h2><button id="exp" class="btn btn-sm btn-borde">⬇️ CSV</button></div>
  ${lista.filter((p) => p.estado !== 'pendiente').map(fila).join('') || '<p class="muted">—</p>'}`;

  c.querySelectorAll('[data-ver]').forEach((b) => b.onclick = async () => {
    if (!b.dataset.ver) return toast('Este pago no tiene archivo');
    const w = window.open('', '_blank');
    const { data, error } = await supa.storage.from('comprobantes').createSignedUrl(b.dataset.ver, 600);
    if (error) { w?.close(); return toast('No se pudo abrir: ' + error.message); }
    if (w) w.location = data.signedUrl; else location.href = data.signedUrl;
  });
  c.querySelectorAll('.pago-rev').forEach((art) => {
    const id = art.dataset.id;
    const ok = art.querySelector('[data-ok]'), no = art.querySelector('[data-no]');
    if (ok) ok.onclick = async () => {
      const monto = Number(art.querySelector('[name=monto]').value), vence = art.querySelector('[name=vence]').value;
      if (!(monto > 0) || !vence) return toast('Revisa el monto y la fecha de vencimiento');
      ok.disabled = true;
      try { await q(supa.rpc('aprobar_pago', { p_pago: id, p_vence: vence, p_monto: monto })); toast('Pago aprobado · cuenta habilitada'); pagos(c); }
      catch (e) { ok.disabled = false; toast('Error: ' + e.message); }
    };
    if (no) no.onclick = async () => {
      const nota = prompt('Motivo del rechazo (lo verá el estudiante)', 'El comprobante no es legible o el monto no coincide');
      if (nota === null) return;
      try { await q(supa.rpc('rechazar_pago', { p_pago: id, p_nota: nota })); toast('Pago rechazado'); pagos(c); }
      catch (e) { toast('Error: ' + e.message); }
    };
  });
  const porId = Object.fromEntries(lista.map((p) => [p.id, p]));
  c.querySelectorAll('[data-borrar]').forEach((b) => b.onclick = async () => {
    const p = porId[b.closest('.pago-rev').dataset.id], e = P[p.user_id] || {};
    if (!confirm(`¿Eliminar el pago de ${dinero(p.monto)} de ${e.nombre || 'este estudiante'}?\n\nSe borra el registro y su comprobante. No se puede deshacer.\n(La cuenta del estudiante no cambia; si quieres suspenderla, hazlo en Estudiantes.)`)) return;
    try {
      const ruta = await q(supa.rpc('eliminar_pago', { p_pago: p.id }));
      if (ruta) await supa.storage.from('comprobantes').remove([ruta]);
      toast('Pago eliminado'); pagos(c);
    } catch (err) { toast('Error: ' + err.message); }
  });
  c.querySelectorAll('[data-editar]').forEach((b) => b.onclick = () => {
    const p = porId[b.closest('.pago-rev').dataset.id], e = P[p.user_id] || {};
    modal(`<h2>✏️ Editar pago</h2><p class="muted peq">${esc(e.nombre || '')} · ${esc(CARRERAS[e.carrera]?.nombre || '')}</p>
      <form class="form" id="fpago">
        <label>Estado<select name="estado">${['aprobado', 'rechazado', 'pendiente'].map((x) => `<option value="${x}" ${p.estado === x ? 'selected' : ''}>${{ aprobado: '✅ Aprobado', rechazado: '❌ Rechazado', pendiente: '⏳ Pendiente (volver a revisar)' }[x]}</option>`).join('')}</select></label>
        <div class="dos"><label>Monto (USD)<input name="monto" type="number" step="0.01" min="0.01" required value="${Number(p.monto).toFixed(2)}"></label>
        <label>Fecha de pago<input name="fecha_pago" type="date" required value="${esc(p.fecha_pago)}"></label></div>
        <div class="dos"><label>Medio<select name="medio">${Object.entries(MEDIO).map(([k, v]) => `<option value="${k}" ${p.medio === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>Banco<input name="banco" value="${esc(p.banco || '')}"></label></div>
        <label>N.º de comprobante<input name="referencia" value="${esc(p.referencia || '')}"></label>
        <label>Nota (la ve el estudiante si se rechaza)<input name="nota" value="${esc(p.nota || '')}"></label>
        <label data-si="aprobado">Cuenta vence<input name="vence" type="date" value="${e.vence || masUnAnio()}"></label>
        <label class="check" data-si="otro"><input type="checkbox" name="suspender" ${p.estado === 'aprobado' ? 'checked' : ''}> Suspender la cuenta si ya no le queda ningún pago aprobado</label>
        <div class="botones"><button class="btn btn-cta">Guardar cambios</button><button type="button" class="btn btn-borde" data-cerrar>Cancelar</button></div>
      </form>`, {
      onMount: (m, cerrar) => {
        const f = m.querySelector('#fpago');
        const ver = () => { const ap = f.estado.value === 'aprobado'; f.querySelector('[data-si="aprobado"]').style.display = ap ? '' : 'none'; f.querySelector('[data-si="otro"]').style.display = ap || p.estado !== 'aprobado' ? 'none' : ''; };
        f.estado.onchange = ver; ver();
        f.onsubmit = async (ev) => {
          ev.preventDefault(); const d = formData(f);
          try {
            await q(supa.rpc('editar_pago', { p_pago: p.id, p_estado: d.estado, p_monto: Number(d.monto), p_fecha_pago: d.fecha_pago, p_medio: d.medio, p_banco: d.banco, p_referencia: d.referencia, p_nota: d.nota, p_vence: d.estado === 'aprobado' ? (d.vence || null) : null, p_suspender: !!f.suspender.checked }));
            cerrar(); toast('Pago actualizado'); pagos(c);
          } catch (err) { toast('Error: ' + err.message); }
        };
      },
    });
  });
  c.querySelector('#fcfg').onsubmit = async (e) => {
    e.preventDefault(); const d = formData(e.target);
    await q(supa.from('config').upsert({ clave: 'pago', valor: { texto: d.texto.trim(), valor: d.valor ? Number(d.valor) : null } }));
    toast('Datos de pago guardados');
  };
  c.querySelector('#exp').onclick = () => descargar(`pagos-rural360-${hoyISO()}.csv`, csv(lista.map((p) => { const e = P[p.user_id] || {}; return { fecha_pago: p.fecha_pago, estudiante: e.nombre || '', correo: e.correo || '', cedula: e.cedula || '', carrera: CARRERAS[e.carrera]?.nombre || '', monto: Number(p.monto).toFixed(2), medio: p.medio || '', banco: p.banco || '', referencia: p.referencia || '', estado: p.estado, nota: p.nota || '' }; })), 'text/csv;charset=utf-8');
}

let filtroCarrera = '', filtroTexto = '';
async function estudiantes(c) {
  const [rows, perfiles, uso, pagosAp] = await Promise.all([
    q(supa.rpc('resumen_estudiantes')),
    q(supa.from('perfiles').select('*')),
    q(supa.from('uso_eventos').select('herramienta').gte('created_at', new Date(Date.now() - 30 * 864e5).toISOString()).limit(5000)),
    q(supa.from('pagos').select('user_id,monto,fecha_pago,created_at').eq('estado', 'aprobado').order('fecha_pago', { ascending: false }).limit(5000)),
  ]);
  const ULT = {}; for (const pg of pagosAp) ULT[pg.user_id] ||= pg;   // último pago aprobado de cada uno
  const PF = Object.fromEntries(perfiles.map((p) => [p.id, p]));
  const cedN = (p) => String(p?.cedula || '').replace(/\D/g, '');
  const REP = perfiles.reduce((o, p) => { const k = cedN(p); if (k && p.rol !== 'admin') o[k] = (o[k] || 0) + 1; return o; }, {});
  const repetida = (id) => REP[cedN(PF[id])] > 1;
  const hace = (t) => t ? Math.floor((Date.now() - new Date(t)) / 864e5) : null;
  const top = Object.entries(uso.reduce((o, u) => { o[u.herramienta] = (o[u.herramienta] || 0) + 1; return o; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const cuenta = (k) => rows.filter((r) => r.carrera === k).length;
  c.innerHTML = `
  <div class="card est-bajar"><div><b>📥 Base de estudiantes en Excel</b><small>Celular, WhatsApp, cédula, carrera, plaza rural (provincia, cantón, Oficina Técnica, unidad), fechas y pagos. Respeta el filtro de carrera y la búsqueda.</small></div>
    <button id="est-xlsx" class="btn">⬇ Descargar Excel</button></div>
  <div id="est-stats"></div>
  ${top.length ? `<section class="bloque"><h2 class="peq">Herramientas más usadas (30 días)</h2><div class="tags">${top.map(([h, n]) => `<i>${esc(h)} · ${n}</i>`).join('')}</div></section>` : ''}
  <div class="chips scroll" id="fcar">
    <button class="chip ${!filtroCarrera ? 'on' : ''}" data-car="">Todas · ${rows.length}</button>
    ${Object.entries(CARRERAS).map(([k, v]) => `<button class="chip ${filtroCarrera === k ? 'on' : ''}" data-car="${k}">${esc(v.nombre)} · ${cuenta(k)}</button>`).join('')}
    ${rows.some((r) => !r.carrera) ? `<button class="chip ${filtroCarrera === '-' ? 'on' : ''}" data-car="-">Sin carrera · ${rows.filter((r) => !r.carrera).length}</button>` : ''}
  </div>
  <input class="buscar" id="best" type="search" placeholder="Buscar por nombre, correo, cédula o unidad…" value="${esc(filtroTexto)}">
  <div id="est-tabla"></div>
  <div class="tit-fila"><span></span><button id="est-csv" class="btn btn-sm btn-borde">⬇️ CSV de esta lista</button></div>`;
  const visibles = () => rows.filter((r) => {
    if (filtroCarrera === '-' ? r.carrera : filtroCarrera && r.carrera !== filtroCarrera) return false;
    if (!filtroTexto) return true;
    const p = PF[r.id] || {};
    return [r.nombre, r.correo, p.cedula, p.telefono, r.unidad_salud].join(' ').toLowerCase().includes(filtroTexto.toLowerCase());
  });
  const pintar = () => {
    const vs = visibles();
    const activos7 = vs.filter((r) => hace(r.ultimo_acceso) !== null && hace(r.ultimo_acceso) <= 7).length;
    c.querySelector('#est-stats').innerHTML = `<section class="stats">
      <div class="stat"><b>${vs.length}</b><span>estudiantes${filtroCarrera && filtroCarrera !== '-' ? ' de ' + esc(CARRERAS[filtroCarrera].nombre) : ''}</span></div>
      <div class="stat"><b>${vs.filter((r) => r.activo).length}</b><span>cuentas activas</span></div>
      <div class="stat"><b>${activos7}</b><span>activos 7 días</span></div>
      <div class="stat"><b>${vs.reduce((n, r) => n + Number(r.pacientes), 0)}</b><span>pacientes</span></div>
      <div class="stat"><b>${vs.reduce((n, r) => n + Number(r.cumplidas_mes), 0)}</b><span>citas cumplidas (mes)</span></div></section>`;
    c.querySelector('#est-tabla').innerHTML = vs.length ? `<div class="tabla-scroll"><table class="tabla"><thead><tr><th>Estudiante</th><th>Carrera</th><th>Último acceso</th><th>Pac.</th><th>Citas mes</th><th>✗ mes</th><th>PELDI</th><th>Reg. mes</th><th>Bitác.</th><th>Cuenta</th><th></th></tr></thead><tbody>
    ${vs.map((r) => { const d = hace(r.ultimo_acceso), p = PF[r.id] || {}; return `<tr>
      <td><b>${esc(r.nombre || 'Sin nombre')}</b>${p.rol === 'admin' ? ' <small class="pago-estado aprobado">docente</small>' : ''}<br><small>${esc(r.correo || '')}</small>${p.cedula ? `<br><small>CI ${esc(p.cedula)}</small>${repetida(r.id) ? ' <small class="rojo">⚠ cédula repetida (cuenta duplicada)</small>' : ''}` : ''}${p.rol !== 'admin' && !(p.provincia && p.unidad_salud) ? '<br><small class="ambar">📍 Falta su plaza</small>' : ''}<br><small>${esc(r.unidad_salud || '')}</small></td>
      <td>${esc(CARRERAS[r.carrera]?.nombre || '—')}<br><small>${esc(r.cohorte || '')}</small></td>
      <td class="${d === null || d > 7 ? 'rojo' : ''}">${d === null ? 'Nunca' : d === 0 ? 'Hoy' : `hace ${d} d`}<br><small>v${esc(r.version_app || '?')}</small></td>
      <td>${r.pacientes}</td><td>${r.citas_mes}</td><td>${r.no_asistio_mes}</td><td>${r.peldi ?? 0}</td><td>${r.registros_mes ?? 0}</td><td>${r.bitacora_mes}</td>
      <td>${r.activo ? 'Activa' : '<span class="rojo">Suspendida</span>'}${r.vence ? `<br><small>vence ${fmtFecha(r.vence)}</small>` : ''}</td>
      <td class="acciones"><button class="btn btn-sm" data-editar="${r.id}">✏️ Editar</button><button class="btn btn-sm btn-borde" data-toggle="${r.id}" data-activo="${r.activo}">${r.activo ? 'Suspender' : 'Activar'}</button></td></tr>`; }).join('')}
    </tbody></table></div>` : '<p class="muted">No hay estudiantes con ese filtro.</p>';
    c.querySelectorAll('[data-toggle]').forEach((b) => b.onclick = async () => {
      const activo = b.dataset.activo !== 'true';
      let vence;
      if (activo) { vence = prompt('Fecha de vencimiento (AAAA-MM-DD), vacío = sin vencimiento', PF[b.dataset.toggle]?.vence || ''); if (vence === null) return; }
      await q(supa.from('perfiles').update({ activo, ...(activo ? { vence: vence || null } : {}) }).eq('id', b.dataset.toggle));
      toast(activo ? 'Cuenta activada' : 'Cuenta suspendida'); estudiantes(c);
    });
    c.querySelectorAll('[data-editar]').forEach((b) => b.onclick = () => editarEstudiante(PF[b.dataset.editar] || { id: b.dataset.editar }, rows.find((r) => r.id === b.dataset.editar), () => estudiantes(c)));
  };
  c.querySelectorAll('[data-car]').forEach((b) => b.onclick = () => { filtroCarrera = b.dataset.car; c.querySelectorAll('[data-car]').forEach((x) => x.classList.toggle('on', x === b)); pintar(); });
  c.querySelector('#best').oninput = (e) => { filtroTexto = e.target.value.trim(); pintar(); };
  const fISO = (t) => t ? String(t).slice(0, 10) : '';
  const wa = (tel) => { let d = String(tel || '').replace(/\D/g, ''); if (!d) return ''; if (d.startsWith('0')) d = '593' + d.slice(1); else if (d.length === 9) d = '593' + d; return 'https://wa.me/' + d; };
  const filaExcel = (r) => { const p = PF[r.id] || {}, pg = ULT[r.id]; return {
    'Nombre': r.nombre || p.nombre || '', 'Cédula': p.cedula || '', 'Celular': p.telefono || '', 'WhatsApp': wa(p.telefono), 'Correo': r.correo || p.correo || '',
    'Carrera': CARRERAS[r.carrera]?.nombre || '', 'Cohorte': r.cohorte || '',
    'Provincia': p.provincia || '', 'Cantón': p.canton || '', 'Oficina Técnica': p.distrito || '', 'Unidad de salud (plaza)': p.unidad_salud || r.unidad_salud || '',
    'Inicio del rural': fISO(p.fecha_inicio), 'Fin del rural': fISO(p.fecha_fin), 'Registro profesional': p.registro_profesional || '',
    'Cuenta': r.activo ? 'Activa' : 'Suspendida', 'Vence': fISO(r.vence || p.vence), 'Último pago': pg ? fISO(pg.fecha_pago) : '', 'Monto último pago': pg ? Number(pg.monto).toFixed(2) : '',
    'Fecha de registro': fISO(p.created_at), 'Último acceso': fISO(r.ultimo_acceso), 'Versión app': r.version_app || '' }; };
  c.querySelector('#est-xlsx').onclick = () => {
    const lista = visibles().filter((r) => PF[r.id]?.rol !== 'admin').sort((a, b) => (a.carrera || '').localeCompare(b.carrera || '') || (a.nombre || '').localeCompare(b.nombre || ''));
    if (!lista.length) return toast('No hay estudiantes con ese filtro', 'error');
    const nombre = `estudiantes-rural360-${filtroCarrera && filtroCarrera !== '-' ? filtroCarrera : 'todas'}-${hoyISO()}.xlsx`;
    descargar(nombre, excel(lista.map(filaExcel), { hoja: 'Estudiantes', anchos: { 'Nombre': 32, 'Correo': 30, 'WhatsApp': 26, 'Unidad de salud (plaza)': 34, 'Oficina Técnica': 22 } }), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    toast(`Excel con ${lista.length} estudiante(s)`);
  };
  c.querySelector('#est-csv').onclick = () => descargar(`estudiantes-rural360-${filtroCarrera || 'todas'}-${hoyISO()}.csv`, csv(visibles().map((r) => { const p = PF[r.id] || {}; return { nombre: r.nombre || '', correo: r.correo || '', cedula: p.cedula || '', telefono: p.telefono || '', carrera: CARRERAS[r.carrera]?.nombre || '', unidad: p.unidad_salud || r.unidad_salud || '', provincia: p.provincia || '', canton: p.canton || '', oficina_tecnica: p.distrito || '', inicio_rural: p.fecha_inicio || '', fin_rural: p.fecha_fin || '', activa: r.activo ? 'sí' : 'no', vence: r.vence || '', ultimo_acceso: r.ultimo_acceso || '' }; })), 'text/csv;charset=utf-8');
  pintar();
}

function editarEstudiante(p, r, recargar) {
  const v = (k) => esc(p[k] ?? '');
  const esDocente = p.rol === 'admin';
  modal(`<h2>✏️ Datos del estudiante</h2>
    <form class="form" id="fest">
      <label>Nombres y apellidos<input name="nombre" required value="${v('nombre')}"></label>
      <label>Correo <small class="muted">(con el que inicia sesión; no se cambia aquí)</small><input value="${v('correo')}" disabled></label>
      <div class="dos"><label>Carrera<select name="carrera"><option value="">—</option>${Object.entries(CARRERAS).map(([k, x]) => `<option value="${k}" ${p.carrera === k ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</select></label>
      <label>Cédula<input name="cedula" inputmode="numeric" value="${v('cedula')}"></label></div>
      <div class="dos"><label>Teléfono<input name="telefono" inputmode="tel" value="${v('telefono')}"></label>
      <label>Registro profesional<input name="registro_profesional" value="${v('registro_profesional')}"></label></div>
      <label>Unidad de salud<input name="unidad_salud" value="${v('unidad_salud')}"></label>
      <div class="dos"><label>Dirección Provincial<select name="provincia"><option value="">—</option>${PROVINCIAS.map((x) => `<option ${p.provincia === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
      <label>Oficina Técnica<input name="distrito" value="${v('distrito')}"></label></div>
      <div class="dos"><label>Cantón<input name="canton" value="${v('canton')}"></label><span></span></div>
      <div class="dos"><label>Inicio del rural<input type="date" name="fecha_inicio" value="${v('fecha_inicio')}"></label>
      <label>Fin del rural<input type="date" name="fecha_fin" value="${v('fecha_fin')}"></label></div>
      <div class="dos"><label class="check"><input type="checkbox" name="activo" ${p.activo ? 'checked' : ''}> Cuenta activa</label>
      <label>Cuenta vence<input type="date" name="vence" value="${v('vence')}"></label></div>
      <div class="botones"><button class="btn btn-cta">Guardar</button><button type="button" class="btn btn-borde" data-cerrar>Cancelar</button></div>
    </form>
    ${esDocente ? '' : `<section class="clave-temp"><h3 class="peq">🔑 ¿No puede ingresar?</h3>
      <p class="muted peq">Las contraseñas se guardan cifradas y nadie puede verlas. Puedes darle una <b>contraseña temporal</b>: al entrar con ella, la app le pide crear la suya.</p>
      <div id="ct-res"></div>
      <button type="button" class="btn btn-sm" id="ct-gen">Generar contraseña temporal</button></section>`}
    ${esDocente ? '' : `<details class="zona-peligro"><summary>Eliminar cuenta…</summary>
      <p class="peq">Se borran para siempre su usuario, sus pagos y comprobantes, y todo lo que tenga respaldado en la nube (pacientes, citas, registros, turnos, cadena de frío). Lo que esté guardado solo en su celular no se puede borrar desde aquí.</p>
      ${r ? `<p class="peq">Tiene <b>${r.pacientes}</b> pacientes respaldados.</p>` : ''}
      <label class="form">Para confirmar escribe <b>ELIMINAR</b><input id="conf-del" autocapitalize="characters" autocomplete="off"></label>
      <button type="button" class="btn btn-sm peligro btn-borde" id="del-cuenta" disabled>🗑️ Eliminar cuenta para siempre</button></details>`}`, {
    onMount: (m, cerrar) => {
      const f = m.querySelector('#fest');
      f.onsubmit = async (ev) => {
        ev.preventDefault(); const d = formData(f);
        const cambios = { nombre: d.nombre.trim() };
        for (const k of ['carrera', 'cedula', 'telefono', 'registro_profesional', 'unidad_salud', 'provincia', 'distrito', 'canton', 'fecha_inicio', 'fecha_fin', 'vence']) cambios[k] = (d[k] || '').trim() || null;
        cambios.activo = !!f.activo.checked;
        try { await q(supa.from('perfiles').update(cambios).eq('id', p.id)); cerrar(); toast('Datos guardados'); recargar(); }
        catch (err) { toast('Error: ' + err.message); }
      };
      const gen = m.querySelector('#ct-gen');
      if (gen) gen.onclick = async () => {
        if (!confirm(`¿Cambiar la contraseña de ${p.nombre || 'este estudiante'} por una temporal?\nLa que tenía deja de funcionar.`)) return;
        const L = 'abcdefghjkmnpqrstuvwxyz', N = '23456789', r = (x) => x[crypto.getRandomValues(new Uint32Array(1))[0] % x.length];
        const clave = 'Rural-' + Array.from({ length: 4 }, () => r(N)).join('') + '-' + Array.from({ length: 3 }, () => r(L)).join('');
        gen.disabled = true;
        try {
          await q(supa.rpc('clave_temporal', { p_user: p.id, p_clave: clave }));
          const tel = String(p.telefono || '').replace(/\D/g, '').replace(/^0/, '');
          const msg = `Hola ${(p.nombre || '').split(' ')[0]}, soy tu docente de Rural360. Tu contraseña temporal es: ${clave}\nEntra en https://rural360.meducators.pro con tu correo ${p.correo || ''} y la app te pedirá crear tu propia contraseña.`;
          m.querySelector('#ct-res').innerHTML = `<div class="clave-lista"><code>${esc(clave)}</code>
            <button type="button" class="btn btn-sm btn-borde" id="ct-cop">📋 Copiar</button>
            ${tel ? `<a class="btn btn-sm btn-cta" target="_blank" rel="noopener" href="https://wa.me/593${esc(tel)}?text=${encodeURIComponent(msg)}">Enviar por WhatsApp</a>` : ''}</div>
            <p class="muted peq">Correo para ingresar: <b>${esc(p.correo || '')}</b></p>`;
          m.querySelector('#ct-cop').onclick = async () => { try { await navigator.clipboard.writeText(msg); } catch {} toast('Mensaje copiado'); };
          gen.textContent = 'Generar otra'; gen.disabled = false;
        } catch (err) { gen.disabled = false; toast('Error: ' + err.message); }
      };
      const conf = m.querySelector('#conf-del'), del = m.querySelector('#del-cuenta');
      if (conf) conf.oninput = () => { del.disabled = conf.value.trim().toUpperCase() !== 'ELIMINAR'; };
      if (del) del.onclick = async () => {
        del.disabled = true;
        try {
          const { data: archivos } = await supa.storage.from('comprobantes').list(p.id, { limit: 1000 });
          if (archivos?.length) await supa.storage.from('comprobantes').remove(archivos.map((a) => `${p.id}/${a.name}`));
          await q(supa.rpc('eliminar_cuenta', { p_user: p.id }));
          cerrar(); toast('Cuenta eliminada'); recargar();
        } catch (err) { del.disabled = false; toast('Error: ' + err.message); }
      };
    },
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
  <p class="muted">Versión instalada en este dispositivo: <b>${esc(window.RURAL360_CONFIG.VERSION)}</b>. Al publicar una versión nueva, la app de cada estudiante muestra “Hay una actualización”. Aquí escribes las notas que verán en “Qué hay de nuevo”.</p>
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

// ───────── Clases grabadas (YouTube) ─────────
const CARR_OPC = (sel) => Object.entries(CARRERAS).map(([k, v]) => `<label class="check"><input type="checkbox" name="car_${k}" ${!sel || sel.includes(k) ? 'checked' : ''}> ${v.nombre}</label>`).join('');
const leerCarreras = (d) => { const l = Object.keys(CARRERAS).filter((k) => d['car_' + k]); return l.length === Object.keys(CARRERAS).length || !l.length ? null : l; };

async function tituloYouTube(id) {
  if (id.startsWith('drive:')) return null;   // Drive no da el título sin iniciar sesión
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent('https://www.youtube.com/watch?v=' + id)}`);
    if (r.ok) return (await r.json()).title || null;
  } catch { /* sin título automático */ }
  return null;
}

async function clases(c) {
  const [mods, lista, prog] = await Promise.all([
    q(supa.from('clases_modulos').select('*').order('orden').order('created_at')),
    q(supa.from('clases').select('*').order('orden').order('created_at')),
    q(supa.from('clases_progreso').select('clase_id,visto').limit(20000)),
  ]);
  const vistas = {}, abiertas = {};
  for (const p of prog) { abiertas[p.clase_id] = (abiertas[p.clase_id] || 0) + 1; if (p.visto) vistas[p.clase_id] = (vistas[p.clase_id] || 0) + 1; }
  const porMod = (id) => lista.filter((x) => x.modulo_id === id);
  const carrTxt = (m) => m.carreras ? m.carreras.map((k) => CARRERAS[k]?.nombre).join(', ') : 'Todas las carreras';
  const modChecks = (marcados, nombre = 'mod') => mods.map((m) => `<label class="check mod-check"><input type="checkbox" name="${nombre}_${m.id}" ${marcados.includes(m.id) ? 'checked' : ''}> <span><b>${esc(m.titulo)}</b><small>${esc(carrTxt(m))}</small></span></label>`).join('');
  const byId = (id) => lista.find((x) => x.id === id), modId = (id) => mods.find((x) => x.id === id);
  const mismas = (x) => lista.filter((y) => y.youtube_id === x.youtube_id);   // la misma clase (mismo video) en varios módulos
  c.innerHTML = `
  <div class="card ayuda-clases">
    <b>Cómo subir tus clases</b>
    <ol><li>Sube el video a YouTube como <b>“No listado”</b> (así no aparece en búsquedas; solo lo ve quien tiene el link, y el link solo está dentro de la app).</li>
    <li>Crea un módulo (ej. “Módulo 1 · Inicio del rural”).</li>
    <li>Copia el link del video (botón Compartir) y pégalo abajo. Puedes pegar varios a la vez, uno por línea.</li></ol>
    <a class="btn btn-sm btn-borde" href="#/clases">👀 Ver como estudiante</a>
  </div>
  <form id="fm" class="card form">
    <h2 class="peq">Nuevo módulo</h2>
    <label>Nombre del módulo<input name="titulo" required placeholder="Módulo 1 · Inicio del rural"></label>
    <label>Descripción (opcional)<input name="descripcion"></label>
    <div class="dos"><label>Orden<input name="orden" type="number" value="${mods.length + 1}"></label><div></div></div>
    <fieldset class="checks"><legend>Para</legend>${CARR_OPC(null)}</fieldset>
    <button class="btn btn-sm">Crear módulo</button>
  </form>
  ${mods.length ? `<form id="fv" class="card form">
    <h2 class="peq">Agregar clases</h2>
    <fieldset class="checks"><legend>¿En qué módulo(s)? Marca varios para que la clase salga en varias carreras</legend>${modChecks([mods[0].id])}</fieldset>
    <label>Links de YouTube o de Google Drive (uno por línea)
      <textarea name="links" rows="4" required placeholder="https://youtu.be/XXXXXXXXXXX&#10;https://drive.google.com/file/d/…/view | Título de la clase | 45"></textarea></label>
    <p class="muted">Formato opcional por línea: <code>link | título | minutos</code>. Si no pones título, se toma el de YouTube (en los de Drive escribe el título).</p>
    <p class="muted">Videos de Drive: en Drive → Compartir → Acceso general → <b>Cualquier persona con el enlace</b> (Lector). Si no, los estudiantes no los pueden ver.</p>
    <button class="btn">Agregar</button>
  </form>` : ''}
  <div id="lm">${mods.map((m) => { const l = porMod(m.id); return `<section class="card adm-mod">
    <div class="adm-mod-top"><div><b>${esc(m.titulo)}</b>${m.publicado ? '' : ' <span class="rojo">(oculto)</span>'}<br>
      <small class="muted">Orden ${m.orden} · ${l.length} clases · ${m.carreras ? m.carreras.map((k) => CARRERAS[k]?.nombre).join(', ') : 'Todas las carreras'}</small></div>
      <div class="adm-btns"><button class="btn btn-sm btn-borde" data-medit="${m.id}">✏️</button><button class="btn btn-sm btn-borde" data-mpub="${m.id}">${m.publicado ? '🙈 Ocultar' : '👁 Publicar'}</button><button class="btn btn-sm btn-borde" data-mdel="${m.id}">🗑</button></div></div>
    <ul class="adm-clases">${l.map((x, i) => `<li>
      <img src="${miniatura(x.youtube_id)}" alt="" width="80" height="60" loading="lazy">
      <div><b>${i + 1}. ${esc(x.titulo)}</b>${x.publicada ? '' : ' <span class="rojo">(oculta)</span>'}<br><small class="muted">${x.duracion_min ? x.duracion_min + ' min · ' : ''}👀 ${abiertas[x.id] || 0} · ✓ ${vistas[x.id] || 0}</small>${(() => { const o = mismas(x).filter((y) => y.id !== x.id).map((y) => modId(y.modulo_id)).filter(Boolean); return o.length ? `<br><small class="tambien">También en: ${o.map((om) => esc(om.titulo)).join(' · ')}</small>` : ''; })()}</div>
      <div class="adm-btns">
        <button class="btn btn-sm btn-borde" data-sub="${x.id}" ${i === 0 ? 'disabled' : ''} aria-label="Subir">↑</button>
        <button class="btn btn-sm btn-borde" data-baj="${x.id}" ${i === l.length - 1 ? 'disabled' : ''} aria-label="Bajar">↓</button>
        <button class="btn btn-sm btn-mover" data-mc="${x.id}">↔ Mover / copiar</button>
        <button class="btn btn-sm btn-borde" data-edit="${x.id}" aria-label="Editar">✏️</button>
        <button class="btn btn-sm btn-borde" data-pub="${x.id}">${x.publicada ? '🙈' : '👁'}</button>
        <button class="btn btn-sm btn-borde" data-del="${x.id}" aria-label="Borrar">🗑</button>
      </div></li>`).join('') || '<li class="muted">Sin clases todavía.</li>'}</ul></section>`; }).join('')}</div>`;

  const recargar = () => clases(c);
  c.querySelector('#fm').onsubmit = async (e) => {
    e.preventDefault(); const d = formData(e.target);
    await q(supa.from('clases_modulos').insert({ titulo: d.titulo, descripcion: d.descripcion || null, orden: +d.orden || 0, carreras: leerCarreras(d) }));
    toast('Módulo creado'); recargar();
  };
  const fv = c.querySelector('#fv');
  if (fv) fv.onsubmit = async (e) => {
    e.preventDefault(); const d = formData(e.target);
    const btn = fv.querySelector('button.btn'); btn.disabled = true; btn.textContent = 'Agregando…';
    try {
      const lineas = d.links.split('\n').map((l) => l.trim()).filter(Boolean);
      const destinos = mods.filter((m) => d['mod_' + m.id]);
      if (!destinos.length) return toast('Marca al menos un módulo', 'error');
      const malos = [], filas = [], orden = Object.fromEntries(destinos.map((m) => [m.id, Math.max(0, ...porMod(m.id).map((x) => x.orden))]));
      for (const l of lineas) {
        const [link, tit, min] = l.split('|').map((s) => s.trim());
        const id = idVideo(link);
        if (!id) { malos.push(link); continue; }
        const titulo = tit || (await tituloYouTube(id)) || 'Clase';
        for (const m of destinos) {
          if (porMod(m.id).some((x) => x.youtube_id === id)) continue;   // ya estaba en ese módulo
          filas.push({ modulo_id: m.id, youtube_id: id, titulo, duracion_min: +min || null, orden: ++orden[m.id] });
        }
      }
      if (filas.length) await q(supa.from('clases').insert(filas));
      toast(`${filas.length} clase(s) agregada(s)${malos.length ? ` · ${malos.length} link(s) no válidos` : ''}`, malos.length ? 'error' : 'ok');
      if (malos.length) alert('Estos links no son de YouTube ni de Google Drive:\n' + malos.join('\n'));
      recargar();
    } finally { btn.disabled = false; }
  };
  const mover = async (id, dir) => {
    const x = byId(id), l = porMod(x.modulo_id), i = l.indexOf(x), y = l[i + dir];
    if (!y) return;
    const nuevos = l.map((z, k) => ({ z, o: k + 1 }));
    nuevos[i].o = i + 1 + dir; nuevos[i + dir].o = i + 1;
    await Promise.all(nuevos.filter(({ z, o }) => z.orden !== o).map(({ z, o }) => q(supa.from('clases').update({ orden: o }).eq('id', z.id))));
    recargar();
  };
  c.querySelector('#lm').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const ds = b.dataset;
    if (ds.sub) return mover(ds.sub, -1);
    if (ds.baj) return mover(ds.baj, 1);
    if (ds.pub) { const x = byId(ds.pub); await q(supa.from('clases').update({ publicada: !x.publicada }).eq('id', x.id)); return recargar(); }
    if (ds.mpub) { const m = modId(ds.mpub); await q(supa.from('clases_modulos').update({ publicado: !m.publicado }).eq('id', m.id)); return recargar(); }
    if (ds.del) { const x = byId(ds.del); if (!confirm(`¿Borrar la clase “${x.titulo}” de la app? (El video sigue en YouTube.)`)) return; await q(supa.from('clases').delete().eq('id', x.id)); toast('Clase borrada'); return recargar(); }
    if (ds.mdel) { const m = modId(ds.mdel); if (!confirm(`¿Borrar el módulo “${m.titulo}” y sus ${porMod(m.id).length} clases de la app?`)) return; await q(supa.from('clases_modulos').delete().eq('id', m.id)); toast('Módulo borrado'); return recargar(); }
    if (ds.mc) {
      const x = byId(ds.mc), antes = mismas(x), enMods = antes.map((y) => y.modulo_id);
      modal(`<h2>↔ Mover o copiar clase</h2><p><b>${esc(x.titulo)}</b></p>
        <form class="form"><fieldset class="checks"><legend>Marca los módulos (carreras) donde debe estar esta clase. Desmarca para quitarla.</legend>${modChecks(enMods, 'en')}</fieldset>
        <p class="muted">Al moverla se conserva lo que los estudiantes ya vieron y su examen. Al copiarla también se copia su examen.</p>
        <div class="dos"><button type="button" class="btn btn-borde" data-cerrar>Cancelar</button><button class="btn">Guardar</button></div></form>`, { onMount: (el, cerrar) => {
        el.querySelector('form').onsubmit = async (ev) => {
          ev.preventDefault(); const d = formData(ev.target);
          const quiere = mods.filter((m) => d['en_' + m.id]).map((m) => m.id);
          if (!quiere.length) return toast('Debe quedar en al menos un módulo. Para borrarla usa 🗑', 'error');
          const agregar = quiere.filter((id) => !enMods.includes(id)), quitar = antes.filter((y) => !quiere.includes(y.modulo_id));
          const btn = ev.target.querySelector('button:not([data-cerrar])'); btn.disabled = true; btn.textContent = 'Guardando…';
          try {
            // 1) mover: la fila que se quita pasa al módulo nuevo (conserva progreso y examen)
            let movidas = 0;
            while (quitar.length && agregar.length) {
              const y = quitar.shift(), m = agregar.shift();
              await q(supa.from('clases').update({ modulo_id: m, orden: Math.max(0, ...porMod(m).map((z) => z.orden)) + 1 }).eq('id', y.id));
              movidas++;
            }
            // 2) copiar a los módulos que faltan
            const fuente = antes.find((y) => !quitar.includes(y)) || x;
            const copiadas = agregar.length ? await q(supa.rpc('copiar_clase', { p_clase: fuente.id, p_modulos: agregar })) : 0;
            // 3) quitar de los módulos desmarcados (sin módulo nuevo que lo reemplace)
            if (quitar.length) {
              const vis = quitar.reduce((t, y) => t + (abiertas[y.id] || 0), 0);
              if (confirm(`¿Quitar la clase de: ${quitar.map((y) => modId(y.modulo_id)?.titulo).join(', ')}?${vis ? `\n\nOjo: ${vis} estudiante(s) ya la abrieron ahí; se pierde su avance y sus notas de examen en esa copia.` : ''}`))
                await q(supa.from('clases').delete().in('id', quitar.map((y) => y.id)));
            }
            cerrar(); toast([movidas && `Movida (${movidas})`, copiadas && `Copiada a ${copiadas} módulo(s)`].filter(Boolean).join(' · ') || 'Listo'); recargar();
          } catch (er) { btn.disabled = false; btn.textContent = 'Guardar'; toast('Error: ' + er.message, 'error'); }
        };
      } });
    }
    if (ds.medit) {
      const m = modId(ds.medit);
      modal(`<h2>Editar módulo</h2><form class="form"><label>Nombre<input name="titulo" required value="${esc(m.titulo)}"></label>
        <label>Descripción<input name="descripcion" value="${esc(m.descripcion || '')}"></label><label>Orden<input name="orden" type="number" value="${m.orden}"></label>
        <fieldset class="checks"><legend>Para</legend>${CARR_OPC(m.carreras)}</fieldset>
        <div class="dos"><button type="button" class="btn btn-borde" data-cerrar>Cancelar</button><button class="btn">Guardar</button></div></form>`, { onMount: (el, cerrar) => {
        el.querySelector('form').onsubmit = async (ev) => { ev.preventDefault(); const d = formData(ev.target);
          await q(supa.from('clases_modulos').update({ titulo: d.titulo, descripcion: d.descripcion || null, orden: +d.orden || 0, carreras: leerCarreras(d) }).eq('id', m.id));
          cerrar(); toast('Módulo actualizado'); recargar(); };
      } });
    }
    if (ds.edit) {
      const x = byId(ds.edit);
      modal(`<h2>Editar clase</h2><form class="form">
        <label>Título<input name="titulo" required value="${esc(x.titulo)}"></label>
        <label>Descripción / temas<textarea name="descripcion" rows="4">${esc(x.descripcion || '')}</textarea></label>
        <div class="dos"><label>Duración (min)<input name="duracion_min" type="number" min="0" value="${x.duracion_min || ''}"></label>
        <label>Módulo<select name="modulo_id">${mods.map((m) => `<option value="${m.id}" ${m.id === x.modulo_id ? 'selected' : ''}>${esc(m.titulo)}</option>`).join('')}</select></label></div>
        <label>Link de YouTube o de Google Drive<input name="link" value="${linkVideo(x.youtube_id)}"></label>
        <div class="dos"><button type="button" class="btn btn-borde" data-cerrar>Cancelar</button><button class="btn">Guardar</button></div></form>`, { onMount: (el, cerrar) => {
        el.querySelector('form').onsubmit = async (ev) => { ev.preventDefault(); const d = formData(ev.target);
          const yt = idVideo(d.link); if (!yt) return toast('Ese link no es de YouTube ni de Google Drive', 'error');
          await q(supa.from('clases').update({ titulo: d.titulo, descripcion: d.descripcion || null, duracion_min: +d.duracion_min || null, modulo_id: d.modulo_id, youtube_id: yt }).eq('id', x.id));
          cerrar(); toast('Clase actualizada'); recargar(); };
      } });
    }
  };
}

// ───────── Biblioteca de documentos (Word, PowerPoint, PDF, Excel) ─────────
const nombreSeguro = (n) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '_').replace(/_+/g, '_').slice(-90);
const sinExt = (n) => n.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();

async function biblioteca(c) {
  const [docs, cls] = await Promise.all([
    q(supa.from('biblioteca').select('*').order('created_at', { ascending: false }).limit(2000)),
    q(supa.from('clases').select('titulo,youtube_id').order('created_at', { ascending: false }).limit(2000)),
  ]);
  const clasesU = [...new Map(cls.map((x) => [x.youtube_id, x])).values()];   // la misma clase en varias carreras, una sola vez
  const tituloClase = Object.fromEntries(clasesU.map((x) => [x.youtube_id, x.titulo]));
  const optClases = (sel) => `<option value="">— Ninguna —</option>${clasesU.map((x) => `<option value="${x.youtube_id}" ${x.youtube_id === sel ? 'selected' : ''}>${esc(x.titulo)}</option>`).join('')}`;
  const optSecc = (sel) => Object.entries(SECCIONES).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${v}</option>`).join('');
  const chipsCarr = (d) => Object.entries(CARRERAS).map(([k, v]) => { const on = !d.carreras || d.carreras.includes(k);
    return `<button class="chip ${on ? 'on' : ''}" data-tog="${d.id}" data-car="${k}" title="Tocar para ${on ? 'quitar' : 'poner'}">${on ? '✓ ' : ''}${v.nombre}</button>`; }).join('');
  const fila = (d) => { const t = TIPOS[d.tipo] || TIPOS.pdf; return `<li class="bib-adm">
    <span class="bib-ico bt-${esc(d.tipo)}">${t.ico}<i>${esc(d.tipo.toUpperCase())}</i></span>
    <div><b>${esc(d.titulo)}</b>${d.publicado ? '' : ' <span class="rojo">(oculto)</span>'}<br>
      <small class="muted">${esc(d.nombre_archivo)} · ${pesoTxt(d.tamano)}${d.clase_video ? ' · 🎬 ' + esc(tituloClase[d.clase_video] || 'clase') : ''}</small>
      <div class="chips bib-carr">${chipsCarr(d)}</div></div>
    <div class="adm-btns"><button class="btn btn-sm btn-borde" data-ver="${d.id}" aria-label="Ver">👁</button><button class="btn btn-sm btn-borde" data-bedit="${d.id}" aria-label="Editar">✏️</button>
      <button class="btn btn-sm btn-borde" data-bpub="${d.id}">${d.publicado ? '🙈' : '👁 Publicar'}</button><button class="btn btn-sm btn-borde" data-bdel="${d.id}" aria-label="Borrar">🗑</button></div></li>`; };
  c.innerHTML = `
  <form id="fb" class="card form">
    <h2 class="peq">Subir documentos</h2>
    <label>Archivo(s): Word, PowerPoint, PDF o Excel · hasta 50 MB cada uno
      <input type="file" name="archivos" multiple required accept=".pdf,.docx,.doc,.pptx,.ppt,.xlsx,.xls"></label>
    <label>Título <small class="muted">(si subes varios, cada uno toma el nombre de su archivo)</small><input name="titulo" placeholder="Ej. Diapositivas · Control prenatal"></label>
    <label>Descripción (opcional)<input name="descripcion"></label>
    <div class="dos"><label>Sección<select name="seccion">${optSecc('clases')}</select></label>
      <label>¿De qué clase? (opcional)<select name="clase_video">${optClases('')}</select></label></div>
    <fieldset class="checks"><legend>Para</legend>${CARR_OPC(null)}</fieldset>
    <button class="btn">⬆ Subir</button>
    <p id="fb-prog" class="muted" hidden></p>
  </form>
  <p class="muted">Toca el nombre de una carrera para ponerla o quitarla al instante. <a href="#/biblioteca">👀 Ver como estudiante</a></p>
  <div id="bl">${Object.entries(SECCIONES).map(([k, v]) => { const l = docs.filter((d) => d.seccion === k);
    return `<section class="card"><h2 class="peq">${k === 'plantillas' ? '📄' : k === 'clases' ? '🎬' : '📚'} ${v} (${l.length})</h2><ul class="bib-lista">${l.map(fila).join('') || '<li class="muted">Nada todavía.</li>'}</ul></section>`; }).join('')}</div>`;

  const recargar = () => biblioteca(c);
  const fb = c.querySelector('#fb');
  fb.onsubmit = async (e) => {
    e.preventDefault(); const d = formData(fb), files = [...fb.archivos.files];
    const malos = files.filter((f) => !TIPOS[extDe(f.name)]), grandes = files.filter((f) => f.size > 50 * 1024 * 1024);
    if (malos.length) return toast('Solo Word, PowerPoint, PDF o Excel: ' + malos.map((f) => f.name).join(', '), 'error');
    if (grandes.length) return toast('Pesa más de 50 MB: ' + grandes.map((f) => f.name).join(', '), 'error');
    const btn = fb.querySelector('button.btn'), prog = c.querySelector('#fb-prog'); btn.disabled = true; prog.hidden = false;
    let ok = 0;
    try {
      for (const [i, f] of files.entries()) {
        prog.textContent = `Subiendo ${i + 1} de ${files.length}: ${f.name}…`;
        const ext = extDe(f.name), ruta = `${d.seccion}/${crypto.randomUUID()}-${nombreSeguro(f.name)}`;
        const up = await supa.storage.from('biblioteca').upload(ruta, f, { contentType: TIPOS[ext].mime, upsert: false });
        if (up.error) { toast(`${f.name}: ${up.error.message}`, 'error'); continue; }
        const { error } = await supa.from('biblioteca').insert({ titulo: (files.length === 1 && d.titulo) || sinExt(f.name), descripcion: d.descripcion || null, seccion: d.seccion,
          carreras: leerCarreras(d), clase_video: d.clase_video || null, archivo: ruta, nombre_archivo: f.name, tipo: ext, tamano: f.size });
        if (error) { await supa.storage.from('biblioteca').remove([ruta]); toast(`${f.name}: ${error.message}`, 'error'); continue; }
        ok++;
      }
      if (ok) { toast(`${ok} documento(s) subido(s)`); recargar(); }
    } finally { btn.disabled = false; prog.hidden = true; }
  };
  const doc = (id) => docs.find((x) => x.id === id);
  c.querySelector('#bl').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const ds = b.dataset;
    if (ds.ver) return abrirDoc(doc(ds.ver), 'ver');
    if (ds.tog) {
      const d = doc(ds.tog), todas = Object.keys(CARRERAS), act = d.carreras || todas;
      const nueva = act.includes(ds.car) ? act.filter((k) => k !== ds.car) : [...act, ds.car];
      if (!nueva.length) return toast('Debe quedar al menos una carrera. Para quitarlo de todas usa 🙈', 'error');
      const val = nueva.length === todas.length ? null : todas.filter((k) => nueva.includes(k));
      await q(supa.from('biblioteca').update({ carreras: val }).eq('id', d.id));
      d.carreras = val;
      b.closest('.bib-carr').innerHTML = chipsCarr(d);
      return toast(val ? 'Ahora para: ' + val.map((k) => CARRERAS[k].nombre).join(', ') : 'Ahora para todas las carreras');
    }
    if (ds.bpub) { const d = doc(ds.bpub); await q(supa.from('biblioteca').update({ publicado: !d.publicado }).eq('id', d.id)); return recargar(); }
    if (ds.bdel) {
      const d = doc(ds.bdel); if (!confirm(`¿Borrar “${d.titulo}”? Los estudiantes ya no lo verán.`)) return;
      await q(supa.from('biblioteca').delete().eq('id', d.id));
      if (!String(d.archivo).startsWith('drive:')) await supa.storage.from('biblioteca').remove([d.archivo]);
      toast('Documento borrado'); return recargar();
    }
    if (ds.bedit) {
      const d = doc(ds.bedit);
      modal(`<h2>Editar documento</h2><form class="form">
        <label>Título<input name="titulo" required value="${esc(d.titulo)}"></label>
        <label>Descripción<input name="descripcion" value="${esc(d.descripcion || '')}"></label>
        <label>Sección<select name="seccion">${optSecc(d.seccion)}</select></label>
        <label>¿De qué clase?<select name="clase_video">${optClases(d.clase_video)}</select></label>
        <fieldset class="checks"><legend>Para</legend>${CARR_OPC(d.carreras)}</fieldset>
        <div class="dos"><button type="button" class="btn btn-borde" data-cerrar>Cancelar</button><button class="btn">Guardar</button></div></form>`, { onMount: (el, cerrar) => {
        el.querySelector('form').onsubmit = async (ev) => { ev.preventDefault(); const f = formData(ev.target);
          await q(supa.from('biblioteca').update({ titulo: f.titulo, descripcion: f.descripcion || null, seccion: f.seccion, clase_video: f.clase_video || null, carreras: leerCarreras(f) }).eq('id', d.id));
          cerrar(); toast('Documento actualizado'); recargar(); };
      } });
    }
  };
}

// ───────── Cronograma de clases en vivo (Meet / Zoom) ─────────
const fechaLocal = (iso) => { const d = new Date(iso); const z = (n) => String(n).padStart(2, '0'); return { fecha: `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`, hora: `${z(d.getHours())}:${z(d.getMinutes())}` }; };
const enlaceOk = (u) => !u || /^https:\/\/\S+$/i.test(u);
const fmtSesion = (s) => new Date(s.inicio).toLocaleString('es-EC', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });

async function cronograma(c, ctx) {
  const [lista, clasesG] = await Promise.all([
    q(supa.from('clases_sesiones').select('*').order('inicio', { ascending: false }).limit(300)),
    q(supa.from('clases').select('id,titulo,modulo_id').order('created_at', { ascending: false }).limit(300)),
  ]);
  const salas = ctx.perfil.ajustes?.salas || {};
  const ahora = new Date();
  const futuras = lista.filter((s) => finDe(s) > ahora).sort((a, b) => a.inicio.localeCompare(b.inicio)), pasadas = lista.filter((s) => finDe(s) <= ahora);
  const form = (s = {}) => {
    const f = s.inicio ? fechaLocal(s.inicio) : { fecha: '', hora: '19:00' };
    return `<label>Tema de la clase<input name="titulo" required value="${esc(s.titulo || '')}" placeholder="Ej. Hipertensión arterial en el primer nivel"></label>
    <label>Temas que se revisarán<textarea name="temas" rows="3" placeholder="Diagnóstico, metas, tratamiento según guía MSP…">${esc(s.temas || '')}</textarea></label>
    <div class="dos"><label>Fecha<input name="fecha" type="date" required value="${f.fecha}"></label><label>Hora (Ecuador)<input name="hora" type="time" required value="${f.hora}"></label></div>
    <div class="dos"><label>Duración (min)<input name="duracion_min" type="number" min="5" max="600" value="${s.duracion_min || 60}"></label>
      ${s.id ? '<div></div>' : '<label>Repetir cada semana<select name="repetir">' + [0, 1, 2, 3, 4, 5, 7, 11].map((n) => `<option value="${n}">${n ? `${n + 1} semanas en total` : 'No repetir'}</option>`).join('') + '</select></label>'}</div>
    <label>Enlace para unirse (Google Meet o Zoom)<input name="enlace" type="url" inputmode="url" placeholder="https://meet.google.com/… o https://zoom.us/j/…" value="${esc(s.enlace || '')}"></label>
    <div class="cr-salas">${salas.meet ? '<button type="button" class="btn btn-sm btn-borde" data-sala="meet">📹 Usar mi Meet</button>' : ''}${salas.zoom ? '<button type="button" class="btn btn-sm btn-borde" data-sala="zoom">🎥 Usar mi Zoom</button>' : ''}<small class="muted">Puedes dejarlo vacío y ponerlo después.</small></div>
    <fieldset class="checks"><legend>Para</legend>${CARR_OPC(s.carreras || null)}</fieldset>
    ${s.id ? `<label>Grabación (cuando ya la subiste en 🎬 Clases)<select name="clase_id"><option value="">— Sin grabación —</option>${clasesG.map((x) => `<option value="${x.id}" ${x.id === s.clase_id ? 'selected' : ''}>${esc(x.titulo)}</option>`).join('')}</select></label>` : ''}
    <label class="check"><input type="checkbox" name="publicada" ${s.publicada === false ? '' : 'checked'}> Visible para los estudiantes (y avisarles)</label>`;
  };
  const leer = (d) => {
    const inicio = new Date(`${d.fecha}T${d.hora}`);
    if (isNaN(inicio)) throw new Error('Fecha u hora no válida');
    const enlace = (d.enlace || '').trim();
    if (!enlaceOk(enlace)) throw new Error('El enlace debe empezar con https://');
    return { titulo: d.titulo.trim(), temas: d.temas?.trim() || null, inicio: inicio.toISOString(), duracion_min: Math.min(600, Math.max(5, +d.duracion_min || 60)), enlace: enlace || null, carreras: leerCarreras(d), publicada: !!d.publicada };
  };
  const usarSalas = (root) => root.querySelectorAll('[data-sala]').forEach((b) => b.onclick = () => { root.querySelector('[name=enlace]').value = salas[b.dataset.sala]; });

  const item = (s) => { const pf = plataformaDe(s.enlace); return `<li class="card cr-adm ${s.cancelada ? 'cancelada' : ''}">
    <div><small class="muted">${fmtSesion(s)} · ${s.duracion_min} min · ${s.carreras ? s.carreras.map((k) => CARRERAS[k]?.nombre).join(', ') : 'Todas'}${s.publicada ? '' : ' · <span class="rojo">oculta</span>'}${s.cancelada ? ' · <span class="rojo">cancelada</span>' : ''}</small>
    <b>${esc(s.titulo)}</b>${s.temas ? `<p class="muted">${esc(s.temas.slice(0, 140))}</p>` : ''}
    <small>${s.enlace ? `${pf.ico} ${pf.nombre}: <a href="${esc(s.enlace)}" target="_blank" rel="noopener">${esc(s.enlace.replace(/^https:\/\//, '').slice(0, 40))}</a>` : '⚠️ Sin enlace todavía'}${s.clase_id ? ' · 🎬 con grabación' : ''}</small></div>
    <div class="adm-btns"><button class="btn btn-sm btn-borde" data-edit="${s.id}">✏️ Editar</button>
      ${finDe(s) > ahora ? `<button class="btn btn-sm btn-borde" data-cancel="${s.id}">${s.cancelada ? '↩ Reactivar' : '❌ Cancelar'}</button>` : ''}
      <button class="btn btn-sm btn-borde" data-del="${s.id}" aria-label="Borrar">🗑</button></div></li>`; };

  c.innerHTML = `
  <div class="card ayuda-clases"><b>Cronograma de clases en vivo</b>
    <ol><li>Programa la clase con su tema y lo que se va a revisar.</li><li>Pega el enlace de Google Meet o Zoom (o usa tu sala fija).</li>
    <li>Los estudiantes reciben un aviso, la ven en <b>Clases → Cronograma</b>, pueden agregarla a su calendario y les llega un recordatorio el día de la clase y 15 min antes.</li>
    <li>Cuando subas la grabación en 🎬 Clases, edita la sesión y vincúlala: les llega el aviso de clase nueva.</li></ol>
    <a class="btn btn-sm btn-borde" href="#/cronograma">👀 Ver como estudiante</a></div>
  <form id="fsalas" class="card form"><h2 class="peq">Mis salas fijas</h2>
    <p class="muted">Si siempre usas la misma sala, guárdala aquí y ponla con un toque.</p>
    <label>Mi Google Meet<input name="meet" type="url" placeholder="https://meet.google.com/xxx-xxxx-xxx" value="${esc(salas.meet || '')}"></label>
    <label>Mi Zoom<input name="zoom" type="url" placeholder="https://zoom.us/j/…" value="${esc(salas.zoom || '')}"></label>
    <button class="btn btn-sm btn-borde">Guardar salas</button></form>
  <form id="fses" class="card form"><h2 class="peq">Programar clase en vivo</h2>${form()}<button class="btn">Programar</button></form>
  <h2 class="peq">Próximas (${futuras.length})</h2>
  <ul class="lista" id="lses">${futuras.map(item).join('') || '<li class="muted">No hay clases programadas.</li>'}</ul>
  ${pasadas.length ? `<details><summary>Ya dictadas (${pasadas.length})</summary><ul class="lista" id="lses2">${pasadas.map(item).join('')}</ul></details>` : ''}`;

  const recargar = () => cronograma(c, ctx);
  usarSalas(c.querySelector('#fses'));
  c.querySelector('#fsalas').onsubmit = async (e) => {
    e.preventDefault(); const d = formData(e.target);
    const nuevas = { meet: d.meet.trim() || null, zoom: d.zoom.trim() || null };
    if (!enlaceOk(nuevas.meet) || !enlaceOk(nuevas.zoom)) return toast('Los enlaces deben empezar con https://', 'error');
    const ajustes = { ...(ctx.perfil.ajustes || {}), salas: nuevas };
    await q(supa.from('perfiles').update({ ajustes }).eq('id', ctx.perfil.id));
    ctx.perfil.ajustes = ajustes; await kv.set('perfil', ctx.perfil);
    toast('Salas guardadas'); recargar();
  };
  c.querySelector('#fses').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const d = formData(e.target), base = leer(d), n = +d.repetir || 0;
      const filas = Array.from({ length: n + 1 }, (_, i) => ({ ...base, inicio: new Date(new Date(base.inicio).getTime() + i * 7 * 864e5).toISOString(), titulo: n ? `${base.titulo}${i ? ` (sem. ${i + 1})` : ''}` : base.titulo }));
      await q(supa.from('clases_sesiones').insert(filas));
      toast(filas.length > 1 ? `${filas.length} clases programadas` : 'Clase programada · se avisó a los estudiantes'); recargar();
    } catch (err) { toast(err.message, 'error'); }
  };
  const byId = (id) => lista.find((x) => x.id === id);
  c.onclick = async (e) => {
    const b = e.target.closest('button'); if (!b || !b.closest('#lses, #lses2')) return;
    const ds = b.dataset;
    if (ds.del) { const s = byId(ds.del); if (!confirm(`¿Borrar “${s.titulo}” del cronograma? (Si solo cambió de fecha, mejor edítala.)`)) return; await q(supa.from('clases_sesiones').delete().eq('id', s.id)); toast('Clase borrada'); return recargar(); }
    if (ds.cancel) { const s = byId(ds.cancel); if (!s.cancelada && !confirm(`¿Cancelar “${s.titulo}”? Se avisará a los estudiantes.`)) return; await q(supa.from('clases_sesiones').update({ cancelada: !s.cancelada }).eq('id', s.id)); toast(s.cancelada ? 'Clase reactivada' : 'Clase cancelada · se avisó'); return recargar(); }
    if (ds.edit) {
      const s = byId(ds.edit);
      modal(`<h2>Editar clase en vivo</h2><form class="form">${form(s)}<div class="dos"><button type="button" class="btn btn-borde" data-cerrar>Cancelar</button><button class="btn">Guardar</button></div></form>`, { onMount: (el, cerrar) => {
        usarSalas(el);
        el.querySelector('form').onsubmit = async (ev) => {
          ev.preventDefault();
          try { const d = formData(ev.target); await q(supa.from('clases_sesiones').update({ ...leer(d), clase_id: d.clase_id || null }).eq('id', s.id)); cerrar(); toast('Clase actualizada'); recargar(); }
          catch (err) { toast(err.message, 'error'); }
        };
      } });
    }
  };
}

// ───────── Exámenes de casos clínicos por clase ─────────
const LET = ['A', 'B', 'C', 'D', 'E'];
async function examenes(c) {
  const [exs, claves, ints, perfs, cls, mods] = await Promise.all([
    q(supa.from('examenes').select('*').order('created_at')),
    q(supa.from('examenes_clave').select('*')),
    q(supa.from('examenes_intentos').select('examen_id,user_id,respuestas,correctas,total,created_at').order('created_at').limit(20000)),
    q(supa.from('perfiles').select('id,nombre,carrera,rol,activo')),
    q(supa.from('clases').select('id,titulo,modulo_id,orden')),
    q(supa.from('clases_modulos').select('id,titulo,carreras,orden')),
  ]);
  const clave = Object.fromEntries(claves.map((k) => [k.examen_id, k.respuestas]));
  const per = Object.fromEntries(perfs.map((p) => [p.id, p]));
  const cla = Object.fromEntries(cls.map((x) => [x.id, x])), mod = Object.fromEntries(mods.map((m) => [m.id, m]));
  const estudiantesDe = (carreras) => perfs.filter((p) => p.rol !== 'admin' && p.activo && (!carreras || carreras.includes(p.carrera)));
  const stats = (e) => {
    const l = ints.filter((x) => x.examen_id === e.id && per[x.user_id]?.rol !== 'admin');
    const primero = {}, mejor = {}, veces = {};
    for (const x of l) { primero[x.user_id] ||= x; const pc = Math.round(100 * x.correctas / x.total); mejor[x.user_id] = Math.max(mejor[x.user_id] ?? 0, pc); veces[x.user_id] = (veces[x.user_id] || 0) + 1; }
    const prim = Object.values(primero);
    const cl = clave[e.id] || [];
    const porPreg = e.preguntas.map((_, k) => { const ok = prim.filter((x) => x.respuestas[k] === cl[k]?.correcta).length; return { ok, n: prim.length, pct: prim.length ? Math.round(100 * ok / prim.length) : null }; });
    const temas = prim.length ? temasPorGrupo(e.preguntas, porPreg) : [];
    const prom = prim.length ? Math.round(prim.reduce((a, x) => a + 100 * x.correctas / x.total, 0) / prim.length) : null;
    return { primero, mejor, veces, prim, porPreg, temas, prom };
  };
  const temasPorGrupo = (P, porPreg) => {
    const m = {};
    P.forEach((p, k) => { const t = p.tema || 'General'; m[t] ||= { ok: 0, n: 0 }; m[t].ok += porPreg[k].ok; m[t].n += porPreg[k].n; });
    return Object.entries(m).map(([tema, v]) => ({ tema, pct: v.n ? Math.round(100 * v.ok / v.n) : null })).sort((a, b) => (a.pct ?? 101) - (b.pct ?? 101));
  };
  const color = (p) => p == null ? '' : p >= 80 ? 'verde' : p >= 60 ? 'amarillo' : 'rojo';
  const lista = exs.map((e) => ({ e, x: cla[e.clase_id], m: mod[cla[e.clase_id]?.modulo_id] })).filter((r) => r.x)
    .sort((a, b) => (a.m?.orden ?? 0) - (b.m?.orden ?? 0) || (a.x.orden ?? 0) - (b.x.orden ?? 0));
  const sinExamen = cls.filter((x) => !exs.some((e) => e.clase_id === x.id));

  c.innerHTML = `
  <div class="card ayuda-clases"><b>Exámenes de casos clínicos</b>
    <p>Cada clase grabada tiene su examen de 10 a 20 casos del rural, armado con lo que se explicó en la clase (transcripción de Meet). Los estudiantes reciben un aviso al publicarlo.</p>
    <p class="muted">La nota de “primer intento” es la que mide si entendieron; luego pueden repetirlo para estudiar. Un tema en <span class="rojo">rojo</span> (menos de 60%) conviene reforzarlo en la próxima clase.</p></div>
  ${lista.map(({ e, x, m }) => { const st = stats(e), est = estudiantesDe(m?.carreras); return `<section class="card ex-adm" data-ex="${e.id}">
    <div class="adm-mod-top"><div><b>${esc(x.titulo)}</b>${e.publicado ? '' : ' <span class="rojo">(borrador)</span>'}<br>
      <small class="muted">${esc(m?.titulo || '')} · ${e.preguntas.length} casos · ${st.prim.length}/${est.length} estudiantes lo hicieron${st.prom != null ? ` · promedio 1.er intento <b class="${color(st.prom)}">${st.prom}%</b>` : ''}</small></div>
      <div class="adm-btns"><button class="btn btn-sm btn-borde" data-pub="${e.id}">${e.publicado ? '🙈 Ocultar' : '📣 Publicar'}</button><a class="btn btn-sm btn-borde" href="#/examen?id=${e.id}">👀 Probar</a></div></div>
    ${st.temas.length ? `<div class="ex-adm-temas">${st.temas.map((t) => `<span class="chip ${color(t.pct)}">${esc(t.tema)} · ${t.pct}%</span>`).join('')}</div>` : ''}
    <details><summary>Resultados por caso y por estudiante</summary>
      <ol class="ex-adm-preg">${e.preguntas.map((p, k) => `<li><div><b>${esc(p.pregunta)}</b><small class="muted">${esc(p.tema || '')} · Correcta: ${LET[clave[e.id]?.[k]?.correcta] ?? '?'}</small></div>
        <span class="${color(st.porPreg[k].pct)}">${st.porPreg[k].pct != null ? st.porPreg[k].pct + '%' : '—'}</span><button class="btn btn-sm btn-borde" data-editq="${e.id}:${k}" aria-label="Editar">✏️</button></li>`).join('')}</ol>
      <div class="tabla-scroll"><table class="tabla"><thead><tr><th>Estudiante</th><th>1.er intento</th><th>Mejor</th><th>Intentos</th></tr></thead><tbody>
        ${est.map((p) => ({ p, f: st.primero[p.id] })).sort((a, b) => (a.f ? a.f.correctas / a.f.total : 2) - (b.f ? b.f.correctas / b.f.total : 2)).map(({ p, f }) => `<tr><td>${esc(p.nombre || '—')}<br><small class="muted">${esc(CARRERAS[p.carrera]?.nombre || '')}</small></td>
          <td class="${f ? color(Math.round(100 * f.correctas / f.total)) : ''}">${f ? `${f.correctas}/${f.total} · ${Math.round(100 * f.correctas / f.total)}%` : '<span class="muted">Pendiente</span>'}</td><td>${st.mejor[p.id] != null ? st.mejor[p.id] + '%' : '—'}</td><td>${st.veces[p.id] || 0}</td></tr>`).join('')}
      </tbody></table></div>
    </details></section>`; }).join('') || '<p class="muted">Todavía no hay exámenes.</p>'}
  ${sinExamen.length ? `<section class="card"><h2 class="peq">Clases sin examen (${sinExamen.length})</h2><ul>${sinExamen.map((x) => `<li>${esc(x.titulo)}</li>`).join('')}</ul>
    <p class="muted">Para armar el examen se lee la transcripción de la grabación de Meet (Drive) y se escriben casos clínicos de lo que se explicó.</p></section>` : ''}`;

  c.onclick = async (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.pub) {
      const e = exs.find((x) => x.id === b.dataset.pub);
      if (!e.publicado && !confirm(`¿Publicar el examen de “${cla[e.clase_id].titulo}”? Se avisará a los estudiantes.`)) return;
      await q(supa.from('examenes').update({ publicado: !e.publicado }).eq('id', e.id)); toast(e.publicado ? 'Examen oculto' : 'Examen publicado · se avisó'); return examenes(c);
    }
    if (b.dataset.editq) {
      const [eid, ks] = b.dataset.editq.split(':'), k = +ks, e = exs.find((x) => x.id === eid), p = e.preguntas[k], r = (clave[eid] || [])[k] || {};
      modal(`<h2>Editar caso ${k + 1}</h2><form class="form">
        <label>Caso clínico<textarea name="caso" rows="5" required>${esc(p.caso)}</textarea></label>
        <label>Pregunta<input name="pregunta" required value="${esc(p.pregunta)}"></label>
        ${p.opciones.map((o, j) => `<label>Opción ${LET[j]}<input name="o${j}" required value="${esc(o)}"></label>`).join('')}
        <div class="dos"><label>Correcta<select name="correcta">${p.opciones.map((_, j) => `<option value="${j}" ${j === r.correcta ? 'selected' : ''}>${LET[j]}</option>`).join('')}</select></label><label>Tema<input name="tema" value="${esc(p.tema || '')}"></label></div>
        <label>Explicación<textarea name="explicacion" rows="3">${esc(r.explicacion || '')}</textarea></label>
        <label>Fuente<input name="fuente" value="${esc(r.fuente || '')}"></label>
        <p class="muted">Si cambias la respuesta correcta, las notas ya guardadas no se recalculan.</p>
        <div class="dos"><button type="button" class="btn btn-borde" data-cerrar>Cancelar</button><button class="btn">Guardar</button></div></form>`, { onMount: (el, cerrar) => {
        el.querySelector('form').onsubmit = async (f) => {
          f.preventDefault(); const d = formData(f.target);
          const preguntas = e.preguntas.map((x, j) => j === k ? { ...x, caso: d.caso, pregunta: d.pregunta, opciones: x.opciones.map((_, i) => d['o' + i]), tema: d.tema || null } : x);
          const resp = (clave[eid] || []).map((x, j) => j === k ? { correcta: +d.correcta, explicacion: d.explicacion || null, fuente: d.fuente || null } : x);
          await q(supa.from('examenes').update({ preguntas }).eq('id', eid));
          await q(supa.from('examenes_clave').update({ respuestas: resp }).eq('examen_id', eid));
          cerrar(); toast('Caso actualizado'); examenes(c);
        };
      } });
    }
  };
}
