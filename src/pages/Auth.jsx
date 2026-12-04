import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../lib/auth.jsx';
import ProfileFields, { EMPTY, validateProfile, cleanProfile } from '../components/ProfileFields.jsx';
import { Footer, Proof } from '../components/Layout.jsx';

const authError = (m = '') => {
  if (/invalid login/i.test(m)) return 'Correo o contraseña incorrectos.';
  if (/already registered|already been registered/i.test(m)) return 'Ese correo ya tiene cuenta. Entra con tu contraseña o recupérala.';
  if (/email not confirmed/i.test(m)) return 'Todavía no confirmas tu correo. Revisa tu bandeja de entrada (y la carpeta de spam).';
  if (/password/i.test(m) && /6/.test(m)) return 'La contraseña debe tener al menos 6 caracteres.';
  if (/rate limit/i.test(m)) return 'Demasiados intentos seguidos. Espera un minuto y vuelve a intentar.';
  return 'Algo salió mal: ' + m;
};

export default function Auth({ register = false }) {
  const [sp] = useSearchParams();
  const next = sp.get('next') || '/';
  const nav = useNavigate();
  const { user, loading } = useAuth();
  const [mode, setMode] = useState(register ? 'registro' : 'entrar');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [v, setV] = useState(() => ({ ...EMPTY, caces_fecha: localStorage.getItem('meducators:caces') || 'Mayo 2027' }));
  const [msg, setMsg] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => setMode(register ? 'registro' : 'entrar'), [register]);
  useEffect(() => { if (!loading && user) nav(next, { replace: true }); }, [user, loading]); // eslint-disable-line

  async function login(e) {
    e.preventDefault();
    setBusy(true); setMsg({});
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: pass });
    setBusy(false);
    if (error) setMsg({ err: authError(error.message) });
  }

  async function signup(e) {
    e.preventDefault();
    const em = email.trim().toLowerCase();
    let err = !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em) ? 'Revisa tu correo: debe verse como tucorreo@gmail.com.' : pass.length < 6 ? 'La contraseña debe tener al menos 6 caracteres.' : validateProfile(v);
    if (err) return setMsg({ err });
    setBusy(true); setMsg({});
    const { data, error } = await supabase.auth.signUp({
      email: em, password: pass,
      options: { data: cleanProfile(v), emailRedirectTo: location.origin + '/entrar?next=' + encodeURIComponent(next) }
    });
    setBusy(false);
    if (error) return setMsg({ err: authError(error.message) });
    if (data.user && data.user.identities?.length === 0) return setMsg({ err: authError('already registered') });
    if (!data.session) setMsg({ ok: `¡Listo! Te enviamos un correo a ${em}. Ábrelo y toca el enlace para confirmar tu cuenta. Si no lo ves, revisa spam.` });
  }

  async function forgot() {
    const em = email.trim().toLowerCase();
    if (!em) return setMsg({ err: 'Escribe tu correo arriba y vuelve a tocar “Olvidé mi contraseña”.' });
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(em, { redirectTo: location.origin + '/nueva-clave' });
    setBusy(false);
    setMsg(error ? { err: authError(error.message) } : { ok: `Te enviamos un enlace a ${em} para crear una nueva contraseña.` });
  }

  return (
    <div className="wrap stack">
      <div>
        <p className="eyebrow">Gratis · Simulacros CACES 2027</p>
        <h1 className="title">{mode === 'registro' ? 'Crea tu cuenta MEDUCATORS' : 'Entra a tu cuenta'}</h1>
        <p className="muted" style={{ marginTop: 6 }}>{mode === 'registro' ? 'Toma 1 minuto. Tu progreso y tus notas quedan guardados para que sigas desde cualquier dispositivo.' : 'Sigue tus simulacros donde los dejaste.'}</p>
      </div>
      <div className="tabs">
        <button className={mode === 'entrar' ? 'on' : ''} onClick={() => { setMode('entrar'); setMsg({}); }}>Ya tengo cuenta</button>
        <button className={mode === 'registro' ? 'on' : ''} onClick={() => { setMode('registro'); setMsg({}); }}>Crear cuenta</button>
      </div>
      <form className="card stack" onSubmit={mode === 'registro' ? signup : login} noValidate>
        <div className="grid2">
          <label className="fld"><span>Correo electrónico</span><input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tucorreo@gmail.com" /></label>
          <label className="fld"><span>Contraseña</span><input type="password" autoComplete={mode === 'registro' ? 'new-password' : 'current-password'} value={pass} onChange={(e) => setPass(e.target.value)} placeholder={mode === 'registro' ? 'Mínimo 6 caracteres' : ''} /></label>
        </div>
        {mode === 'registro' && <ProfileFields v={v} set={setV} />}
        {msg.err && <p className="err" role="alert">{msg.err}</p>}
        {msg.ok && <p className="okmsg" role="status">{msg.ok}</p>}
        <div className="row between">
          <button className="btn" type="submit" disabled={busy}>{busy ? 'Un momento…' : mode === 'registro' ? 'Crear mi cuenta gratis' : 'Entrar'}</button>
          {mode === 'entrar' && <button type="button" className="linkbtn" onClick={forgot} disabled={busy}>Olvidé mi contraseña</button>}
        </div>
      </form>
      {mode === 'registro' && <Proof />}
      <p className="small muted center"><Link to="/">Volver al inicio</Link></p>
      <Footer />
    </div>
  );
}
