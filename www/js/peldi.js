// Pantallas de seguimiento clínico: PELDI, ficha de seguimiento, alertas, tarjetero de vacunas y calculadoras
import { listar, obtener, guardar, borrar } from './db.js';
import { registrarUso } from './sync.js';
import { esc, toast, modal, hoyISO, fmtFecha, edad, formData, descargar, csv } from './ui.js';
import * as C from './clinica.js';
import { resumenCrecimiento } from './crecimiento.js';
import { resumenProc } from './odonto.js';
import { PROGRAMAS, HEARTS, METODOS_PF, metaPA, paControlada } from './prog.js';

const nombreP = (p) => p ? `${p.nombres || ''} ${p.apellidos || ''}`.trim() : 'Sin paciente';
const vacio = (icono, texto, accion = '') => `<div class="vacio"><div class="vacio-ico">${icono}</div><p>${texto}</p>${accion}</div>`;
const ICONO_EST = { hecho: '✅', omitido: '⏭️', vencido: '🔴', toca: '🟡', proximo: '🔵', futuro: '⚪', tardia: '🟠' };
const TXT_EST = { hecho: 'Hecho', omitido: 'No aplica', vencido: 'Atrasado', toca: 'Toca ahora', proximo: 'Próximo', futuro: 'Más adelante', tardia: 'Tardía' };
const TXT_SEM = { verde: 'Al día', amarillo: 'Le toca algo', rojo: 'Atrasado' };
const CITA_DE = { control_nino: 'nino_sano', control_prenatal: 'control_prenatal', vacuna: 'vacuna' };
const sem = (s) => s ? `<span class="sem sem-${s}" title="${TXT_SEM[s]}"></span>` : '';
const cuando = (fecha, hoy = hoyISO()) => {
  const d = C.difDias(hoy, fecha);
  return d === 0 ? 'hoy' : d === 1 ? 'mañana' : d === -1 ? 'ayer' : d > 0 ? `en ${d} días` : `hace ${-d} días`;
};

async function cargar() {
  const [pacientes, registros, citas] = await Promise.all([listar('pacientes'), listar('registros'), listar('citas')]);
  return { pacientes, registros, citas };
}

function waLink(p, texto) {
  if (!p?.telefono) return '';
  const tel = p.telefono.replace(/\D/g, '').replace(/^0/, '');
  return `https://wa.me/593${tel}?text=${encodeURIComponent(texto)}`;
}
function recordatorio(ctx, p, que) {
  const pf = ctx.perfil;
  const quien = C.esNinoPeldi(p) ? `su niño/a ${nombreP(p)}` : nombreP(p);
  return `Hola, le saluda ${pf.nombre || 'el equipo de salud'}${pf.unidad_salud ? ' del ' + pf.unidad_salud : ''}. Le recordamos que ${quien} tiene pendiente: ${que}. Le esperamos en el centro de salud. ¡Gracias!`;
}

// ───────────────────────── Registrar (modal) ─────────────────────────
const NO_MODAL = ['odontograma', 'soapie', 'kardex', 'kardex_adm', 'pae', 'riesgo_cv'];   // tienen su propio módulo
export function tiposPara(p) {
  const fuera = C.esGestante(p) ? ['control_nino', 'control_posparto'] : C.esPuerpera(p) ? ['control_prenatal', 'control_nino']
    : ['control_prenatal', 'control_posparto'];
  const g = p.grupos || [];
  if (p.fecha_nac && C.edadMeses(p.fecha_nac) >= 192) fuera.push('control_nino');
  if (!g.includes('ecnt')) fuera.push('control_cronico');
  if (!g.includes('planificacion') && !C.esPuerpera(p)) fuera.push('planificacion');
  if (!g.includes('tb')) fuera.push('tb_dosis');
  return Object.entries(C.TIPOS_REGISTRO).filter(([k]) => !fuera.includes(k) && k !== 'consulta' && k !== 'documento' && k !== 'escala' && k !== 'aiepi' && !NO_MODAL.includes(k));
}
function camposRegistro(tipo, datos = {}, p) {
  const d = datos || {};
  const opt = (obj, sel) => Object.entries(obj).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(v)}</option>`).join('');
  switch (tipo) {
    case 'control_prenatal': return `
      <div class="dos"><label>Peso (kg)<input name="peso" type="number" step="0.1" inputmode="decimal" value="${esc(d.peso)}"></label>
      <label>AFU (cm)<input name="afu" type="number" step="0.5" inputmode="decimal" value="${esc(d.afu)}"></label></div>
      <div class="dos"><label>PA sistólica<input name="pas" type="number" inputmode="numeric" value="${esc(d.pas)}"></label>
      <label>PA diastólica<input name="pad" type="number" inputmode="numeric" value="${esc(d.pad)}"></label></div>
      <label>FCF (lpm)<input name="fcf" type="number" inputmode="numeric" value="${esc(d.fcf)}"></label>`;
    case 'control_nino': return `
      <div class="dos"><label>Peso (kg)<input name="peso" type="number" step="0.01" inputmode="decimal" value="${esc(d.peso)}"></label>
      <label>Talla / longitud (cm)<input name="talla" type="number" step="0.1" inputmode="decimal" value="${esc(d.talla)}"></label></div>
      <label>Perímetro cefálico (cm)<input name="pc" type="number" step="0.1" inputmode="decimal" value="${esc(d.pc)}"></label>
      <label>Alimentación<select name="lactancia"><option value="">—</option>${opt(C.LACTANCIA, d.lactancia)}</select></label>`;
    case 'control_posparto': return `
      <div class="dos"><label>PA sistólica<input name="pas" type="number" inputmode="numeric" value="${esc(d.pas)}"></label>
      <label>PA diastólica<input name="pad" type="number" inputmode="numeric" value="${esc(d.pad)}"></label></div>
      <div class="dos"><label>Temperatura (°C)<input name="temp" type="number" step="0.1" inputmode="decimal" value="${esc(d.temp)}"></label>
      <label>Peso (kg)<input name="peso" type="number" step="0.1" inputmode="decimal" value="${esc(d.peso)}"></label></div>
      <label>Loquios<select name="loquios"><option value="">—</option>${['Normales', 'Abundantes', 'Fétidos'].map((x) => `<option ${d.loquios === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      <label>Lactancia<select name="lactancia"><option value="">—</option>${opt(C.LACTANCIA, d.lactancia)}</select></label>`;
    case 'odontologia': return '<p class="muted peq">Registra que la paciente fue valorada por odontología.</p>';
    case 'control_cronico': return `
      <div class="dos"><label>PA sistólica<input name="pas" type="number" inputmode="numeric" value="${esc(d.pas)}"></label>
      <label>PA diastólica<input name="pad" type="number" inputmode="numeric" value="${esc(d.pad)}"></label></div>
      <div class="dos"><label>Glucosa (mg/dL)<input name="glucosa" type="number" inputmode="numeric" value="${esc(d.glucosa)}"></label>
      <label>Peso (kg)<input name="peso" type="number" step="0.1" inputmode="decimal" value="${esc(d.peso)}"></label></div>
      ${p?.datos?.hta ? `<label>Paso HEARTS que recibe<select name="paso"><option value="">—</option>${HEARTS.slice(1).map((h) => `<option value="${h.paso}" ${+d.paso === h.paso || (!d.paso && +p.datos.hearts_paso === h.paso) ? 'selected' : ''}>Paso ${h.paso}: ${esc(h.txt)}</option>`).join('')}</select></label>` : ''}
      <label>¿Toma la medicación?<select name="adherencia"><option value="">—</option>${['Regular', 'Irregular', 'No la toma'].map((x) => `<option ${d.adherencia === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label>`;
    case 'planificacion': return `
      <label>Método<select name="metodo">${Object.entries(METODOS_PF).map(([k, v]) => `<option value="${k}" ${k === (d.metodo || p?.datos?.pf_metodo) ? 'selected' : ''}>${esc(v.n)}</option>`).join('')}</select></label>
      <label>Cantidad entregada<input name="cantidad" placeholder="Ej. 3 ciclos · 30 condones" value="${esc(d.cantidad)}"></label>`;
    case 'tb_dosis': return '<p class="muted peq">Dosis tomada frente al personal de salud (tratamiento directamente observado).</p>';
    case 'vacuna': {
      const lista = C.esGestante(p) || C.esPuerpera(p) || (p.fecha_nac && C.edadMeses(p.fecha_nac) >= 192) ? C.VACUNAS_GESTANTE : [...C.VACUNAS, ...C.VACUNAS_OTRAS];
      return `
      <label>Vacuna<select name="vacuna" required>${lista.map((v) => `<option value="${v.id}" ${v.id === d.vacuna ? 'selected' : ''}>${esc(v.nombre)}</option>`).join('')}</select></label>
      <div class="dos"><label>N.º de dosis<input name="dosis" type="number" min="1" max="6" inputmode="numeric" value="${esc(d.dosis || 1)}"></label>
      <label>Lote<input name="lote" value="${esc(d.lote)}"></label></div>`;
    }
    case 'suplemento': return `
      <label>Producto<select name="producto" required>${opt(C.SUPLEMENTOS, d.producto)}</select></label>
      <label>Cantidad entregada<input name="cantidad" placeholder="Ej. 30 tabletas / 30 sobres" value="${esc(d.cantidad)}"></label>`;
    case 'laboratorio': return `
      <label>Examen<select name="examen" required>${opt(C.EXAMENES, d.examen)}</select></label>
      <label>Resultado<input name="resultado" placeholder="Ej. 11.2 g/dL · no reactivo" value="${esc(d.resultado)}"></label>`;
    case 'consejeria': return `<label>Tema<input name="tema" placeholder="Lactancia, alimentación complementaria, signos de alarma…" value="${esc(d.tema)}"></label>`;
    default: return '';
  }
}

export function registrarModal(ctx, p, preset = {}, alGuardar) {
  const tipos = tiposPara(p);
  let tipo = preset.tipo || tipos[0][0];
  modal(`<h2>Registrar · ${esc(nombreP(p))}</h2>
    <form id="fr" class="form">
      <div class="dos"><label>Tipo<select name="tipo">${tipos.map(([k, v]) => `<option value="${k}" ${k === tipo ? 'selected' : ''}>${v.icono} ${v.nombre}</option>`).join('')}</select></label>
      <label>Fecha<input name="fecha" type="date" required max="${hoyISO()}" value="${preset.fecha || hoyISO()}"></label></div>
      <p id="eg" class="muted"></p>
      <div id="campos"></div>
      <label>Notas<input name="notas" value="${esc(preset.datos?.notas || '')}"></label>
      <div class="modal-acciones"><button type="button" class="btn btn-borde" data-cerrar>Cancelar</button><button class="btn">Guardar</button></div>
    </form>`, { onMount: (m, cerrar) => {
    const f = m.querySelector('#fr');
    const pintar = () => {
      tipo = f.tipo.value;
      m.querySelector('#campos').innerHTML = camposRegistro(tipo, tipo === preset.tipo ? preset.datos : {}, p);
      const fum = C.fumDe(p);
      m.querySelector('#eg').textContent = C.esGestante(p) && fum ? `Edad gestacional en esa fecha: ${C.edadGestacional(fum, f.fecha.value).texto}`
        : p.fecha_nac ? `Edad en esa fecha: ${C.edadMeses(p.fecha_nac, f.fecha.value)} meses` : '';
    };
    f.tipo.onchange = pintar; f.fecha.onchange = pintar; pintar();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const { tipo: t, fecha, ...datos } = formData(f);
      for (const k of Object.keys(datos)) if (datos[k] === '') delete datos[k];
      if (datos.dosis) datos.dosis = Number(datos.dosis);
      for (const k of ['peso', 'talla', 'pc', 'afu', 'pas', 'pad', 'fcf', 'temp', 'glucosa', 'paso']) if (datos[k] != null) datos[k] = Number(datos[k]);
      const fum = C.fumDe(p);
      if (t === 'control_prenatal' && fum) datos.eg = C.edadGestacional(fum, fecha).texto;
      await guardar('registros', { paciente_id: p.id, tipo: t, fecha, datos });
      if (t === 'planificacion' && datos.metodo && datos.metodo !== p.datos?.pf_metodo) await guardar('pacientes', { id: p.id, grupos: [...new Set([...(p.grupos || []), 'planificacion'])], datos: { ...(p.datos || {}), pf_metodo: datos.metodo } });
      if (t === 'control_cronico' && datos.paso) await guardar('pacientes', { id: p.id, datos: { ...(p.datos || {}), hearts_paso: datos.paso } });
      registrarUso('registro:' + t);
      toast('Registrado');
      cerrar(); alGuardar?.();
    };
  } });
}

// ───────────────────────── Registrar parto ─────────────────────────
function partoModal(ctx, madre, alGuardar) {
  modal(`<h2>Registrar parto</h2>
    <form id="fp" class="form">
      <div class="dos"><label>Fecha del parto<input name="fecha" type="date" required max="${hoyISO()}" value="${hoyISO()}"></label>
      <label>Tipo<select name="tipo_parto"><option value="vaginal">Vaginal</option><option value="cesarea">Cesárea</option></select></label></div>
      <label>Lugar<select name="lugar"><option value="establecimiento">Establecimiento de salud</option><option value="domicilio">Domicilio</option><option value="otro">Otro</option></select></label>
      <label class="check"><input type="checkbox" name="crear_rn" checked> Registrar al recién nacido para seguirlo en PELDI</label>
      <div id="rn">
        <div class="dos"><label>Nombres del RN<input name="rn_nombres" placeholder="RN de ${esc(madre.nombres || '')}"></label>
        <label>Apellidos<input name="rn_apellidos" value="${esc(madre.apellidos || '')}"></label></div>
        <fieldset><legend>Sexo</legend><div class="seg">
          <label><input type="radio" name="rn_sexo" value="F"><span>Femenino</span></label>
          <label><input type="radio" name="rn_sexo" value="M"><span>Masculino</span></label></div></fieldset>
        <div class="dos"><label>Peso al nacer (g)<input name="rn_peso" type="number" inputmode="numeric"></label>
        <label>Semanas al nacer<input name="rn_sem" type="number" inputmode="numeric" min="22" max="44"></label></div>
      </div>
      <div class="modal-acciones"><button type="button" class="btn btn-borde" data-cerrar>Cancelar</button><button class="btn">Guardar</button></div>
    </form>`, { onMount: (m, cerrar) => {
    const f = m.querySelector('#fp');
    f.crear_rn.onchange = () => { m.querySelector('#rn').hidden = !f.crear_rn.checked; };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const d = formData(f);
      const datos = { ...(madre.datos || {}), parto: { fecha: d.fecha, tipo: d.tipo_parto, lugar: d.lugar } };
      await guardar('pacientes', { id: madre.id, grupos: (madre.grupos || []).filter((g) => g !== 'embarazada'), datos });
      let destino = '#/seguimiento?id=' + madre.id;
      if (d.crear_rn) {
        const rn = await guardar('pacientes', {
          nombres: d.rn_nombres || `RN de ${madre.nombres || ''}`.trim(), apellidos: d.rn_apellidos, fecha_nac: d.fecha, sexo: d.rn_sexo || null,
          telefono: madre.telefono, comunidad: madre.comunidad, direccion: madre.direccion, lat: madre.lat, lng: madre.lng,
          grupos: ['nino_menor_2'], datos: { madre_id: madre.id, peso_nacer: d.rn_peso ? Number(d.rn_peso) : null, semanas_nacer: d.rn_sem ? Number(d.rn_sem) : null },
        });
        destino = '#/seguimiento?id=' + rn.id;
      }
      registrarUso('parto');
      toast('Parto registrado'); cerrar(); alGuardar?.(destino);
    };
  } });
}

// ───────────────────────── Ficha de seguimiento ─────────────────────────
export async function vistaSeguimiento(root, ctx, params) {
  const car = ctx.perfil?.carrera, ve = (...cs) => !car || cs.includes(car);   // botones según la carrera
  const p = await obtener('pacientes', params.get('id'));
  if (!p || p.deleted) { root.innerHTML = vacio('🤷', 'Paciente no encontrado.', '<a class="btn btn-sm" href="#/peldi">Volver</a>'); return; }
  const registros = (await listar('registros')).filter((r) => r.paciente_id === p.id).sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.created_at || '').localeCompare(a.created_at || ''));
  const plan = C.planPaciente(p, registros);
  const todo = params.get('todo') === '1';
  const recargar = (destino) => destino ? ctx.navegar(destino) : vistaSeguimiento(root, ctx, params);
  const hoy = hoyISO();
  const fum = C.fumDe(p);
  const eg = C.esGestante(p) && fum ? C.edadGestacional(fum) : null;
  const madre = p.datos?.madre_id ? await obtener('pacientes', p.datos.madre_id) : null;
  const ultCtrl = registros.find((r) => r.tipo === 'control_nino' && (r.datos?.peso || r.datos?.talla));

  let cab = '';
  if (plan.programa === 'gestante') cab = eg ? `
    <div class="seg-datos"><div><b>${eg.texto}</b><span>edad gestacional</span></div><div><b>${C.trimestre(eg.semanas)}.º</b><span>trimestre</span></div>
    <div><b>${fmtFecha(C.fppDesdeFum(fum))}</b><span>FPP</span></div></div>` : '';
  else if (['puerpera', 'nino', 'vacunas'].includes(plan.programa)) cab = `
    <div class="seg-datos"><div><b>${esc(edad(p.fecha_nac)) || 'RN'}</b><span>edad</span></div>
    <div><b>${ultCtrl?.datos?.peso ? ultCtrl.datos.peso + ' kg' : '—'}</b><span>último peso</span></div>
    <div><b>${ultCtrl?.datos?.talla ? ultCtrl.datos.talla + ' cm' : '—'}</b><span>última talla</span></div></div>`;

  const grupos = {};
  for (const it of plan.items) if (todo || it.estado !== 'futuro') (grupos[it.grupo] ||= []).push(it);
  const nFuturo = plan.items.filter((i) => i.estado === 'futuro').length;

  root.innerHTML = `
  <a href="#/paciente?id=${p.id}" class="volver">← Ficha del paciente</a>
  <div class="tit-fila"><h1>${esc(nombreP(p))}</h1>${sem(plan.semaforo)}</div>
  ${avisoAdolescente(p)}
  <p class="muted">${plan.programa === 'gestante' ? '🤰 Gestante · PELDI' : plan.programa === 'puerpera' ? `🤱 Puerperio · día ${C.difDias(p.datos.parto.fecha, hoy)}` : plan.programa === 'nino' ? '👶 Niño/a menor de 2 años · PELDI' : plan.programa === 'vacunas' ? '💉 Seguimiento de vacunas (menor de 16 años)' : plan.programas.length ? '' : 'Sin programa de seguimiento'}
  ${plan.programas.length ? `${['gestante', 'puerpera', 'nino', 'vacunas'].includes(plan.programa) ? ' · ' : ''}${plan.programas.map((k) => PROGRAMAS[k].icono + ' ' + PROGRAMAS[k].nombre).join(' · ')}` : ''}
  ${madre ? ` · Madre: <a href="#/seguimiento?id=${madre.id}">${esc(nombreP(madre))}</a>` : ''}${p.datos?.parto ? ` · Parto: ${fmtFecha(p.datos.parto.fecha)}` : ''}</p>
  ${cab}
  ${plan.programa === 'nino' || plan.programa === 'vacunas' ? await resumenCrecimiento(p, registros) : ''}
  ${plan.programas.includes('ecnt') ? tarjetaECNT(p, registros) : ''}
  ${plan.programa === 'gestante' && p.datos?.riesgo_pe_eval ? `<button class="card pe-card ${p.datos.riesgo_pe_alto ? 'pe-alto' : ''}" id="pe-ver">${p.datos.riesgo_pe_alto ? '🔴 Riesgo ALTO de preeclampsia · ácido acetilsalicílico 150 mg, sem 11–36' : '🟢 Riesgo bajo de preeclampsia'}<small>Evaluado ${fmtFecha(p.datos.riesgo_pe_eval)} · tocar para revisar</small></button>` : ''}
  ${plan.programa ? `<div class="resumen-sem">
    <span class="r-rojo">${plan.vencidos.length} atrasado(s)</span><span class="r-amarillo">${plan.tocan.length} toca(n) ahora</span><span class="r-azul">${plan.proximos.length} próximo(s)</span></div>` : ''}
  <div class="botones-reg">
    ${tiposPara(p).filter(([k]) => k !== 'otro' && (car !== 'odontologia' || k === 'consejeria'))
      .map(([k, v]) => `<button class="btn btn-sm btn-borde" data-reg="${k}">${v.icono} ${v.nombre}</button>`).join('')}
    ${C.esGestante(p) && ve('medicina', 'enfermeria') ? '<button class="btn btn-sm" id="parto">👶 Registrar parto</button><button class="btn btn-sm btn-borde" id="pe">🩺 Riesgo de preeclampsia</button>' : ''}
    <a class="btn btn-sm" href="#/nota-voz?paciente=${p.id}">🎙️ Nota por voz</a>
    ${ve('medicina') ? `<a class="btn btn-sm btn-borde" href="#/plantillas?paciente=${p.id}">📝 Plantilla HC</a>` : ''}
    ${ve('medicina', 'odontologia') ? `<a class="btn btn-sm btn-borde" href="#/documentos?paciente=${p.id}">🖨️ Documentos</a>` : ''}
    ${ve('odontologia') ? `<a class="btn btn-sm btn-borde" href="#/odonto?paciente=${p.id}">🦷 Odontograma</a><a class="btn btn-sm btn-borde" href="#/odonto?tab=proc&paciente=${p.id}">🛠️ Procedimientos</a><a class="btn btn-sm btn-borde" href="#/odonto?tab=preventivo&paciente=${p.id}">📅 Plan preventivo</a>` : ''}
    ${ve('enfermeria', 'medicina') ? `<a class="btn btn-sm btn-borde" href="#/enfermeria?paciente=${p.id}">🩹 SOAPIE / Kárdex / PAE</a>` : ''}
    ${ve('medicina', 'enfermeria') ? `<a class="btn btn-sm btn-borde" href="#/escalas?paciente=${p.id}">📏 Escalas</a>` : ''}
    ${ve('medicina', 'enfermeria') && p.fecha_nac && C.edadMeses(p.fecha_nac) < 192 ? `<a class="btn btn-sm btn-borde" href="#/inmuno?tab=aldia&paciente=${p.id}">💉 Puesta al día</a>` : ''}
    ${ve('medicina', 'enfermeria') && p.fecha_nac && C.edadMeses(p.fecha_nac) >= 240 ? `<a class="btn btn-sm btn-borde" href="#/hearts?paciente=${p.id}">❤️ Riesgo CV</a>` : ''}
    ${ve('medicina', 'enfermeria') ? `<a class="btn btn-sm btn-borde" href="#/urgencias?tab=rabia&paciente=${p.id}">🐕 Antirrábica</a>` : ''}
    ${ve('medicina', 'enfermeria') ? (() => { const m = C.edadMeses(p.fecha_nac); return m >= 2 && m < 60 ? `<a class="btn btn-sm btn-borde" href="#/aiepi?paciente=${p.id}">👶 AIEPI</a>` : ''; })() : ''}
    ${ve('medicina', 'enfermeria') && (plan.programa === 'gestante' || plan.programa === 'puerpera') ? '<a class="btn btn-sm btn-borde" href="#/scoremama">🚨 Score MAMÁ</a>' : ''}
    ${ve('medicina', 'enfermeria') && ['gestante', 'puerpera', 'nino'].includes(plan.programa) ? `<a class="btn btn-sm btn-borde" href="#/checklist?paciente=${p.id}">📋 Checklist</a>` : ''}
    ${ve('medicina', 'enfermeria') && plan.programa && plan.items.some((i) => i.nuevo && ['vencido', 'toca'].includes(i.estado)) ? '<button class="btn btn-sm" id="carne">📋 Pasar carné</button>' : ''}
  </div>
  ${!plan.programa ? vacio('🌱', 'Este paciente no tiene un programa de seguimiento. En su ficha marca un grupo (embarazada, ECNT, planificación familiar, tuberculosis…) o registra su fecha de nacimiento.', `<a class="btn btn-sm" href="#/paciente-nuevo?id=${p.id}">Editar ficha</a>`) : ''}
  ${Object.entries(grupos).map(([g, its]) => `
    <section class="bloque"><h2 class="peq">${esc(g)}</h2><ul class="plan">
    ${its.map((it) => `<li class="plan-it est-${it.estado}" data-it="${it.id}">
      <span class="plan-ico" title="${TXT_EST[it.estado]}">${ICONO_EST[it.estado]}</span>
      <div class="plan-txt"><b>${esc(it.nombre)}</b>
        <span>${it.hecho ? 'Hecho el ' + fmtFecha(it.hecho) : `${TXT_EST[it.estado]} · ${fmtFecha(it.fecha)} (${cuando(it.fecha, hoy)})`}${it.detalle ? ' · ' + esc(it.detalle) : ''}</span></div>
      ${it.estado === 'hecho' ? '' : it.estado === 'omitido' ? '<button class="mini" data-deshacer title="Volver a pendiente">↺</button>'
        : `${it.nuevo ? '<button class="mini ok" data-hacer title="Registrar">＋</button>' : it.accion === 'editar' ? `<a class="mini ok" href="#/paciente-nuevo?id=${p.id}" title="Completar ficha">✎</a>` : it.accion === 'parto' ? '<button class="mini ok" data-parto title="Registrar parto">＋</button>' : it.accion === 'preeclampsia' ? '<button class="mini ok" data-pe title="Evaluar">＋</button>' : it.accion === 'escala' ? `<a class="mini ok" href="#/escala?id=${it.escala}&paciente=${p.id}" title="Aplicar escala">＋</a>` : ''}
           ${it.estado !== 'futuro' ? '<button class="mini" data-omitir title="Ya se hizo antes / no aplica">⋯</button>' : ''}`}
    </li>`).join('')}</ul></section>`).join('')}
  ${nFuturo ? `<a class="btn-link" href="#/seguimiento?id=${p.id}${todo ? '' : '&todo=1'}">${todo ? 'Ocultar lo que viene más adelante' : `Ver plan completo (${nFuturo} más adelante)`}</a>` : ''}
  <section class="bloque"><div class="bloque-tit"><h2>Historial</h2><span class="muted">${registros.length}</span></div>
    ${registros.length ? `<ul class="lista">${registros.map((r) => `<li class="fila-simple"><span class="num">${C.TIPOS_REGISTRO[r.tipo]?.icono || '📝'}</span>
      <div><b>${esc(detalleRegistro(r))}</b><span>${fmtFecha(r.fecha)}${r.datos?.eg ? ' · ' + esc(r.datos.eg) : ''}${r.datos?.notas ? ' · ' + esc(r.datos.notas) : ''}</span></div>
      <button class="mini" data-borrar="${r.id}" title="Eliminar">🗑</button></li>`).join('')}</ul>` : vacio('🗂️', 'Aún no hay registros. Usa los botones de arriba.')}
  </section>`;

  root.querySelectorAll('[data-reg]').forEach((b) => b.onclick = () => registrarModal(ctx, p, { tipo: b.dataset.reg }, recargar));
  root.querySelector('#parto')?.addEventListener('click', () => partoModal(ctx, p, recargar));
  root.querySelectorAll('#pe, #pe-ver, [data-pe]').forEach((b) => b.onclick = () => preeclampsiaModal(ctx, p, recargar));
  root.querySelector('#carne')?.addEventListener('click', () => carneModal(ctx, p, plan, recargar));
  const itDe = (el) => plan.items.find((i) => i.id === el.closest('[data-it]').dataset.it);
  root.querySelectorAll('[data-hacer]').forEach((b) => b.onclick = async () => {
    const n = itDe(b).nuevo;
    if (n.tipo === 'tb_dosis') {   // un toque: dosis observada hoy
      if (registros.some((r) => r.tipo === 'tb_dosis' && r.fecha === hoy)) return toast('La dosis de hoy ya está registrada', 'error');
      await guardar('registros', { paciente_id: p.id, tipo: 'tb_dosis', fecha: hoy, datos: {} }); registrarUso('registro:tb_dosis'); toast('Dosis de hoy registrada'); return recargar();
    }
    registrarModal(ctx, p, n, recargar);
  });
  root.querySelectorAll('[data-parto]').forEach((b) => b.onclick = () => partoModal(ctx, p, recargar));
  root.querySelectorAll('[data-omitir]').forEach((b) => b.onclick = () => {
    const it = itDe(b);
    modal(`<h2>${esc(it.nombre)}</h2><p>Márcalo si ya se hizo antes (por ejemplo en el hospital o en otra unidad) o si no aplica. Dejará de aparecer en alertas.</p>
      <form id="fo" class="form"><label>Motivo<select name="motivo"><option>Ya se hizo en otra unidad</option><option>Ya se hizo (sin fecha)</option><option>No aplica</option><option>Contraindicado</option><option>Rechazo de la familia</option></select></label>
      <div class="modal-acciones"><button type="button" class="btn btn-borde" data-cerrar>Cancelar</button><button class="btn">Marcar</button></div></form>`,
    { onMount: (m, cerrar) => { m.querySelector('#fo').onsubmit = async (e) => {
      e.preventDefault();
      const datos = { ...(p.datos || {}), omitidos: { ...(p.datos?.omitidos || {}), [it.id]: m.querySelector('[name=motivo]').value } };
      await guardar('pacientes', { id: p.id, datos }); cerrar(); recargar();
    }; } });
  });
  root.querySelectorAll('[data-deshacer]').forEach((b) => b.onclick = async () => {
    const it = itDe(b);
    const omitidos = { ...(p.datos?.omitidos || {}) }; delete omitidos[it.id];
    await guardar('pacientes', { id: p.id, datos: { ...(p.datos || {}), omitidos } }); recargar();
  });
  root.querySelectorAll('[data-borrar]').forEach((b) => b.onclick = async () => {
    if (!confirm('¿Eliminar este registro?')) return;
    await borrar('registros', b.dataset.borrar); toast('Registro eliminado'); recargar();
  });
}

// Riesgo de preeclampsia (checklist del curso)
export function preeclampsiaModal(ctx, p, alGuardar) {
  const sel = new Set(p.datos?.riesgo_pe || []);
  const edad = C.edadAnios(p.fecha_nac);
  if (edad !== null && edad >= 35 && !p.datos?.riesgo_pe_eval) sel.add('edad35');
  if (p.datos?.gestas === 1 && !p.datos?.riesgo_pe_eval) sel.add('nulipara');
  const box = (k, v) => `<label class="check"><input type="checkbox" name="pe" value="${k}" ${sel.has(k) ? 'checked' : ''}> ${esc(v)}</label>`;
  modal(`<h2>Riesgo de preeclampsia</h2>
    <form id="fpe" class="form">
      <fieldset><legend>Factores de alto riesgo (1 o más)</legend><div class="checks">${Object.entries(C.PE_ALTO).map(([k, v]) => box(k, v)).join('')}</div></fieldset>
      <fieldset><legend>Factores de riesgo moderado (2 o más)</legend><div class="checks">${Object.entries(C.PE_MODERADO).map(([k, v]) => box(k, v)).join('')}</div></fieldset>
      <label class="check"><input type="checkbox" name="lacteos" ${p.datos?.bajo_lacteos ? 'checked' : ''}> Bajo consumo de lácteos</label>
      <div id="pe-res" class="card resultado"></div>
      <div class="modal-acciones"><button type="button" class="btn btn-borde" data-cerrar>Cancelar</button><button class="btn">Guardar</button></div>
    </form>`, { onMount: (m, cerrar) => {
    const f = m.querySelector('#fpe');
    const leer = () => [...f.querySelectorAll('[name=pe]:checked')].map((c) => c.value);
    const pintar = () => {
      const r = C.riesgoPreeclampsia(leer());
      const lact = f.lacteos.checked;
      m.querySelector('#pe-res').innerHTML = r.alto
        ? `<b class="t-rojo">🔴 Riesgo ALTO de preeclampsia</b><p>💊 Ácido acetilsalicílico 150 mg VO cada día, en la noche: iniciar entre la semana 11 y 16 y mantener hasta la semana 36 (Protocolo Score MAMÁ y Claves Obstétricas 2025).</p><p>🏃 Ejercicio de intensidad moderada al menos 140 minutos por semana.</p>
           ${lact ? '<p>💊 Calcio 1,5 g/día: 0,5 g VO después de cada comida. Si toma hierro, darlo entre comidas (ej. 10 am) para no afectar su absorción.</p>' : '<p class="muted">Si tiene bajo consumo de lácteos, añadir calcio 1,5 g/día.</p>'}`
        : `<b class="t-verde">🟢 Riesgo bajo</b><p>No requiere aspirina. Continuar controles regulares; mejorar ingesta de calcio en la dieta.</p>`;
    };
    f.addEventListener('change', pintar); pintar();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const riesgo_pe = leer(), r = C.riesgoPreeclampsia(riesgo_pe);
      const datos = { ...(p.datos || {}), riesgo_pe, bajo_lacteos: f.lacteos.checked, riesgo_pe_eval: hoyISO(), riesgo_pe_alto: r.alto };
      if (r.alto && !datos.riesgo) datos.riesgo = 'Alto';
      await guardar('pacientes', { id: p.id, datos });
      registrarUso('preeclampsia');
      toast(r.alto ? 'Riesgo alto: se agregó aspirina al plan' : 'Riesgo bajo registrado'); cerrar(); alGuardar?.();
    };
  } });
}

// Pasar el carné: marcar en bloque lo que el paciente ya recibió antes (con la fecha del carné)
function carneModal(ctx, p, plan, alGuardar) {
  const its = plan.items.filter((i) => i.nuevo && ['vencido', 'toca'].includes(i.estado) && !(i.id === 'micro' || i.id === 'hierro'));
  modal(`<h2>📋 Pasar carné</h2><p class="muted">Marca lo que ya recibió y corrige la fecha según el carné. Se guarda como registro de cada uno.</p>
    <form id="fcn" class="form carne">
      <label class="check"><input type="checkbox" id="todos"> Marcar todo</label>
      ${its.map((i) => `<div class="carne-it"><label class="check"><input type="checkbox" name="sel" value="${i.id}"> ${esc(i.nombre)}</label>
        <input type="date" name="f_${i.id}" value="${i.fecha > hoyISO() ? hoyISO() : i.fecha}" max="${hoyISO()}"></div>`).join('')}
      <div class="modal-acciones"><button type="button" class="btn btn-borde" data-cerrar>Cancelar</button><button class="btn">Guardar</button></div>
    </form>`, { onMount: (m, cerrar) => {
    const f = m.querySelector('#fcn');
    m.querySelector('#todos').onchange = (e) => f.querySelectorAll('[name=sel]').forEach((c) => { c.checked = e.target.checked; });
    f.onsubmit = async (e) => {
      e.preventDefault();
      const sel = [...f.querySelectorAll('[name=sel]:checked')].map((c) => c.value);
      if (!sel.length) return toast('No marcaste nada', 'error');
      for (const id of sel) {
        const it = its.find((x) => x.id === id);
        await guardar('registros', { paciente_id: p.id, tipo: it.nuevo.tipo, fecha: f['f_' + id].value || it.fecha, datos: { ...(it.nuevo.datos || {}), fuente: 'carne' } });
      }
      registrarUso('carne');
      toast(`${sel.length} registro(s) guardados`); cerrar(); alGuardar?.();
    };
  } });
}

// Embarazo adolescente: menores de 14 años → código púrpura (abuso sexual según la ley)
function avisoAdolescente(p) {
  if (!C.esGestante(p) || !p.fecha_nac) return '';
  const e = C.edadAnios(p.fecha_nac);
  if (e < 14) return `<div class="card banner-purpura"><b>🟣 Gestante de ${e} años: activa el CÓDIGO PÚRPURA</b><p>En toda embarazada menor de 14 años la ley lo considera abuso sexual (independientemente de la edad del padre). Llena el formulario de violencia y notifica.</p></div>`;
  if (e < 20) return `<div class="card alerta"><b>Embarazo adolescente (${e} años)</b><p class="peq">Tamizaje de violencia en cada control. Si hay signos sugestivos de violencia, activa el código púrpura.</p></div>`;
  return '';
}

export function detalleRegistro(r) {
  const d = r.datos || {};
  switch (r.tipo) {
    case 'vacuna': return `${C.nombreVacuna(d.vacuna)} · dosis ${d.dosis || 1}${d.lote ? ' · lote ' + d.lote : ''}`;
    case 'suplemento': return `${C.SUPLEMENTOS[d.producto] || d.producto}${d.cantidad ? ' · ' + d.cantidad : ''}`;
    case 'laboratorio': return `${C.EXAMENES[d.examen] || d.examen}${d.resultado ? ': ' + d.resultado : ''}`;
    case 'control_nino': return ['Control niño sano', d.peso && d.peso + ' kg', d.talla && d.talla + ' cm', d.pc && 'PC ' + d.pc, C.LACTANCIA[d.lactancia]].filter(Boolean).join(' · ');
    case 'control_prenatal': return ['Control prenatal', d.peso && d.peso + ' kg', d.pas && `PA ${d.pas}/${d.pad || '?'}`, d.afu && 'AFU ' + d.afu, d.fcf && 'FCF ' + d.fcf].filter(Boolean).join(' · ');
    case 'consejeria': return 'Consejería' + (d.tema ? ': ' + d.tema : '');
    case 'control_posparto': return ['Control de puerperio', d.pas && `PA ${d.pas}/${d.pad || '?'}`, d.temp && d.temp + ' °C', d.loquios && 'Loquios ' + d.loquios.toLowerCase(), C.LACTANCIA[d.lactancia]].filter(Boolean).join(' · ');
    case 'documento': return `${{ receta: 'Receta', certificado: 'Certificado', referencia: 'Referencia 053', examenes: 'Pedido de exámenes' }[d.documento] || 'Documento'}: ${d.resumen || ''}`;
    case 'aiepi': return `AIEPI: ${(d.clasificaciones || []).map((x) => x.t).join(' · ')}${d.control_dias ? ` · control en ${d.control_dias} d` : ''}`;
    case 'escala': return `${d.nombre || 'Escala'}: ${d.puntaje} · ${d.interpretacion || ''}`;
    case 'control_cronico': return ['Control HTA / DM', d.pas && `PA ${d.pas}/${d.pad || '?'}`, d.glucosa && `glucosa ${d.glucosa}`, d.peso && d.peso + ' kg', d.paso && 'paso HEARTS ' + d.paso, d.adherencia && 'medicación ' + d.adherencia.toLowerCase()].filter(Boolean).join(' · ');
    case 'planificacion': return `Planificación familiar: ${METODOS_PF[d.metodo]?.n || d.metodo || ''}${d.cantidad ? ' · ' + d.cantidad : ''}`;
    case 'odontologia': return 'Odontología: ' + resumenProc(d);
    case 'odontograma': return `Odontograma${d.denticion !== 'temporal' && d.cpod ? ' · CPOD ' + d.cpod.total : ''}${d.denticion !== 'permanente' && d.ceod ? ' · ceod ' + d.ceod.total : ''}${d.ihos ? ' · IHOS ' + d.ihos.total : ''}`;
    case 'soapie': return 'Nota SOAPIE' + (d.hora ? ' ' + d.hora : '') + (d.a ? ': ' + d.a.slice(0, 80) : '');
    case 'kardex': return `Kárdex: ${d.med || ''} ${d.dosis || ''} ${d.via || ''} c/${d.cada || '?'} h${d.suspendida ? ' (suspendida)' : ''}`;
    case 'kardex_adm': return `Administrado: ${d.med || ''} ${d.dosis || ''} ${d.via || ''} · ${d.hora_real || d.hora || ''}`;
    case 'pae': return 'PAE: ' + (d.dx || []).map((x) => x.problema).filter(Boolean).join(' · ').slice(0, 120);
    case 'riesgo_cv': return `Riesgo cardiovascular ${d.riesgo} % (${d.categoria || ''}) · ${d.modelo === 'lab' ? 'con colesterol' : 'sin laboratorio'}`;
    case 'tb_dosis': return 'Dosis de tratamiento antituberculoso observada';
    case 'consulta': return `${d.plantilla || 'Atención'}${d.cie10?.length ? ' · ' + d.cie10.join(', ') : ''}`;
    default: return C.TIPOS_REGISTRO[r.tipo]?.nombre || r.tipo;
  }
}

// ───────────────────────── Panel PELDI ─────────────────────────
export async function vistaPeldi(root, ctx, params) {
  const { pacientes, registros } = await cargar();
  const hoy = hoyISO();
  const tab = params.get('tab') || 'gestantes';
  const filas = (lista) => lista.map((p) => ({ p, plan: C.planPaciente(p, registros, hoy) }));
  const gest = filas(pacientes.filter((p) => C.esGestante(p) || C.esPuerpera(p, hoy)));
  const ninos = filas(pacientes.filter((p) => !C.esGestante(p) && C.esNinoPeldi(p, hoy)));
  // Niños marcados como PELDI que ya cumplieron 2 años o sin fecha de nacimiento
  const revisar = pacientes.filter((p) => p.grupos?.includes('nino_menor_2') && !C.esNinoPeldi(p, hoy));
  const lista = tab === 'ninos' ? ninos : gest;
  const cuenta = (l, s) => l.filter((x) => x.plan.semaforo === s).length;
  let filtro = params.get('sem') || '';

  root.innerHTML = `
  <div class="tit-fila"><h1>🌱 PELDI</h1><button class="btn btn-sm btn-borde" id="matriz">⬇️ Matriz</button></div>
  <p class="muted">Seguimiento nominal de gestantes y niños/as menores de 2 años (Ecuador Crece Sin Desnutrición Infantil).</p>
  <div class="tabs">
    <a class="${tab === 'gestantes' ? 'on' : ''}" href="#/peldi?tab=gestantes">🤰 Gestantes y puérperas · ${gest.length}</a>
    <a class="${tab === 'ninos' ? 'on' : ''}" href="#/peldi?tab=ninos">👶 Menores de 2 · ${ninos.length}</a>
  </div>
  <section class="stats tres">
    <button class="stat ${filtro === 'verde' ? 'on' : ''}" data-sem="verde"><b class="t-verde">${cuenta(lista, 'verde')}</b><span>al día</span></button>
    <button class="stat ${filtro === 'amarillo' ? 'on' : ''}" data-sem="amarillo"><b class="t-amarillo">${cuenta(lista, 'amarillo')}</b><span>les toca algo</span></button>
    <button class="stat ${filtro === 'rojo' ? 'on' : ''}" data-sem="rojo"><b class="t-rojo">${cuenta(lista, 'rojo')}</b><span>atrasados</span></button>
  </section>
  ${lista.length ? `<p class="muted peq">Paquete completo: ${Math.round(cuenta(lista, 'verde') * 100 / lista.length)}% de ${tab === 'ninos' ? 'niños/as' : 'gestantes'} al día.</p>` : ''}
  <input id="q" class="buscar" type="search" placeholder="Buscar…" autocomplete="off">
  <ul id="lista" class="lista"></ul>
  <a class="btn btn-grande" href="#/paciente-nuevo?grupo=${tab === 'ninos' ? 'nino_menor_2' : 'embarazada'}">+ ${tab === 'ninos' ? 'Registrar niño/a' : 'Captar gestante'}</a>
  ${revisar.length ? `<details class="card alerta"><summary>${revisar.length} paciente(s) marcados como "menor de 2" que ya cumplieron 2 años o no tienen fecha de nacimiento</summary>
    <ul class="lista">${revisar.map((p) => `<li><a class="fila" href="#/paciente-nuevo?id=${p.id}"><div class="fila-txt"><b>${esc(nombreP(p))}</b><span>${p.fecha_nac ? edad(p.fecha_nac) : 'Sin fecha de nacimiento'} · Editar ficha</span></div></a></li>`).join('')}</ul></details>` : ''}`;

  const pintar = () => {
    const q = root.querySelector('#q').value.toLowerCase();
    const f = lista.filter((x) => (!filtro || x.plan.semaforo === filtro) && (!q || `${nombreP(x.p)} ${x.p.cedula || ''} ${x.p.comunidad || ''}`.toLowerCase().includes(q)))
      .sort((a, b) => ({ rojo: 0, amarillo: 1, verde: 2 }[a.plan.semaforo] - { rojo: 0, amarillo: 1, verde: 2 }[b.plan.semaforo]) || nombreP(a.p).localeCompare(nombreP(b.p)));
    root.querySelector('#lista').innerHTML = f.length ? f.map(({ p, plan }) => {
      const fum = C.fumDe(p);
      const sub = C.esPuerpera(p, hoy) ? `🤱 Puerperio · día ${C.difDias(p.datos.parto.fecha, hoy)}` : C.esGestante(p) ? (fum ? `${C.edadGestacional(fum).texto} · FPP ${fmtFecha(C.fppDesdeFum(fum))}` : 'Sin FUM') : edad(p.fecha_nac) || 'RN';
      const pend = plan.vencidos[0] || plan.tocan[0] || plan.proximos[0];
      return `<li><a class="fila" href="#/seguimiento?id=${p.id}">${sem(plan.semaforo)}
        <div class="fila-txt"><b>${esc(nombreP(p))}</b><span>${esc(sub)}${p.comunidad ? ' · ' + esc(p.comunidad) : ''}</span>
        ${pend ? `<span class="pend pend-${pend.estado}">${ICONO_EST[pend.estado]} ${esc(pend.nombre)}${plan.vencidos.length + plan.tocan.length > 1 ? ` y ${plan.vencidos.length + plan.tocan.length - 1} más` : ''}</span>` : ''}</div></a></li>`;
    }).join('') : `<li>${vacio(tab === 'ninos' ? '👶' : '🤰', lista.length ? 'Nadie con ese filtro.' : tab === 'ninos' ? 'Aún no hay niños/as menores de 2 años. Se agregan solos al registrar la fecha de nacimiento.' : 'Aún no hay gestantes. Marca "Embarazada" en la ficha del paciente.')}</li>`;
  };
  root.querySelector('#q').oninput = pintar;
  root.querySelectorAll('[data-sem]').forEach((b) => b.onclick = () => {
    filtro = filtro === b.dataset.sem ? '' : b.dataset.sem;
    root.querySelectorAll('[data-sem]').forEach((x) => x.classList.toggle('on', x.dataset.sem === filtro)); pintar();
  });
  root.querySelector('#matriz').onclick = () => exportarMatriz(tab, lista, registros, ctx);
  pintar();
}

function exportarMatriz(tab, lista, registros, ctx) {
  if (!lista.length) return toast('No hay pacientes para exportar', 'error');
  const est = (plan, pref) => plan.items.filter((i) => i.id.startsWith(pref));
  const hecho = (plan, id) => { const it = plan.items.find((i) => i.id === id); return !it ? '' : it.hecho ? it.hecho : it.estado === 'omitido' ? 'N/A' : TXT_EST[it.estado]; };
  const filas = lista.map(({ p, plan }) => {
    const base = { Apellidos: p.apellidos || '', Nombres: p.nombres || '', Cedula: p.cedula || '', Comunidad: p.comunidad || '', Telefono: p.telefono || '' };
    if (tab === 'gestantes') {
      const fum = C.fumDe(p);
      const ctrls = registros.filter((r) => r.paciente_id === p.id && r.tipo === 'control_prenatal' && !r.deleted).sort((a, b) => a.fecha.localeCompare(b.fecha));
      return { ...base, FUM: p.datos?.fum || '', FPP: fum ? C.fppDesdeFum(fum) : '', 'EG hoy': fum ? C.edadGestacional(fum).texto : '',
        'Captacion (fecha)': ctrls[0]?.fecha || '', 'EG captacion': ctrls[0] && fum ? C.edadGestacional(fum, ctrls[0].fecha).texto : '',
        'Captacion temprana': ctrls[0] && fum ? (C.difDias(fum, ctrls[0].fecha) < 84 ? 'SI' : 'NO') : '',
        'N controles': ctrls.length, 'Ultimo control': ctrls[ctrls.length - 1]?.fecha || '',
        'Hb 1er trim': hecho(plan, 'lab-hb-12'), 'Hb 28 sem': hecho(plan, 'lab-hb-28'), 'VIH': hecho(plan, 'lab-vih-12'), 'Sifilis': hecho(plan, 'lab-sifilis-12'),
        'Hierro+ac. folico': plan.items.find((i) => i.id === 'hierro')?.detalle || '', 'dTpa/dT': hecho(plan, 'vac-dtpa'),
        Riesgo: p.datos?.riesgo || '', Semaforo: TXT_SEM[plan.semaforo] || '', Atrasados: plan.vencidos.map((i) => i.nombre).join(' | ') };
    }
    const ctrls = est(plan, 'ctrl-');
    const vacs = est(plan, 'vac-');
    const ultCtrl = registros.filter((r) => r.paciente_id === p.id && r.tipo === 'control_nino' && !r.deleted).sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
    return { ...base, 'Fecha nac.': p.fecha_nac || '', Sexo: p.sexo || '', 'Edad (meses)': C.edadMeses(p.fecha_nac),
      'Controles hechos': ctrls.filter((i) => i.hecho).length, 'Controles esperados a la fecha': ctrls.filter((i) => i.estado !== 'futuro' && i.estado !== 'proximo').length,
      'Ultimo control': ultCtrl?.fecha || '', 'Ultimo peso (kg)': ultCtrl?.datos?.peso ?? '', 'Ultima talla (cm)': ultCtrl?.datos?.talla ?? '', Alimentacion: C.LACTANCIA[ultCtrl?.datos?.lactancia] || '',
      'Vacunas al dia': vacs.some((i) => i.estado === 'vencido') ? 'NO' : 'SI', 'Vacunas atrasadas': vacs.filter((i) => i.estado === 'vencido').map((i) => i.nombre).join(' | '),
      'Tamizaje neonatal': hecho(plan, 'tamiz-neo'), 'Hb 6 meses': hecho(plan, 'hb-6'), 'Micronutrientes': plan.items.find((i) => i.id === 'micro')?.detalle || '',
      'Registro Civil': hecho(plan, 'rc'), Semaforo: TXT_SEM[plan.semaforo] || '', Atrasados: plan.vencidos.map((i) => i.nombre).join(' | ') };
  });
  descargar(`PELDI-${tab}-${hoyISO()}.csv`, csv(filas), 'text/csv;charset=utf-8');
  registrarUso('peldi-matriz');
}

// ───────────────────────── Alertas ─────────────────────────
export async function vistaAlertas(root, ctx, params) {
  const { pacientes, registros, citas } = await cargar();
  const todas = C.calcularAlertas(pacientes, registros, citas);
  let filtro = params.get('f') || 'urgentes';
  const grupos = {
    urgentes: { nombre: 'Atrasados', f: (a) => a.nivel === 'rojo' },
    toca: { nombre: 'Toca ahora', f: (a) => a.nivel === 'amarillo' },
    proximos: { nombre: 'Próximos 14 días', f: (a) => a.nivel === 'azul' },
  };
  root.innerHTML = `
  <h1>🔔 Alertas</h1>
  <p class="muted">Vacunas, controles y exámenes pendientes de tus pacientes, y citas a las que no llegaron.</p>
  <div class="chips">${Object.entries(grupos).map(([k, g]) => `<button class="chip ${filtro === k ? 'on' : ''}" data-f="${k}">${g.nombre} · ${todas.filter(g.f).length}</button>`).join('')}</div>
  <ul id="lista" class="lista"></ul>`;
  const pintar = () => {
    const l = todas.filter(grupos[filtro].f);
    // Agrupar por paciente para no repetir
    const porP = new Map();
    for (const a of l) { if (!a.paciente) continue; if (!porP.has(a.paciente.id)) porP.set(a.paciente.id, []); porP.get(a.paciente.id).push(a); }
    root.querySelector('#lista').innerHTML = porP.size ? [...porP.values()].map((as) => {
      const p = as[0].paciente;
      const textos = as.map((a) => a.cita ? (a.tipo === 'no_asistio' ? `No asistió: ${a.cita.notas || a.cita.tipo}` : `Cita sin marcar: ${a.cita.notas || a.cita.tipo}`) : a.item.nombre);
      const primera = as[0];
      const tipoCita = primera.item?.nuevo ? CITA_DE[primera.item.nuevo.tipo] || 'otro' : primera.cita?.tipo || 'otro';
      const wa = waLink(p, recordatorio(ctx, p, textos.slice(0, 3).join(', ')));
      return `<li class="alerta-it niv-${primera.nivel}">
        <a href="#/${primera.cita && !primera.programa ? 'paciente' : 'seguimiento'}?id=${p.id}" class="alerta-txt"><b>${esc(nombreP(p))}</b>
          ${as.slice(0, 4).map((a, i) => `<span>${a.nivel === 'rojo' ? '🔴' : a.nivel === 'amarillo' ? '🟡' : '🔵'} ${esc(textos[i])} · ${cuando(a.fecha)}</span>`).join('')}
          ${as.length > 4 ? `<span>… y ${as.length - 4} más</span>` : ''}</a>
        <div class="alerta-acc">
          <a class="btn btn-sm btn-borde" href="#/cita-nueva?paciente=${p.id}&tipo=${tipoCita}&notas=${encodeURIComponent(textos.slice(0, 2).join(', '))}">📅 Agendar</a>
          ${wa ? `<a class="btn btn-sm btn-borde" target="_blank" rel="noopener" href="${wa}">💬 Recordar</a>` : ''}
        </div></li>`;
    }).join('') : `<li>${vacio('🎉', filtro === 'urgentes' ? 'Nada atrasado. ¡Excelente seguimiento!' : 'Nada en esta lista.')}</li>`;
  };
  root.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => { filtro = b.dataset.f; root.querySelectorAll('[data-f]').forEach((x) => x.classList.toggle('on', x === b)); pintar(); });
  pintar();
}

// ───────────────────────── Vacunas ─────────────────────────
export async function vistaVacunas(root, ctx, params) {
  const tab = params.get('tab') || 'pendientes';
  const tabs = `<div class="tabs"><a class="${tab === 'pendientes' ? 'on' : ''}" href="#/vacunas">💉 Tarjetero</a><a class="${tab === 'esquema' ? 'on' : ''}" href="#/vacunas?tab=esquema">📋 Esquema</a></div>`;
  if (tab === 'esquema') {
    const porEdad = {};
    for (const v of C.VACUNAS) for (const d of v.dosis) (porEdad[d.meses] ||= []).push(`${v.nombre} · ${d.et}`);
    root.innerHTML = `<h1>Vacunación</h1>${tabs}
      <ul class="lista">${Object.entries(porEdad).sort((a, b) => a[0] - b[0]).map(([m, vs]) => `<li class="fila-simple"><span class="num">${m == 0 ? 'RN' : m >= 60 ? m / 12 + 'a' : m + 'm'}</span>
        <div><b>${m == 0 ? 'Recién nacido' : m >= 60 ? `${m / 12} años` : `${m} meses`}</b>${vs.map((v) => `<span>${esc(v)}</span>`).join('')}</div></li>`).join('')}</ul>
      <section class="bloque"><h2 class="peq">Embarazadas y adultos</h2><ul class="lista">${C.VACUNAS_GESTANTE.map((v) => `<li class="fila-simple"><span class="num">💉</span><div><b>${esc(v.nombre)}</b></div></li>`).join('')}</ul></section>
      <p class="muted peq">Esquema regular del MSP actualizado en agosto de 2025: hexavalente en lugar de pentavalente, neumococo 13 en lugar de neumococo 10, VPH dosis única a niñas y niños de 9 años, Tdap en cada embarazo y COVID-19 en el esquema regular. Los niños con esquema antiguo se registran con pentavalente, fIPV, neumococo 10 o DPT y cuentan como la dosis correspondiente.</p>`;
    return;
  }
  const { pacientes, registros } = await cargar();
  const hoy = hoyISO();
  const ninos = pacientes.filter((p) => p.fecha_nac && C.edadMeses(p.fecha_nac, hoy) < 192 && C.edadMeses(p.fecha_nac, hoy) >= 0)
    .map((p) => ({ p, vacs: C.planPaciente(p, registros, hoy).items.filter((i) => i.grupo === 'Vacunas') }))
    .map((x) => ({ ...x, atr: x.vacs.filter((i) => i.estado === 'vencido'), toca: x.vacs.filter((i) => i.estado === 'toca' || i.estado === 'proximo') }))
    .sort((a, b) => b.atr.length - a.atr.length || b.toca.length - a.toca.length);
  root.innerHTML = `<h1>Vacunación</h1>${tabs}
    <section class="stats tres">
      <div class="stat"><b>${ninos.length}</b><span>menores de 16 años</span></div>
      <div class="stat"><b class="t-rojo">${ninos.filter((x) => x.atr.length).length}</b><span>con vacunas atrasadas</span></div>
      <div class="stat"><b class="t-verde">${ninos.filter((x) => !x.atr.length && !x.toca.length).length}</b><span>al día</span></div>
    </section>
    <ul class="lista">${ninos.length ? ninos.map(({ p, atr, toca }) => `<li><a class="fila" href="#/seguimiento?id=${p.id}">${sem(atr.length ? 'rojo' : toca.length ? 'amarillo' : 'verde')}
      <div class="fila-txt"><b>${esc(nombreP(p))}</b><span>${esc(edad(p.fecha_nac) || 'RN')}${p.comunidad ? ' · ' + esc(p.comunidad) : ''}</span>
      ${atr.length ? `<span class="pend pend-vencido">🔴 ${atr.map((i) => esc(i.nombre)).join(', ')}</span>` : ''}
      ${toca.length ? `<span class="pend pend-toca">🟡 ${toca.map((i) => `${esc(i.nombre)} (${cuando(i.fecha)})`).join(', ')}</span>` : ''}
      ${!atr.length && !toca.length ? '<span class="pend">✅ Al día</span>' : ''}</div></a></li>`).join('')
      : `<li>${vacio('💉', 'Registra pacientes menores de 5 años con su fecha de nacimiento para ver su tarjetero.')}</li>`}</ul>`;
}

// ───────────────────────── Calculadoras ─────────────────────────
const CALCS = {
  fpp: { nombre: 'FPP, edad gestacional y plan de controles', icono: '🤰' },
  imc: { nombre: 'IMC', icono: '⚖️' },
  tfg: { nombre: 'Filtrado glomerular', icono: '🫘' },
  holliday: { nombre: 'Líquidos de mantenimiento (Holliday-Segar)', icono: '💧' },
  goteo: { nombre: 'Goteo IV', icono: '💧' },
};
export function vistaCalc(root, ctx, params) {
  const c = params.get('c');
  if (!CALCS[c]) {
    root.innerHTML = `<h1>Calculadoras</h1><div class="herrs">${Object.entries(CALCS).map(([k, v]) => `<a class="herr listo" href="#/calc?c=${k}"><b>${v.icono} ${esc(v.nombre)}</b></a>`).join('')}</div>`;
    return;
  }
  registrarUso('calc:' + c);
  const f2 = (n, d = 1) => Number.isFinite(n) ? n.toLocaleString('es-EC', { maximumFractionDigits: d, minimumFractionDigits: d }) : '—';
  const forms = {
    fpp: `<div class="dos"><label>FUM<input name="fum" type="date"></label><label>o FPP por ecografía<input name="fpp" type="date"></label></div>
          <label>Fecha de referencia<input name="ref" type="date" value="${hoyISO()}"></label>`,
    imc: `<div class="dos"><label>Peso (kg)<input name="peso" type="number" step="0.1" inputmode="decimal"></label><label>Talla (cm)<input name="talla" type="number" step="0.1" inputmode="decimal"></label></div>`,
    tfg: `<div class="dos"><label>Creatinina (mg/dL)<input name="cr" type="number" step="0.01" inputmode="decimal"></label><label>Edad (años)<input name="edad" type="number" inputmode="numeric"></label></div>
          <div class="dos"><label>Peso (kg) (Cockcroft-Gault)<input name="peso" type="number" step="0.1" inputmode="decimal"></label>
          <label>Sexo<select name="sexo"><option value="F">Femenino</option><option value="M">Masculino</option></select></label></div>`,
    holliday: `<label>Peso (kg)<input name="peso" type="number" step="0.1" inputmode="decimal"></label>`,
    goteo: `<div class="dos"><label>Volumen (mL)<input name="vol" type="number" inputmode="numeric"></label><label>Tiempo (horas)<input name="h" type="number" step="0.5" inputmode="decimal"></label></div>
            <label>Equipo<select name="factor"><option value="20">Macrogotero (20 gotas/mL)</option><option value="10">Macrogotero (10 gotas/mL)</option><option value="15">Macrogotero (15 gotas/mL)</option><option value="60">Microgotero (60 gotas/mL)</option></select></label>`,
  };
  root.innerHTML = `<a href="#/calc" class="volver">← Calculadoras</a><h1>${CALCS[c].icono} ${esc(CALCS[c].nombre)}</h1>
    <form id="fc" class="form" onsubmit="return false">${forms[c]}</form><div id="res" class="card resultado"></div>`;
  const f = root.querySelector('#fc'), res = root.querySelector('#res');
  const calc = () => {
    const d = Object.fromEntries([...f.elements].filter((e) => e.name).map((e) => [e.name, e.type === 'number' ? parseFloat(e.value) : e.value]));
    let h = '';
    if (c === 'fpp') {
      const fum = d.fum || (d.fpp ? C.fumDesdeFpp(d.fpp) : null);
      if (fum) {
        const eg = C.edadGestacional(fum, d.ref || hoyISO());
        h = `<div class="res-grande">${eg.texto}</div><p>Trimestre ${C.trimestre(eg.semanas)} · FPP <b>${fmtFecha(C.fppDesdeFum(fum))}</b>${d.fum ? '' : ` · FUM corregida ${fmtFecha(fum)}`}</p>
          <h2 class="peq">8 contactos prenatales (OMS)</h2><ul class="plan">${C.CONTACTOS_PRENATALES.map((w, i) => {
            const fe = C.sumarDias(fum, w * 7);
            return `<li class="plan-it"><span class="plan-ico">${fe < hoyISO() ? '⚪' : '📅'}</span><div class="plan-txt"><b>Contacto ${i + 1} · ${w} semanas</b><span>${fmtFecha(fe, true)}</span></div></li>`;
          }).join('')}</ul>`;
      }
    } else if (c === 'imc' && d.peso && d.talla) {
      const r = C.imc(d.peso, d.talla);
      h = `<div class="res-grande">${f2(r.valor)} kg/m²</div><p><b>${r.clase}</b> (adultos, OMS)</p>`;
    } else if (c === 'tfg' && d.cr && d.edad) {
      const ckd = C.ckdEpi2021(d.cr, d.edad, d.sexo);
      h = `<div class="res-grande">${f2(ckd, 0)} mL/min/1,73 m²</div><p>CKD-EPI 2021 · Estadio <b>${C.estadioERC(ckd)}</b></p>
        ${d.peso ? `<p>Cockcroft-Gault: <b>${f2(C.cockcroftGault(d.cr, d.edad, d.peso, d.sexo), 0)} mL/min</b> (para ajustar dosis)</p>` : ''}`;
    } else if (c === 'holliday' && d.peso) {
      const r = C.hollidaySegar(d.peso);
      h = `<div class="res-grande">${f2(r.dia, 0)} mL/día</div><p>≈ <b>${f2(r.dia / 24)} mL/h</b> · regla 4-2-1: ${f2(r.hora, 0)} mL/h</p>`;
    } else if (c === 'goteo' && d.vol && d.h) {
      const r = C.goteo(d.vol, d.h, Number(d.factor));
      h = `<div class="res-grande">${f2(r.gotasMin, 0)} gotas/min</div><p>${f2(r.mlh)} mL/h${Number(d.factor) === 60 ? ' (microgotas/min = mL/h)' : ''}</p>`;
    }
    res.innerHTML = h || '<p class="muted">Completa los datos para ver el resultado.</p>';
  };
  f.oninput = calc; calc();
}

// Tarjeta HEARTS: última PA frente a la meta y siguiente paso del protocolo MSP 2021
function tarjetaECNT(p, registros) {
  const u = registros.find((r) => r.tipo === 'control_cronico' && r.datos?.pas);
  const m = metaPA(p), paso = Number(u?.datos?.paso || p.datos?.hearts_paso) || null;
  if (!p.datos?.hta) return '';
  if (!u) return `<div class="card ecnt-card"><b>❤️ Hipertensión · meta &lt; ${m.s}/${m.d}</b><p class="peq">Registra un control con la PA para ver si está en meta y qué paso HEARTS sigue.</p></div>`;
  const ok = paControlada(p, u.datos.pas, u.datos.pad);
  const sig = !ok ? HEARTS.find((h) => h.paso === Math.min(6, Math.max(2, (paso || 1) + 1))) : null;
  return `<div class="card ecnt-card ${ok ? 'ecnt-ok' : 'ecnt-mal'}"><b>${ok ? '🟢' : '🔴'} PA ${u.datos.pas}/${u.datos.pad} · ${ok ? 'en meta' : 'fuera de meta'} (meta &lt; ${m.s}/${m.d})</b>
    <span class="peq">${fmtFecha(u.fecha)}${paso ? ` · recibe paso ${paso}: ${esc(HEARTS[paso - 1].txt)}` : ''}</span>
    ${sig ? `<p class="peq"><b>Si persiste ≥ 140/90 tras 4 semanas con buena adherencia → paso ${sig.paso}:</b> ${esc(sig.txt)}</p>` : ''}
    <small class="muted">Protocolo HEARTS, MSP 2021. No aplica a embarazadas, menores de 15 ni mayores de 80 años.</small></div>`;
}

// ───────────────────────── Programas ─────────────────────────
export async function vistaProgramas(root, ctx, params) {
  const { pacientes, registros } = await cargar();
  const hoy = hoyISO();
  const filas = pacientes.map((p) => ({ p, plan: C.planPaciente(p, registros, hoy) })).filter((x) => x.plan.programas.length);
  let tab = params.get('p') || 'ecnt';
  if (!PROGRAMAS[tab]) tab = 'ecnt';
  const de = (k) => filas.filter((x) => x.plan.programas.includes(k));
  const grupoDe = { ecnt: '❤️ ECNT', pf: '💊 Planificación familiar', am: '🧓 Adulto mayor', tb: '🫁 Tuberculosis', tamizaje: '🔬 Tamizajes' };
  const ls = de(tab).map((x) => {
    const its = x.plan.items.filter((i) => i.grupo === grupoDe[tab]);
    const atr = its.filter((i) => i.estado === 'vencido'), toca = its.filter((i) => i.estado === 'toca' || i.estado === 'proximo');
    return { ...x, atr, toca };
  }).sort((a, b) => b.atr.length - a.atr.length || b.toca.length - a.toca.length);
  const ayuda = {
    ecnt: 'Marca el grupo "ECNT" en la ficha e indica si tiene hipertensión y/o diabetes. El control usa el protocolo HEARTS del MSP.',
    pf: 'Marca "Planificación familiar" en la ficha con el método y la fecha de la última aplicación. Te avisa la próxima dosis o recambio.',
    am: 'Entran solos los pacientes de 65 años o más (o con el grupo "Adulto mayor"). Valoración funcional anual y vacuna de influenza.',
    tb: 'Marca "Tuberculosis" en la ficha con la fecha de inicio del tratamiento. Registra cada dosis observada con un toque.',
    tamizaje: 'Mujeres de 30 a 65 años: prueba de VPH del programa del MSP.',
  }[tab];
  root.innerHTML = `<h1>📋 Programas</h1>
    <div class="chips-scroll">${Object.entries(PROGRAMAS).map(([k, v]) => `<a class="chip ${k === tab ? 'on' : ''}" href="#/programas?p=${k}">${v.icono} ${v.nombre.split(' · ')[0]} · ${de(k).length}</a>`).join('')}</div>
    ${tab === 'tb' ? `<div class="card"><b>🫁 Sintomático respiratorio</b><p class="peq">Toda persona con <b>tos con flema por más de 15 días</b>. Primera prueba: <b>PCR en tiempo real (GeneXpert)</b>, con dos muestras de esputo. Tratamiento de TB sensible: <b>2HRZE/4HR</b>, 150 dosis en 6 meses, diario y directamente observado; baciloscopia de control mensual; VIH al inicio y al final. (GPC MSP 2018 y 2024)</p></div>` : ''}
    <p class="muted peq">${esc(ayuda)}</p>
    <ul class="lista">${ls.length ? ls.map(({ p, atr, toca }) => `<li><a class="fila" href="#/seguimiento?id=${p.id}">${sem(atr.length ? 'rojo' : toca.length ? 'amarillo' : 'verde')}
      <div class="fila-txt"><b>${esc(nombreP(p))}</b><span>${esc(edad(p.fecha_nac) || '')}${p.comunidad ? ' · ' + esc(p.comunidad) : ''}${tab === 'pf' ? ' · ' + esc(METODOS_PF[p.datos.pf_metodo]?.n || '') : ''}</span>
      ${atr.length ? `<span class="pend pend-vencido">🔴 ${atr.map((i) => esc(i.nombre)).join(', ')}</span>` : ''}
      ${toca.length ? `<span class="pend pend-toca">🟡 ${toca.map((i) => `${esc(i.nombre)} (${cuando(i.fecha)})`).join(', ')}</span>` : ''}
      ${!atr.length && !toca.length ? '<span class="pend">✅ Al día</span>' : ''}</div></a></li>`).join('')
      : `<li>${vacio(PROGRAMAS[tab].icono, 'Nadie en este programa todavía.', '<a class="btn btn-sm" href="#/paciente-nuevo">Nuevo paciente</a>')}</li>`}</ul>`;
}
