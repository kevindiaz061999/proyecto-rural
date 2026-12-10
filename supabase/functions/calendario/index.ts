// Calendario suscribible del cronograma de clases (formato iCalendar).
// Google Calendar / iPhone lo consultan con ?t=<token secreto del estudiante>.
import { createClient } from 'npm:@supabase/supabase-js@2';

const supa = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const APP = 'https://rural360.meducators.study';

const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const escTxt = (s: string) => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
// Líneas de máx. 75 octetos (RFC 5545)
function plegar(linea: string) {
  const enc = new TextEncoder(); const out: string[] = []; let cur = '';
  for (const ch of linea) {
    if (enc.encode(cur + ch).length > (out.length ? 74 : 75)) { out.push(cur); cur = ch; } else cur += ch;
  }
  out.push(cur);
  return out.join('\r\n ');
}
const plataforma = (u: string) => /zoom\.us/i.test(u) ? 'Zoom' : /meet\.google/i.test(u) ? 'Google Meet' : /teams\./i.test(u) ? 'Teams' : 'Enlace';

Deno.serve(async (req) => {
  const t = new URL(req.url).searchParams.get('t') || '';
  if (!/^[0-9a-f-]{36}$/i.test(t)) return new Response('Enlace no válido', { status: 400 });
  const { data, error } = await supa.rpc('sesiones_por_token', { p_token: t });
  if (error) return new Response('Error', { status: 500 });
  const ahora = fmt(new Date());
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Meducators//Rural360//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:Clases Rural360 · Meducators', 'X-WR-TIMEZONE:America/Guayaquil', 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H'];
  for (const s of data || []) {
    const ini = new Date(s.inicio), fin = new Date(ini.getTime() + (s.duracion_min || 60) * 60000);
    const desc = [s.temas ? 'Temas: ' + s.temas : '', s.enlace ? `Unirse (${plataforma(s.enlace)}): ${s.enlace}` : 'El enlace se publicará en la app.', `Cronograma: ${APP}/#/cronograma`].filter(Boolean).join('\n\n');
    L.push('BEGIN:VEVENT', `UID:${s.id}@rural360.meducators.study`, `DTSTAMP:${ahora}`, `LAST-MODIFIED:${fmt(new Date(s.updated_at))}`,
      `DTSTART:${fmt(ini)}`, `DTEND:${fmt(fin)}`, `SUMMARY:${escTxt((s.cancelada ? 'CANCELADA · ' : '') + s.titulo)}`,
      `DESCRIPTION:${escTxt(desc)}`, `LOCATION:${escTxt(s.enlace || 'Clase en vivo')}`, ...(s.enlace ? [`URL:${s.enlace}`] : []),
      `STATUS:${s.cancelada ? 'CANCELLED' : 'CONFIRMED'}`);
    if (!s.cancelada) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escTxt(s.titulo)}`, 'TRIGGER:-PT15M', 'END:VALARM');
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return new Response(L.map(plegar).join('\r\n') + '\r\n', {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'private, max-age=900', 'Content-Disposition': 'inline; filename="rural360-clases.ics"' },
  });
});
