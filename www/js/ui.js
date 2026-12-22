// Utilidades de interfaz
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function toast(msg, tipo = 'ok') {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; t.className = 'show ' + tipo;
  clearTimeout(t._t); t._t = setTimeout(() => { t.className = ''; }, 2800);
}

export function modal(html, { onMount } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  const cerrar = () => wrap.remove();
  wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('[data-cerrar]')) cerrar(); });
  document.body.appendChild(wrap);
  onMount?.(wrap.querySelector('.modal'), cerrar);
  return cerrar;
}

export const hoyISO = () => fechaISO(new Date());
export function fechaISO(d) {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
export function parseFecha(iso) { // 'YYYY-MM-DD' en hora local
  if (!iso) return null;
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const MESES_LARGO = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
export function fmtFecha(v, conDia = false) {
  if (!v) return '';
  const d = v instanceof Date ? v : (v.length <= 10 ? parseFecha(v) : new Date(v));
  return `${conDia ? DIAS[d.getDay()] + ' ' : ''}${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}`;
}
export function fmtHora(v) {
  const d = new Date(v);
  return d.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' });
}
export function edad(fechaNac) {
  if (!fechaNac) return '';
  const n = parseFecha(fechaNac), h = new Date();
  let meses = (h.getFullYear() - n.getFullYear()) * 12 + (h.getMonth() - n.getMonth());
  if (h.getDate() < n.getDate()) meses--;
  if (meses < 0) return '';
  if (meses < 24) return `${meses} ${meses === 1 ? 'mes' : 'meses'}`;
  return `${Math.floor(meses / 12)} años`;
}

export function formData(form) {
  const o = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') {
      if (el.dataset.multi) { o[el.name] = o[el.name] || []; if (el.checked) o[el.name].push(el.value); }
      else o[el.name] = el.checked;
    } else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
    else o[el.name] = el.value.trim();
  }
  return o;
}

export async function descargar(nombre, contenido, tipo = 'application/json') {
  // App nativa: guarda el archivo y abre "Compartir" (Drive, WhatsApp, correo, Archivos…)
  const P = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins : null;
  if (P?.Filesystem && P?.Share) {
    try {
      const esBlob = contenido instanceof Blob;   // archivos binarios (Excel) van en base64
      const data = esBlob ? await new Promise((ok, mal) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1]); fr.onerror = mal; fr.readAsDataURL(contenido); }) : contenido;
      const r = await P.Filesystem.writeFile({ path: nombre, data, directory: 'CACHE', ...(esBlob ? {} : { encoding: 'utf8' }) });
      await P.Share.share({ title: nombre, url: r.uri, dialogTitle: 'Guardar o enviar ' + nombre });
    } catch (e) { if (!/cancel/i.test(e?.message || '')) toast('No se pudo exportar: ' + (e?.message || e), 'error'); }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function csv(filas) {
  if (!filas.length) return '';
  const cols = Object.keys(filas[0]);
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  return '﻿' + [cols.map(q).join(';'), ...filas.map((f) => cols.map((c) => q(f[c])).join(';'))].join('\n');
}

// Plataforma del dispositivo (para instrucciones de instalación)
export function plataforma() {
  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /android/i.test(ua);
  const nativo = !!window.Capacitor?.isNativePlatform?.();
  const instalada = nativo || window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const safari = ios && /safari/i.test(ua) && !/crios|fxios|edgios|opios/i.test(ua);
  return { ios, android, instalada, safari, nativo };
}

// Guarda/compartir un archivo binario (PDF): en la app nativa abre "Compartir"; en la web lo descarga
export async function compartirArchivo(nombre, blob) {
  const P = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins : null;
  if (P?.Filesystem && P?.Share) {
    try {
      const b64 = await new Promise((ok, mal) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = mal; r.readAsDataURL(blob); });
      const r = await P.Filesystem.writeFile({ path: nombre, data: b64, directory: 'CACHE' });
      await P.Share.share({ title: nombre, url: r.uri, dialogTitle: 'Enviar o imprimir ' + nombre });
    } catch (e) { if (!/cancel/i.test(e?.message || '')) toast('No se pudo compartir: ' + (e?.message || e), 'error'); }
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// Número a letras (para cantidades de la receta y días de reposo)
export function numeroALetras(n) {
  n = Math.floor(Number(n));
  if (!Number.isFinite(n) || n < 0) return '';
  const U = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte',
    'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
  const D = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
  const C = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];
  const menor100 = (x) => x < 30 ? U[x] : D[Math.floor(x / 10)] + (x % 10 ? ' y ' + U[x % 10] : '');
  const menor1000 = (x) => x === 100 ? 'cien' : x < 100 ? menor100(x) : C[Math.floor(x / 100)] + (x % 100 ? ' ' + menor100(x % 100) : '');
  if (n < 1000) return menor1000(n);
  if (n < 1000000) { const m = Math.floor(n / 1000), r = n % 1000; return (m === 1 ? 'mil' : menor1000(m).replace(/uno$/, 'un') + ' mil') + (r ? ' ' + menor1000(r) : ''); }
  return String(n);
}

// Botón 👁️ para ver lo que se escribe en los campos de contraseña (evita errores al tipear en el celular)
export function ojosClave(root) {
  root.querySelectorAll('input[type=password]').forEach((inp) => {
    if (inp._ojo) return; inp._ojo = true;
    const w = document.createElement('span'); w.className = 'clave-wrap';
    inp.parentNode.insertBefore(w, inp); w.appendChild(inp);
    inp.setAttribute('autocapitalize', 'none'); inp.setAttribute('autocorrect', 'off'); inp.setAttribute('spellcheck', 'false');
    const b = document.createElement('button'); b.type = 'button'; b.className = 'clave-ojo'; b.setAttribute('aria-label', 'Mostrar contraseña'); b.textContent = '👁️';
    b.onclick = () => { const ver = inp.type === 'password'; inp.type = ver ? 'text' : 'password'; b.textContent = ver ? '🙈' : '👁️'; b.setAttribute('aria-label', ver ? 'Ocultar contraseña' : 'Mostrar contraseña'); inp.focus(); };
    w.appendChild(b);
  });
}
