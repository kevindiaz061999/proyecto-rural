import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase, fetchAll } from '../lib/supabase.js';
import { CAREERS, CACES_FECHAS, SEMESTRES, careerOf } from '../lib/config.js';
import { download, fmtDate, fmtDateTime, toCSV, waNumber } from '../lib/util.js';

const PAGE = 50;

export default function Students() {
  const nav = useNavigate();
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const [f, setF] = useState({ q: '', carrera: '', semestre: '', caces: '', uni: '', consent: '', sort: 'created_at' });
  const [page, setPage] = useState(0);

  useEffect(() => {
    fetchAll(() => supabase.from('v_estudiantes').select('*').eq('role', 'student').order('created_at', { ascending: false }))
      .then(setRows).catch((e) => setErr(e.message));
  }, []);

  const list = useMemo(() => {
    if (!rows) return [];
    const q = f.q.trim().toLowerCase();
    const uni = f.uni.trim().toLowerCase();
    const out = rows.filter((r) =>
      (!f.carrera || r.carrera === f.carrera) && (!f.semestre || r.semestre === f.semestre) && (!f.caces || r.caces_fecha === f.caces) &&
      (!uni || r.universidad.toLowerCase().includes(uni)) && (!f.consent || String(r.consentimiento) === f.consent) &&
      (!q || `${r.nombres} ${r.apellidos} ${r.correo} ${r.whatsapp} ${r.ciudad}`.toLowerCase().includes(q)));
    const key = f.sort;
    return out.sort((a, b) => (key === 'promedio' || key === 'terminados' ? (+b[key] || 0) - (+a[key] || 0) : String(b[key] || '').localeCompare(String(a[key] || ''))));
  }, [rows, f]);

  useEffect(() => setPage(0), [f]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  function exportCSV() {
    const cols = [
      { label: 'Nombres', key: 'nombres' }, { label: 'Apellidos', key: 'apellidos' }, { label: 'Correo', key: 'correo' },
      { label: 'WhatsApp', key: 'whatsapp' }, { label: 'WhatsApp internacional', get: (r) => waNumber(r.whatsapp) },
      { label: 'Carrera', get: (r) => careerOf(r.carrera)?.name || '' }, { label: 'Universidad', key: 'universidad' },
      { label: 'Semestre', key: 'semestre' }, { label: 'Ciudad', key: 'ciudad' }, { label: 'CACES', key: 'caces_fecha' },
      { label: 'Acepta contacto', get: (r) => (r.consentimiento ? 'Sí' : 'No') }, { label: 'Registro', get: (r) => fmtDate(r.created_at) },
      { label: 'Simulacros terminados', key: 'terminados' }, { label: 'Promedio', key: 'promedio' }, { label: 'Mejor nota', key: 'mejor' },
      { label: 'Última actividad', get: (r) => fmtDateTime(r.ultima_actividad) }
    ];
    download(`meducators-estudiantes-${new Date().toISOString().slice(0, 10)}.csv`, toCSV(list, cols));
  }

  if (err) return <p className="err">{err}</p>;
  if (!rows) return <p className="loading">Cargando estudiantes…</p>;
  const shown = list.slice(page * PAGE, (page + 1) * PAGE);
  const pages = Math.ceil(list.length / PAGE);

  return (
    <>
      <div className="filters">
        <input className="inp" placeholder="Buscar nombre, correo, WhatsApp…" value={f.q} onChange={set('q')} />
        <select className="inp" value={f.carrera} onChange={set('carrera')}><option value="">Todas las carreras</option>{CAREERS.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select>
        <input className="inp" placeholder="Universidad contiene…" value={f.uni} onChange={set('uni')} />
        <select className="inp" value={f.semestre} onChange={set('semestre')}><option value="">Todos los semestres</option>{SEMESTRES.map((s) => <option key={s}>{s}</option>)}</select>
        <select className="inp" value={f.caces} onChange={set('caces')}><option value="">Todas las fechas CACES</option>{CACES_FECHAS.map((s) => <option key={s}>{s}</option>)}</select>
        <select className="inp" value={f.consent} onChange={set('consent')}><option value="">Contacto: todos</option><option value="true">Aceptan contacto</option><option value="false">No aceptan</option></select>
        <select className="inp" value={f.sort} onChange={set('sort')}><option value="created_at">Más recientes</option><option value="ultima_actividad">Última actividad</option><option value="promedio">Mejor promedio</option><option value="terminados">Más simulacros</option></select>
      </div>
      <div className="row between">
        <b>{list.length} estudiantes</b>
        <button className="btn sm" onClick={exportCSV}>Exportar a Excel (CSV)</button>
      </div>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Estudiante</th><th>WhatsApp</th><th>Carrera</th><th>Universidad</th><th>Semestre</th><th>CACES</th><th className="num">Terminados</th><th className="num">Promedio</th><th>Registro</th></tr></thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id} className="click" onClick={() => nav(`/admin/estudiantes/${r.id}`)}>
                <td><b>{r.nombres} {r.apellidos}</b><br /><span className="muted small">{r.correo}</span></td>
                <td><a href={`https://wa.me/${waNumber(r.whatsapp)}`} target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()}>{r.whatsapp}</a></td>
                <td>{careerOf(r.carrera)?.name || '—'}</td>
                <td>{r.universidad}</td>
                <td>{r.semestre}</td>
                <td>{r.caces_fecha}</td>
                <td className="num">{r.terminados}</td>
                <td className="num">{r.promedio ?? '—'}</td>
                <td>{fmtDate(r.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="row">
          <button className="btn ghost sm" disabled={!page} onClick={() => setPage(page - 1)}>← Anterior</button>
          <span className="muted small">Página {page + 1} de {pages}</span>
          <button className="btn ghost sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Siguiente →</button>
        </div>
      )}
    </>
  );
}
