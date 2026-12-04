import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { useAuth, profileComplete } from './lib/auth.jsx';
import { configured } from './lib/supabase.js';
import { TopBar, Loading } from './components/Layout.jsx';
import Home from './pages/Home.jsx';
import Career from './pages/Career.jsx';
import Auth from './pages/Auth.jsx';
import NewPassword from './pages/NewPassword.jsx';
import Profile from './pages/Profile.jsx';
import Exam from './pages/Exam.jsx';
import Result from './pages/Result.jsx';
import Admin from './admin/Admin.jsx';

// Exige sesión y perfil completo; si no, manda a entrar o a completar datos
export function RequireUser({ children }) {
  const { user, profile, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <Loading />;
  const next = encodeURIComponent(loc.pathname + loc.search);
  if (!user) return <Navigate to={`/entrar?next=${next}`} replace />;
  if (!profileComplete(profile)) return <Navigate to={`/perfil?completar=1&next=${next}`} replace />;
  return children;
}

function RequireStaff({ children }) {
  const { user, isStaff, loading } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/entrar?next=/admin" replace />;
  if (!isStaff) return <div className="wrap stack"><h1 className="title">Sin acceso</h1><p>Esta sección es solo para administradores y docentes de MEDUCATORS.</p></div>;
  return children;
}

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => window.scrollTo(0, 0), [pathname]);
  return null;
}

export default function App() {
  const loc = useLocation();
  if (!configured) {
    return <div className="wrap stack"><h1 className="title">Falta configurar la base de datos</h1><p>Define VITE_SUPABASE_URL y VITE_SUPABASE_KEY.</p></div>;
  }
  const inExam = loc.pathname.startsWith('/simulacro/');
  return (
    <>
      <ScrollTop />
      {!inExam && <TopBar />}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/carrera/:code" element={<Career />} />
        <Route path="/carrera/:code/:tab" element={<Career />} />
        <Route path="/entrar" element={<Auth />} />
        <Route path="/registro" element={<Auth register />} />
        <Route path="/nueva-clave" element={<NewPassword />} />
        <Route path="/perfil" element={<Profile />} />
        <Route path="/simulacro/:slug" element={<RequireUser><Exam /></RequireUser>} />
        <Route path="/resultado/:id" element={<RequireUser><Result /></RequireUser>} />
        <Route path="/admin/*" element={<RequireStaff><Admin /></RequireStaff>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
