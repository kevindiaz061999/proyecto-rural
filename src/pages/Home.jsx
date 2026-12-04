import { Link } from 'react-router-dom';
import { CAREERS, shareLink } from '../lib/config.js';
import { useAuth } from '../lib/auth.jsx';
import { Footer, Promo, Proof } from '../components/Layout.jsx';

export default function Home() {
  const { profile } = useAuth();
  const mine = profile?.carrera;
  const ordered = mine ? [...CAREERS].sort((a, b) => (b.code === mine) - (a.code === mine)) : CAREERS;
  return (
    <div className="wrap stack">
      <section className="hero-home">
        <div className="logo-card"><img src="/logo.png" alt="MEDUCATORS · Educación en salud del futuro" /></div>
        <h1>MEDUCATORS, <span>la academia del futuro</span></h1>
        <p>Simulacros gratuitos CACES 2027, concursos y ferias presenciales para estudiantes de salud de todo el Ecuador. Elige tu carrera y empieza.</p>
        {profile?.nombres && <p><b>Hola, {profile.nombres.split(' ')[0]} 👋</b></p>}
      </section>

      <h2 className="h2">Elige tu carrera</h2>
      <div className="careers">
        {ordered.map((c) => (
          <Link key={c.code} to={`/carrera/${c.code}`} className="career" style={{ background: c.color }}>
            <span className="ic" aria-hidden="true">{c.icon}</span>
            <b>{c.name}</b>
            <span>{c.code === mine ? 'Tu carrera · ' : ''}Simulacros CACES 2027 · Ferias</span>
          </Link>
        ))}
      </div>

      <Proof />

      <div className="share">
        <b>¿Tienes panas que dan el CACES en 2027?</b> Compárteles la app para que también practiquen gratis con MEDUCATORS. 💙{' '}
        <a className="btn gold" style={{ marginTop: 10 }} target="_blank" rel="noopener"
          href={shareLink('Practica gratis para el CACES 2027 con los simulacros de MEDUCATORS 💙 ' + location.origin)}>Compartir por WhatsApp</a>
      </div>

      <Promo />
      <p className="small muted center">📲 Instálala como app: en el celular abre el menú del navegador y elige <b>“Agregar a pantalla de inicio”</b>.</p>
      <Footer />
    </div>
  );
}
