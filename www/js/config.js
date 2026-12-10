// Configuración pública de Rural360 (la "anon/publishable key" de Supabase es pública por diseño;
// la seguridad la dan las políticas RLS de la base de datos).
// Mientras SUPABASE_URL esté vacío, la app funciona en MODO LOCAL (solo en el dispositivo).
window.RURAL360_CONFIG = {
  VERSION: '0.22.1',
  // Dirección web de la app (la usan los correos de "olvidé mi contraseña", también desde la app nativa)
  WEB_URL: 'https://rural360-meducators.netlify.app',
  SUPABASE_URL: 'https://swhuduewzmfqtdmoyzxm.supabase.co',
  SUPABASE_KEY: 'sb_publishable_MC3NNnIu-UwtJwaJMeXgdQ_JMqcB0tS',
  // Código de prueba que solo funciona en modo local (sin base de datos).
  CODIGO_DEMO_LOCAL: 'DEMO-360',
};
