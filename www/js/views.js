// Pantallas principales de Rural360
import { resumenClases } from './clases.js';
import { tarjetaInicio as tarjetaCronograma } from './cronograma.js';
import { listar, obtener, guardar, borrar, exportarTodo } from './db.js';
import { estado as syncEstado, registrarUso, supa } from './sync.js';
import { CATEGORIAS, CARRERAS, PROVINCIAS, itemsPara } from './catalog.js';
import { esc, toast, modal, hoyISO, fechaISO, parseFecha, fmtFecha, fmtHora, edad, formData, descargar, csv, MESES_LARGO, plataforma, ojosClave } from './ui.js';
import { kv } from './db.js';
import { planPaciente, calcularAlertas, fumDe, edadGestacional, fppDesdeFum, edadMeses } from './clinica.js';
import { METODOS_PF, PROGRAMAS } from './prog.js';
import { proximoTurno, TIPOS_TURNO } from './turnos.js';

export const GRUPOS = {
  embarazada: 'Embarazada',
  nino_menor_2: 'Niño < 2 años (PELDI)',
  nino_menor_5: 'Niño < 5 años',
  adulto_mayor: 'Adulto mayor',
  ecnt: 'ECNT (HTA / DM)',
  discapacidad: 'Discapacidad',
  tb: 'Tuberculosis',
  salud_mental: 'Salud mental',
  planificacion: 'Planificación familiar',
};
export const ETNIAS = ['Mestizo/a', 'Indígena', 'Afroecuatoriano/a', 'Montubio/a', 'Mulato/a', 'Negro/a', 'Blanco/a', 'Otro/a'];
export const DISPENSARIAL = { I: 'I · Aparentemente sano', II: 'II · Con factores de riesgo', III: 'III · Con enfermedad crónica', IV: 'IV · Con discapacidad' };
export const TIPOS_CITA = {
  control_prenatal: 'Control prenatal',
  nino_sano: 'Control niño sano',
  vacuna: 'Vacunación',
  ecnt: 'Control ECNT',
  odontologia: 'Odontología',
  planificacion: 'Planificación familiar',
  visita: 'Visita domiciliaria',
  morbilidad: 'Morbilidad',
  otro: 'Otro',
};
export const TIPOS_BITACORA = {
  atencion: 'Atenciones',
  extramural: 'Extramural',
  vacunacion: 'Vacunación',
  charla: 'Charla / educación',
  reunion: 'Reunión',
  turno: 'Turno / guardia',
  tramite: 'Trámite',
  otro: 'Otro',
};
const ESTADOS = { pendiente: 'Pendiente', cumplido: 'Cumplido', no_asistio: 'No asistió', cancelado: 'Cancelado' };

const nombreP = (p) => p ? `${p.nombres || ''} ${p.apellidos || ''}`.trim() : 'Sin paciente';
const vacio = (icono, texto, accion = '') => `<div class="vacio"><div class="vacio-ico">${icono}</div><p>${texto}</p>${accion}</div>`;

// ───────────────────────── Portada y acceso ─────────────────────────
export function vistaPortada(root) {
  root.innerHTML = `
  <section class="portada">
    <div class="portada-brillo"></div>
    <div class="portada-meducators"><img src="/assets/meducators-blanco.png" alt="Meducators · Educación en salud del futuro" width="210"></div>
    <span class="portada-app"><img src="/assets/logo.svg" alt="" width="28" height="28">Curso RURAL</span>
    <h1>Rural<em>360</em></h1>
    <p class="portada-lema">Tu año rural cubierto de principio a fin</p>
    <div class="portada-carreras">
      <span>🩺 Medicina</span><span>💉 Enfermería</span><span>🦷 Odontología</span>
    </div>
    <ul class="portada-lista">
      <li>Agenda y seguimiento de tus pacientes</li>
      <li>PELDI: embarazadas y niños menores de 2 años</li>
      <li>Avisos cuando un paciente no llega a su vacuna o control</li>
      <li>Funciona sin internet y se respalda solo</li>
    </ul>
    <div class="portada-botones">
      <a class="btn btn-grande btn-cta" href="#/ingresar">Ingresar</a>
      <a class="btn btn-grande btn-borde-claro" href="#/crear-cuenta">Crear mi cuenta</a>
      <a class="portada-codigo" href="#/registro">Tengo un código de acceso</a>
    </div>
    <p class="portada-pie">Exclusivo para estudiantes del curso RURAL de Meducators</p>
  </section>`;
}

export function vistaIngresar(root, ctx) {
  root.innerHTML = `
  <section class="acceso">
    <a href="#/portada" class="volver">← Volver</a>
    <img src="/assets/meducators.png" alt="Meducators · Educación en salud del futuro" width="170" class="acceso-logo">
    <h1>Ingresar</h1>
    ${ctx.modoLocal ? `<p class="aviso">Modo de prueba: la base de datos aún no está conectada. Usa <b>“Tengo un código de acceso”</b> con el código de prueba.</p>` : ''}
    <form id="f" class="form">
      <label>Correo<input name="correo" type="email" required autocomplete="email"></label>
      <label>Contraseña<input name="clave" type="password" required autocomplete="current-password" minlength="6"></label>
      <button class="btn btn-grande btn-cta" ${ctx.modoLocal ? 'disabled' : ''}>Ingresar</button>
      <button type="button" id="olvide" class="btn-link" ${ctx.modoLocal ? 'hidden' : ''}>Olvidé mi contraseña</button>
    </form>
    <p class="pie">¿Primera vez? <a href="#/crear-cuenta">Crea tu cuenta</a> · <a href="#/registro">Tengo un código</a></p>
    <p class="pie peq muted">¿No puedes entrar? Escríbele a tu docente: puede darte una contraseña temporal.</p>
  </section>`;
  ojosClave(root);
  const f = root.querySelector('#f');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const d = formData(f);
    const b = f.querySelector('button'); b.disabled = true; b.textContent = 'Ingresando…';
    try { await ctx.ingresar(d.correo.trim().toLowerCase(), d.clave); }
    catch (err) { toast(err.message, 'error'); b.disabled = false; b.textContent = 'Ingresar'; }
  };
  root.querySelector('#olvide').onclick = async () => {
    const correo = f.correo.value.trim();
    if (!correo) return toast('Escribe tu correo primero', 'error');
    const { error } = await supa.auth.resetPasswordForEmail(correo, { redirectTo: window.RURAL360_CONFIG.WEB_URL });
    toast(error ? error.message : 'Te enviamos un correo para cambiar tu contraseña', error ? 'error' : 'ok');
  };
}

export function vistaRegistro(root, ctx) {
  root.innerHTML = `
  <section class="acceso">
    <a href="#/portada" class="volver">← Volver</a>
    <img src="/assets/meducators.png" alt="Meducators · Educación en salud del futuro" width="170" class="acceso-logo">
    <h1>Activa tu cuenta</h1>
    <p class="sub">Usa el código que te entregó Meducators al inscribirte en el curso RURAL.</p>
    ${ctx.modoLocal ? `<p class="aviso">Modo de prueba (sin base de datos): código <b>${esc(window.RURAL360_CONFIG.CODIGO_DEMO_LOCAL)}</b>. Los datos quedan solo en este dispositivo.</p>` : ''}
    <form id="f" class="form">
      <label>Código de acceso<input name="codigo" required autocomplete="off" autocapitalize="characters" placeholder="RURAL-XXXX-XXXX"></label>
      <label>Nombre completo<input name="nombre" required autocomplete="name"></label>
      <fieldset><legend>Carrera</legend><div class="seg">
        ${Object.entries(CARRERAS).map(([k, c], i) => `<label><input type="radio" name="carrera" value="${k}" ${i === 0 ? 'checked' : ''}><span>${c.icono} ${c.nombre}</span></label>`).join('')}
      </div></fieldset>
      <label>Correo<input name="correo" type="email" required autocomplete="email"></label>
      <label>Contraseña (mínimo 8)<input name="clave" type="password" required minlength="8" autocomplete="new-password"></label>
      <label class="check"><input type="checkbox" name="acepto" required> Acepto usar la app solo con fines académicos y asistenciales, y proteger los datos de mis pacientes.</label>
      <button class="btn btn-grande btn-cta">Activar cuenta</button>
    </form>
  </section>`;
  ojosClave(root);
  const f = root.querySelector('#f');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const d = formData(f);
    const b = f.querySelector('button:not([type])') || f.querySelector('.btn'); b.disabled = true; b.textContent = 'Activando…';
    try { await ctx.registrar(d); }
    catch (err) { toast(err.message, 'error'); b.disabled = false; b.textContent = 'Activar cuenta'; }
  };
}

// ───────────────────────── Inicio ─────────────────────────
export function calcularRural(perfil) {
  const ini = parseFecha(perfil?.fecha_inicio), fin = parseFecha(perfil?.fecha_fin);
  if (!ini || !fin || fin <= ini) return null;
  const hoy = parseFecha(hoyISO());
  const total = Math.round((fin - ini) / 864e5);
  const pasados = Math.min(total, Math.max(0, Math.round((hoy - ini) / 864e5)));
  const restantes = Math.max(0, Math.round((fin - hoy) / 864e5));
  let viernes = 0;
  for (let d = new Date(Math.max(hoy, ini)); d <= fin; d.setDate(d.getDate() + 1)) if (d.getDay() === 5) viernes++;
  return { total, pasados, restantes, viernes, pct: Math.round((pasados / total) * 100), empezo: hoy >= ini };
}

export async function vistaInicio(root, ctx) {
  const p = ctx.perfil;
  const [pacientes, citas, registros] = await Promise.all([listar('pacientes'), listar('citas'), listar('registros')]);
  const alertas = calcularAlertas(pacientes, registros, citas);
  const nRojo = alertas.filter((a) => a.nivel === 'rojo').length, nAmar = alertas.filter((a) => a.nivel === 'amarillo').length;
  const pmap = Object.fromEntries(pacientes.map((x) => [x.id, x]));
  const hoy = hoyISO();
  const deHoy = citas.filter((c) => c.fecha.slice(0, 10) === hoy).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const atrasadas = citas.filter((c) => c.estado === 'pendiente' && c.fecha.slice(0, 10) < hoy);
  const mes = hoy.slice(0, 7);
  const noAsistio = citas.filter((c) => c.estado === 'no_asistio' && c.fecha.slice(0, 7) === mes);
  const r = calcularRural(p);
  const hora = new Date().getHours();
  const saludo = hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches';
  const carrera = CARRERAS[p.carrera];

  root.innerHTML = `
  <section class="hola">
    <p class="hola-saludo">${saludo},</p>
    <h1>${esc((p.nombre || '').split(' ')[0] || 'colega')} 👋</h1>
    <p class="hola-plaza">${p.rol === 'admin' ? '<span class="rol-chip">🎓 Docente</span> ' : ''}${carrera ? carrera.icono + ' ' + carrera.nombre : ''}${p.unidad_salud ? ' · ' + esc(p.unidad_salud) : ''}</p>
  </section>
  ${await tarjetaCronograma().catch(() => '')}
  ${await (async () => { const rc = await resumenClases(); if (!rc) return '';
    return `<a class="card card-clases" href="${rc.seguir ? '#/clase?id=' + rc.seguir.id : '#/clases'}">${rc.seguir ? `<img src="https://i.ytimg.com/vi/${rc.seguir.youtube_id}/hqdefault.jpg" alt="" loading="lazy">` : '<span class="cc-ico">🎬</span>'}
      <div><small>🎬 CLASES · ${rc.vistas}/${rc.total} vistas</small><b>${rc.seguir ? (rc.enCurso ? 'Continúa: ' : rc.vistas ? 'Sigue con: ' : 'Empieza: ') + esc(rc.seguir.titulo) : '¡Viste todas las clases! 🎉'}</b>
      <div class="barra"><div style="width:${Math.round(100 * rc.vistas / rc.total)}%"></div></div></div><i>▶</i></a>`; })()}
  ${p.rol === 'admin' ? `<a class="card card-docente" href="#/admin"><span>🎓</span><div><b>Panel del docente</b><p>Estudiantes, códigos de acceso, errores, sugerencias, versiones y avisos.</p></div><i>→</i></a>` : ''}

  ${!plataforma().instalada && !(await kv.get('ocultarInstalar')) ? `<div class="card instalar-banner"><span>📲</span><a href="#/instalar" style="color:inherit;text-decoration:none"><b>Instala Rural360 en tu celular</b><p>Ábrela como app, a pantalla completa y sin internet.</p></a><button id="ocultar-inst" aria-label="Ocultar">✕</button></div>` : ''}
  ${r ? `
  <section class="card countdown">
    <div class="cd-top"><span>Mi año rural</span><b>${r.pct}%</b></div>
    <div class="barra"><div style="width:${r.pct}%"></div></div>
    <div class="cd-nums">
      <div><b>${r.restantes}</b><span>días restantes</span></div>
      <div><b>${r.viernes}</b><span>viernes</span></div>
      <div><b>${r.pasados}</b><span>días cumplidos</span></div>
    </div>
    ${!r.empezo ? `<p class="cd-nota">Tu rural empieza el ${fmtFecha(p.fecha_inicio)}</p>` : ''}
  </section>` : `
  <a class="card card-accion" href="#/perfil"><span>📍</span><div><b>Configura tu plaza rural</b><p>Agrega tu unidad de salud y las fechas de inicio y fin para ver tu countdown.</p></div></a>`}
  ${await (async () => { const t = await proximoTurno(); if (!t) return ''; const tt = TIPOS_TURNO[t.tipo] || TIPOS_TURNO.otro;
    return `<a class="card tn-prox" href="#/turnos?mes=${t.fecha.slice(0, 7)}&dia=${t.fecha}" style="--c:${tt.c}"><span style="font-size:1.6rem">${tt.i}</span><div><b>Próximo: ${esc(tt.t.toLowerCase())}${t.inicio ? ' ' + esc(t.inicio) + (t.fin ? '–' + esc(t.fin) : '') : ''}</b><p>${t.fecha === hoyISO() ? 'Hoy' : esc(fmtFecha(t.fecha, true))}${t.lugar ? ' · ' + esc(t.lugar) : ''}</p></div></a>`; })()}

  ${nRojo + nAmar ? `<a class="card card-alertas" href="#/alertas"><span>🔔</span><div><b>${nRojo ? `${nRojo} pendiente(s) atrasado(s)` : `${nAmar} pendiente(s) para hoy`}</b>
    <p>${nRojo && nAmar ? `y ${nAmar} que toca(n) ahora · ` : ''}Vacunas, controles y citas de tus pacientes</p></div><i>→</i></a>` : ''}
  <section class="stats">
    <a href="#/pacientes" class="stat"><b>${pacientes.length}</b><span>pacientes</span></a>
    <a href="#/agenda" class="stat"><b>${deHoy.length}</b><span>citas hoy</span></a>
    <a href="#/agenda?atrasadas=1" class="stat ${atrasadas.length ? 'stat-alerta' : ''}"><b>${atrasadas.length}</b><span>sin marcar</span></a>
    <a href="#/produccion" class="stat ${noAsistio.length ? 'stat-alerta' : ''}"><b>${noAsistio.length}</b><span>no asistieron (mes)</span></a>
  </section>

  <section class="bloque">
    <div class="bloque-tit"><h2>Hoy</h2><a href="#/agenda">Ver agenda →</a></div>
    ${deHoy.length ? `<ul class="lista">${deHoy.map((c) => filaCita(c, pmap)).join('')}</ul>`
      : vacio('🗓️', 'No tienes citas para hoy.', '<a class="btn btn-sm" href="#/cita-nueva">+ Agendar</a>')}
  </section>

  <section class="bloque">
    <div class="bloque-tit"><h2>Accesos rápidos</h2></div>
    <div class="rapidos">
      <a href="#/paciente-nuevo"><span>➕</span>Nuevo paciente</a>
      <a href="#/nota-voz"><span>🎙️</span>Nota por voz</a>
      <a href="#/cita-nueva"><span>📅</span>Agendar cita</a>
      <a href="#/bitacora"><span>📝</span>Bitácora</a>
      <a href="#/produccion"><span>📈</span>Producción</a>
      <a href="#/peldi"><span>🌱</span>PELDI</a>
      <a href="#/alertas"><span>🔔</span>Alertas</a>
      <a href="#/vacunas"><span>💉</span>Vacunas</a>
      <a href="#/calc"><span>🧮</span>Calculadoras</a>
      <a href="#/documentos"><span>🖨️</span>Documentos</a>
      <a href="#/cie10"><span>🔎</span>CIE-10</a>
      <a href="#/escalas"><span>📏</span>Escalas</a>
      <a href="#/programas"><span>📋</span>Programas</a>
      <a href="#/plantillas"><span>📝</span>Plantillas HC</a>
      <a href="#/checklist"><span>📋</span>Checklists</a>
      <a href="#/asis"><span>📊</span>ASIS</a>
      <a href="#/claves"><span>🚨</span>Claves obstétricas</a>
      <a href="#/herramientas"><span>🧰</span>Herramientas</a>
    </div>
  </section>
  ${estadoSyncHTML(ctx)}`;
  bindFilasCita(root, () => vistaInicio(root, ctx));
  root.querySelector('#ocultar-inst')?.addEventListener('click', async (e) => { await kv.set('ocultarInstalar', true); e.target.closest('.card').remove(); });
}

function estadoSyncHTML(ctx) {
  if (ctx.modoLocal) return `<p class="sync-nota">📱 Modo de prueba: los datos se guardan solo en este dispositivo.</p>`;
  const e = syncEstado;
  const txt = !navigator.onLine ? `📶 Sin internet · ${e.pendientes} cambio(s) se subirán al volver la señal`
    : e.error ? `⚠️ No se pudo sincronizar: ${esc(e.error)}`
    : e.pendientes ? `⏳ Subiendo ${e.pendientes} cambio(s)…`
    : `✅ Todo respaldado${e.ultima ? ' · ' + fmtHora(e.ultima) : ''}`;
  return `<p class="sync-nota">${txt}</p>`;
}

// ───────────────────────── Pacientes ─────────────────────────
export async function vistaPacientes(root, ctx, params) {
  const todos = (await listar('pacientes')).sort((a, b) => nombreP(a).localeCompare(nombreP(b)));
  const grupo = params.get('grupo') || '';
  root.innerHTML = `
  <div class="tit-fila"><h1>Mis pacientes</h1><a class="btn btn-sm" href="#/paciente-nuevo">+ Nuevo</a></div>
  <input id="q" class="buscar" type="search" placeholder="Buscar por nombre, cédula o comunidad…" autocomplete="off">
  <div class="chips">
    <button class="chip ${!grupo ? 'on' : ''}" data-g="">Todos · ${todos.length}</button>
    ${Object.entries(GRUPOS).map(([k, v]) => { const n = todos.filter((p) => p.grupos?.includes(k)).length; return n ? `<button class="chip ${grupo === k ? 'on' : ''}" data-g="${k}">${v} · ${n}</button>` : ''; }).join('')}
  </div>
  <ul id="lista" class="lista"></ul>`;
  const pintar = () => {
    const q = root.querySelector('#q').value.toLowerCase();
    const g = root.querySelector('.chip.on')?.dataset.g || '';
    const f = todos.filter((p) => (!g || p.grupos?.includes(g)) && (!q || `${nombreP(p)} ${p.cedula || ''} ${p.comunidad || ''}`.toLowerCase().includes(q)));
    root.querySelector('#lista').innerHTML = f.length ? f.map((p) => `
      <li><a class="fila" href="#/paciente?id=${p.id}">
        <div class="avatar ${p.sexo === 'F' ? 'f' : 'm'}">${esc((p.nombres || '?')[0])}</div>
        <div class="fila-txt"><b>${esc(nombreP(p))}</b><span>${[edad(p.fecha_nac), p.comunidad].filter(Boolean).map(esc).join(' · ')}</span>
        ${p.grupos?.length ? `<div class="tags">${p.grupos.map((g2) => `<i>${esc(GRUPOS[g2] || g2)}</i>`).join('')}</div>` : ''}</div>
      </a></li>`).join('')
      : `<li>${vacio('👥', todos.length ? 'Nadie coincide con la búsqueda.' : 'Aún no registras pacientes.', todos.length ? '' : '<a class="btn btn-sm" href="#/paciente-nuevo">+ Registrar el primero</a>')}</li>`;
  };
  root.querySelector('#q').oninput = pintar;
  root.querySelectorAll('.chip').forEach((c) => c.onclick = () => { root.querySelectorAll('.chip').forEach((x) => x.classList.remove('on')); c.classList.add('on'); pintar(); });
  pintar();
}

export async function vistaPacienteForm(root, ctx, params) {
  const id = params.get('id');
  const p = id ? await obtener('pacientes', id) : { grupos: params.get('grupo') ? [params.get('grupo')] : [], datos: {} };
  const dt = p.datos || {};
  root.innerHTML = `
  <a href="${id ? '#/paciente?id=' + id : '#/pacientes'}" class="volver">← Volver</a>
  <h1>${id ? 'Editar paciente' : 'Nuevo paciente'}</h1>
  <form id="f" class="form">
    <div class="dos"><label>Nombres *<input name="nombres" required value="${esc(p.nombres)}"></label>
    <label>Apellidos<input name="apellidos" value="${esc(p.apellidos)}"></label></div>
    <div class="dos"><label>Cédula<input name="cedula" inputmode="numeric" maxlength="10" value="${esc(p.cedula)}"></label>
    <label>Fecha de nacimiento<input name="fecha_nac" type="date" max="${hoyISO()}" value="${esc(p.fecha_nac)}"></label></div>
    <fieldset><legend>Sexo</legend><div class="seg">
      <label><input type="radio" name="sexo" value="F" ${p.sexo === 'F' ? 'checked' : ''}><span>Femenino</span></label>
      <label><input type="radio" name="sexo" value="M" ${p.sexo === 'M' ? 'checked' : ''}><span>Masculino</span></label>
    </div></fieldset>
    <div class="dos"><label>Teléfono<input name="telefono" type="tel" value="${esc(p.telefono)}"></label>
    <label>Comunidad / barrio<input name="comunidad" value="${esc(p.comunidad)}"></label></div>
    <label>Dirección / referencia<input name="direccion" value="${esc(p.direccion)}"></label>
    <div class="dos"><label>Autoidentificación étnica<select name="d_etnia"><option value="">—</option>${ETNIAS.map((e) => `<option ${dt.etnia === e ? 'selected' : ''}>${e}</option>`).join('')}</select></label>
    <label>Grupo dispensarial<select name="d_dispensarial"><option value="">—</option>${Object.entries(DISPENSARIAL).map(([k, v]) => `<option value="${k}" ${dt.dispensarial === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
    <fieldset><legend>Grupos prioritarios</legend><div class="checks">
      ${Object.entries(GRUPOS).filter(([k]) => k !== 'nino_menor_2').map(([k, v]) => `<label class="check"><input type="checkbox" data-multi="1" name="grupos" value="${k}" ${p.grupos?.includes(k) ? 'checked' : ''}> ${v}</label>`).join('')}
    </div><p class="muted peq">Los menores de 2 años entran solos a PELDI con su fecha de nacimiento.</p></fieldset>
    <fieldset id="sec-gest" class="sec-extra"><legend>🤰 Embarazo</legend>
      <div class="dos"><label>FUM<input name="d_fum" type="date" max="${hoyISO()}" value="${esc(dt.fum)}"></label>
      <label>FPP por ecografía<input name="d_fpp_eco" type="date" value="${esc(dt.fpp_eco)}"></label></div>
      <p class="muted peq" id="eg-txt"></p>
      <div class="cuatro"><label>Gestas<input name="d_gestas" type="number" min="0" inputmode="numeric" value="${esc(dt.gestas)}"></label>
      <label>Partos<input name="d_partos" type="number" min="0" inputmode="numeric" value="${esc(dt.partos)}"></label>
      <label>Cesáreas<input name="d_cesareas" type="number" min="0" inputmode="numeric" value="${esc(dt.cesareas)}"></label>
      <label>Abortos<input name="d_abortos" type="number" min="0" inputmode="numeric" value="${esc(dt.abortos)}"></label></div>
      <label class="check"><input type="checkbox" name="d_referida" ${dt.referida ? 'checked' : ''}> Referida para parto a mayor nivel</label>
      <label>Riesgo obstétrico<select name="d_riesgo"><option value="">Sin clasificar</option>${['Bajo', 'Alto'].map((r) => `<option ${dt.riesgo === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
    </fieldset>
    <fieldset id="sec-nino" class="sec-extra"><legend>👶 Niño/a</legend>
      <label class="check"><input type="checkbox" name="d_rc" ${dt.inscrito_rc ? 'checked' : ''}> Inscrito en el Registro Civil</label>
      <div class="dos"><label>Peso al nacer (g)<input name="d_peso_nacer" type="number" inputmode="numeric" value="${esc(dt.peso_nacer)}"></label>
      <label>Semanas al nacer<input name="d_semanas_nacer" type="number" min="22" max="44" inputmode="numeric" value="${esc(dt.semanas_nacer)}"></label></div>
    </fieldset>
    <fieldset id="sec-ecnt" class="sec-extra"><legend>❤️ ECNT</legend><div class="checks">
      <label class="check"><input type="checkbox" name="d_hta" ${dt.hta ? 'checked' : ''}> Hipertensión arterial</label>
      <label class="check"><input type="checkbox" name="d_dm" ${dt.dm ? 'checked' : ''}> Diabetes</label>
      <label class="check"><input type="checkbox" name="d_erc" ${dt.erc ? 'checked' : ''}> Enfermedad renal crónica</label>
      <label class="check"><input type="checkbox" name="d_cardiopatia" ${dt.cardiopatia ? 'checked' : ''}> Enfermedad coronaria o ACV previo</label></div>
      <p class="muted peq">Con diabetes, ERC o enfermedad cardiovascular la meta de PA es &lt; 130/80 (alto riesgo).</p></fieldset>
    <fieldset id="sec-pf" class="sec-extra"><legend>💊 Planificación familiar</legend>
      <label>Método<select name="d_pf_metodo"><option value="">—</option>${Object.entries(METODOS_PF).map(([k, v]) => `<option value="${k}" ${dt.pf_metodo === k ? 'selected' : ''}>${esc(v.n)}</option>`).join('')}</select></label>
      <label>Fecha de la última aplicación, entrega o inserción<input name="d_pf_fecha" type="date" max="${hoyISO()}" value="${esc(dt.pf_fecha)}"></label></fieldset>
    <fieldset id="sec-tb" class="sec-extra"><legend>🫁 Tuberculosis</legend>
      <div class="dos"><label>Inicio del tratamiento<input name="d_tb_inicio" type="date" max="${hoyISO()}" value="${esc(dt.tb_inicio)}"></label>
      <label>Esquema<select name="d_tb_dosis_total">${[[150, '2HRZE/4HR · 150 dosis (6 meses)'], [225, '9 meses · 225 dosis'], [300, '2HRZE/10HR · 300 dosis (12 meses)']].map(([n, t]) => `<option value="${n}" ${+dt.tb_dosis_total === n ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div></fieldset>
    <div class="gps"><button type="button" id="gps" class="btn btn-borde btn-sm">📍 Guardar ubicación de la vivienda</button>
      <span id="gps-txt">${p.lat ? `${(+p.lat).toFixed(5)}, ${(+p.lng).toFixed(5)}` : 'Sin ubicación'}</span></div>
    <input type="hidden" name="lat" value="${esc(p.lat)}"><input type="hidden" name="lng" value="${esc(p.lng)}">
    <label>Notas<textarea name="notas" rows="3">${esc(p.notas)}</textarea></label>
    <button class="btn btn-grande">Guardar paciente</button>
  </form>`;
  const f = root.querySelector('#f');
  const secciones = () => {
    const emb = f.querySelector('input[name=grupos][value=embarazada]').checked;
    const m = edadMeses(f.fecha_nac.value);
    root.querySelector('#sec-gest').hidden = !emb;
    const gr = (v) => f.querySelector(`input[name=grupos][value=${v}]`).checked;
    root.querySelector('#sec-ecnt').hidden = !gr('ecnt');
    root.querySelector('#sec-pf').hidden = !gr('planificacion');
    root.querySelector('#sec-tb').hidden = !gr('tb');
    root.querySelector('#sec-nino').hidden = !(f.fecha_nac.value && m !== null && m < 60);
    const fum = f.d_fum.value || (f.d_fpp_eco.value ? fumDe({ datos: { fpp_eco: f.d_fpp_eco.value } }) : '');
    root.querySelector('#eg-txt').textContent = fum ? `EG hoy: ${edadGestacional(fum).texto} · FPP ${fmtFecha(f.d_fpp_eco.value || fppDesdeFum(fum))}` : 'Con la FUM calculamos la edad gestacional, la FPP y los controles.';
  };
  f.addEventListener('input', secciones); f.addEventListener('change', secciones); secciones();
  root.querySelector('#gps').onclick = () => {
    if (!navigator.geolocation) return toast('Este dispositivo no tiene GPS', 'error');
    root.querySelector('#gps-txt').textContent = 'Buscando…';
    navigator.geolocation.getCurrentPosition((pos) => {
      f.lat.value = pos.coords.latitude; f.lng.value = pos.coords.longitude;
      root.querySelector('#gps-txt').textContent = `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)} (±${Math.round(pos.coords.accuracy)} m)`;
    }, () => { root.querySelector('#gps-txt').textContent = 'No se pudo obtener la ubicación'; }, { enableHighAccuracy: true, timeout: 20000 });
  };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const d = formData(f);
    if (d.cedula && !/^\d{10}$/.test(d.cedula)) return toast('La cédula debe tener 10 dígitos', 'error');
    d.lat = d.lat ? +d.lat : null; d.lng = d.lng ? +d.lng : null;
    // Datos clínicos extra van dentro de "datos" (se conservan los que ya había)
    const datos = { ...(p.datos || {}) };
    for (const k of ['fum', 'fpp_eco', 'riesgo', 'etnia', 'dispensarial']) { datos[k] = d['d_' + k] || null; }
    datos.referida = d.d_referida ? (dt.referida || hoyISO()) : null;
    for (const k of ['gestas', 'partos', 'cesareas', 'abortos', 'peso_nacer', 'semanas_nacer']) { datos[k] = d['d_' + k] !== '' ? Number(d['d_' + k]) : null; }
    datos.inscrito_rc = d.d_rc ? (dt.inscrito_rc || hoyISO()) : null;
    for (const k of ['hta', 'dm', 'erc', 'cardiopatia']) datos[k] = !!d['d_' + k];
    for (const k of ['pf_metodo', 'pf_fecha', 'tb_inicio']) datos[k] = d['d_' + k] || null;
    datos.tb_dosis_total = Number(d.d_tb_dosis_total) || 150;
    for (const k of Object.keys(d)) if (k.startsWith('d_')) delete d[k];
    d.datos = datos;
    if (d.grupos.includes('embarazada') && d.sexo === 'M') return toast('Revisa el sexo: está marcada como embarazada', 'error');
    // PELDI: menores de 2 años entran solos; al cumplir 2 salen
    const m = edadMeses(d.fecha_nac);
    d.grupos = d.grupos.filter((g) => g !== 'nino_menor_2');
    if (d.fecha_nac && m !== null && m >= 0 && m < 24) d.grupos.push('nino_menor_2');
    const reg = await guardar('pacientes', { ...(id ? { id } : {}), ...d });
    registrarUso('pacientes');
    toast('Paciente guardado');
    ctx.navegar('#/paciente?id=' + reg.id);
  };
}

export async function vistaPaciente(root, ctx, params) {
  const p = await obtener('pacientes', params.get('id'));
  if (!p || p.deleted) { root.innerHTML = vacio('🤷', 'Paciente no encontrado.', '<a class="btn btn-sm" href="#/pacientes">Volver</a>'); return; }
  const citas = (await listar('citas')).filter((c) => c.paciente_id === p.id).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const pmap = { [p.id]: p };
  const plan = planPaciente(p, await listar('registros'));
  const fum = fumDe(p);
  root.innerHTML = `
  <a href="#/pacientes" class="volver">← Pacientes</a>
  <section class="ficha">
    <div class="avatar grande ${p.sexo === 'F' ? 'f' : 'm'}">${esc((p.nombres || '?')[0])}</div>
    <h1>${esc(nombreP(p))}</h1>
    <p>${[p.sexo === 'F' ? 'Femenino' : p.sexo === 'M' ? 'Masculino' : '', edad(p.fecha_nac), p.cedula ? 'CI ' + p.cedula : ''].filter(Boolean).map(esc).join(' · ')}</p>
    ${p.grupos?.length ? `<div class="tags centro">${p.grupos.map((g) => `<i>${esc(GRUPOS[g] || g)}</i>`).join('')}</div>` : ''}
    <div class="ficha-acciones">
      ${p.telefono ? `<a class="btn btn-sm btn-borde" href="tel:${esc(p.telefono)}">📞 Llamar</a><a class="btn btn-sm btn-borde" target="_blank" rel="noopener" href="https://wa.me/593${esc(p.telefono.replace(/\D/g, '').replace(/^0/, ''))}">💬 WhatsApp</a>` : ''}
      ${p.lat ? `<a class="btn btn-sm btn-borde" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${p.lat},${p.lng}">🗺️ Vivienda</a>` : ''}
      <a class="btn btn-sm btn-borde" href="#/paciente-nuevo?id=${p.id}">✏️ Editar</a>
    </div>
  </section>
  ${plan.programa ? `<a class="card seg-card" href="#/seguimiento?id=${p.id}"><span class="sem sem-${plan.semaforo}"></span>
    <div><b>${plan.programa === 'gestante' ? `🤰 Embarazo${fum ? ' · ' + edadGestacional(fum).texto : ''}` : plan.programa === 'nino' ? '👶 Seguimiento PELDI' : plan.programa === 'vacunas' ? '💉 Vacunas' : plan.programa === 'puerpera' ? '🤱 Puerperio' : plan.programas.map((k) => PROGRAMAS[k].icono + ' ' + PROGRAMAS[k].nombre).join(' · ')}</b>
    <p>${plan.vencidos.length ? `${plan.vencidos.length} atrasado(s): ${esc(plan.vencidos.slice(0, 2).map((i) => i.nombre).join(', '))}` : plan.tocan.length ? `Le toca: ${esc(plan.tocan.slice(0, 2).map((i) => i.nombre).join(', '))}` : 'Al día ✅'}</p></div><i>→</i></a>` : ''}
  <dl class="datos">
    ${p.comunidad ? `<dt>Comunidad</dt><dd>${esc(p.comunidad)}</dd>` : ''}
    ${p.direccion ? `<dt>Dirección</dt><dd>${esc(p.direccion)}</dd>` : ''}
    ${p.fecha_nac ? `<dt>Nacimiento</dt><dd>${fmtFecha(p.fecha_nac)}</dd>` : ''}
    ${fum ? `<dt>FUM / FPP</dt><dd>${p.datos?.fum ? fmtFecha(p.datos.fum) : 'por eco'} · FPP ${fmtFecha(p.datos?.fpp_eco || fppDesdeFum(fum))}</dd>` : ''}
    ${p.datos?.gestas != null ? `<dt>Fórmula obstétrica</dt><dd>G${p.datos.gestas} P${p.datos.partos ?? 0} C${p.datos.cesareas ?? 0} A${p.datos.abortos ?? 0}${p.datos.riesgo ? ' · Riesgo ' + esc(p.datos.riesgo) : ''}</dd>` : ''}
    ${p.notas ? `<dt>Notas</dt><dd>${esc(p.notas)}</dd>` : ''}
  </dl>
  <section class="bloque">
    <div class="bloque-tit"><h2>Citas y controles</h2><a class="btn btn-sm" href="#/cita-nueva?paciente=${p.id}">+ Agendar</a></div>
    ${citas.length ? `<ul class="lista">${citas.map((c) => filaCita(c, pmap, true)).join('')}</ul>` : vacio('📅', 'Sin citas registradas.')}
  </section>
  <button id="del" class="btn-link peligro">Eliminar paciente</button>`;
  bindFilasCita(root, () => vistaPaciente(root, ctx, params));
  root.querySelector('#del').onclick = async () => {
    if (!confirm(`¿Eliminar a ${nombreP(p)} y sus citas?`)) return;
    for (const c of citas) await borrar('citas', c.id);
    await borrar('pacientes', p.id);
    toast('Paciente eliminado'); ctx.navegar('#/pacientes');
  };
}

// ───────────────────────── Agenda ─────────────────────────
function filaCita(c, pmap, conFecha = false) {
  const p = pmap[c.paciente_id];
  return `<li class="cita est-${c.estado}" data-id="${c.id}">
    <div class="cita-hora">${conFecha ? `<small>${fmtFecha(c.fecha)}</small>` : ''}${fmtHora(c.fecha)}</div>
    <div class="cita-txt"><b>${p ? `<a href="#/paciente?id=${p.id}">${esc(nombreP(p))}</a>` : 'Sin paciente'}</b>
      <span>${esc(TIPOS_CITA[c.tipo] || c.tipo)}${c.notas ? ' · ' + esc(c.notas) : ''}</span></div>
    <div class="cita-est">
      ${c.estado === 'pendiente'
        ? `<button class="mini ok" data-est="cumplido" title="Cumplido">✓</button><button class="mini no" data-est="no_asistio" title="No asistió">✗</button>`
        : `<button class="badge" data-est="pendiente" title="Volver a pendiente">${ESTADOS[c.estado]}</button>`}
    </div></li>`;
}
function bindFilasCita(root, recargar) {
  root.querySelectorAll('.cita [data-est]').forEach((b) => b.onclick = async () => {
    const id = b.closest('.cita').dataset.id;
    await guardar('citas', { id, estado: b.dataset.est });
    if (b.dataset.est === 'no_asistio') toast('Marcado como no asistió: aparecerá en tus alertas', 'aviso');
    recargar();
  });
}

export async function vistaAgenda(root, ctx, params) {
  let dia = params.get('dia') || hoyISO();
  const soloAtrasadas = params.get('atrasadas') === '1';
  const [citas, pacientes] = await Promise.all([listar('citas'), listar('pacientes')]);
  const pmap = Object.fromEntries(pacientes.map((x) => [x.id, x]));
  const hoy = hoyISO();
  const atrasadas = citas.filter((c) => c.estado === 'pendiente' && c.fecha.slice(0, 10) < hoy).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const d = parseFecha(dia);
  const semana = Array.from({ length: 7 }, (_, i) => { const x = new Date(d); x.setDate(d.getDate() - ((d.getDay() + 6) % 7) + i); return x; });
  const delDia = citas.filter((c) => c.fecha.slice(0, 10) === dia).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const mover = (n) => { const x = new Date(d); x.setDate(x.getDate() + n); return fechaISO(x); };

  root.innerHTML = `
  <div class="tit-fila"><h1>Agenda</h1><a class="btn btn-sm" href="#/cita-nueva?dia=${dia}">+ Cita</a></div>
  ${atrasadas.length ? `<details class="card alerta" ${soloAtrasadas ? 'open' : ''}><summary>⚠️ ${atrasadas.length} cita(s) pasadas sin marcar</summary>
    <ul class="lista">${atrasadas.map((c) => filaCita(c, pmap, true)).join('')}</ul></details>` : ''}
  <div class="semana">
    <button class="nav" data-ir="${mover(-7)}" aria-label="Semana anterior">‹</button>
    ${semana.map((x) => { const iso = fechaISO(x); const n = citas.filter((c) => c.fecha.slice(0, 10) === iso).length;
      return `<button class="dia ${iso === dia ? 'on' : ''} ${iso === hoy ? 'hoy' : ''}" data-ir="${iso}"><small>${['L', 'M', 'M', 'J', 'V', 'S', 'D'][(x.getDay() + 6) % 7]}</small><b>${x.getDate()}</b>${n ? '<i></i>' : ''}</button>`; }).join('')}
    <button class="nav" data-ir="${mover(7)}" aria-label="Semana siguiente">›</button>
  </div>
  <div class="dia-tit"><h2>${fmtFecha(dia, true)}</h2>${dia !== hoy ? `<button class="btn-link" data-ir="${hoy}">Hoy</button>` : ''}</div>
  ${delDia.length ? `<ul class="lista">${delDia.map((c) => filaCita(c, pmap)).join('')}</ul>` : vacio('🗓️', 'Sin citas este día.')}`;
  root.querySelectorAll('[data-ir]').forEach((b) => b.onclick = () => ctx.navegar('#/agenda?dia=' + b.dataset.ir, true));
  bindFilasCita(root, () => vistaAgenda(root, ctx, params));
}

export async function vistaCitaForm(root, ctx, params) {
  const pacientes = (await listar('pacientes')).sort((a, b) => nombreP(a).localeCompare(nombreP(b)));
  const pid = params.get('paciente') || '';
  const dia = params.get('dia') || hoyISO();
  const tipoSel = params.get('tipo') || '';
  if (!pacientes.length) { root.innerHTML = vacio('👥', 'Primero registra un paciente.', '<a class="btn btn-sm" href="#/paciente-nuevo">+ Nuevo paciente</a>'); return; }
  root.innerHTML = `
  <a href="#/agenda" class="volver">← Agenda</a>
  <h1>Agendar cita</h1>
  <form id="f" class="form">
    <label>Paciente<select name="paciente_id" required>
      <option value="">Elige…</option>${pacientes.map((p) => `<option value="${p.id}" ${p.id === pid ? 'selected' : ''}>${esc(nombreP(p))}${p.cedula ? ' · ' + esc(p.cedula) : ''}</option>`).join('')}
    </select></label>
    <label>Tipo<select name="tipo" required>${Object.entries(TIPOS_CITA).map(([k, v]) => `<option value="${k}" ${k === tipoSel ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <div class="dos"><label>Fecha<input name="dia" type="date" required value="${dia}"></label>
    <label>Hora<input name="hora" type="time" required value="08:00"></label></div>
    <label>Notas<input name="notas" placeholder="Ej. 2.ª dosis pentavalente" value="${esc(params.get('notas') || '')}"></label>
    <button class="btn btn-grande">Guardar cita</button>
  </form>`;
  const f = root.querySelector('#f');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const d = formData(f);
    const fecha = new Date(`${d.dia}T${d.hora}`).toISOString();
    await guardar('citas', { paciente_id: d.paciente_id, tipo: d.tipo, fecha, estado: 'pendiente', notas: d.notas });
    registrarUso('agenda');
    toast('Cita agendada');
    ctx.navegar('#/agenda?dia=' + d.dia);
  };
}

// ───────────────────────── Bitácora ─────────────────────────
export async function vistaBitacora(root, ctx) {
  const items = (await listar('bitacora')).sort((a, b) => (b.fecha + b.created_at).localeCompare(a.fecha + a.created_at));
  const porDia = {};
  for (const it of items.slice(0, 200)) (porDia[it.fecha] ||= []).push(it);
  root.innerHTML = `
  <h1>Bitácora diaria</h1>
  <form id="f" class="card form">
    <div class="chips">${Object.entries(TIPOS_BITACORA).map(([k, v], i) => `<label class="chip-radio"><input type="radio" name="tipo" value="${k}" ${i === 0 ? 'checked' : ''}><span>${v}</span></label>`).join('')}</div>
    <div class="dos"><label>Fecha<input name="fecha" type="date" value="${hoyISO()}" required></label>
    <label>Cantidad<input name="cantidad" type="number" min="1" value="1" inputmode="numeric" required></label></div>
    <label>Descripción<input name="descripcion" placeholder="Ej. Brigada en comunidad San José"></label>
    <button class="btn">Agregar</button>
  </form>
  ${Object.keys(porDia).length ? Object.entries(porDia).map(([dia, its]) => `
    <section class="bloque"><h2 class="peq">${fmtFecha(dia, true)}</h2><ul class="lista">
      ${its.map((it) => `<li class="fila-simple"><span class="num">${it.cantidad}</span><div><b>${esc(TIPOS_BITACORA[it.tipo] || it.tipo)}</b>${it.descripcion ? `<span>${esc(it.descripcion)}</span>` : ''}</div><button class="mini" data-del="${it.id}" aria-label="Eliminar">🗑</button></li>`).join('')}
    </ul></section>`).join('') : vacio('📝', 'Registra aquí lo que haces cada día: atenciones, extramurales, charlas, reuniones…')}`;
  const f = root.querySelector('#f');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const d = formData(f);
    await guardar('bitacora', { ...d, cantidad: Math.max(1, parseInt(d.cantidad, 10) || 1) });
    registrarUso('bitacora');
    toast('Agregado a la bitácora');
    vistaBitacora(root, ctx);
  };
  root.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => { await borrar('bitacora', b.dataset.del); vistaBitacora(root, ctx); });
}

// ───────────────────────── Producción ─────────────────────────
export async function vistaProduccion(root, ctx, params) {
  const mes = params.get('mes') || hoyISO().slice(0, 7);
  const [citas, bit, pacientes] = await Promise.all([listar('citas'), listar('bitacora'), listar('pacientes')]);
  const cM = citas.filter((c) => c.fecha.slice(0, 7) === mes);
  const bM = bit.filter((b) => b.fecha.slice(0, 7) === mes);
  const pM = pacientes.filter((p) => (p.created_at || '').slice(0, 7) === mes);
  const [y, m] = mes.split('-').map(Number);
  const otro = (n) => { const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  const cuenta = (arr, k) => arr.reduce((o, x) => { o[x[k]] = (o[x[k]] || 0) + (x.cantidad || 1); return o; }, {});
  const porTipo = {};
  for (const c of cM) { const t = (porTipo[c.tipo] ||= { total: 0, cumplido: 0, no_asistio: 0, pendiente: 0 }); t.total++; t[c.estado] = (t[c.estado] || 0) + 1; }
  const bTipo = cuenta(bM, 'tipo');
  const cumplidas = cM.filter((c) => c.estado === 'cumplido').length;
  const noAs = cM.filter((c) => c.estado === 'no_asistio').length;
  const pctAsist = cumplidas + noAs ? Math.round((cumplidas / (cumplidas + noAs)) * 100) : null;

  root.innerHTML = `
  <h1>Producción mensual</h1>
  <div class="mes-nav"><button class="nav" data-mes="${otro(-1)}">‹</button><b>${MESES_LARGO[m - 1]} ${y}</b><button class="nav" data-mes="${otro(1)}">›</button></div>
  <section class="stats">
    <div class="stat"><b>${cumplidas}</b><span>citas cumplidas</span></div>
    <div class="stat ${noAs ? 'stat-alerta' : ''}"><b>${noAs}</b><span>no asistieron</span></div>
    <div class="stat"><b>${pctAsist ?? '—'}${pctAsist != null ? '%' : ''}</b><span>asistencia</span></div>
    <div class="stat"><b>${pM.length}</b><span>pacientes nuevos</span></div>
  </section>
  <section class="bloque"><h2>Citas por tipo</h2>
    ${Object.keys(porTipo).length ? `<table class="tabla"><thead><tr><th>Tipo</th><th>Total</th><th>✓</th><th>✗</th><th>Pend.</th></tr></thead><tbody>
      ${Object.entries(porTipo).map(([k, t]) => `<tr><td>${esc(TIPOS_CITA[k] || k)}</td><td>${t.total}</td><td>${t.cumplido}</td><td>${t.no_asistio}</td><td>${t.pendiente}</td></tr>`).join('')}
    </tbody></table>` : '<p class="muted">Sin citas este mes.</p>'}
  </section>
  <section class="bloque"><h2>Bitácora</h2>
    ${Object.keys(bTipo).length ? `<table class="tabla"><tbody>${Object.entries(bTipo).map(([k, n]) => `<tr><td>${esc(TIPOS_BITACORA[k] || k)}</td><td>${n}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Sin registros este mes.</p>'}
  </section>
  <button id="csv" class="btn btn-borde">⬇️ Descargar en Excel (CSV)</button>`;
  root.querySelectorAll('[data-mes]').forEach((b) => b.onclick = () => ctx.navegar('#/produccion?mes=' + b.dataset.mes, true));
  root.querySelector('#csv').onclick = () => {
    const pmap = Object.fromEntries(pacientes.map((x) => [x.id, x]));
    const filas = [
      ...cM.map((c) => ({ registro: 'cita', fecha: c.fecha.slice(0, 10), tipo: TIPOS_CITA[c.tipo] || c.tipo, estado: ESTADOS[c.estado], cantidad: 1, paciente: nombreP(pmap[c.paciente_id]), cedula: pmap[c.paciente_id]?.cedula || '', detalle: c.notas || '' })),
      ...bM.map((b) => ({ registro: 'bitacora', fecha: b.fecha, tipo: TIPOS_BITACORA[b.tipo] || b.tipo, estado: '', cantidad: b.cantidad, paciente: '', cedula: '', detalle: b.descripcion || '' })),
    ];
    if (!filas.length) return toast('No hay datos este mes', 'error');
    descargar(`produccion-${mes}.csv`, csv(filas), 'text/csv;charset=utf-8');
  };
}

// ───────────────────────── Herramientas ─────────────────────────
export function vistaHerramientas(root, ctx, params) {
  const cats = itemsPara(ctx.perfil.carrera);
  let cat = params.get('cat') || '';
  const total = cats.reduce((n, c) => n + c.items.length, 0);
  root.innerHTML = `
  <h1>Herramientas</h1>
  <input id="q" class="buscar" type="search" placeholder="Buscar herramienta…">
  <div class="chips scroll">
    <button class="chip ${!cat ? 'on' : ''}" data-c="">Todas · ${total}</button>
    ${cats.map((c) => `<button class="chip ${cat === c.id ? 'on' : ''}" data-c="${c.id}" style="--c:${c.color}">${c.icono} ${c.nombre} · ${c.items.length}</button>`).join('')}
  </div>
  <div id="grid"></div>`;
  const pintar = () => {
    const q = root.querySelector('#q').value.toLowerCase();
    root.querySelector('#grid').innerHTML = cats.filter((c) => !cat || c.id === cat).map((c) => {
      const its = c.items.filter((i) => !q || (i.nombre + ' ' + i.desc).toLowerCase().includes(q));
      if (!its.length) return '';
      return `<section class="bloque"><h2 class="cat-tit" style="--c:${c.color}">${c.icono} ${c.nombre}</h2><div class="herrs">
        ${its.map((i) => `<${i.estado === 'listo' ? `a href="${i.ruta}"` : `button data-pronto="${i.id}"`} class="herr ${i.estado}" style="--c:${c.color}">
          <b>${esc(i.nombre)}</b>${i.desc ? `<span>${esc(i.desc)}</span>` : ''}${i.estado === 'pronto' ? '<em>Próximamente</em>' : ''}
        </${i.estado === 'listo' ? 'a' : 'button'}>`).join('')}
      </div></section>`;
    }).join('') || vacio('🔎', 'No encontramos esa herramienta.', '<button class="btn btn-sm" id="pedir">Pedir que la agreguen</button>');
    root.querySelectorAll('[data-pronto]').forEach((b) => b.onclick = () => {
      const it = CATEGORIAS.flatMap((c) => c.items).find((i) => i.id === b.dataset.pronto);
      modal(`<h2>${esc(it.nombre)}</h2><p>Esta herramienta está en desarrollo y llegará en una próxima actualización de Rural360.</p>
        <div class="modal-acciones"><button class="btn btn-borde" data-cerrar>Cerrar</button><button class="btn" id="votar">⭐ La quiero pronto</button></div>`,
      { onMount: (m, cerrar) => { m.querySelector('#votar').onclick = async () => { await ctx.enviarSugerencia(`Prioridad: ${it.nombre} (${it.id})`); cerrar(); }; } });
    });
    root.querySelector('#pedir')?.addEventListener('click', () => ctx.navegar('#/reportar?tipo=sugerencia'));
  };
  root.querySelector('#q').oninput = pintar;
  root.querySelectorAll('.chip').forEach((c) => c.onclick = () => { cat = c.dataset.c; root.querySelectorAll('.chip').forEach((x) => x.classList.toggle('on', x === c)); pintar(); });
  pintar();
}

// ───────────────────────── Perfil y plaza ─────────────────────────
export function vistaPerfil(root, ctx) {
  const p = ctx.perfil;
  const r = calcularRural(p);
  root.innerHTML = `
  <h1>Mi perfil y plaza rural</h1>
  <form id="f" class="form">
    <h2 class="peq">Datos personales</h2>
    <label>Nombre completo<input name="nombre" required value="${esc(p.nombre)}"></label>
    <div class="dos"><label>Cédula<input name="cedula" inputmode="numeric" maxlength="10" value="${esc(p.cedula)}"></label>
    <label>Teléfono<input name="telefono" type="tel" value="${esc(p.telefono)}"></label></div>
    <label>N.º de registro profesional (si ya lo tienes)<input name="registro_profesional" value="${esc(p.registro_profesional)}"></label>
    <div class="dos"><label>Carrera<input value="${esc(CARRERAS[p.carrera]?.nombre || '')}" disabled></label>
    <label>Rol<input value="${p.rol === 'admin' ? 'Docente (administrador)' : 'Estudiante'}" disabled></label></div>
    <h2 class="peq">Mi plaza rural</h2>
    <label>Unidad de salud<input name="unidad_salud" placeholder="Ej. Centro de Salud Tipo A San Pedro" value="${esc(p.unidad_salud)}"></label>
    <label>Dirección Provincial de Salud<select name="provincia"><option value="">Elige tu provincia</option>${PROVINCIAS.map((x) => `<option ${p.provincia === x ? 'selected' : ''}>${x}</option>`).join('')}${p.provincia && !PROVINCIAS.includes(p.provincia) ? `<option selected>${esc(p.provincia)}</option>` : ''}</select></label>
    <div class="dos"><label>Oficina Técnica<input name="distrito" placeholder="Ej. 17D03" value="${esc(p.distrito)}"></label>
    <label>Cantón<input name="canton" value="${esc(p.canton)}"></label></div>
    <div class="dos"><label>Inicio del rural<input name="fecha_inicio" type="date" value="${esc(p.fecha_inicio)}"></label>
    <label>Fin del rural<input name="fecha_fin" type="date" value="${esc(p.fecha_fin)}"></label></div>
    ${r ? `<p class="muted">Llevas ${r.pasados} de ${r.total} días (${r.pct}%).</p>` : ''}
    <button class="btn btn-grande">Guardar</button>
  </form>
  <section class="card cuenta">
    <h2 class="peq">Mi cuenta</h2>
    <p>${esc(p.correo || '')}</p>
    <p>Estado: <b>${ctx.cuentaActiva() ? 'Activa' : 'Vencida (solo lectura)'}</b>${p.vence ? ` · vence el ${fmtFecha(p.vence)}` : ''}</p>
    <div class="botones"><button id="exp" class="btn btn-borde btn-sm">⬇️ Exportar mis datos</button>
    <button id="salir" class="btn btn-borde btn-sm peligro">Cerrar sesión</button></div>
  </section>`;
  const f = root.querySelector('#f');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const d = formData(f);
    if (d.fecha_inicio && d.fecha_fin && d.fecha_fin <= d.fecha_inicio) return toast('La fecha de fin debe ser posterior al inicio', 'error');
    await ctx.guardarPerfil(d);
    toast('Perfil guardado');
  };
  root.querySelector('#exp').onclick = async () => descargar(`rural360-respaldo-${hoyISO()}.json`, JSON.stringify(await exportarTodo(), null, 2));
  root.querySelector('#salir').onclick = () => ctx.cerrarSesion();
}

// ───────────────────────── Más ─────────────────────────
export function vistaMas(root, ctx) {
  const esAdmin = ctx.perfil.rol === 'admin';
  root.innerHTML = `
  <h1>Más</h1>
  <ul class="menu">
    <li><a href="#/perfil">👤 Mi perfil y plaza rural</a></li>
    <li><a href="#/inicio-rural">🚀 Inicio del rural: checklist</a></li>
    <li><a href="#/formularios">📑 Formularios MSP</a></li>
    <li><a href="#/hojas">🖨️ Hojas para el paciente</a></li>
    <li><a href="#/produccion">📈 Producción mensual</a></li>
    <li><a href="#/bitacora">📝 Bitácora diaria</a></li>
    <li><a href="#/biblioteca">📚 Biblioteca: documentos y plantillas</a></li>
    ${esAdmin ? '<li><a href="#/admin" class="destacado">🎓 Panel del docente</a></li>' : ''}
    <li><a href="#/reportar">🐞 Reportar un problema</a></li>
    <li><a href="#/reportar?tipo=sugerencia">💡 Sugerir una herramienta</a></li>
    <li><a href="#/pago">💳 Mi suscripción y pagos</a></li>
    <li><a href="#/novedades">✨ Qué hay de nuevo</a></li>
    ${plataforma().nativo ? '' : '<li><a href="#/instalar">📲 Instalar en mi celular (iPhone / Android)</a></li>'}
    <li><button id="salir" class="peligro">🚪 Cerrar sesión</button></li>
  </ul>
  <p class="version">Rural360 Meducators · versión ${esc(window.RURAL360_CONFIG.VERSION)}</p>`;
  root.querySelector('#salir').onclick = () => ctx.cerrarSesion();
}

export function vistaReportar(root, ctx, params) {
  const tipo = params.get('tipo') === 'sugerencia' ? 'sugerencia' : 'error';
  root.innerHTML = `
  <a href="#/mas" class="volver">← Más</a>
  <h1>${tipo === 'error' ? 'Reportar un problema' : 'Sugerir una herramienta'}</h1>
  <form id="f" class="form">
    <label>${tipo === 'error' ? '¿Qué pasó? ¿En qué pantalla?' : '¿Qué herramienta o mejora te gustaría?'}
      <textarea name="texto" rows="6" required></textarea></label>
    <p class="muted">${tipo === 'error' ? 'Se enviará junto con la versión de la app y el tipo de dispositivo. No incluyas datos de pacientes.' : 'El equipo de Meducators revisa todas las sugerencias.'}</p>
    <button class="btn btn-grande">Enviar</button>
  </form>`;
  root.querySelector('#f').onsubmit = async (e) => {
    e.preventDefault();
    const texto = e.target.texto.value.trim();
    if (tipo === 'error') await ctx.reportarError(texto); else await ctx.enviarSugerencia(texto);
    ctx.navegar('#/mas');
  };
}

export async function vistaNovedades(root, ctx) {
  root.innerHTML = `<a href="#/mas" class="volver">← Más</a><h1>Qué hay de nuevo</h1><div id="n"><p class="muted">Cargando…</p></div>`;
  let lista = [{ version: '0.1.0', notas: 'Primera versión: portada, acceso con código, perfil y plaza rural con countdown, pacientes, agenda, bitácora, producción mensual y menú de herramientas.', publicada_en: '2026-12-04' }];
  if (supa && navigator.onLine) {
    const { data } = await supa.from('versiones').select('*').order('publicada_en', { ascending: false }).limit(20);
    if (data?.length) lista = data;
  }
  root.querySelector('#n').innerHTML = lista.map((v) => `<section class="card"><b>Versión ${esc(v.version)}</b> <span class="muted">· ${fmtFecha(v.publicada_en.slice(0, 10))}</span><p>${esc(v.notas)}</p></section>`).join('');
}

// ───────────────────────── Instalar en iPhone / Android ─────────────────────────
export function vistaInstalar(root, ctx, params) {
  const pf = plataforma();
  let tab = params.get('so') || (pf.ios ? 'ios' : 'android');
  const pintar = () => {
    root.innerHTML = `
    <a href="#/mas" class="volver">← Más</a>
    <h1>Instalar Rural360</h1>
    ${pf.instalada ? `<div class="card ok-instalada">✅ Ya estás usando Rural360 como app instalada.</div>` : ''}
    <div class="seg plataformas">
      <label><input type="radio" name="so" value="ios" ${tab === 'ios' ? 'checked' : ''}><span>📱 iPhone</span></label>
      <label><input type="radio" name="so" value="android" ${tab === 'android' ? 'checked' : ''}><span>🤖 Android</span></label>
    </div>
    ${tab === 'ios' ? `
      ${pf.ios && !pf.safari ? `<p class="aviso">Estás en otro navegador. En iPhone instala desde <b>Safari</b>: copia la dirección y ábrela en Safari.</p>` : ''}
      <ol class="pasos">
        <li><div>Abre <b>${esc(location.host)}</b> en <b>Safari</b>.</div></li>
        <li><div>Toca el botón <b>Compartir</b> <span class="ico-share">⬆︎</span> (abajo en el centro, o arriba en iPad).</div></li>
        <li><div>Baja y elige <b>“Agregar a pantalla de inicio”</b>.</div></li>
        <li><div>Toca <b>Agregar</b>. Abre Rural360 siempre desde el ícono de tu pantalla de inicio.</div></li>
      </ol>
      <p class="muted">Importante en iPhone: úsala desde el ícono instalado. Así tus datos quedan guardados en el teléfono y podrás recibir avisos (iOS 16.4 o superior).</p>`
    : `
      ${ctx.puedeInstalar() ? `<button id="inst" class="btn btn-grande">📲 Instalar ahora</button><p class="muted" style="text-align:center">O sigue los pasos:</p>` : ''}
      <ol class="pasos">
        <li><div>Abre <b>${esc(location.host)}</b> en <b>Google Chrome</b>.</div></li>
        <li><div>Toca el menú <b>⋮</b> (arriba a la derecha).</div></li>
        <li><div>Elige <b>“Instalar app”</b> o <b>“Agregar a pantalla principal”</b>.</div></li>
        <li><div>Confirma con <b>Instalar</b>. Rural360 aparecerá junto a tus otras apps.</div></li>
      </ol>`}
    <section class="bloque"><h2 class="peq">¿Por qué instalarla?</h2>
      <ul class="lista">
        <li class="fila-simple"><span class="num">📶</span><div><b>Funciona sin internet</b><span>En el subcentro sin señal sigues registrando; se respalda cuando vuelve.</span></div></li>
        <li class="fila-simple"><span class="num">🔔</span><div><b>Avisos al celular</b><span>Cuando un paciente no llega a su vacuna o control.</span></div></li>
        <li class="fila-simple"><span class="num">📱</span><div><b>Pantalla completa</b><span>Se abre como cualquier otra app, sin barra del navegador.</span></div></li>
      </ul>
    </section>`;
    root.querySelectorAll('[name=so]').forEach((r) => r.onchange = () => { tab = r.value; pintar(); });
    root.querySelector('#inst')?.addEventListener('click', () => ctx.instalar());
  };
  pintar();
}
