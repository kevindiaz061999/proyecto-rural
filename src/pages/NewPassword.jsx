import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../lib/auth.jsx';
import { Loading } from '../components/Layout.jsx';

export default function NewPassword() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const [pass, setPass] = useState('');
  const [msg, setMsg] = useState({});
  if (loading) return <Loading />;
  if (!user) return <div className="wrap stack"><h1 className="title">Enlace vencido</h1><p>Pide un enlace nuevo desde “Olvidé mi contraseña”.</p></div>;
  async function save(e) {
    e.preventDefault();
    if (pass.length < 6) return setMsg({ err: 'La contraseña debe tener al menos 6 caracteres.' });
    const { error } = await supabase.auth.updateUser({ password: pass });
    if (error) return setMsg({ err: error.message });
    setMsg({ ok: 'Contraseña actualizada.' });
    setTimeout(() => nav('/'), 1200);
  }
  return (
    <div className="wrap stack">
      <h1 className="title">Crea tu nueva contraseña</h1>
      <form className="card stack" onSubmit={save}>
        <label className="fld"><span>Nueva contraseña</span><input type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} /></label>
        {msg.err && <p className="err">{msg.err}</p>}
        {msg.ok && <p className="okmsg">{msg.ok}</p>}
        <button className="btn" style={{ justifySelf: 'start' }}>Guardar</button>
      </form>
    </div>
  );
}
