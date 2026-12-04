import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { supabase } from './supabase.js';

const Ctx = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined); // undefined = cargando
  const [profile, setProfile] = useState(undefined);

  useEffect(() => {
    if (!supabase) { setSession(null); return; }
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const uid = session?.user?.id;
  const loadProfile = useCallback(async () => {
    if (!uid) { setProfile(null); return null; }
    const { data } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
    setProfile(data || null);
    return data;
  }, [uid]);

  useEffect(() => {
    if (session === undefined) return;
    if (!uid) { setProfile(null); return; }
    setProfile(undefined);
    loadProfile().then((p) => {
      if (p) supabase.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', uid).then(() => {});
    });
  }, [uid, session === undefined]); // eslint-disable-line react-hooks/exhaustive-deps

  const value = {
    session,
    user: session?.user || null,
    profile,
    loading: session === undefined || (uid && profile === undefined),
    isStaff: profile && ['docente', 'admin'].includes(profile.role),
    isAdmin: profile?.role === 'admin',
    reloadProfile: loadProfile,
    signOut: () => supabase.auth.signOut()
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);

// Un perfil está completo cuando tiene lo mínimo para contactar al estudiante
export const profileComplete = (p) => Boolean(p && p.nombres && p.whatsapp && p.carrera && p.universidad && p.semestre);
