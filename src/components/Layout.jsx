import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';
import { SITE, WA, waLink } from '../lib/config.js';

export function TopBar() {
  const { user, profile, isStaff, signOut } = useAuth();
  const nav = useNavigate();
  return (
    <header className="top">
      <div className="in">
        <Link to="/" className="logo" aria-label="Inicio MEDUCATORS"><img src="/logo.png" alt="MEDUCATORS" /></Link>
        <nav>
          {isStaff && <Link to="/admin">Panel</Link>}
          {user ? (
            <>
              <Link to="/perfil">{profile?.nombres ? profile.nombres.split(' ')[0] : 'Mi cuenta'}</Link>
              <button className="btn ghost sm" onClick={async () => { await signOut(); nav('/'); }}>Salir</button>
            </>
          ) : (
            <Link className="btn sm" to="/entrar">Entrar</Link>
          )}
        </nav>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <div className="foot">
      <span><b>MEDUCATORS</b> · La academia del futuro</span>
      <span>Instagram @meducators · WhatsApp {WA} · <a href={SITE} target="_blank" rel="noopener">meducators.pro</a></span>
    </div>
  );
}

export function Promo() {
  return (
    <section className="promo">
      <div className="promo-in">
        <p className="eyebrow" style={{ color: 'var(--gold-on)' }}>Curso CACES Premium</p>
        <h2>Prepárate con MEDUCATORS y llega seguro al CACES 2027</h2>
        <p>Estos simulacros son una muestra gratis. En el curso completo tienes todo para llegar listo o lista:</p>
        <ul className="feat">
          <li><b>Simuladores ilimitados</b> con miles de preguntas</li>
          <li><b>Clases en vivo</b> con docentes que ya rindieron el CACES</li>
          <li><b>Flashcards y biblioteca</b> con resúmenes por componente</li>
          <li><b>Tips MEDUCATORS</b> para recordar lo que más se pregunta</li>
        </ul>
        <div className="row">
          <a className="btn gold" target="_blank" rel="noopener" href={waLink('Hola MEDUCATORS 👋 Vengo de la app de simulacros gratuitos y quiero información del curso CACES Premium.')}>Quiero información por WhatsApp</a>
          <a className="btn light" target="_blank" rel="noopener" href={SITE}>Ver meducators.pro</a>
        </div>
      </div>
    </section>
  );
}

export function Proof() {
  return (
    <div className="proof">
      <span className="big">Top 5 %</span>
      <span>Unos 20 estudiantes MEDUCATORS quedaron en el <b>top 5 % de mejores notas</b> del CACES de mayo 2026. El próximo puedes ser tú.</span>
    </div>
  );
}

export function Loading({ text = 'Cargando…' }) {
  return <div className="wrap"><p className="loading">{text}</p></div>;
}

export function Modal({ children, onClose }) {
  return (
    <div className="modal" onClick={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="box" role="dialog" aria-modal="true">{children}</div>
    </div>
  );
}
