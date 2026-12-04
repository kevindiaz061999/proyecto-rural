// Utilidades de interfaz
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function toast(msg, tipo = 'ok') {
  const t = document.getElementById('toast');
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
      const r = await P.Filesystem.writeFile({ path: nombre, data: contenido, directory: 'CACHE', encoding: 'utf8' });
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
