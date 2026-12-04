import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams, Link } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../lib/auth.jsx';
import ProfileFields, { EMPTY, validateProfile, cleanProfile } from '../components/ProfileFields.jsx';
import { Loading, Footer } from '../components/Layout.jsx';
import { careerOf } from '../lib/config.js';
import { fmtDateTime } from '../lib/util.js';

export default function Profile() {
  const { user, profile, loading, reloadProfile } = useAuth();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const [v, setV] = useState(null);
  const [msg, setMsg] = useState({});
  const [hist, setHist] = useState(null);

  useEffect(() => { if (profile) setV({ ...EMPTY, ...Object.fromEntries(Object.entries(profile).map(([k, x]) => [k, x ?? ''])) }); }, [profile]);
  useEffect(() => {
    if (!user) return;
    supabase.from('attempts').select('id,score,correct,total,finished_at,simulacros(name,career)').eq('user_id', user.id).not('finished_at', 'is', null).order('finished_at', { ascending: false }).limit(30)
      .then(({ data }) => setHist(data || []));
  }, [user]);

  if (loading) return <Loading />;
  if (!user) return <Navigate to="/entrar?next=/perfil" replace />;
  if (!v) return <Loading />;

  async function save(e) {
    e.preventDefault();
    const err = validateProfile(v);
    if (err) return setMsg({ err });
    const { error } = await supabase.from('profiles').update(cleanProfile(v)).eq('id', user.id);
    if (error) return setMsg({ err: 'No se pudo guardar: ' + error.message });
    await reloadProfile();
    if (sp.get('next')) return nav(sp.get('next'), { replace: true });
    setMsg({ ok: 'Datos guardados.' });
  }

  return (
    <div className="wrap stack">
      <div>
        <p className="eyebrow">Mi cuenta</p>
        <h1 className="title">{sp.get('completar') ? 'Completa tus datos para continuar' : 'Mis datos'}</h1>
        <p className="muted">{user.email}</p>
      </div>
      <form className="card stack" onSubmit={save} noValidate>
        <ProfileFields v={v} set={setV} />
        {msg.err && <p className="err" role="alert">{msg.err}</p>}
        {msg.ok && <p className="okmsg" role="status">{msg.ok}</p>}
        <button className="btn" style={{ justifySelf: 'start' }}>Guardar</button>
      </form>
      <h2 className="h2">Mis resultados</h2>
      {!hist ? <p className="muted">Cargando…</p> : !hist.length ? <p className="muted">Aún no terminas ningún simulacro. <Link to={profile?.carrera ? `/carrera/${profile.carrera}` : '/'}>Empieza uno</Link>.</p> : (
        <div className="list">
          {hist.map((a) => (
            <Link key={a.id} className="item" to={`/resultado/${a.id}`}>
              <h3>{a.simulacros?.name} <span className="pill">{careerOf(a.simulacros?.career)?.name}</span></h3>
              <span className="meta">{fmtDateTime(a.finished_at)} · {a.correct}/{a.total} correctas</span>
              <span className="go">{(+a.score).toFixed(2)}/10</span>
            </Link>
          ))}
        </div>
      )}
      <Footer />
    </div>
  );
}
