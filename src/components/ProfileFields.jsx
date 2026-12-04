import { CAREERS, CACES_FECHAS, SEMESTRES, UNIS } from '../lib/config.js';
import { titleCase } from '../lib/util.js';

export const EMPTY = { nombres: '', apellidos: '', whatsapp: '', carrera: '', universidad: '', semestre: '', ciudad: '', caces_fecha: 'Mayo 2027', consentimiento: false };

export function validateProfile(v) {
  if (v.nombres.trim().length < 2) return 'Escribe tus nombres.';
  if (v.apellidos.trim().length < 2) return 'Escribe tus apellidos.';
  if (v.whatsapp.replace(/\D/g, '').length < 9) return 'Escribe tu número de WhatsApp completo, por ejemplo 0991234567.';
  if (!v.carrera) return 'Elige tu carrera.';
  if (v.universidad.trim().length < 3) return 'Escribe tu universidad.';
  if (!v.semestre) return 'Elige en qué semestre estás.';
  if (!v.consentimiento) return 'Para continuar, marca la casilla de aceptación.';
  return '';
}

export function cleanProfile(v) {
  return {
    nombres: titleCase(v.nombres), apellidos: titleCase(v.apellidos), whatsapp: v.whatsapp.trim(),
    carrera: v.carrera, universidad: v.universidad.trim(), semestre: v.semestre, ciudad: v.ciudad.trim(),
    caces_fecha: v.caces_fecha, consentimiento: v.consentimiento
  };
}

export default function ProfileFields({ v, set }) {
  const f = (k) => ({ id: k, value: v[k] ?? '', onChange: (e) => set({ ...v, [k]: e.target.value }) });
  return (
    <>
      <div className="grid2">
        <label className="fld"><span>Tus nombres</span><input {...f('nombres')} autoComplete="given-name" placeholder="María José" /></label>
        <label className="fld"><span>Tus apellidos</span><input {...f('apellidos')} autoComplete="family-name" placeholder="Pérez Gómez" /></label>
        <label className="fld"><span>WhatsApp</span><input {...f('whatsapp')} type="tel" autoComplete="tel" placeholder="0991234567" /></label>
        <label className="fld"><span>Carrera</span>
          <select {...f('carrera')}><option value="">Elige tu carrera</option>{CAREERS.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select>
        </label>
        <label className="fld"><span>Universidad</span><input {...f('universidad')} list="unis" placeholder="Escribe o elige tu universidad" />
          <datalist id="unis">{UNIS.map((u) => <option key={u} value={u} />)}</datalist>
        </label>
        <label className="fld"><span>¿En qué semestre estás?</span>
          <select {...f('semestre')}><option value="">Elige</option>{SEMESTRES.map((s) => <option key={s}>{s}</option>)}</select>
        </label>
        <label className="fld"><span>Ciudad</span><input {...f('ciudad')} autoComplete="address-level2" placeholder="Quito" /></label>
        <label className="fld"><span>¿Cuándo rindes el CACES?</span>
          <select {...f('caces_fecha')}>{CACES_FECHAS.map((s) => <option key={s}>{s}</option>)}</select>
        </label>
      </div>
      <label className="chk"><input type="checkbox" checked={!!v.consentimiento} onChange={(e) => set({ ...v, consentimiento: e.target.checked })} />
        <span>Acepto que MEDUCATORS guarde estos datos y mis resultados para contactarme por WhatsApp o correo con información de sus cursos, eventos y promociones, conforme a la Ley Orgánica de Protección de Datos Personales del Ecuador.</span>
      </label>
    </>
  );
}
