import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { careerOf } from '../lib/config.js';

function HBars({ rows, label = (r) => r.k, value = (r) => r.n, extra }) {
  const max = Math.max(1, ...rows.map(value));
  if (!rows.length) return <p className="muted small">Sin datos todavía.</p>;
  return (
    <div className="bars">
      {rows.map((r, i) => (
        <div className="hbar" key={i}>
          <span>{label(r)}</span><span className="num">{value(r)}{extra ? extra(r) : ''}</span>
          <span className="t"><i style={{ width: (value(r) / max) * 100 + '%' }} /></span>
        </div>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const [r, setR] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    supabase.rpc('admin_resumen').then(({ data, error }) => (error ? setErr(error.message) : setR(data)));
  }, []);
  if (err) return <p className="err">{err}</p>;
  if (!r) return <p className="loading">Cargando resumen…</p>;

  // Últimos 30 días, rellenando los días sin registros
  const byDay = Object.fromEntries(r.por_dia.map((x) => [x.k, x.n]));
  const days = [...Array(30)].map((_, i) => {
    const d = new Date(Date.now() - (29 - i) * 86400000).toISOString().slice(0, 10);
    return { k: d, n: byDay[d] || 0 };
  });
  const maxDay = Math.max(1, ...days.map((d) => d.n));

  return (
    <>
      <div className="kpis">
        <div className="kpi"><b>{r.inscritos}</b><span>Estudiantes inscritos</span></div>
        <div className="kpi"><b>{r.nuevos_7d}</b><span>Nuevos esta semana</span></div>
        <div className="kpi"><b>{r.con_consentimiento}</b><span>Aceptan ser contactados</span></div>
        <div className="kpi"><b>{r.terminados}</b><span>Simulacros terminados</span></div>
        <div className="kpi"><b>{r.intentos - r.terminados}</b><span>Simulacros en curso</span></div>
        <div className="kpi"><b>{r.promedio ?? '—'}</b><span>Nota promedio /10</span></div>
      </div>
      <div className="card stack" style={{ gap: 8 }}>
        <b>Registros por día · últimos 30 días</b>
        <div className="daybars" aria-label="Registros por día">
          {days.map((d) => <i key={d.k} title={`${d.k}: ${d.n}`} style={{ height: (d.n / maxDay) * 100 + '%' }} />)}
        </div>
        <div className="row between small muted"><span>{days[0].k}</span><span>Hoy</span></div>
      </div>
      <div className="panels">
        <div className="card stack"><b>Por carrera</b><HBars rows={r.por_carrera} /></div>
        <div className="card stack"><b>¿Cuándo rinden el CACES?</b><HBars rows={r.por_caces} /></div>
        <div className="card stack"><b>Por semestre</b><HBars rows={r.por_semestre} /></div>
        <div className="card stack"><b>Por universidad (top 25)</b><HBars rows={r.por_universidad} /></div>
        <div className="card stack" style={{ gridColumn: '1 / -1' }}><b>Simulacros más hechos</b>
          <HBars rows={r.por_simulacro} label={(x) => `${careerOf(x.career)?.name} · ${x.k}`} extra={(x) => ` · prom. ${x.prom}`} />
        </div>
      </div>
    </>
  );
}
