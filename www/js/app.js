// Rural360 Meducators — arranque, sesión, navegación y actualizaciones
import { kv, borrarTodoLocal } from './db.js';
import { supa, modoLocal, iniciarSync, sincronizar, registrarError, registrarUso, enviarPendientesAdmin } from './sync.js';
import { esc, toast, hoyISO, fmtFecha, modal, ojosClave } from './ui.js';
import * as V from './views.js';
import { vistaAdmin } from './admin.js';
import * as PE from './peldi.js';
import * as CO from './consulta.js';
import * as OB from './obstetricia.js';
import { vistaCrecimiento } from './crecimiento.js';
import { vistaCie10 } from './cie10.js';
import { vistaDocumentos, vistaDoc } from './documentos.js';
import { vistaEscalas, vistaEscala } from './escalas.js';
import { vistaAIEPI } from './aiepi.js';
import { vistaClases, vistaClase, cargarCatalogo } from './clases.js';
import { vistaBiblioteca } from './biblioteca.js';
import { pedirPlaza } from './plaza.js';
import { vistaInmuno } from './inmuno.js';
import { vistaEnfermeria } from './enfermeria.js';
import { vistaOdonto } from './odonto.js';
import { vistaUrgencias } from './urgencias.js';
import { vistaHearts } from './hearts.js';
import { vistaVademecum } from './vademecum.js';
import { vistaTurnos } from './turnos.js';
import { vistaInformes } from './informes.js';
import { vistaMatrices, vistaMapa } from './gestion.js';
import { vistaTramites } from './tramites.js';
import { vistaHojas } from './hojas.js';
import { vistaFormularios, vistaFormulario } from './formularios.js';
import { vistaInicioRural } from './inicio-rural.js';
import { vistaNotaVoz, conDictado } from './dictado.js';
import { vistaCrearCuenta, vistaPago, enviarPago } from './cuenta.js';
import { programarAvisos, escucharToques, notificarAvisosNuevos } from './avisos.js';
import { vistaCronograma, cargarSesiones } from './cronograma.js';
import { vistaExamen, vistaSimulacros } from './examen.js';
import { mudarDesdeViejo, recibirTraspaso } from './mudanza.js';

const cfg = window.RURAL360_CONFIG;
const app = document.getElementById('app');
let reemplazo = false;   // la próxima pantalla reemplaza a la actual en la pila de "regresar"

// ───────── Captura automática de errores (llegan al panel del docente) ─────────
window.addEventListener('error', (e) => registrarError({ origen: 'auto', mensaje: String(e.message || 'Error'), detalle: `${e.filename}:${e.lineno}:${e.colno}\n${e.error?.stack || ''}`.slice(0, 4000) }));
window.addEventListener('unhandledrejection', (e) => registrarError({ origen: 'auto', mensaje: String(e.reason?.message || e.reason || 'Promesa rechazada'), detalle: String(e.reason?.stack || '').slice(0, 4000) }));

// ───────── Estado ─────────
const ctx = {
  modoLocal,
  perfil: null,
  navegar(h, reemplazar = false) { if (reemplazar) { reemplazo = true; history.replaceState(null, '', h); render(); } else location.hash = h; },
  cuentaActiva() {
    const p = ctx.perfil;
    return !!p && (p.rol === 'admin' || (p.activo && (!p.vence || p.vence >= hoyISO())));
  },
  async ingresar(correo, clave) {
    const { error } = await supa.auth.signInWithPassword({ email: correo, password: clave });
    if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Correo o contraseña incorrectos' : error.message);
    const previo = await kv.get('perfil');
    const { data: { user } } = await supa.auth.getUser();
    if (previo && user && previo.id !== user.id) { await borrarTodoLocal(); }   // otro usuario en este dispositivo
    await cargarPerfilRemoto();
    if (!ctx.perfil) throw new Error('No encontramos tu cuenta. Usa “Crear mi cuenta” y sube tu comprobante.');
    if (ctx.cuentaActiva()) iniciarSync();
    ctx.navegar(ctx.enRevision() ? '#/pago' : '#/inicio');
  },
  async registrar(d) {
    if (modoLocal) {
      if (d.codigo.trim().toUpperCase() !== cfg.CODIGO_DEMO_LOCAL) throw new Error('Código no válido');
      ctx.perfil = { id: 'local', nombre: d.nombre, correo: d.correo, carrera: d.carrera, rol: 'estudiante', activo: true, vence: null };
      await kv.set('perfil', ctx.perfil);
      toast('¡Bienvenido/a a Rural360!');
      return ctx.navegar('#/perfil');
    }
    // 1) crear usuario (o iniciar sesión si ya existe), 2) canjear el código
    let { data, error } = await supa.auth.signUp({ email: d.correo, password: d.clave, options: { data: { nombre: d.nombre } } });
    if (error && /registered/i.test(error.message)) ({ data, error } = await supa.auth.signInWithPassword({ email: d.correo, password: d.clave }));
    if (error) throw new Error(error.message);
    if (!data.session) throw new Error('Revisa tu correo para confirmar la cuenta y luego vuelve a ingresar el código.');
    const r = await supa.rpc('canjear_codigo', { p_codigo: d.codigo, p_nombre: d.nombre, p_carrera: d.carrera });
    if (r.error) { await supa.auth.signOut(); throw new Error(r.error.message); }
    ctx.perfil = r.data; await kv.set('perfil', ctx.perfil);
    iniciarSync();
    mudanzaYTraspaso();
    toast('¡Cuenta activada! Bienvenido/a a Rural360');
    ctx.navegar('#/perfil');
  },
  // Cuenta nueva sin habilitar: solo ve la pantalla de su pago
  enRevision() { const p = ctx.perfil; return !!p && p.rol !== 'admin' && !p.activo && !p.vence; },
  async crearCuenta(d, archivo) {
    if (!archivo) throw new Error('Adjunta la foto o el PDF del comprobante');
    if (modoLocal) {
      ctx.perfil = { id: 'local', nombre: d.nombre, correo: d.correo, carrera: d.carrera, cedula: d.cedula, telefono: d.telefono, rol: 'estudiante', activo: false, vence: null };
      await enviarPago(d, archivo);
      await kv.set('perfil', ctx.perfil);
      return ctx.navegar('#/pago');
    }
    let { data, error } = await supa.auth.signUp({ email: d.correo, password: d.clave, options: { data: { nombre: d.nombre } } });
    if (error && /registered/i.test(error.message)) ({ data, error } = await supa.auth.signInWithPassword({ email: d.correo, password: d.clave }));
    if (error) throw new Error(error.message === 'Invalid login credentials' ? 'Ese correo ya tiene cuenta con otra contraseña. Ingresa o recupera tu contraseña.' : error.message);
    if (!data.session) throw new Error('Revisa tu correo para confirmar la cuenta y luego ingresa para subir tu comprobante.');
    const r = await supa.rpc('solicitar_acceso', { p_nombre: d.nombre, p_carrera: d.carrera, p_cedula: d.cedula, p_telefono: d.telefono });
    if (r.error) throw new Error(r.error.message);
    ctx.perfil = r.data; await kv.set('perfil', ctx.perfil);
    if (ctx.cuentaActiva()) { iniciarSync(); toast('Tu cuenta ya estaba activa'); return ctx.navegar('#/inicio'); }
    await enviarPago(d, archivo);
    toast('Solicitud enviada');
    ctx.navegar('#/pago');
  },
  async recargarPerfil() {
    if (modoLocal) { ctx.perfil = (await kv.get('perfil')) || ctx.perfil; return; }
    await cargarPerfilRemoto();
    if (ctx.cuentaActiva()) iniciarSync();
  },
  async guardarPerfil(cambios) {
    const permitidos = ['nombre', 'cedula', 'telefono', 'registro_profesional', 'unidad_salud', 'distrito', 'provincia', 'canton', 'fecha_inicio', 'fecha_fin'];
    const limpio = Object.fromEntries(permitidos.filter((k) => k in cambios).map((k) => [k, cambios[k] === '' ? null : cambios[k]]));
    ctx.perfil = { ...ctx.perfil, ...limpio };
    await kv.set('perfil', ctx.perfil);
    await kv.set('perfilPendiente', limpio);
    await subirPerfilPendiente();
  },
  async cerrarSesion() {
    if (!confirm('¿Cerrar sesión? Los datos que aún no se hayan subido se perderán de este dispositivo.')) return;
    if (supa) { await sincronizar(); await supa.auth.signOut(); }
    await borrarTodoLocal();
    ctx.perfil = null;
    location.hash = '#/portada';
    location.reload();
  },
  async reportarError(texto) {
    await registrarError({ origen: 'reporte', mensaje: texto });
    toast(navigator.onLine ? 'Gracias, reporte enviado' : 'Guardado: se enviará cuando tengas internet');
  },
  async enviarSugerencia(texto) {
    if (supa && navigator.onLine) {
      const { error } = await supa.from('sugerencias').insert({ texto });
      if (!error) return toast('¡Gracias! Lo tomaremos en cuenta');
    }
    const l = (await kv.get('sugerencias')) || []; l.push(texto); await kv.set('sugerencias', l);
    toast('Guardado: se enviará cuando tengas internet');
  },
  puedeInstalar: () => !!deferredPrompt,
  async instalar() {
    if (!deferredPrompt) return ctx.navegar('#/instalar');
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    deferredPrompt = null;
    if (outcome === 'accepted') toast('¡Rural360 instalada!');
  },
};

async function cargarPerfilRemoto() {
  const { data: { session } } = await supa.auth.getSession();
  if (!session) return;
  const { data, error } = await supa.from('perfiles').select('*').eq('id', session.user.id).maybeSingle();
  if (error) return;               // sin señal u otro problema: seguimos con el perfil guardado
  ctx.perfil = data;
  if (data) {
    await kv.set('perfil', data);
    supa.from('perfiles').update({ ultimo_acceso: new Date().toISOString(), version_app: cfg.VERSION }).eq('id', data.id).then(() => {});
    if (data.ajustes?.cambiar_clave) pedirClaveNueva(true);
  }
}

// Crear una contraseña propia (después de una temporal del docente o del correo de recuperación)
let pidiendoClave = false;
export function pedirClaveNueva(temporal = false) {
  if (pidiendoClave) return; pidiendoClave = true;
  modal(`<h2>🔑 Crea tu contraseña</h2>
    <p class="peq">${temporal ? 'Entraste con una contraseña temporal de tu docente. Crea una tuya para seguir.' : 'Escribe tu nueva contraseña.'}</p>
    <form class="form" id="fclave">
      <label>Nueva contraseña (mínimo 8)<input name="a" type="password" minlength="8" required autocomplete="new-password"></label>
      <label>Repítela<input name="b" type="password" minlength="8" required autocomplete="new-password"></label>
      <button class="btn btn-cta">Guardar mi contraseña</button>
    </form>`, {
    onMount: (m, cerrar) => {
      ojosClave(m);
      const f = m.querySelector('#fclave');
      m.parentElement.addEventListener('click', (e) => { if (e.target === m.parentElement) pidiendoClave = false; });
      f.onsubmit = async (e) => {
        e.preventDefault();
        if (f.a.value !== f.b.value) return toast('Las contraseñas no coinciden', 'error');
        const btn = f.querySelector('button'); btn.disabled = true;
        const { error } = await supa.auth.updateUser({ password: f.a.value });
        if (error) { btn.disabled = false; return toast(/same|different/i.test(error.message) ? 'Usa una contraseña distinta a la temporal' : error.message, 'error'); }
        if (ctx.perfil?.ajustes?.cambiar_clave) {
          const ajustes = { ...ctx.perfil.ajustes }; delete ajustes.cambiar_clave;
          await supa.from('perfiles').update({ ajustes }).eq('id', ctx.perfil.id);
          ctx.perfil.ajustes = ajustes; await kv.set('perfil', ctx.perfil);
        }
        pidiendoClave = false; cerrar(); toast('Listo: tu contraseña quedó guardada');
      };
    },
  });
}

async function subirPerfilPendiente() {
  if (!supa || !navigator.onLine || !ctx.perfil) return;
  const pend = await kv.get('perfilPendiente');
  if (!pend) return;
  const { error } = await supa.from('perfiles').update(pend).eq('id', ctx.perfil.id);
  if (!error) await kv.del('perfilPendiente');
}

async function enviarSugerenciasPendientes() {
  if (!supa || !navigator.onLine) return;
  const l = (await kv.get('sugerencias')) || [];
  if (!l.length) return;
  const { error } = await supa.from('sugerencias').insert(l.map((texto) => ({ texto })));
  if (!error) await kv.set('sugerencias', []);
}

async function cargarAvisos() {
  if (!supa || !navigator.onLine || !ctx.perfil) return;
  const { data } = await supa.from('avisos').select('*').order('created_at', { ascending: false }).limit(10);
  if (!data) return;
  const p = ctx.perfil;
  const mios = data.filter((a) => (!a.carrera || a.carrera === p.carrera) && (!a.cohorte_id || a.cohorte_id === p.cohorte_id));
  await kv.set('avisos', mios);
  notificarAvisosNuevos(mios).catch(() => {});
  if (ctx.cuentaActiva()) cargarSesiones().then(() => programarAvisos(1000)).catch(() => {});
}
// Al volver a la app (estaba en segundo plano): revisar avisos y cronograma, como máximo cada 2 min
let ultimaRevision = 0;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || Date.now() - ultimaRevision < 120e3) return;
  ultimaRevision = Date.now(); cargarAvisos().catch(() => {});
});
navigator.serviceWorker?.addEventListener?.('message', (e) => { if (e.data?.tipo === 'ir' && /^#\//.test(e.data.ruta || '')) location.hash = e.data.ruta; });

// ───────── Navegación ─────────
const PUBLICAS = { portada: V.vistaPortada, ingresar: V.vistaIngresar, registro: V.vistaRegistro, 'crear-cuenta': vistaCrearCuenta };
const PRIVADAS = {
  inicio: V.vistaInicio, pacientes: V.vistaPacientes, paciente: V.vistaPaciente, 'paciente-nuevo': V.vistaPacienteForm,
  agenda: V.vistaAgenda, 'cita-nueva': V.vistaCitaForm, bitacora: V.vistaBitacora, produccion: V.vistaProduccion,
  herramientas: V.vistaHerramientas, perfil: V.vistaPerfil, mas: V.vistaMas, reportar: V.vistaReportar,
  novedades: V.vistaNovedades, admin: vistaAdmin, instalar: V.vistaInstalar,
  peldi: PE.vistaPeldi, seguimiento: PE.vistaSeguimiento, alertas: PE.vistaAlertas, vacunas: PE.vistaVacunas, calc: PE.vistaCalc,
  plantillas: CO.vistaPlantillas, plantilla: CO.vistaPlantilla, checklist: CO.vistaChecklist, asis: CO.vistaAsis,
  scoremama: OB.vistaScoreMama, claves: OB.vistaClaves, crecimiento: vistaCrecimiento, cie10: vistaCie10, documentos: vistaDocumentos, doc: vistaDoc,
  escalas: vistaEscalas, escala: vistaEscala, programas: PE.vistaProgramas, aiepi: vistaAIEPI, clases: vistaClases, clase: vistaClase, cronograma: vistaCronograma, examen: vistaExamen, simulacros: vistaSimulacros, biblioteca: vistaBiblioteca,
  inmuno: vistaInmuno, enfermeria: vistaEnfermeria, odonto: vistaOdonto, urgencias: vistaUrgencias, hearts: vistaHearts, vademecum: vistaVademecum, turnos: vistaTurnos, informes: vistaInformes, matrices: vistaMatrices, mapa: vistaMapa, tramites: vistaTramites, hojas: vistaHojas, formularios: vistaFormularios, formulario: vistaFormulario, 'inicio-rural': vistaInicioRural, pago: vistaPago, 'nota-voz': vistaNotaVoz,
};
const ESCRITURA = new Set(['paciente-nuevo', 'cita-nueva']);
window.addEventListener('rural360:cambio', () => programarAvisos());
const ICO = {
  inicio: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/>',
  pacientes: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.6 3.3-5.5 6.5-5.5s5.9 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8"/><path d="M18 14.8c1.9.7 3.1 2.4 3.5 5.2"/>',
  agenda: '<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/><path d="M7.5 13.5h2M11 13.5h2M14.5 13.5h2M7.5 17h2M11 17h2"/>',
  clases: '<rect x="2.5" y="4.5" width="19" height="15" rx="3"/><path d="M10 9v6l5-3z"/>',
  herramientas: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.8"/><path d="M17 13.5v7M13.5 17h7"/>',
  mas: '<path d="M4 7h16M4 12h16M4 17h16"/>',
};
const NAV = [['inicio', 'Inicio'], ['pacientes', 'Pacientes'], ['agenda', 'Agenda'], ['clases', 'Clases'], ['herramientas', 'Herramientas'], ['mas', 'Más']];

function shell() {
  if (document.getElementById('main')) return document.getElementById('main');
  app.innerHTML = `
  <header class="top">
    <button type="button" class="top-atras" id="top-atras" aria-label="Regresar"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg><span id="top-atras-txt">Atrás</span></button>
    <a href="#/inicio" class="top-marca" aria-label="Rural360 Meducators, inicio"><img src="/assets/meducators-mark-blanco.png" alt="Meducators" width="62" height="32"><i class="sep"></i><span>Rural360</span></a>
    <span class="top-der">${ctx.perfil?.rol === 'admin' ? '<a href="#/admin" class="top-docente">🎓 Docente</a>' : ''}<span id="sync-dot" class="sync-dot" title="Estado de respaldo"></span></span>
  </header>
  <div id="banner-cuenta"></div>
  <main id="main" tabindex="-1"></main>
  <nav class="bottom">${NAV.map(([r, t]) => `<a href="#/${r}" data-r="${r}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICO[r]}</svg>${t}</a>`).join('')}</nav>`;
  conDictado(document.getElementById('main'));
  return document.getElementById('main');
}

let renderId = 0;
async function render() {
  const id = ++renderId;
  const [ruta, qs] = (location.hash.replace(/^#\/?/, '') || '').split('?');
  const params = new URLSearchParams(qs || '');
  if (!ctx.perfil) {
    const vista = PUBLICAS[ruta] || V.vistaPortada;
    if (!PUBLICAS[ruta] && ruta !== 'portada') history.replaceState(null, '', '#/portada');
    app.innerHTML = '<div id="pub"></div>';
    return vista(app.firstChild, ctx, params);
  }
  if (ctx.enRevision()) {   // cuenta creada, esperando que el docente revise el pago
    document.getElementById('main') && (app.innerHTML = '');
    if (ruta !== 'pago') history.replaceState(null, '', '#/pago');
    app.innerHTML = '<div id="pub"></div>';
    return vistaPago(app.firstChild, ctx);
  }
  if (PUBLICAS[ruta] || !PRIVADAS[ruta]) return ctx.navegar('#/inicio', true);
  const main = shell();
  document.querySelectorAll('.bottom a').forEach((a) => a.classList.toggle('on', a.dataset.r === ruta || ((ruta === 'clase' || ruta === 'cronograma' || ruta === 'examen' || ruta === 'biblioteca') && a.dataset.r === 'clases') || ((ruta === 'paciente' || ruta === 'seguimiento') && a.dataset.r === 'pacientes') || (ruta === 'cita-nueva' && a.dataset.r === 'agenda')));
  document.body.classList.toggle('nf-modo', ruta === 'clases' || ruta === 'clase');
  const banner = document.getElementById('banner-cuenta');
  banner.innerHTML = ctx.cuentaActiva() ? '' : `<div class="banner-vencida">Tu cuenta está vencida o suspendida: puedes ver y exportar tus datos, pero no agregar nuevos. <a href="#/pago">Renovar con tu comprobante</a></div>`;
  if (!ctx.cuentaActiva() && ESCRITURA.has(ruta)) return ctx.navegar('#/inicio', true);
  try {
    await PRIVADAS[ruta](main, ctx, params);
  } catch (e) {
    registrarError({ origen: 'auto', mensaje: `Vista ${ruta}: ${e.message}`, detalle: String(e.stack || '').slice(0, 4000) });
    main.innerHTML = `<div class="vacio"><div class="vacio-ico">😵</div><p>Algo falló en esta pantalla. Ya avisamos al equipo.</p><a class="btn btn-sm" href="#/inicio">Ir al inicio</a></div>`;
  }
  if (id !== renderId) return;
  ponerAtras(ruta, main);
  if (ctx.cuentaActiva()) pedirPlaza(ctx);   // datos de la plaza rural: obligatorios para estudiantes
  if (ruta === 'inicio') {
    const avisos = (await kv.get('avisos')) || [];
    const vistos = (await kv.get('avisosVistos')) || [];
    const a = avisos.find((x) => !vistos.includes(x.id));
    if (a) {
      const div = document.createElement('div');
      div.className = 'card aviso-docente';
      div.innerHTML = `<b>${/^\p{Extended_Pictographic}/u.test(a.titulo) ? '' : '📣 '}${esc(a.titulo)}</b><p>${esc(a.cuerpo || '')}</p>${/^#\/[\w-]+(\?[\w=&-]*)?$/.test(a.ruta || '') ? `<a class="btn btn-sm" href="${a.ruta}">Ver →</a> ` : ''}<small>${fmtFecha(a.created_at.slice(0, 10))}</small><button aria-label="Cerrar">✕</button>`;
      div.querySelector('button').onclick = async () => { await kv.set('avisosVistos', [...vistos, a.id]); div.remove(); };
      div.querySelector('a')?.addEventListener('click', () => kv.set('avisosVistos', [...vistos, a.id]));
      main.prepend(div);
    }
  }
  registrarUso(ruta);
  if (!params.toString()) main.scrollTo?.(0, 0), window.scrollTo(0, 0);
}
window.addEventListener('hashchange', render);

// ───────── Regresar: flecha arriba a la izquierda, botón atrás de Android y deslizar desde el borde ─────────
const RAICES = new Set(NAV.map(([r]) => r));
let destinoAtras = null;
const pila = [];   // pantallas visitadas: { h, t }
const PADRES = { seguimiento: '#/pacientes', paciente: '#/pacientes', 'paciente-nuevo': '#/pacientes', 'cita-nueva': '#/agenda',
  peldi: '#/herramientas', alertas: '#/inicio', vacunas: '#/herramientas', calc: '#/herramientas', plantillas: '#/herramientas', plantilla: '#/plantillas',
  checklist: '#/herramientas', crecimiento: '#/herramientas', cie10: '#/herramientas', documentos: '#/herramientas', doc: '#/documentos', escalas: '#/herramientas', programas: '#/herramientas', aiepi: '#/herramientas', inmuno: '#/herramientas', enfermeria: '#/herramientas', odonto: '#/herramientas', urgencias: '#/herramientas', hearts: '#/herramientas', vademecum: '#/herramientas', turnos: '#/herramientas', informes: '#/herramientas', matrices: '#/herramientas', mapa: '#/herramientas', tramites: '#/herramientas', hojas: '#/herramientas', formularios: '#/herramientas', formulario: '#/formularios', 'inicio-rural': '#/herramientas', pago: '#/mas', 'nota-voz': '#/herramientas', clase: '#/clases', cronograma: '#/clases', examen: '#/clases', simulacros: '#/herramientas', biblioteca: '#/clases', escala: '#/escalas', asis: '#/herramientas', claves: '#/herramientas', scoremama: '#/claves', bitacora: '#/mas', produccion: '#/mas',
  perfil: '#/mas', reportar: '#/mas', novedades: '#/mas', admin: '#/mas', instalar: '#/mas' };
const NOMBRES = { '#/pacientes': 'Pacientes', '#/agenda': 'Agenda', '#/herramientas': 'Herramientas', '#/inicio': 'Inicio', '#/mas': 'Más', '#/plantillas': 'Plantillas', '#/claves': 'Emergencias', '#/escalas': 'Escalas', '#/clases': 'Clases' };
function ponerAtras(ruta, main) {
  const top = document.querySelector('.top');
  if (!top) return;
  const h = location.hash, titulo = NAV.find(([r]) => r === ruta)?.[2] || (main.querySelector('h1')?.textContent || '').replace(/^[^\wÁÉÍÓÚÑáéíóúñ]+/u, '').trim();
  if (RAICES.has(ruta)) pila.length = 0;
  if (reemplazo && pila.length) pila[pila.length - 1] = { h, t: titulo };
  else if (pila.length > 1 && pila[pila.length - 2].h === h) pila.pop();
  else if (pila.length && /^#\/(paciente-nuevo|cita-nueva)/.test(pila[pila.length - 1].h)) { pila.pop(); if (pila.length && pila[pila.length - 1].h === h) pila[pila.length - 1].t = titulo; else pila.push({ h, t: titulo }); }   // tras guardar un formulario no se regresa a él
  else if (!pila.length || pila[pila.length - 1].h !== h) pila.push({ h, t: titulo });
  else pila[pila.length - 1].t = titulo;
  reemplazo = false;
  const raiz = RAICES.has(ruta);
  top.classList.toggle('con-atras', !raiz);
  if (raiz) { destinoAtras = null; return; }
  const v = main.querySelector('.volver');
  const previa = pila.length > 1 ? pila[pila.length - 2] : null;
  destinoAtras = previa ? previa.h : (v?.getAttribute('href') || PADRES[ruta] || '#/inicio');
  const txt = (previa?.t || v?.textContent || NOMBRES[destinoAtras] || 'Atrás').replace(/^\s*←\s*/, '').trim() || 'Atrás';
  document.getElementById('top-atras-txt').textContent = txt.length > 28 ? txt.slice(0, 27) + '…' : txt;
}
function atras() {
  if (document.querySelector('.modal-wrap')) return document.querySelector('.modal-wrap').remove();
  if (!destinoAtras) return false;
  if (pila.length > 1) pila.pop();
  ctx.navegar(destinoAtras, true);
  return true;
}
document.addEventListener('click', (e) => { if (e.target.closest('#top-atras')) atras(); });
// Deslizar desde el borde izquierdo (como en iPhone): aparece una flecha que sigue el dedo
let toque = null, guia = null;
const UMBRAL = 72;
function guiaAtras() {
  if (!guia) { guia = document.createElement('div'); guia.className = 'swipe-atras'; guia.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>'; document.body.appendChild(guia); }
  return guia;
}
document.addEventListener('touchstart', (e) => {
  const t = e.touches[0];
  toque = (t.clientX < 30 && (destinoAtras || document.querySelector('.modal-wrap'))) ? { x: t.clientX, y: t.clientY, dx: 0 } : null;
}, { passive: true });
document.addEventListener('touchmove', (e) => {
  if (!toque) return;
  const t = e.touches[0];
  toque.dx = t.clientX - toque.x;
  if (Math.abs(t.clientY - toque.y) > 70) { toque = null; if (guia) guia.style.cssText = ''; return; }
  const g = guiaAtras(), k = Math.max(0, Math.min(1, toque.dx / UMBRAL));
  g.style.cssText = `top:${t.clientY - 24}px;transform:translateX(${Math.round(k * 64) - 52}px) scale(${.7 + k * .3});opacity:${k};`;
  g.classList.toggle('listo', k >= 1);
}, { passive: true });
document.addEventListener('touchend', () => {
  if (guia) { guia.style.cssText = ''; guia.classList.remove('listo'); }
  if (toque && toque.dx >= UMBRAL) atras();
  toque = null;
}, { passive: true });
document.addEventListener('touchcancel', () => { toque = null; if (guia) guia.style.cssText = ''; }, { passive: true });
// Teclado / navegador: Alt+← o Esc (fuera de un campo) también regresan
document.addEventListener('keydown', (e) => {
  if (e.altKey && e.key === 'ArrowLeft') { if (atras()) e.preventDefault(); }
  else if (e.key === 'Escape' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) atras();
});
window.addEventListener('rural360:sync', (e) => {
  const d = document.getElementById('sync-dot');
  if (!d) return;
  const s = e.detail;
  d.className = 'sync-dot ' + (modoLocal ? 'local' : !navigator.onLine ? 'offline' : s.error ? 'error' : s.pendientes ? 'pend' : 'ok');
  d.title = modoLocal ? 'Modo de prueba: solo en este dispositivo' : !navigator.onLine ? `Sin internet · ${s.pendientes} pendiente(s)` : s.error ? 'Error al sincronizar' : s.pendientes ? `${s.pendientes} pendiente(s)` : 'Todo respaldado';
});
window.addEventListener('online', () => { subirPerfilPendiente(); enviarSugerenciasPendientes(); enviarPendientesAdmin(); cargarAvisos(); if (ctx.perfil) cargarCatalogo().catch(() => {}); });

// ───────── Instalación y actualizaciones ─────────
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; });
window.addEventListener('appinstalled', () => { deferredPrompt = null; });

// ───────── App nativa (iPhone / Android con Capacitor) ─────────
const NATIVO = !!window.Capacitor?.isNativePlatform?.();
if (NATIVO) {
  escucharToques();
  const P = window.Capacitor.Plugins || {};
  document.documentElement.classList.add('nativo');
  P.StatusBar?.setStyle?.({ style: 'DARK' }).catch(() => {});
  P.StatusBar?.setBackgroundColor?.({ color: '#003D8F' }).catch(() => {});
  setTimeout(() => P.SplashScreen?.hide?.().catch(() => {}), 300);
  // Botón "atrás" de Android: vuelve a la pantalla anterior; en el inicio, minimiza la app
  P.App?.addListener?.('backButton', () => {
    const r = location.hash.replace(/^#\/?/, '').split('?')[0];
    if (document.querySelector('.modal-wrap')) return document.querySelector('.modal-wrap').remove();
    if (!r || r === 'inicio' || r === 'portada') P.App.minimizeApp?.().catch(() => P.App.exitApp());
    else if (!atras()) ctx.navegar('#/inicio');
  });
  // Al volver a la app, sincronizar
  P.App?.addListener?.('appStateChange', ({ isActive }) => { if (isActive) sincronizar(); });
}

if ('serviceWorker' in navigator && !NATIVO) {
  navigator.serviceWorker.register('/sw.js').then((reg) => {
    const avisar = (w) => {
      const b = document.getElementById('update-banner');
      b.hidden = false;
      document.getElementById('update-btn').onclick = () => w.postMessage('SKIP_WAITING');
    };
    if (!reg) return;
    if (reg.waiting && navigator.serviceWorker.controller) avisar(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) avisar(w); });
    });
    setInterval(() => reg.update(), 30 * 60_000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update(); });
  });
  let recargando = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!recargando) { recargando = true; location.reload(); } });
}

// ───────── Arranque ─────────
(async function iniciar() {
  // Pide al navegador no borrar los datos locales (Safari en iPhone los borra tras días sin uso si no se pide)
  navigator.storage?.persist?.().catch(() => {});
  ctx.perfil = (await kv.get('perfil')) || null;
  if (supa) {
    const { data: { session } } = await supa.auth.getSession();
    if (session) {
      if (navigator.onLine) await cargarPerfilRemoto();
      if (ctx.perfil) { iniciarSync(); subirPerfilPendiente(); enviarSugerenciasPendientes(); enviarPendientesAdmin(); cargarAvisos(); cargarCatalogo().catch(() => {}); }
    } else if (ctx.perfil && ctx.perfil.id !== 'local') {
      ctx.perfil = null;        // sesión expirada: pedir ingresar de nuevo (los datos locales siguen ahí)
    }
    supa.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') pedirClaveNueva(false); });
  } else if (ctx.perfil) {
    iniciarSync();
  }
  render();
  if (ctx.perfil) programarAvisos(8000);
  mudanzaYTraspaso();
})();

// Cambio de dominio: en el viejo prepara y lleva al nuevo; en el nuevo devuelve lo que se guardó al mudarse
function mudanzaYTraspaso() {
  recibirTraspaso().then((n) => { if (n) { toast(`Recuperamos ${n} dato(s) de tu celular (informes, borradores, favoritos)`); render(); } }).catch(() => {});
  mudarDesdeViejo().catch(() => {});
}
