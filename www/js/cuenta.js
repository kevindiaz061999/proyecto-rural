// Cuenta del estudiante: crear cuenta subiendo el comprobante de pago, esperar la habilitación y renovar.
// El docente revisa el comprobante y el monto en el panel (pestaña Pagos) y habilita la cuenta a mano.
import { supa } from './sync.js';
import { kv } from './db.js';
import { CARRERAS } from './catalog.js';
import { esc, toast, hoyISO, fmtFecha, formData, ojosClave } from './ui.js';

const MEDIOS = { transferencia: 'Transferencia', deposito: 'Depósito', efectivo: 'Efectivo', otro: 'Otro' };
const ESTADO = { pendiente: '⏳ En revisión', aprobado: '✅ Aprobado', rechazado: '❌ Rechazado' };
export const dinero = (n) => `$${Number(n || 0).toLocaleString('es-EC', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Datos para depositar que configura el docente (tabla config, clave "pago")
export async function datosPago() {
  if (!supa) return (await kv.get('config:pago')) || {};
  try {
    const { data } = await supa.from('config').select('valor').eq('clave', 'pago').maybeSingle();
    if (data?.valor) { await kv.set('config:pago', data.valor); return data.valor; }
  } catch { /* sin señal */ }
  return (await kv.get('config:pago')) || {};
}
const bloqueDatos = (c) => c?.texto ? `<div class="card pago-datos"><b>Datos para tu pago</b><p>${esc(c.texto).replace(/\n/g, '<br>')}</p>${c.valor ? `<p>Valor del curso: <b>${dinero(c.valor)}</b></p>` : ''}</div>` : '';

// Reduce fotos grandes (las de celular pesan 3–8 MB) a JPEG de 1600 px
export async function prepararArchivo(file) {
  if (!file) throw new Error('Adjunta la foto o el PDF del comprobante');
  if (file.type === 'application/pdf') { if (file.size > 8e6) throw new Error('El PDF pesa más de 8 MB'); return { blob: file, ext: 'pdf', tipo: file.type }; }
  if (!/^image\//.test(file.type)) throw new Error('El comprobante debe ser una foto o un PDF');
  try {
    const img = await createImageBitmap(file);
    const k = Math.min(1, 1600 / Math.max(img.width, img.height));
    const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    const blob = await new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 0.82));
    if (blob) return { blob, ext: 'jpg', tipo: 'image/jpeg' };
  } catch { /* formato que el navegador no abre (p. ej. HEIC): se sube tal cual */ }
  if (file.size > 8e6) throw new Error('La foto pesa más de 8 MB');
  return { blob: file, ext: (file.name.split('.').pop() || 'jpg').toLowerCase(), tipo: file.type };
}

const camposPago = (c) => `
  <div class="dos"><label>Monto depositado (USD)<input name="monto" type="number" inputmode="decimal" step="0.01" min="1" required placeholder="${c?.valor ? Number(c.valor).toFixed(2) : '0.00'}"></label>
  <label>Fecha del pago<input name="fecha_pago" type="date" max="${hoyISO()}" value="${hoyISO()}" required></label></div>
  <div class="dos"><label>Medio<select name="medio">${Object.entries(MEDIOS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
  <label>Banco<input name="banco" placeholder="Ej. Pichincha"></label></div>
  <label>N.º de comprobante (opcional)<input name="referencia" autocomplete="off"></label>
  <label>Foto o PDF del comprobante<input name="archivo" type="file" accept="image/*,application/pdf" required></label>`;

// Sube el comprobante y registra el pago en revisión
export async function enviarPago(d, file) {
  const monto = Number(String(d.monto).replace(',', '.'));
  if (!(monto > 0)) throw new Error('Escribe el monto que depositaste');
  const arch = await prepararArchivo(file);
  if (!supa) {   // modo de prueba sin base de datos
    const lista = (await kv.get('pagosLocal')) || [];
    lista.unshift({ id: crypto.randomUUID(), monto, fecha_pago: d.fecha_pago, medio: d.medio, banco: d.banco, referencia: d.referencia, estado: 'pendiente', created_at: new Date().toISOString() });
    await kv.set('pagosLocal', lista); return;
  }
  const { data: { user } } = await supa.auth.getUser();
  const ruta = `${user.id}/${Date.now()}.${arch.ext}`;
  const up = await supa.storage.from('comprobantes').upload(ruta, arch.blob, { contentType: arch.tipo, upsert: false });
  if (up.error) throw new Error('No se pudo subir el comprobante: ' + up.error.message);
  const { error } = await supa.from('pagos').insert({ monto, fecha_pago: d.fecha_pago, medio: d.medio || null, banco: d.banco || null, referencia: d.referencia || null, comprobante: ruta });
  if (error) throw new Error(error.message);
}

export async function misPagos() {
  if (!supa) return (await kv.get('pagosLocal')) || [];
  const { data, error } = await supa.from('pagos').select('*').order('created_at', { ascending: false }).limit(20);
  if (error) throw error;
  return data;
}

// ───────── Crear cuenta (pública) ─────────
export async function vistaCrearCuenta(root, ctx) {
  const c = await datosPago();
  root.innerHTML = `
  <section class="acceso">
    <a href="#/portada" class="volver">← Volver</a>
    <img src="/assets/meducators.png" alt="Meducators · Educación en salud del futuro" width="170" class="acceso-logo">
    <h1>Crea tu cuenta</h1>
    <p class="sub">Registra tus datos y sube tu comprobante de pago. Meducators lo revisa y habilita tu cuenta.</p>
    ${ctx.modoLocal ? `<p class="aviso">Modo de prueba (sin base de datos): tu solicitud queda en este dispositivo.</p>` : ''}
    ${bloqueDatos(c)}
    <form id="f" class="form">
      <label>Nombre completo<input name="nombre" required autocomplete="name"></label>
      <div class="dos"><label>Cédula<input name="cedula" inputmode="numeric" maxlength="10" required></label>
      <label>Celular<input name="telefono" type="tel" required autocomplete="tel" placeholder="09…"></label></div>
      <fieldset><legend>Carrera</legend><div class="seg">
        ${Object.entries(CARRERAS).map(([k, v], i) => `<label><input type="radio" name="carrera" value="${k}" ${i === 0 ? 'checked' : ''}><span>${v.icono} ${v.nombre}</span></label>`).join('')}
      </div></fieldset>
      <label>Correo<input name="correo" type="email" required autocomplete="email"></label>
      <label>Contraseña (mínimo 8)<input name="clave" type="password" required minlength="8" autocomplete="new-password"></label>
      <h2 class="peq">Tu pago</h2>
      ${camposPago(c)}
      <label class="check"><input type="checkbox" name="acepto" required> Acepto usar la app solo con fines académicos y asistenciales, y proteger los datos de mis pacientes.</label>
      <button class="btn btn-grande btn-cta">Enviar solicitud</button>
    </form>
    <p class="pie">¿Ya tienes cuenta? <a href="#/ingresar">Ingresa</a> · <a href="#/registro">Tengo un código de acceso</a></p>
  </section>`;
  ojosClave(root);
  const f = root.querySelector('#f');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const d = formData(f), file = f.archivo.files[0];
    const b = f.querySelector('.btn-cta'); b.disabled = true; b.textContent = 'Enviando…';
    try { await ctx.crearCuenta(d, file); }
    catch (err) { toast(err.message, 'error'); b.disabled = false; b.textContent = 'Enviar solicitud'; }
  };
}

// ───────── Estado de la cuenta / pagar o renovar ─────────
export async function vistaPago(root, ctx) {
  const p = ctx.perfil || {};
  const activa = ctx.cuentaActiva();
  const [c, pagos] = await Promise.all([datosPago(), misPagos().catch(() => [])]);
  const pendiente = pagos.find((x) => x.estado === 'pendiente');
  const nueva = !p.vence && !activa;
  root.innerHTML = `
  <section class="${nueva ? 'acceso' : ''}">
    ${nueva ? `<img src="/assets/meducators.png" alt="Meducators" width="150" class="acceso-logo">` : ''}
    <h1>${activa ? 'Mi suscripción' : nueva ? 'Tu cuenta está en revisión' : 'Renueva tu cuenta'}</h1>
    ${activa ? `<p class="muted">Cuenta activa${p.vence ? ` hasta el <b>${fmtFecha(p.vence)}</b>` : ''}.</p>`
      : pendiente ? `<div class="card pago-estado"><b>Recibimos tu comprobante</b><p>Meducators lo está revisando. Cuando habiliten tu cuenta, toca “Ya me habilitaron”.</p></div>`
      : `<p class="muted">${nueva ? 'Sube tu comprobante de pago para que Meducators habilite tu cuenta.' : 'Tu cuenta venció o está suspendida: puedes ver y exportar tus datos. Para seguir registrando, sube tu comprobante de pago.'}</p>`}
    ${!activa ? `<div class="botones"><button class="btn ${pendiente ? 'btn-cta' : 'btn-borde'}" id="revisar">Ya me habilitaron</button>${nueva ? '<button class="btn btn-borde" id="salir">Cerrar sesión</button>' : ''}</div>` : ''}
    ${pagos.length ? `<section class="bloque"><h2 class="peq">Mis pagos</h2><ul class="lista">${pagos.map((x) => `<li class="fila-simple pago-it est-${x.estado}"><div><b>${dinero(x.monto)} · ${ESTADO[x.estado]}</b><span>${fmtFecha(x.fecha_pago)}${x.banco ? ' · ' + esc(x.banco) : ''}${x.referencia ? ' · N.º ' + esc(x.referencia) : ''}</span>${x.nota ? `<span>Observación: ${esc(x.nota)}</span>` : ''}</div></li>`).join('')}</ul></section>` : ''}
    ${!pendiente ? `<details class="card" ${activa ? '' : 'open'}><summary><b>${activa ? 'Subir un pago de renovación' : 'Subir comprobante'}</b></summary>
      ${bloqueDatos(c)}
      <form id="f" class="form" style="margin-top:.6rem">${camposPago(c)}<button class="btn btn-grande ${activa ? '' : 'btn-cta'}">Enviar comprobante</button></form></details>` : ''}
  </section>`;
  root.querySelector('#revisar')?.addEventListener('click', async () => {
    await ctx.recargarPerfil();
    if (ctx.cuentaActiva()) { toast('¡Tu cuenta está activa! Bienvenido/a a Rural360'); ctx.navegar('#/perfil'); }
    else toast('Todavía no está habilitada. Te avisaremos apenas la revisen.', 'aviso');
  });
  root.querySelector('#salir')?.addEventListener('click', () => ctx.cerrarSesion());
  const f = root.querySelector('#f');
  if (f) f.onsubmit = async (e) => {
    e.preventDefault();
    const b = f.querySelector('.btn'); b.disabled = true; b.textContent = 'Enviando…';
    try { await enviarPago(formData(f), f.archivo.files[0]); toast('Comprobante enviado'); vistaPago(root, ctx); }
    catch (err) { toast(err.message, 'error'); b.disabled = false; b.textContent = 'Enviar comprobante'; }
  };
}
