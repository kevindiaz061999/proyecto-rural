import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../lib/auth.jsx';
import { careerOf, CACES_FECHAS, CACES_MES, waLink } from '../lib/config.js';
import { monthsUntil } from '../lib/util.js';
import { Footer, Promo, Proof } from '../components/Layout.jsx';

export default function Career() {
  const { code, tab = 'simulacros' } = useParams();
  const c = careerOf(code);
  if (!c) return <Navigate to="/" replace />;
  return (
    <div className="wrap stack">
      <Link className="back" to="/">← Todas las carreras</Link>
      <section className="chead" style={{ background: c.color }}>
        <p className="eyebrow" style={{ color: '#fff', opacity: .85 }}>MEDUCATORS · {c.icon}</p>
        <h1>{c.name}</h1>
      </section>
      <div className="tabs" role="tablist">
        <Link role="tab" className={tab === 'simulacros' ? 'on' : ''} to={`/carrera/${code}`}>🎯 Simulacros CACES 2027</Link>
        <Link role="tab" className={tab === 'ferias' ? 'on' : ''} to={`/carrera/${code}/ferias`}>🏆 Ferias</Link>
      </div>
      {tab === 'ferias' ? <Ferias c={c} /> : <Simulacros c={c} />}
      <Promo />
      <Footer />
    </div>
  );
}

function CacesDate() {
  const { user, profile, reloadProfile } = useAuth();
  const [local, setLocal] = useState(() => localStorage.getItem('meducators:caces') || '');
  const value = profile?.caces_fecha || local;
  async function pick(v) {
    setLocal(v);
    localStorage.setItem('meducators:caces', v);
    if (user) {
      await supabase.from('profiles').update({ caces_fecha: v }).eq('id', user.id);
      reloadProfile();
    }
  }
  const date = CACES_MES[value];
  const days = date ? monthsUntil(date) : null;
  return (
    <div className="card stack" style={{ gap: 10 }}>
      <b>¿Cuándo rindes el CACES?</b>
      <div className="seg">
        {CACES_FECHAS.map((f) => <button key={f} className={value === f ? 'on' : ''} onClick={() => pick(f)}>{f}</button>)}
      </div>
      {days > 0 && <p className="muted small">Te quedan unos <b>{Math.round(days / 30)} meses</b> (≈{days} días) para la convocatoria de {value}. Haz un simulacro general cada mes y refuerza con los mini simulacros.</p>}
    </div>
  );
}

function Simulacros({ c }) {
  const { user } = useAuth();
  const [sims, setSims] = useState(null);
  const [att, setAtt] = useState([]);
  const [err, setErr] = useState('');

  useEffect(() => {
    setSims(null);
    supabase.from('simulacros').select('id,slug,kind,name,component,time_seconds,hard,question_ids,sort').eq('career', c.code).in('kind', ['general', 'mini']).eq('published', true).order('sort')
      .then(({ data, error }) => { if (error) setErr('No se pudieron cargar los simulacros. Revisa tu conexión.'); setSims(data || []); });
  }, [c.code]);

  useEffect(() => {
    if (!user || !sims?.length) return;
    supabase.from('attempts').select('simulacro_id,score,finished_at,ends_at').in('simulacro_id', sims.map((s) => s.id))
      .then(({ data }) => setAtt(data || []));
  }, [user, sims]);

  const stats = useMemo(() => {
    const m = {};
    att.forEach((a) => {
      const x = (m[a.simulacro_id] = m[a.simulacro_id] || { best: null, open: false, n: 0 });
      if (a.finished_at) { x.n++; if (x.best == null || +a.score > x.best) x.best = +a.score; }
      else if (new Date(a.ends_at) > new Date()) x.open = true;
    });
    return m;
  }, [att]);

  if (!sims) return <><CacesDate /><p className="loading">Cargando simulacros…</p></>;
  const gen = sims.filter((s) => s.kind === 'general');
  const mini = sims.filter((s) => s.kind === 'mini');
  const groups = {};
  mini.forEach((s) => (groups[s.component || 'Otros'] = groups[s.component || 'Otros'] || []).push(s));

  return (
    <>
      <CacesDate />
      {err && <p className="err">{err}</p>}
      {!user && (
        <div className="share stack" style={{ gap: 8 }}>
          <b>Crea tu cuenta gratis para empezar</b>
          <span>Tu progreso y tus notas se guardan en la nube: sigues desde el celular o la compu donde lo dejaste.</span>
          <div className="row"><Link className="btn gold" to="/registro">Crear cuenta gratis</Link><Link className="btn ghost" to="/entrar">Ya tengo cuenta</Link></div>
        </div>
      )}
      {!sims.length ? (
        <div className="soon">
          <span className="pill gold">Próximamente</span>
          <h2 className="h2">Estamos preparando los simulacros de {c.name}</h2>
          <p className="muted">Nuestros docentes están revisando el banco de preguntas tipo CACES 2027. {user ? 'Te avisaremos por WhatsApp apenas estén listos.' : 'Crea tu cuenta y te avisamos por WhatsApp apenas estén listos.'}</p>
        </div>
      ) : (
        <>
          <p className="muted">Preguntas tipo CACES (Consejo de Aseguramiento de la Calidad de la Educación Superior) con la ponderación oficial por componente. Al terminar ves la respuesta correcta, la justificación y un <b>Tip MEDUCATORS</b> en cada pregunta.</p>
          <h2 className="h2">Simulacros generales</h2>
          <div className="list">
            {gen.map((s) => {
              const st = stats[s.id];
              return (
                <Link key={s.id} className="item" to={`/simulacro/${s.slug}`}>
                  <h3>{s.name} {s.hard ? <span className="pill hard">Alta complejidad</span> : <span className="pill">Complejidad media</span>}</h3>
                  <span className="meta">{s.question_ids.length} preguntas · {Math.round(s.time_seconds / 60)} min{st?.best != null && <> · <span className="best">Mejor nota: {st.best.toFixed(2)}/10</span></>}</span>
                  <span className="go">{st?.open ? 'Continuar →' : 'Empezar →'}</span>
                </Link>
              );
            })}
          </div>
          {mini.length > 0 && <>
            <h2 className="h2" style={{ marginTop: 8 }}>Mini simulacros por componente</h2>
            <p className="muted small">Cortos y con intentos ilimitados. Úsalos para reforzar tus componentes más bajos.</p>
            {Object.keys(groups).map((g) => (
              <div className="comp" key={g}>
                <h3>{g}</h3>
                <div className="chips">
                  {groups[g].map((s) => {
                    const st = stats[s.id];
                    return <Link key={s.id} className="chip" to={`/simulacro/${s.slug}`}>{s.name.split(' · ')[1] || s.name} · {s.question_ids.length} preg.{st?.best != null && <> · <span className="best">{st.best.toFixed(1)}</span></>}{st?.open && ' · en curso'}</Link>;
                  })}
                </div>
              </div>
            ))}
          </>}
        </>
      )}
      <Proof />
    </>
  );
}

function Ferias({ c }) {
  const items = [
    { ic: '🏆', t: 'Concursos de conocimiento', d: 'Trivias en vivo en tu universidad: responde rápido desde tu celular y sube al podio. Premios para los tres primeros.' },
    { ic: '⏱️', t: 'Mini simulacros de concurso', d: 'Simulacros CACES cortos contra reloj. El ranking se ve en pantalla gigante y en la app.' },
    { ic: '🎓', t: 'Sorteo de becas', d: 'Becas para el curso CACES Premium entre todos los inscritos en la feria.' },
    { ic: '🎁', t: 'Premios y merch', d: 'Ropa y accesorios de la Tienda MEDUCATORS para los ganadores.' }
  ];
  return (
    <>
      <div className="card stack" style={{ gap: 8 }}>
        <span className="pill gold" style={{ justifySelf: 'start' }}>Muy pronto</span>
        <h2 className="h2">MEDUCATORS Ferias · eventos presenciales</h2>
        <p className="muted">Llevamos la preparación del CACES a tu universidad con juegos, concursos y becas para estudiantes de {c.name}. Los concursos se juegan desde esta app con tu cuenta.</p>
      </div>
      <div className="feria-grid">
        {items.map((x) => <div className="feria" key={x.t}><span className="ic" aria-hidden="true">{x.ic}</span><h3>{x.t}</h3><p className="muted small">{x.d}</p></div>)}
      </div>
      <div className="share stack" style={{ gap: 8 }}>
        <b>¿Quieres una MEDUCATORS Feria en tu universidad?</b>
        <span>Escríbenos y la organizamos con tu curso o asociación de estudiantes.</span>
        <a className="btn gold" style={{ justifySelf: 'start' }} target="_blank" rel="noopener" href={waLink(`Hola MEDUCATORS 👋 Quiero una MEDUCATORS Feria en mi universidad (${c.name}).`)}>Pedir una feria por WhatsApp</a>
      </div>
    </>
  );
}
