// Turnos y guardias: calendario mensual, turnos que se repiten, horas del mes, recordatorio en el celular y exportar al calendario (.ics).
import { listar, guardar, borrar } from './db.js';
import { registrarUso } from './sync.js';
import { esc, toast, hoyISO, fmtFecha, formData, descargar, MESES_LARGO, parseFecha, fechaISO } from './ui.js';
import { sumarDias } from './clinica.js';
import { programarAvisos } from './avisos.js';

export const TIPOS_TURNO = {
  turno: { t: 'Turno', i: '🏥', c: '#1A8FD1' }, guardia: { t: 'Guardia', i: '🌙', c: '#003D8F' }, extramural: { t: 'Extramural', i: '🚶', c: '#16A34A' },
  brigada: { t: 'Brigada', i: '🚐', c: '#006192' }, capacitacion: { t: 'Capacitación', i: '🎓', c: '#A16207' }, vacaciones: { t: 'Vacaciones', i: '🏖️', c: '#F58220' },
  permiso: { t: 'Permiso', i: '📄', c: '#6F7881' }, otro: { t: 'Otro', i: '📌', c: '#3F4850' },
};
const SIN_HORAS = ['vacaciones', 'permiso'];
export function horasTurno(t) {
  if (!t.inicio || !t.fin || SIN_HORAS.includes(t.tipo)) return 0;
  const [h1, m1] = t.inicio.split(':').map(Number), [h2, m2] = t.fin.split(':').map(Number);
  let min = (h2 * 60 + m2) - (h1 * 60 + m1);
  if (min <= 0) min += 24 * 60;   // cruza la medianoche (guardia nocturna)
  return min / 60;
}
// Fechas de una serie: cada N días o ciertos días de la semana (0 = domingo), desde..hasta (máx. 120 fechas)
export function fechasSerie(desde, hasta, { modo, cada, dias }) {
  const out = [];
  if (modo === 'cada') for (let f = desde; f <= hasta && out.length < 120; f = sumarDias(f, Math.max(1, cada))) out.push(f);
  else if (modo === 'semana') for (let f = desde; f <= hasta && out.length < 120; f = sumarDias(f, 1)) { if (dias.includes(parseFecha(f).getDay())) out.push(f); }
  else out.push(desde);
  return out;
}
export const activos = async () => (await listar('turnos')).filter((t) => !t.deleted);
export async function proximoTurno(hoy = hoyISO()) {
  return (await activos()).filter((t) => t.fecha >= hoy).sort((a, b) => (a.fecha + (a.inicio || '')).localeCompare(b.fecha + (b.inicio || '')))[0] || null;
}

export async function vistaTurnos(root, ctx, params) {
  registrarUso('turnos');
  const hoy = hoyISO();
  const mes = params.get('mes') || hoy.slice(0, 7);
  const sel = params.get('dia') || (mes === hoy.slice(0, 7) ? hoy : `${mes}-01`);
  const [y, m] = mes.split('-').map(Number);
  const otro = (n) => { const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  const todos = await activos();
  const delMes = todos.filter((t) => t.fecha.startsWith(mes));
  const porDia = {};
  for (const t of delMes) (porDia[t.fecha] ||= []).push(t);
  const horas = delMes.reduce((s, t) => s + horasTurno(t), 0);
  const guardias = delMes.filter((t) => t.tipo === 'guardia').length;
  const primero = new Date(y, m - 1, 1), dias = new Date(y, m, 0).getDate();
  const offset = (primero.getDay() + 6) % 7;   // semana desde lunes
  const proximos = todos.filter((t) => t.fecha >= hoy).sort((a, b) => (a.fecha + (a.inicio || '')).localeCompare(b.fecha + (b.inicio || ''))).slice(0, 5);
  const linea = (t) => `<li class="fila-simple tn-it" style="--c:${TIPOS_TURNO[t.tipo]?.c || '#475569'}"><span class="num">${TIPOS_TURNO[t.tipo]?.i || '📌'}</span>
      <div><b>${esc(TIPOS_TURNO[t.tipo]?.t || t.tipo)}${t.inicio ? ` · ${t.inicio}${t.fin ? '–' + t.fin : ''}` : ''}</b><span>${fmtFecha(t.fecha, true)}${t.lugar ? ' · ' + esc(t.lugar) : ''}${t.notas ? ' · ' + esc(t.notas) : ''}${horasTurno(t) ? ` · ${horasTurno(t)} h` : ''}</span></div>
      <button class="mini" data-del="${t.id}" aria-label="Eliminar">🗑</button></li>`;
  root.innerHTML = `
  <h1>🗓️ Turnos y guardias</h1>
  <div class="mes-nav"><button class="nav" data-mes="${otro(-1)}" aria-label="Mes anterior">‹</button><b>${MESES_LARGO[m - 1]} ${y}</b><button class="nav" data-mes="${otro(1)}" aria-label="Mes siguiente">›</button></div>
  <section class="stats tres">
    <div class="stat"><b>${delMes.filter((t) => !SIN_HORAS.includes(t.tipo)).length}</b><span>turnos</span></div>
    <div class="stat"><b>${guardias}</b><span>guardias</span></div>
    <div class="stat"><b>${Math.round(horas * 10) / 10}</b><span>horas</span></div>
  </section>
  <div class="tn-cal" role="grid">
    ${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d) => `<span class="tn-dow">${d}</span>`).join('')}
    ${'<span></span>'.repeat(offset)}
    ${Array.from({ length: dias }, (_, i) => { const f = `${mes}-${String(i + 1).padStart(2, '0')}`; const ts = porDia[f] || [];
      return `<button class="tn-dia ${f === hoy ? 'hoy' : ''} ${f === sel ? 'sel' : ''}" data-dia="${f}" aria-label="${fmtFecha(f, true)}${ts.length ? ': ' + ts.map((t) => TIPOS_TURNO[t.tipo]?.t).join(', ') : ''}"><span>${i + 1}</span><i>${ts.slice(0, 3).map((t) => `<b style="background:${TIPOS_TURNO[t.tipo]?.c}"></b>`).join('')}</i></button>`; }).join('')}
  </div>
  <section class="bloque"><h2 class="peq">${fmtFecha(sel, true)}</h2>
    ${porDia[sel]?.length ? `<ul class="lista">${porDia[sel].map(linea).join('')}</ul>` : '<p class="muted">Sin turnos este día.</p>'}</section>
  <details class="card" ${todos.length ? '' : 'open'} id="nuevo"><summary><b>＋ Agregar turno</b></summary>
    <form id="f" class="form">
      <div class="chips">${Object.entries(TIPOS_TURNO).map(([k, v], i) => `<label class="chip-radio"><input type="radio" name="tipo" value="${k}" ${i === 0 ? 'checked' : ''}><span>${v.i} ${v.t}</span></label>`).join('')}</div>
      <label>Fecha<input type="date" name="fecha" value="${sel}" required></label>
      <div class="dos"><label>Desde<input type="time" name="inicio" value="08:00"></label><label>Hasta<input type="time" name="fin" value="16:00"></label></div>
      <label>Lugar<input name="lugar" placeholder="Centro de salud, comunidad…"></label>
      <label>Notas<input name="notas" placeholder="Con quién, qué llevar…"></label>
      <label>Repetir<select name="modo"><option value="no">No se repite</option><option value="cada">Cada cierto número de días</option><option value="semana">Ciertos días de la semana</option></select></label>
      <div id="rep" class="form" style="display:none">
        <div id="rep-cada" class="dos"><label>Cada (días)<input name="cada" type="number" min="1" max="60" value="4" inputmode="numeric"></label></div>
        <div id="rep-sem" class="chips">${['D', 'L', 'M', 'M', 'J', 'V', 'S'].map((d, i) => `<label class="chip-radio"><input type="checkbox" name="d${i}"><span>${d}</span></label>`).join('')}</div>
        <label>Hasta<input type="date" name="hasta" value="${sumarDias(sel, 30)}"></label>
      </div>
      <button class="btn">Guardar</button>
    </form></details>
  ${proximos.length ? `<section class="bloque"><h2 class="peq">Próximos</h2><ul class="lista">${proximos.map(linea).join('')}</ul></section>` : ''}
  <div class="dos"><button class="btn btn-borde" id="ics">📆 Pasar a mi calendario</button><button class="btn btn-borde" id="bit">📝 Llevar el mes a la bitácora</button></div>
  <p class="muted peq">En la app instalada del celular recibes un aviso la noche anterior (19:00) y una hora antes de cada turno. "Pasar a mi calendario" descarga un archivo .ics que se abre con Google Calendar o el calendario del iPhone.</p>`;

  const ir = (h) => ctx.navegar(h, true);
  root.querySelectorAll('[data-mes]').forEach((b) => b.onclick = () => ir(`#/turnos?mes=${b.dataset.mes}`));
  root.querySelectorAll('[data-dia]').forEach((b) => b.onclick = () => ir(`#/turnos?mes=${mes}&dia=${b.dataset.dia}`));
  root.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => { if (!confirm('¿Eliminar este turno?')) return; await borrar('turnos', b.dataset.del); programarAvisos(500); vistaTurnos(root, ctx, params); });
  const f = root.querySelector('#f'), rep = root.querySelector('#rep');
  const ver = (el, si) => { el.style.display = si ? '' : 'none'; };
  const modo = () => { const v = f.modo.value; ver(rep, v !== 'no'); ver(root.querySelector('#rep-cada'), v === 'cada'); ver(root.querySelector('#rep-sem'), v === 'semana'); };
  f.modo.addEventListener('change', modo); modo();
  f.addEventListener('change', (e) => { if (e.target.name === 'tipo') { const sinH = SIN_HORAS.includes(e.target.value); f.inicio.value = sinH ? '' : f.inicio.value || '08:00'; f.fin.value = sinH ? '' : f.fin.value || '16:00'; if (e.target.value === 'guardia') { f.inicio.value = '19:00'; f.fin.value = '07:00'; } } });
  f.onsubmit = async (e) => {
    e.preventDefault();
    const d = formData(f);
    const diasSem = [0, 1, 2, 3, 4, 5, 6].filter((i) => d['d' + i]);
    if (d.modo === 'semana' && !diasSem.length) return toast('Marca al menos un día de la semana', 'error');
    if (d.modo !== 'no' && (!d.hasta || d.hasta < d.fecha)) return toast('Revisa la fecha "hasta"', 'error');
    const fechas = fechasSerie(d.fecha, d.hasta || d.fecha, { modo: d.modo, cada: +d.cada || 1, dias: diasSem });
    for (const fe of fechas) await guardar('turnos', { fecha: fe, inicio: d.inicio || null, fin: d.fin || null, tipo: d.tipo, lugar: d.lugar, notas: d.notas });
    toast(fechas.length > 1 ? `${fechas.length} turnos guardados` : 'Turno guardado');
    programarAvisos(500);
    ir(`#/turnos?mes=${d.fecha.slice(0, 7)}&dia=${d.fecha}`);
  };
  root.querySelector('#ics').onclick = () => {
    const fut = todos.filter((t) => t.fecha >= sumarDias(hoy, -31));
    if (!fut.length) return toast('No hay turnos para exportar', 'error');
    descargar('turnos-rural360.ics', ics(fut), 'text/calendar;charset=utf-8');
  };
  root.querySelector('#bit').onclick = async () => {
    const pasados = delMes.filter((t) => t.fecha <= hoy && ['turno', 'guardia', 'extramural', 'brigada'].includes(t.tipo));
    if (!pasados.length) return toast('No hay turnos cumplidos este mes', 'error');
    const ya = (await listar('bitacora')).filter((b) => b.origen_turno);
    let n = 0;
    for (const t of pasados) {
      if (ya.some((b) => b.origen_turno === t.id)) continue;
      await guardar('bitacora', { fecha: t.fecha, tipo: t.tipo === 'extramural' || t.tipo === 'brigada' ? 'extramural' : 'turno', cantidad: 1, descripcion: `${TIPOS_TURNO[t.tipo].t}${t.inicio ? ` ${t.inicio}–${t.fin || ''}` : ''}${t.lugar ? ' · ' + t.lugar : ''}`, origen_turno: t.id });
      n++;
    }
    toast(n ? `${n} turno(s) agregados a la bitácora` : 'Ya estaban en la bitácora');
  };
}

// iCalendar (RFC 5545) en hora local flotante
export function ics(turnos) {
  const dt = (f, h) => f.replaceAll('-', '') + (h ? 'T' + h.replace(':', '') + '00' : '');
  const escI = (s) => String(s || '').replace(/[\\;,]/g, (c) => '\\' + c).replace(/\n/g, '\\n');
  const ev = turnos.map((t) => {
    const finF = t.inicio && t.fin && t.fin <= t.inicio ? sumarDias(t.fecha, 1) : t.fecha;
    const fechaEv = t.inicio ? [`DTSTART:${dt(t.fecha, t.inicio)}`, `DTEND:${dt(finF, t.fin || t.inicio)}`] : [`DTSTART;VALUE=DATE:${dt(t.fecha)}`, `DTEND;VALUE=DATE:${dt(sumarDias(t.fecha, 1))}`];
    return ['BEGIN:VEVENT', `UID:${t.id}@rural360`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`, ...fechaEv,
      `SUMMARY:${escI(`${TIPOS_TURNO[t.tipo]?.t || 'Turno'}${t.lugar ? ' · ' + t.lugar : ''}`)}`, t.notas ? `DESCRIPTION:${escI(t.notas)}` : null,
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Turno', 'TRIGGER:-PT60M', 'END:VALARM', 'END:VEVENT'].filter(Boolean).join('\r\n');
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Rural360//Turnos//ES', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n');
}
