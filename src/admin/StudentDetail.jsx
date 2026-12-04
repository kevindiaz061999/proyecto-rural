import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../lib/auth.jsx';
import { careerOf } from '../lib/config.js';
import { fmtDateTime, waNumber } from '../lib/util.js';

export default function StudentDetail() {
  const { id } = useParams();
  const { isAdmin } = useAuth();
  const [p, setP] = useState(null);
  const [att, setAtt] = useState(null);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    supabase.from('profiles').select('*').eq('id', id).maybeSingle().then(({ data }) => setP(data));
    supabase.from('attempts').select('id,started_at,finished_at,score,correct,total,minutes,simulacros(name,career,kind)').eq('user_id', id).order('started_at', { ascending: false })
      .then(({ data }) => setAtt(data || []));
  }, [id]);

  async function setRole(role) {
    if (!confirm(`¿Cambiar el rol de ${p.nombres} a "${role}"?`)) return;
    const { error } = await supabase.from('profiles').update({ role }).eq('id', id);
    if (error) return setMsg(error.message);
    setP({ ...p, role }); setMsg('Rol actualizado.');
  }

  if (!p) return <p className="loading">Cargando…</p>;
  const done = (att || []).filter((a) => a.finished_at);
  const avg = done.length ? (done.reduce((s, a) => s + +a.score, 0) / done.length).toFixed(2) : '—';
  const greet = `Hola ${p.nombres.split(' ')[0]} 👋 Te escribimos de MEDUCATORS.`;

  return (
    <>
      <Link className="back" to="/admin/estudiantes">← Todos los estudiantes</Link>
      <div className="cols">
        <div className="card stack" style={{ gap: 6 }}>
          <h2 className="h2">{p.nombres} {p.apellidos}</h2>
          <span>{careerOf(p.carrera)?.name} · {p.semestre}</span>
          <span>{p.universidad}{p.ciudad ? ` · ${p.ciudad}` : ''}</span>
          <span>CACES: <b>{p.caces_fecha}</b></span>
          <span>{p.correo}</span>
          <span>WhatsApp: {p.whatsapp} · {p.consentimiento ? <span className="pill ok">Acepta contacto</span> : <span className="pill hard">No acepta contacto</span>}</span>
          <span className="muted small">Registro: {fmtDateTime(p.created_at)} · Última visita: {fmtDateTime(p.last_seen)}</span>
          <div className="row" style={{ marginTop: 6 }}>
            <a className="btn gold sm" target="_blank" rel="noopener" href={`https://wa.me/${waNumber(p.whatsapp)}?text=${encodeURIComponent(greet)}`}>Escribir por WhatsApp</a>
            <a className="btn ghost sm" href={`mailto:${p.correo}`}>Correo</a>
          </div>
          {isAdmin && (
            <div className="row small" style={{ marginTop: 6 }}>
              <span>Rol: <b>{p.role}</b></span>
              {['student', 'docente', 'admin'].filter((r) => r !== p.role).map((r) => <button key={r} className="linkbtn" onClick={() => setRole(r)}>Hacer {r}</button>)}
              {msg && <span className="okmsg">{msg}</span>}
            </div>
          )}
        </div>
        <div className="kpis" style={{ alignContent: 'start' }}>
          <div className="kpi"><b>{done.length}</b><span>Simulacros terminados</span></div>
          <div className="kpi"><b>{avg}</b><span>Promedio /10</span></div>
          <div className="kpi"><b>{done.length ? Math.max(...done.map((a) => +a.score)).toFixed(2) : '—'}</b><span>Mejor nota</span></div>
        </div>
      </div>
      <h2 className="h2">Avance</h2>
      {!att ? <p className="muted">Cargando…</p> : !att.length ? <p className="muted">Todavía no empieza ningún simulacro.</p> : (
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Simulacro</th><th>Inicio</th><th>Estado</th><th className="num">Correctas</th><th className="num">Nota</th><th className="num">Min</th></tr></thead>
            <tbody>
              {att.map((a) => (
                <tr key={a.id}>
                  <td>{a.finished_at ? <Link to={`/resultado/${a.id}`}>{a.simulacros?.name}</Link> : a.simulacros?.name}</td>
                  <td>{fmtDateTime(a.started_at)}</td>
                  <td>{a.finished_at ? 'Terminado' : 'En curso'}</td>
                  <td className="num">{a.finished_at ? `${a.correct}/${a.total}` : '—'}</td>
                  <td className="num">{a.finished_at ? (+a.score).toFixed(2) : '—'}</td>
                  <td className="num">{a.minutes ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
