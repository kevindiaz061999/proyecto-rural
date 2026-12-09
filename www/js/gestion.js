// Gestión de pacientes: matrices de seguimiento por grupo (para Excel) y mapa parlante por riesgo.
import { listar } from './db.js';
import { registrarUso } from './sync.js';
import { esc, toast, hoyISO, edad, descargar, csv } from './ui.js';
import { planPaciente, esGestante, esNinoPeldi, esPuerpera, edadMeses, edadGestacional, fumDe, fppDesdeFum, nombreVacuna } from './clinica.js';
import { programasDe, paControlada } from './prog.js';
import { GRUPOS } from './views.js';

const nombreP = (p) => `${p.apellidos || ''} ${p.nombres || ''}`.trim() || 'Sin nombre';
const SEM = { rojo: '🔴 Atrasado', amarillo: '🟡 Toca ahora', verde: '🟢 Al día' };
const ultimo = (regs, tipo) => regs.filter((r) => r.tipo === tipo).sort((a, b) => a.fecha.localeCompare(b.fecha)).pop();

// ───────── Matrices ─────────
// Cada matriz: quién entra y qué columnas lleva (además de las comunes)
export const MATRICES = {
  gestantes: { nombre: 'Embarazadas', icono: '🤰', carreras: ['medicina', 'enfermeria'], filtro: (p) => esGestante(p),
    cols: (p, regs, hoy) => { const fum = fumDe(p), eg = fum ? edadGestacional(fum, hoy) : null; const u = ultimo(regs, 'control_prenatal');
      return { FUM: p.datos?.fum || '', 'EG (sem)': eg ? eg.texto : '', FPP: fum ? fppDesdeFum(fum) : '', Gestas: p.datos?.gestas ?? '',
        'Riesgo': p.datos?.riesgo || '', 'Controles': regs.filter((r) => r.tipo === 'control_prenatal').length, 'Último control': u?.fecha || '', 'Última PA': u?.datos?.pas ? `${u.datos.pas}/${u.datos.pad ?? ''}` : '' }; } },
  puerperas: { nombre: 'Puérperas', icono: '🤱', carreras: ['medicina', 'enfermeria'], filtro: (p, hoy) => esPuerpera(p, hoy),
    cols: (p, regs) => ({ Parto: p.datos?.parto?.fecha || '', 'Controles': regs.filter((r) => r.tipo === 'control_posparto').length, 'Último control': ultimo(regs, 'control_posparto')?.fecha || '' }) },
  ninos: { nombre: 'Niños < 2 años', icono: '👶', carreras: ['medicina', 'enfermeria'], filtro: (p, hoy) => !!p.fecha_nac && esNinoPeldi(p, hoy),
    cols: (p, regs, hoy, plan) => { const u = ultimo(regs, 'control_nino');
      return { 'Edad (meses)': edadMeses(p.fecha_nac, hoy), 'Controles': regs.filter((r) => r.tipo === 'control_nino').length, 'Último control': u?.fecha || '', 'Último peso (kg)': u?.datos?.peso ?? '',
        'Vacunas atrasadas': plan.vencidos.filter((i) => i.grupo === 'Vacunas').map((i) => i.nombre).join(' / ') }; } },
  ecnt: { nombre: 'ECNT (HTA / DM)', icono: '❤️', carreras: ['medicina', 'enfermeria'], filtro: (p, hoy) => programasDe(p, hoy).includes('ecnt'),
    cols: (p, regs) => { const u = ultimo(regs, 'control_cronico');
      return { HTA: p.datos?.hta ? 'Sí' : '', DM: p.datos?.dm ? 'Sí' : '', 'Último control': u?.fecha || '', 'Última PA': u?.datos?.pas ? `${u.datos.pas}/${u.datos.pad ?? ''}` : '',
        'PA en meta': u?.datos?.pas ? (paControlada(p, u.datos.pas, u.datos.pad) ? 'Sí' : 'No') : '', 'Glucosa': u?.datos?.glucosa ?? '', 'Paso HEARTS': u?.datos?.paso ?? p.datos?.hearts_paso ?? '' }; } },
  pf: { nombre: 'Planificación familiar', icono: '💊', carreras: ['medicina', 'enfermeria'], filtro: (p) => p.grupos?.includes('planificacion'),
    cols: (p) => ({ Método: p.datos?.pf_metodo || '', 'Desde': p.datos?.pf_fecha || '' }) },
  odonto: { nombre: 'Odontología', icono: '🦷', carreras: ['odontologia'], filtro: (p, hoy, plan, regs) => regs.some((r) => r.tipo === 'odontologia' || r.tipo === 'odontograma'),
    cols: (p, regs) => { const o = ultimo(regs, 'odontograma'), a = ultimo(regs, 'odontologia');
      return { 'Última atención': a?.fecha || '', 'Odontograma': o?.fecha || '', CPOD: o?.datos?.cpod ?? '', ceod: o?.datos?.ceod ?? '', IHOS: o?.datos?.ihos ?? '' }; } },
  am: { nombre: 'Adulto mayor', icono: '🧓', filtro: (p, hoy) => programasDe(p, hoy).includes('am'), cols: () => ({}) },
  tb: { nombre: 'Tuberculosis', icono: '🫁', carreras: ['medicina', 'enfermeria'], filtro: (p) => p.grupos?.includes('tb'),
    cols: (p, regs) => ({ 'Inicio tto.': p.datos?.tb_inicio || '', 'Dosis observadas': regs.filter((r) => r.tipo === 'tb_dosis').length, 'Dosis totales': p.datos?.tb_dosis_total || '' }) },
  vacunas: { nombre: 'Vacunas atrasadas', icono: '💉', carreras: ['medicina', 'enfermeria'], filtro: (p, hoy, plan) => plan.vencidos.some((i) => i.grupo === 'Vacunas'),
    cols: (p, regs, hoy, plan) => ({ 'Edad': p.fecha_nac ? edad(p.fecha_nac) : '', 'Vacunas atrasadas': plan.vencidos.filter((i) => i.grupo === 'Vacunas').map((i) => i.nombre).join(' / '), 'Última vacuna': (() => { const u = ultimo(regs, 'vacuna'); return u ? `${nombreVacuna(u.datos?.vacuna)} (${u.fecha})` : ''; })() }) },
  todos: { nombre: 'Todos mis pacientes', icono: '👥', filtro: () => true, cols: (p) => ({ Grupos: (p.grupos || []).map((g) => GRUPOS[g] || g).join(', ') }) },
};
export const matricesPara = (carrera) => Object.entries(MATRICES).filter(([, m]) => !carrera || !m.carreras || m.carreras.includes(carrera));

export function filasMatriz(id, pacientes, registros, hoy = hoyISO()) {
  const M = MATRICES[id];
  const porPac = {};
  for (const r of registros) if (!r.deleted) (porPac[r.paciente_id] ||= []).push(r);
  const out = [];
  for (const p of pacientes.filter((x) => !x.deleted)) {
    const regs = porPac[p.id] || [];
    const plan = planPaciente(p, regs, hoy);
    if (!M.filtro(p, hoy, plan, regs)) continue;
    const prox = [...plan.vencidos, ...plan.tocan, ...plan.proximos].sort((a, b) => (a.fecha || '').localeCompare(b.fecha || ''))[0];
    out.push({ p, plan, fila: {
      Paciente: nombreP(p), Cédula: p.cedula || '', Sexo: p.sexo || '', 'Fecha nac.': p.fecha_nac || '', Comunidad: p.comunidad || '', Teléfono: p.telefono || '',
      ...M.cols(p, regs, hoy, plan),
      Semáforo: plan.semaforo ? SEM[plan.semaforo].slice(3) : '', 'Pendientes atrasados': plan.vencidos.length, 'Próximo pendiente': prox ? `${prox.nombre} (${prox.fecha})` : '',
    } });
  }
  const o = { rojo: 0, amarillo: 1, verde: 2 };
  return out.sort((a, b) => (o[a.plan.semaforo] ?? 3) - (o[b.plan.semaforo] ?? 3) || a.fila.Paciente.localeCompare(b.fila.Paciente));
}

export async function vistaMatrices(root, ctx, params) {
  registrarUso('matrices');
  const lista = matricesPara(ctx.perfil?.carrera);
  const id = lista.some(([k]) => k === params.get('g')) ? params.get('g') : lista[0][0];
  const [pacientes, registros] = await Promise.all([listar('pacientes'), listar('registros')]);
  const hoy = hoyISO();
  const conteo = Object.fromEntries(lista.map(([k]) => [k, filasMatriz(k, pacientes, registros, hoy).length]));
  const filas = filasMatriz(id, pacientes, registros, hoy);
  const cols = filas.length ? Object.keys(filas[0].fila) : [];
  const visibles = cols.filter((c) => !['Cédula', 'Sexo', 'Fecha nac.', 'Teléfono', 'Comunidad'].includes(c));
  root.innerHTML = `
  <h1>Matrices de seguimiento</h1>
  <div class="chips scroll">${lista.map(([k, m]) => `<button class="chip ${k === id ? 'on' : ''}" data-g="${k}">${m.icono} ${m.nombre} · ${conteo[k]}</button>`).join('')}</div>
  ${filas.length ? `
  <p class="muted">${filas.length} paciente(s) · ordenados por semáforo. En Excel salen también cédula, sexo, fecha de nacimiento, comunidad y teléfono.</p>
  <div class="tabla-scroll"><table class="tabla mt-tabla"><thead><tr>${visibles.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>
    ${filas.map(({ p, plan, fila }) => `<tr class="mt-${plan.semaforo || 'nada'}">${visibles.map((c, i) => `<td>${i === 0 ? `<a href="#/seguimiento?id=${p.id}">${esc(fila[c])}</a>` : esc(fila[c])}</td>`).join('')}</tr>`).join('')}
  </tbody></table></div>
  <div class="botones"><button class="btn btn-cta" id="csv">Descargar Excel (CSV)</button><button class="btn btn-borde" id="todo">Todas las matrices</button></div>`
  : `<div class="vacio"><div class="vacio-ico">${MATRICES[id].icono}</div><p>No tienes pacientes en este grupo.</p><a class="btn btn-sm" href="#/paciente-nuevo">Agregar paciente</a></div>`}`;
  root.querySelectorAll('[data-g]').forEach((b) => b.onclick = () => ctx.navegar('#/matrices?g=' + b.dataset.g, true));
  root.querySelector('#csv')?.addEventListener('click', () => descargar(`matriz-${id}-${hoy}.csv`, csv(filas.map((x) => x.fila)), 'text/csv;charset=utf-8'));
  root.querySelector('#todo')?.addEventListener('click', () => {
    const todas = lista.filter(([k]) => k !== 'todos').flatMap(([k, m]) => filasMatriz(k, pacientes, registros, hoy).map((x) => ({ Matriz: m.nombre, Paciente: x.fila.Paciente, Cédula: x.fila.Cédula, Comunidad: x.fila.Comunidad, Teléfono: x.fila.Teléfono, Semáforo: x.fila.Semáforo, 'Pendientes atrasados': x.fila['Pendientes atrasados'], 'Próximo pendiente': x.fila['Próximo pendiente'] })));
    if (!todas.length) return toast('No hay pacientes en las matrices', 'error');
    descargar(`matrices-${hoy}.csv`, csv(todas), 'text/csv;charset=utf-8');
  });
}

// ───────── Mapa parlante ─────────
const COLOR = { rojo: '#BA1A1A', amarillo: '#D97706', verde: '#15803D', nada: '#1A8FD1' };
export function distanciaKm(a, b) {   // haversine
  const R = 6371, rad = (x) => x * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
// Proyección plana alrededor del centro (suficiente para la escala de una parroquia)
export function proyectar(puntos, W, H, pad = 24) {
  if (!puntos.length) return { xy: [], kmPorPx: 0 };
  const lat0 = puntos.reduce((s, p) => s + p.lat, 0) / puntos.length, k = Math.cos(lat0 * Math.PI / 180);
  const xs = puntos.map((p) => p.lng * k), ys = puntos.map((p) => p.lat);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const span = Math.max(maxX - minX, maxY - minY, 0.002);   // mínimo ~200 m
  const esc = Math.min(W - 2 * pad, H - 2 * pad) / span;
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  return { xy: puntos.map((p, i) => [W / 2 + (xs[i] - cx) * esc, H / 2 - (ys[i] - cy) * esc]), kmPorPx: 111.32 / esc };
}

export async function vistaMapa(root, ctx, params) {
  registrarUso('mapa-pacientes');
  const filtro = params.get('f') || '';
  const [pacientes, registros] = await Promise.all([listar('pacientes'), listar('registros')]);
  const hoy = hoyISO();
  const todos = pacientes.filter((p) => !p.deleted).map((p) => ({ p, plan: planPaciente(p, registros, hoy) }));
  const con = todos.filter((x) => x.p.lat != null && x.p.lng != null && x.p.lat !== '' && !isNaN(+x.p.lat));
  const sin = todos.length - con.length;
  const sem = (x) => x.plan.semaforo || 'nada';
  const vis = con.filter((x) => !filtro || (GRUPOS[filtro] ? x.p.grupos?.includes(filtro) : sem(x) === filtro));
  const W = 360, H = 360;
  const { xy, kmPorPx } = proyectar(vis.map((x) => ({ lat: +x.p.lat, lng: +x.p.lng })), W, H);
  const n = (s) => con.filter((x) => sem(x) === s).length;
  // Barra de escala redonda (100 m, 200 m, 500 m, 1 km, 2 km, 5 km…)
  const escala = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50].find((km) => km / kmPorPx >= 50) || 50;
  const orden = { nada: 0, verde: 1, amarillo: 2, rojo: 3 };
  const idx = vis.map((_, i) => i).sort((a, b) => orden[sem(vis[a])] - orden[sem(vis[b])]);   // los rojos encima
  const gruposCon = Object.keys(GRUPOS).filter((g) => con.some((x) => x.p.grupos?.includes(g)));

  root.innerHTML = `
  <h1>Mapa de mis pacientes</h1>
  ${con.length ? `
  <div class="chips scroll">
    <button class="chip ${!filtro ? 'on' : ''}" data-f="">Todos · ${con.length}</button>
    ${['rojo', 'amarillo', 'verde'].map((s) => n(s) ? `<button class="chip ${filtro === s ? 'on' : ''}" data-f="${s}" style="--c:${COLOR[s]}">${SEM[s]} · ${n(s)}</button>` : '').join('')}
    ${gruposCon.map((g) => `<button class="chip ${filtro === g ? 'on' : ''}" data-f="${g}">${esc(GRUPOS[g])}</button>`).join('')}
  </div>
  <div class="card mapa-card">
    <svg viewBox="0 0 ${W} ${H}" class="mapa" role="img" aria-label="Ubicación de las viviendas por riesgo">
      <defs><pattern id="mg" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#E2E8F0" stroke-width="1"/></pattern></defs>
      <rect width="${W}" height="${H}" fill="#F8F9FF"/><rect width="${W}" height="${H}" fill="url(#mg)"/>
      <g font-size="10" fill="#6F7881"><text x="${W - 14}" y="22" text-anchor="middle" font-weight="700">N</text><path d="M${W - 14} 26 l-4 9 h8 z" fill="#6F7881"/></g>
      ${idx.map((i) => { const [x, y] = xy[i], s = sem(vis[i]); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${s === 'rojo' ? 8 : 6.5}" fill="${COLOR[s]}" fill-opacity=".9" stroke="#fff" stroke-width="2" data-i="${i}" tabindex="0"><title>${esc(nombreP(vis[i].p))}</title></circle>`; }).join('')}
      <g transform="translate(14 ${H - 16})"><path d="M0 0 h${(escala / kmPorPx).toFixed(1)}" stroke="#3F4850" stroke-width="2.5"/><path d="M0 -4 v8 M${(escala / kmPorPx).toFixed(1)} -4 v8" stroke="#3F4850" stroke-width="1.5"/>
        <text x="0" y="-7" font-size="10" fill="#3F4850">${escala < 1 ? escala * 1000 + ' m' : escala + ' km'}</text></g>
    </svg>
    <div id="sel" class="mapa-sel"><p class="muted peq">Toca un punto para ver al paciente.</p></div>
  </div>
  <p class="muted peq">Ubicación aproximada de las viviendas guardadas en cada ficha. ${sin ? `${sin} paciente(s) sin ubicación: ábrelos y toca “📍 Guardar ubicación de la vivienda”.` : ''} El mapa funciona sin internet; para ver calles usa “Abrir en Google Maps”.</p>`
  : `<div class="vacio"><div class="vacio-ico">🗺️</div><p>Aún no hay viviendas ubicadas. En la ficha del paciente, toca “📍 Guardar ubicación de la vivienda” cuando estés en su casa.</p><a class="btn btn-sm" href="#/pacientes">Ir a pacientes</a></div>`}`;

  root.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => ctx.navegar('#/mapa?f=' + b.dataset.f, true));
  const selDiv = root.querySelector('#sel');
  const mostrar = (i) => {
    const { p, plan } = vis[i];
    root.querySelectorAll('.mapa circle').forEach((c) => c.classList.toggle('on', +c.dataset.i === i));
    selDiv.innerHTML = `<div class="mapa-pac" style="--c:${COLOR[sem(vis[i])]}"><div><b>${esc(nombreP(p))}</b>
      <span>${plan.semaforo ? SEM[plan.semaforo] : 'Sin programa'}${p.comunidad ? ' · ' + esc(p.comunidad) : ''}${plan.vencidos.length ? ` · ${plan.vencidos.length} atrasado(s): ${esc(plan.vencidos.slice(0, 2).map((v) => v.nombre).join(', '))}` : ''}</span></div>
      <div class="botones"><a class="btn btn-sm" href="#/seguimiento?id=${p.id}">Ver seguimiento</a><a class="btn btn-sm btn-borde" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${+p.lat},${+p.lng}">Abrir en Google Maps</a></div></div>`;
  };
  root.querySelectorAll('.mapa circle').forEach((c) => {
    c.addEventListener('click', () => mostrar(+c.dataset.i));
    c.addEventListener('keydown', (e) => { if (e.key === 'Enter') mostrar(+c.dataset.i); });
  });
}
