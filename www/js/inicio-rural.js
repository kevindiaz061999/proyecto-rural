// Checklist del inicio del rural: requisitos oficiales de la convocatoria del MSP, lo que se hace al
// ingresar a la plaza y la primera semana en la unidad. El avance se guarda en el teléfono.
// Los requisitos citan la Convocatoria MSP para el Año de Salud Rural, período enero–diciembre 2027.
import { kv } from './db.js';
import { registrarUso } from './sync.js';
import { esc, toast } from './ui.js';

const M = 'medicina', E = 'enfermeria', O = 'odontologia';
const CONVOCATORIA = 'https://www.salud.gob.ec/wp-content/uploads/2026/12/CONVOCATORIA-ENERO-DICIEMBRE-2027-NUEVA-CONVOCATORIA.pdf';

// fuente: 'msp' = convocatoria oficial · 'ley' = norma general del servidor público · 'consejo' = recomendación de Rural360
export const GRUPOS = [
  { id: 'req', titulo: 'Requisitos de la convocatoria del MSP', icono: '📋',
    nota: 'Lo que pide la convocatoria oficial (período enero–diciembre 2027). Si ya postulaste, estos ya los tienes: márcalos para tener todo en orden.',
    items: [
      { id: 'cedula', t: 'Cédula de identidad vigente', d: 'Emitida por el Registro Civil. Si eres extranjero/a, cédula ecuatoriana vigente: todos los requisitos deben estar con ese mismo número.', f: 'msp' },
      { id: 'titulo', t: 'Título de tercer nivel registrado', d: 'Registrado en el Ministerio de Educación, Deporte y Cultura (MINEDEC). Revisa que tus nombres coincidan con la cédula.', f: 'msp' },
      { id: 'ehep', t: 'Examen de habilitación (EHEP) aprobado', d: 'Lo emite el CACES. Es requisito para entrar al rural, junto con los demás.', f: 'msp' },
      { id: 'firma', t: 'Firma electrónica activa (archivo o token)', d: 'Se obtiene en el Registro Civil, el Consejo de la Judicatura, Security Data, ANF AC u otras entidades autorizadas. Revisa la fecha de caducidad: la vas a usar todo el año.', f: 'msp' },
      { id: 'impedimento', t: 'Sin impedimento para ejercer cargo público', d: 'Verifícalo en el Ministerio del Trabajo. Si sale que tienes impedimento, acude a la institución que lo registró antes de seguir.', link: 'https://calculadoras.trabajo.gob.ec/impedimento', f: 'msp' },
      { id: 'sustituto', t: 'Certificado de sustituto (solo si aplica)', d: 'Sustitutos directos o por solidaridad deben estar registrados en el Ministerio del Trabajo.', f: 'msp', opcional: true },
    ] },
  { id: 'ingreso', titulo: 'Al ingresar a tu plaza', icono: '🏥',
    nota: 'Lo que toca hacer al empezar como servidor/a público/a. La lista exacta de papeles la da Talento Humano de tu Dirección Provincial u Oficina Técnica.',
    items: [
      { id: 'declaracion', t: 'Declaración patrimonial jurada de inicio de gestión', d: 'Todo servidor público la presenta al empezar y al terminar su gestión (Constitución, art. 231). Se hace en línea en la Contraloría General del Estado. Guarda el comprobante.', link: 'https://www.contraloria.gob.ec', f: 'ley' },
      { id: 'th', t: 'Entregar los documentos que pida Talento Humano', d: 'Pregunta la lista exacta y los plazos. Suelen pedir copia de cédula, certificado bancario para tu sueldo y foto tamaño carné. Agrega abajo, en "Mis pendientes", lo que te pidan.', f: 'consejo' },
      { id: 'contrato', t: 'Firmar tu contrato o acción de personal', d: 'Lee la fecha de inicio y de fin, el lugar de trabajo y el horario. Guarda una copia (foto o PDF).', f: 'consejo' },
      { id: 'cuenta', t: 'Cuenta bancaria a tu nombre lista', d: 'Para recibir el sueldo. Confirma en Talento Humano qué bancos aceptan.', f: 'consejo' },
    ] },
  { id: 'semana', titulo: 'Tu primera semana en la unidad', icono: '🗓️',
    nota: 'Recomendaciones de Rural360 para arrancar ordenado/a.',
    items: [
      { id: 'plaza', t: 'Completa tu plaza en la app', d: 'Unidad de salud, Oficina Técnica y fechas. Así salen bien tus documentos, certificados e informes.', ruta: '#/perfil', f: 'consejo' },
      { id: 'director', t: 'Preséntate con el director/a de la unidad', d: 'Pide tu horario, cómo se organizan los turnos, las reuniones y a quién reportas.', ruta: '#/turnos', f: 'consejo' },
      { id: 'pras', t: 'Pide tu usuario del PRAS', d: 'Y de los demás sistemas que use tu unidad. Pregunta cómo y hasta cuándo se registran las atenciones.', f: 'consejo' },
      { id: 'sector', t: 'Conoce tu sector y tus comunidades', d: 'Pide el croquis o mapa parlante, las fichas familiares y los grupos prioritarios de tu zona.', ruta: '#/mapa', f: 'consejo' },
      { id: 'referencia', t: 'Guarda los teléfonos de emergencia', d: 'ECU 911, el hospital de referencia, la ambulancia y la Oficina Técnica. Pregunta cómo se hace una referencia (053) en tu zona.', f: 'consejo' },
      { id: 'peldi', t: 'Ubica a embarazadas y menores de 2 años', d: 'Son prioridad: revisa quiénes están en control y quiénes faltan.', ruta: '#/peldi', f: 'consejo', carreras: [M, E] },
      { id: 'frio', t: 'Revisa el vacunatorio y la cadena de frío', d: 'Termómetro, registro de temperatura dos veces al día y plan de contingencia si se va la luz.', ruta: '#/inmuno?tab=frio', f: 'consejo', carreras: [E, M] },
      { id: 'tarjetero', t: 'Revisa el tarjetero de vacunas', d: 'Identifica a los niños con vacunas atrasadas.', ruta: '#/vacunas', f: 'consejo', carreras: [E] },
      { id: 'consultorio', t: 'Revisa tu consultorio odontológico', d: 'Sillón, esterilización (autoclave), instrumental, materiales e insumos. Haz una lista de lo que falta y pídelo por oficio.', ruta: '#/tramites?t=insumos', f: 'consejo', carreras: [O] },
      { id: 'preventivo', t: 'Arma tu calendario preventivo', d: 'Flúor barniz, profilaxis y sellantes para escuelas y grupos prioritarios.', ruta: '#/odonto?tab=preventivo', f: 'consejo', carreras: [O] },
    ] },
  { id: 'fin', titulo: 'Para no olvidar al terminar', icono: '🏁',
    nota: 'Déjalo anotado desde ahora.',
    items: [
      { id: 'declaracion-fin', t: 'Declaración patrimonial jurada de fin de gestión', d: 'Igual que la de inicio, al terminar el rural (Constitución, art. 231).', link: 'https://www.contraloria.gob.ec', f: 'ley' },
      { id: 'informe-final', t: 'Informe final del rural', d: 'Ve armándolo con tus informes mensuales.', ruta: '#/informes', f: 'consejo' },
    ] },
];

const ETQ = { msp: 'Convocatoria MSP', ley: 'Norma', consejo: 'Consejo' };
const visible = (it, carrera) => !it.carreras || !carrera || it.carreras.includes(carrera);

export async function vistaInicioRural(root, ctx) {
  registrarUso('inicio-rural');
  const perfil = ctx.perfil || {};
  let hechos = (await kv.get('inicio-rural:hechos')) || {};
  let propios = (await kv.get('inicio-rural:propios')) || [];

  const pintar = () => {
    const grupos = GRUPOS.map((g) => ({ ...g, items: g.items.filter((it) => visible(it, perfil.carrera)) }));
    const todos = [...grupos.flatMap((g) => g.items.filter((it) => !it.opcional).map((it) => it.id)), ...propios.map((p) => 'p:' + p.id)];
    const listos = todos.filter((id) => hechos[id]).length;
    const pct = todos.length ? Math.round((listos / todos.length) * 100) : 0;
    const fila = (id, t, d, extra = '') => `<li class="ir-item${hechos[id] ? ' ok' : ''}"><label><input type="checkbox" data-id="${esc(id)}" ${hechos[id] ? 'checked' : ''}><span><b>${esc(t)}</b>${d ? `<small>${esc(d)}</small>` : ''}</span></label>${extra}</li>`;
    root.innerHTML = `<h1>🚀 Inicio del rural</h1>
    <p class="muted">Todo lo que necesitas tener listo para empezar tu año rural, en orden. Se guarda en este teléfono.</p>
    <div class="card ir-avance"><b>${listos} de ${todos.length} listos</b><span>${pct}%</span><div class="barra ir-barra"><div style="width:${pct}%"></div></div></div>
    ${grupos.map((g) => `<section class="bloque"><h2>${g.icono} ${esc(g.titulo)}</h2><p class="muted peq">${esc(g.nota)}</p>
      <ul class="ir-lista">${g.items.map((it) => fila(it.id, it.t + (it.opcional ? ' (opcional)' : ''), it.d,
        `<div class="ir-acc"><em class="ir-f ir-${it.f}">${ETQ[it.f]}</em>${it.link ? `<a href="${esc(it.link)}" target="_blank" rel="noopener">Abrir página ↗</a>` : ''}${it.ruta ? `<a href="${esc(it.ruta)}">Ir en la app →</a>` : ''}</div>`)).join('')}</ul></section>`).join('')}
    <section class="bloque"><h2>📝 Mis pendientes</h2><p class="muted peq">Agrega lo que te pida tu Dirección Provincial, tu Oficina Técnica o tu unidad.</p>
      <ul class="ir-lista">${propios.map((p) => fila('p:' + p.id, p.t, '', `<div class="ir-acc"><button class="btn-link" data-del="${esc(p.id)}">Quitar</button></div>`)).join('') || '<li class="muted peq">Todavía no agregas nada.</li>'}</ul>
      <form id="nuevo" class="ir-nuevo"><input name="t" placeholder="Ej. Certificado de salud ocupacional" maxlength="120" required><button class="btn btn-borde">Agregar</button></form>
    </section>
    <p class="muted peq">Requisitos tomados de la <a href="${CONVOCATORIA}" target="_blank" rel="noopener">Convocatoria oficial del MSP, período enero–diciembre 2027</a>. Si tu Dirección Provincial te pide algo distinto, manda lo que diga ella.</p>`;

    root.querySelectorAll('input[data-id]').forEach((c) => c.onchange = async () => {
      if (c.checked) hechos[c.dataset.id] = new Date().toISOString(); else delete hechos[c.dataset.id];
      await kv.set('inicio-rural:hechos', hechos);
      const y = window.scrollY; pintar(); window.scrollTo(0, y);
    });
    root.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => {
      propios = propios.filter((p) => p.id !== b.dataset.del);
      delete hechos['p:' + b.dataset.del];
      await kv.set('inicio-rural:propios', propios); await kv.set('inicio-rural:hechos', hechos);
      pintar();
    });
    root.querySelector('#nuevo').onsubmit = async (e) => {
      e.preventDefault();
      const t = e.target.t.value.trim(); if (!t) return;
      propios.push({ id: Date.now().toString(36), t });
      await kv.set('inicio-rural:propios', propios);
      toast('Agregado'); pintar();
    };
  };
  pintar();
}
