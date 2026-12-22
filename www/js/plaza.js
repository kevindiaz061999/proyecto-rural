// Pide a cada estudiante completar los datos de su plaza rural (obligatorio hasta llenarlos).
import { PROVINCIAS } from './catalog.js';
import { esc, toast, formData } from './ui.js';

const OBLIG = ['provincia', 'canton', 'distrito', 'unidad_salud', 'fecha_inicio', 'fecha_fin'];
export const plazaIncompleta = (p) => !!p && p.rol !== 'admin' && OBLIG.some((k) => !String(p[k] || '').trim());

const finSugerido = (ini) => { if (!ini) return ''; const d = new Date(ini + 'T12:00:00'); d.setFullYear(d.getFullYear() + 1); d.setDate(d.getDate() - 1); return d.toISOString().slice(0, 10); };

export function pedirPlaza(ctx) {
  if (!plazaIncompleta(ctx.perfil) || document.querySelector('.plaza-wrap')) return;
  const p = ctx.perfil;
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap plaza-wrap';
  wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="plaza-tit">
    <h2 id="plaza-tit">📍 Actualiza tu plaza rural</h2>
    <p class="muted">Tu docente necesita saber dónde estás haciendo tu rural. Llénalo una sola vez; luego puedes cambiarlo en <b>Más → Mi perfil</b>.</p>
    <form class="form">
      <label>Dirección Provincial de Salud (provincia)<select name="provincia" required><option value="">Elige tu provincia</option>${PROVINCIAS.map((x) => `<option ${p.provincia === x ? 'selected' : ''}>${x}</option>`).join('')}${p.provincia && !PROVINCIAS.includes(p.provincia) ? `<option selected>${esc(p.provincia)}</option>` : ''}</select></label>
      <label>Cantón<input name="canton" required value="${esc(p.canton || '')}" placeholder="Ej. Chone"></label>
      <label>Oficina Técnica (distrito)<input name="distrito" required value="${esc(p.distrito || '')}" placeholder="Ej. 13D07"></label>
      <label>Unidad de salud<input name="unidad_salud" required value="${esc(p.unidad_salud || '')}" placeholder="Ej. Centro de Salud Tipo A San Pedro"></label>
      <div class="dos"><label>Inicio del rural<input name="fecha_inicio" type="date" required value="${esc(p.fecha_inicio || '')}"></label>
        <label>Fin del rural<input name="fecha_fin" type="date" required value="${esc(p.fecha_fin || finSugerido(p.fecha_inicio))}"></label></div>
      <button class="btn">Guardar mi plaza</button>
    </form></div>`;
  document.body.appendChild(wrap);
  const f = wrap.querySelector('form');
  f.fecha_inicio.addEventListener('change', () => { if (!f.fecha_fin.value) f.fecha_fin.value = finSugerido(f.fecha_inicio.value); });
  f.onsubmit = async (e) => {
    e.preventDefault(); const d = formData(f);
    if (OBLIG.some((k) => !d[k])) return toast('Completa todos los campos', 'error');
    if (d.fecha_fin <= d.fecha_inicio) return toast('La fecha de fin debe ser posterior al inicio', 'error');
    const b = f.querySelector('button.btn'); b.disabled = true; b.textContent = 'Guardando…';
    try { await ctx.guardarPerfil(d); wrap.remove(); toast('¡Gracias! Tu plaza quedó guardada'); }
    catch (er) { b.disabled = false; b.textContent = 'Guardar mi plaza'; toast('No se pudo guardar: ' + er.message, 'error'); }
  };
}
