import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../lib/auth.jsx';
import { careerOf, SITE, shareLink } from '../lib/config.js';
import { Footer, Loading, Promo } from '../components/Layout.jsx';
import { loadQuestions } from './Exam.jsx';

export default function Result() {
  const { id } = useParams();
  const { user, isStaff } = useAuth();
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [filter, setFilter] = useState('all');
  const [review, setReview] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: a } = await supabase.from('attempts').select('*, simulacros(*), profiles(nombres,apellidos)').eq('id', id).maybeSingle();
      if (!a || !a.finished_at) return setErr('No encontramos este resultado.');
      const qs = await loadQuestions(a.state.ids || []);
      let weakMini = null;
      const comps = Object.entries(a.by_component || {}).map(([c, x]) => ({ c, ok: x.ok, n: x.n, p: x.ok / x.n })).sort((x, y) => x.p - y.p);
      if (comps.length > 1) {
        const { data: m } = await supabase.from('simulacros').select('slug,name').eq('career', a.simulacros.career).eq('kind', 'mini').ilike('component', comps[0].c).order('sort').limit(1);
        weakMini = m?.[0] || null;
      }
      setD({ a, qs, comps, weakMini });
    })().catch(() => setErr('No se pudo cargar el resultado. Revisa tu conexión.'));
  }, [id]);

  if (err) return <div className="wrap stack"><p>{err}</p><Link to="/">Volver al inicio</Link></div>;
  if (!d) return <Loading />;
  const { a, qs, comps, weakMini } = d;
  const s = a.simulacros, g = +a.score, c = careerOf(s.career);
  const own = a.user_id === user.id;
  let cls, v;
  if (g >= 8.5) { cls = 'v-ok'; v = <><b>¡Excelente! Estás listo o lista para el CACES.</b> Mantén el ritmo con el simulacro de alta complejidad. Y si tienes panas que dan el examen en 2027, compárteles la app.</>; }
  else if (g >= 7) { cls = 'v-ok'; v = <><b>¡Aprobado!</b> Vas por buen camino. Revisa las justificaciones de lo que fallaste y refuerza tu componente más bajo con su mini simulacro.</>; }
  else if (g >= 5) { cls = 'v-mid'; v = <><b>Estás cerca.</b> Con repaso dirigido lo logras. Mira abajo tus componentes más bajos y haz sus mini simulacros. Si quieres acompañamiento completo, en <a href={SITE} target="_blank" rel="noopener">meducators.pro</a> tienes clases, banco de preguntas y simulacros.</>; }
  else { cls = 'v-low'; v = <><b>Hoy toca trabajar, y eso está bien.</b> Para eso son los simulacros. Revisa cada justificación, empieza por tu componente más bajo y vuelve a intentarlo. En <a href={SITE} target="_blank" rel="noopener">meducators.pro</a> te ayudamos a prepararte paso a paso.</>; }

  const st = a.state;
  const wrong = st.ids.filter((x) => st.ans[x] !== qs[x]?.answer).length;

  return (
    <div className="wrap stack">
      <Link className="back" to={isStaff && !own ? `/admin/estudiantes/${a.user_id}` : `/carrera/${s.career}`}>← {isStaff && !own ? 'Volver al estudiante' : 'Mis simulacros'}</Link>
      <p className="eyebrow">{c?.name} · {s.name}{!own && a.profiles ? ` · ${a.profiles.nombres} ${a.profiles.apellidos}` : ''}</p>
      <div className="score">
        <span>{own ? 'Tu nota' : 'Nota'}</span>
        <span className="n">{g.toFixed(2)}<small style={{ fontSize: '1.2rem' }}>/10</small></span>
        <span>{a.correct} de {a.total} correctas · {Math.round((a.correct / a.total) * 100)} %{a.minutes != null ? ` · ${a.minutes} min` : ''}</span>
      </div>
      {own && <div className={'verdict ' + cls}>{v}</div>}
      {comps.length > 1 && <>
        <h2 className="h2">Resultado por componente</h2>
        <div className="bars">
          {comps.map((x) => {
            const col = x.p >= 0.7 ? 'var(--ok)' : x.p >= 0.5 ? 'var(--gold)' : 'var(--bad)';
            return <div className="brow" key={x.c}><span>{x.c}</span><span className="num">{x.ok}/{x.n} · {Math.round(x.p * 100)} %</span><span className="t"><i style={{ width: x.p * 100 + '%', background: col }} /></span></div>;
          })}
        </div>
        {own && weakMini && <Link className="btn ghost" style={{ justifySelf: 'start' }} to={`/simulacro/${weakMini.slug}`}>Reforzar {comps[0].c} con su mini simulacro</Link>}
      </>}
      <div className="row">
        <button className="btn" onClick={() => setReview(!review)}>{review ? 'Ocultar revisión' : 'Revisar respuestas'}</button>
        {own && <Link className="btn ghost" to={`/simulacro/${s.slug}`}>Volver a intentar</Link>}
        {own && <Link className="btn ghost" to={`/carrera/${s.career}`}>Mis simulacros</Link>}
      </div>
      {review && <>
        <div className="row">
          <button className={'chip' + (filter === 'all' ? ' on' : '')} onClick={() => setFilter('all')}>Todas ({st.ids.length})</button>
          <button className={'chip' + (filter === 'bad' ? ' on' : '')} onClick={() => setFilter('bad')}>Incorrectas ({wrong})</button>
          <button className={'chip' + (filter === 'flag' ? ' on' : '')} onClick={() => setFilter('flag')}>Marcadas</button>
        </div>
        {st.ids.map((x, i) => {
          const q = qs[x]; if (!q) return null;
          const ans = st.ans[x], good = ans === q.answer;
          if (filter === 'bad' && good) return null;
          if (filter === 'flag' && !st.flag[x]) return null;
          return (
            <div className="q" key={x}>
              <div className="qhead"><span><b>Pregunta {i + 1}</b> · {q.component}</span><span style={{ color: good ? 'var(--ok)' : 'var(--bad)', fontWeight: 700 }}>{good ? '✔ Correcta' : ans == null ? 'Sin responder' : '✘ Incorrecta'}</span></div>
              <div className="stem" dangerouslySetInnerHTML={{ __html: q.stem }} />
              <div className="opts">
                {(st.ord[x] || q.options.map((_, k) => k)).map((oi, j) => (
                  <div key={oi} className={'opt' + (oi === q.answer ? ' right' : oi === ans ? ' wrong' : '')}>
                    <span className="l">{'abcde'[j]}</span>
                    <span><span dangerouslySetInnerHTML={{ __html: q.options[oi] }} />{oi === ans && <b className="small"> ({own ? 'tu respuesta' : 'su respuesta'})</b>}</span>
                  </div>
                ))}
              </div>
              <div className="fb" dangerouslySetInnerHTML={{ __html: q.feedback }} />
            </div>
          );
        })}
      </>}
      {own && <div className="share stack" style={{ gap: 8 }}>
        <b>¿Te sirvió?</b><span>Compártelo con tus panas que dan el CACES en 2027.</span>
        <a className="btn gold" style={{ justifySelf: 'start' }} target="_blank" rel="noopener" href={shareLink('Estoy practicando gratis para el CACES 2027 con los simulacros de MEDUCATORS 💙 Pruébalos aquí: ' + location.origin)}>Compartir por WhatsApp</a>
      </div>}
      {own && <Promo />}
      <Footer />
    </div>
  );
}
