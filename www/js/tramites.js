// Trámites: oficios y solicitudes del rural (permiso, vacaciones, justificación, insumos, salida extramural, oficio libre).
// El texto se arma con los datos del perfil y del formulario, se puede corregir a mano y sale en PDF o se copia.
import { kv } from './db.js';
import { registrarUso } from './sync.js';
import { esc, toast, hoyISO, fmtFecha, formData, compartirArchivo, parseFecha } from './ui.js';
import { CARRERAS } from './catalog.js';
import { cargarJsPDF, hoja } from './documentos.js';
import { difDias } from './clinica.js';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const fechaLarga = (iso) => { const d = parseFecha(iso); return `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`; };
const dias = (a, b) => a && b && b >= a ? difDias(a, b) + 1 : null;
const cargo = (p) => `${{ medicina: 'médico/a', enfermeria: 'enfermero/a', odontologia: 'odontólogo/a' }[p.carrera] || 'profesional'} de salud rural`;

export const TRAMITES = {
  permiso: { nombre: 'Permiso', icono: '🕐', asunto: 'Solicitud de permiso',
    campos: `<div class="dos"><label>Fecha<input type="date" name="desde" required></label><label>Hasta (si es más de un día)<input type="date" name="hasta"></label></div>
      <div class="dos"><label>Desde la hora<input type="time" name="h1"></label><label>Hasta la hora<input type="time" name="h2"></label></div>
      <label>Motivo<textarea name="motivo" rows="2" required placeholder="Ej. cita médica, trámite personal, calamidad doméstica…"></textarea></label>`,
    cuerpo: (d) => { const n = dias(d.desde, d.hasta);
      return `Por medio del presente, me dirijo a usted para solicitar de la manera más comedida se me conceda permiso ${n > 1 ? `desde el ${fechaLarga(d.desde)} hasta el ${fechaLarga(d.hasta)} (${n} días)` : `el día ${d.desde ? fechaLarga(d.desde) : '____'}`}${d.h1 && d.h2 ? `, de ${d.h1} a ${d.h2}` : ''}, debido a ${d.motivo || '____'}.\n\nMe comprometo a coordinar la cobertura de mis actividades programadas y a reintegrarme a mis funciones al término del permiso.`; } },
  vacaciones: { nombre: 'Vacaciones', icono: '🏖️', asunto: 'Solicitud de vacaciones',
    campos: `<div class="dos"><label>Desde<input type="date" name="desde" required></label><label>Hasta<input type="date" name="hasta" required></label></div>
      <label>Reintegro<input type="date" name="reintegro"></label>
      <label>Quién cubre (opcional)<input name="reemplazo" placeholder="Nombre del profesional que cubre"></label>`,
    cuerpo: (d) => { const n = dias(d.desde, d.hasta);
      return `Por medio del presente, me permito solicitar a usted se me autorice hacer uso de mis vacaciones desde el ${d.desde ? fechaLarga(d.desde) : '____'} hasta el ${d.hasta ? fechaLarga(d.hasta) : '____'}${n ? ` (${n} días calendario)` : ''}${d.reintegro ? `, con reintegro a mis funciones el ${fechaLarga(d.reintegro)}` : ''}.${d.reemplazo ? `\n\nDurante este periodo, las actividades serán cubiertas por ${d.reemplazo}.` : ''}\n\nQuedo atento/a a su autorización conforme a la planificación del establecimiento.`; } },
  justificacion: { nombre: 'Justificación', icono: '📎', asunto: 'Justificación de inasistencia',
    campos: `<div class="dos"><label>Fecha de la falta<input type="date" name="desde" required></label><label>Hasta<input type="date" name="hasta"></label></div>
      <label>Motivo<textarea name="motivo" rows="2" required placeholder="Ej. enfermedad, cierre de la vía, emergencia familiar…"></textarea></label>
      <label>Documento de respaldo que adjuntas<input name="adjunto" placeholder="Ej. certificado médico del IESS"></label>`,
    cuerpo: (d) => { const n = dias(d.desde, d.hasta);
      return `Por medio del presente, me dirijo a usted para justificar mi inasistencia ${n > 1 ? `desde el ${fechaLarga(d.desde)} hasta el ${fechaLarga(d.hasta)}` : `del día ${d.desde ? fechaLarga(d.desde) : '____'}`}, debido a ${d.motivo || '____'}.${d.adjunto ? `\n\nAdjunto ${d.adjunto} como respaldo.` : ''}\n\nSolicito comedidamente se considere la presente justificación.`; } },
  insumos: { nombre: 'Insumos y medicamentos', icono: '📦', asunto: 'Solicitud de medicamentos e insumos',
    campos: `<label>Lista (uno por línea: cantidad y nombre)<textarea name="lista" rows="6" required placeholder="100 Paracetamol 500 mg tabletas&#10;20 Sales de rehidratación oral&#10;2 Cajas de guantes de manejo talla M"></textarea></label>
      <label>Para qué / justificación<input name="motivo" placeholder="Ej. brigada en la comunidad X, stock agotado, campaña de vacunación"></label>`,
    cuerpo: (d) => `Por medio del presente, solicito a usted de la manera más comedida se disponga la entrega de los siguientes medicamentos e insumos para el ${d.unidad || 'establecimiento'}${d.motivo ? `, con el fin de ${d.motivo}` : ''}:\n\n${(d.lista || '').split('\n').map((x) => x.trim()).filter(Boolean).map((x, i) => `${i + 1}. ${x}`).join('\n') || '____'}\n\nAgradezco de antemano la atención brindada.` },
  extramural: { nombre: 'Salida extramural', icono: '🚶', asunto: 'Notificación de actividad extramural',
    campos: `<div class="dos"><label>Fecha<input type="date" name="desde" required></label><label>Hora de salida<input type="time" name="h1"></label></div>
      <label>Comunidad / lugar<input name="lugar" required></label>
      <label>Actividad<textarea name="motivo" rows="2" required placeholder="Ej. visitas domiciliarias a embarazadas y menores de 2 años, vacunación casa a casa…"></textarea></label>
      <label class="check"><input type="checkbox" name="transporte"> Necesito transporte</label>`,
    cuerpo: (d) => `Por medio del presente, comunico a usted que el día ${d.desde ? fechaLarga(d.desde) : '____'}${d.h1 ? `, a partir de las ${d.h1}` : ''}, realizaré actividad extramural en ${d.lugar || '____'}, con el objetivo de ${d.motivo || '____'}.${d.transporte ? '\n\nPara el efecto, solicito comedidamente se disponga el transporte necesario.' : ''}\n\nAl término de la actividad entregaré el reporte correspondiente.` },
  libre: { nombre: 'Oficio libre', icono: '✉️', asunto: '',
    campos: `<label>Asunto<input name="asunto" required></label><label>Contenido<textarea name="motivo" rows="5" required></textarea></label>`,
    cuerpo: (d) => d.motivo || '' },
};

// Texto completo del oficio
export function oficio(tipo, d, perfil) {
  const T = TRAMITES[tipo];
  const lugarFecha = `${d.ciudad || perfil.canton || '________'}, ${fechaLarga(d.fecha || hoyISO())}`;
  const dest = [d.dest_titulo ? `${d.dest_titulo} ${d.dest_nombre || ''}`.trim() : d.dest_nombre, d.dest_cargo, d.dest_inst].filter(Boolean);
  return {
    lugarFecha, numero: d.numero || '', asunto: d.asunto || T.asunto,
    destinatario: [...(dest.length ? dest : ['________']), 'Presente.-'],
    saludo: 'De mi consideración:',
    cuerpo: T.cuerpo({ ...d, unidad: perfil.unidad_salud }),
    cierre: 'Por la atención que se digne dar a la presente, anticipo mis agradecimientos.\n\nAtentamente,',
  };
}
export const textoOficio = (o, perfil) => [o.lugarFecha, o.numero ? `Oficio N.º ${o.numero}` : '', '', ...o.destinatario, '', `Asunto: ${o.asunto}`, '', o.saludo, '', o.cuerpo, '', o.cierre, '', '', '______________________', perfil.nombre || '', `${cargo(perfil)[0].toUpperCase() + cargo(perfil).slice(1)}${perfil.unidad_salud ? ' · ' + perfil.unidad_salud : ''}`, perfil.cedula ? `C.I. ${perfil.cedula}` : ''].filter((x, i, a) => x !== '' || a[i - 1] !== '').join('\n');

export async function vistaTramites(root, ctx, params) {
  registrarUso('tramites');
  const perfil = ctx.perfil || {};
  const tipo = TRAMITES[params.get('t')] ? params.get('t') : null;
  if (!tipo) {
    root.innerHTML = `<h1>Trámites</h1>
    <p class="muted">Oficios listos para imprimir o enviar. Se llenan con tus datos del perfil y los corriges antes de descargar.</p>
    <div class="herrs">${Object.entries(TRAMITES).map(([k, t]) => `<a class="herr listo" href="#/tramites?t=${k}" style="--c:#006192"><b>${t.icono} ${t.nombre}</b><span>${esc(t.asunto || 'Escribe el asunto y el contenido')}</span></a>`).join('')}</div>
    ${!perfil.unidad_salud ? `<p class="aviso" style="margin-top:1rem">Completa tu unidad de salud en <a href="#/perfil">Mi perfil</a> para que salga en el encabezado.</p>` : ''}`;
    return;
  }
  const T = TRAMITES[tipo];
  const dest = (await kv.get('tramites:destinatario')) || {};
  root.innerHTML = `
  <h1>${T.icono} ${T.nombre}</h1>
  <form id="f" class="form card">
    <div class="dos"><label>Ciudad<input name="ciudad" value="${esc(dest.ciudad || perfil.canton || '')}" placeholder="Ej. Riobamba"></label><label>Fecha del oficio<input type="date" name="fecha" value="${hoyISO()}"></label></div>
    <label>N.º de oficio (opcional)<input name="numero" placeholder="Ej. CS-SP-2026-015"></label>
    <fieldset><legend>Dirigido a</legend><div class="form">
      <div class="dos"><label>Título<input name="dest_titulo" value="${esc(dest.dest_titulo || '')}" placeholder="Dr. / Lcda. / Mgs."></label><label>Nombre<input name="dest_nombre" value="${esc(dest.dest_nombre || '')}"></label></div>
      <label>Cargo<input name="dest_cargo" value="${esc(dest.dest_cargo || '')}" placeholder="Ej. Responsable de la Oficina Técnica 17D03"></label>
      <label>Institución<input name="dest_inst" value="${esc(dest.dest_inst || '')}" placeholder="Ej. Ministerio de Salud Pública"></label>
    </div></fieldset>
    ${T.campos}
  </form>
  <section class="bloque"><h2 class="peq">Texto del oficio (puedes corregirlo)</h2>
    <textarea id="txt" class="tr-txt" rows="16"></textarea>
  </section>
  <div class="inf-acciones"><button class="btn btn-grande btn-cta" id="pdf">Descargar PDF</button><button class="btn btn-borde" id="copiar">Copiar texto</button></div>
  <p class="muted peq">Revisa el formato y los plazos que pide tu Oficina Técnica o tu tutor: este es un modelo de redacción, no reemplaza los formularios oficiales.</p>`;

  const f = root.querySelector('#f'), txt = root.querySelector('#txt');
  let editado = false;
  const armar = () => { const d = formData(f); return { d, o: oficio(tipo, d, perfil) }; };
  const pintar = () => { if (!editado) txt.value = textoOficio(armar().o, perfil); };
  f.addEventListener('input', pintar); f.addEventListener('change', pintar);
  txt.addEventListener('input', () => { editado = true; });
  pintar();
  const guardarDest = () => { const d = formData(f); kv.set('tramites:destinatario', { ciudad: d.ciudad, dest_titulo: d.dest_titulo, dest_nombre: d.dest_nombre, dest_cargo: d.dest_cargo, dest_inst: d.dest_inst }); };

  root.querySelector('#copiar').onclick = async () => { guardarDest(); try { await navigator.clipboard.writeText(txt.value); toast('Texto copiado'); } catch { toast('No se pudo copiar', 'error'); } };
  root.querySelector('#pdf').onclick = async (e) => {
    if (!f.reportValidity()) return;
    guardarDest();
    const b = e.currentTarget; b.disabled = true;
    try {
      const { jsPDF } = await cargarJsPDF();
      const doc = new jsPDF({ unit: 'mm', format: 'a4' });
      const H = hoja(doc, perfil, ' ', 'a4');
      H.y -= 8;
      // El texto final es el del cuadro (con las correcciones); la firma la dibuja hoja()
      const lineas = txt.value.replace(/\n+_{6,}[\s\S]*$/, '').split('\n');
      lineas.forEach((l, i) => {
        if (i === 0) { doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(11, 28, 48); doc.text(l, H.W - H.m, H.y, { align: 'right' }); H.y += 6; return; }
        if (/^Asunto:/.test(l)) return H.texto(l, { tam: 10.5, negrita: true });
        if (/^Oficio N\.º/.test(l)) return H.texto(l, { tam: 10, negrita: true });
        if (l === '') return H.espacio(2.5);
        H.texto(l, { tam: 10.5, esp: 1.9 });
      });
      H.firma();
      await compartirArchivo(`${T.nombre.replace(/\s+/g, '_')}_${formData(f).fecha || hoyISO()}.pdf`, doc.output('blob'));
      registrarUso('tramite:' + tipo);
      toast('PDF listo');
    } catch (err) { toast('No se pudo generar el PDF: ' + (err?.message || err), 'error'); }
    b.disabled = false;
  };
}
