import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase.js';
import { useAuth } from '../lib/auth.jsx';
import { careerOf } from '../lib/config.js';
import { fmtTime, grade, shuffle } from '../lib/util.js';
import { Loading, Modal, Footer } from '../components/Layout.jsx';

const LS = (id) => 'meducators:attempt:' + id;

export async function loadQuestions(ids) {
  const out = {};
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error } = await supabase.from('questions').select('id,component,stem,options,answer,feedback,no_shuffle').in('id', ids.slice(i, i + 150));
    if (error) throw error;
    data.forEach((q) => (out[q.id] = q));
  }
  return out;
}

export async function finishAttempt(attempt, state, questions) {
  const g = grade(state, questions);
  const minutes = Math.round((Math.min(Date.now(), new Date(attempt.ends_at)) - new Date(attempt.started_at)) / 60000);
  const { error } = await supabase.from('attempts').update({ state, finished_at: new Date().toISOString(), minutes, ...g }).eq('id', attempt.id);
  if (error) throw error;
  localStorage.removeItem(LS(attempt.id));
}

export default function Exam() {
  const { slug } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const [sim, setSim] = useState(null);
  const [qs, setQs] = useState(null);
  const [attempt, setAttempt] = useState(null);
  const [state, setState] = useState(null);
  const [phase, setPhase] = useState('loading'); // loading | intro | exam | error
  const [notice, setNotice] = useState('');
  const [err, setErr] = useState('');

  // Carga simulacro, preguntas y el intento abierto (si hay)
  useEffect(() => {
    (async () => {
      try {
        const { data: s, error } = await supabase.from('simulacros').select('*').eq('slug', slug).maybeSingle();
        if (error) throw error;
        if (!s) { setErr('Este simulacro no existe o ya no está disponible.'); return setPhase('error'); }
        setSim(s);
        const [questions, { data: open }] = await Promise.all([
          loadQuestions(s.question_ids),
          supabase.from('attempts').select('*').eq('simulacro_id', s.id).eq('user_id', user.id).is('finished_at', null).order('started_at', { ascending: false })
        ]);
        setQs(questions);
        for (const a of open || []) {
          const local = JSON.parse(localStorage.getItem(LS(a.id)) || 'null');
          const st = local && (local.savedAt || 0) > (a.state?.savedAt || 0) ? local : a.state;
          if (new Date(a.ends_at) > new Date() && st?.ids) {
            setAttempt(a); setState(st); return setPhase('exam');
          }
          // Se acabó el tiempo con la página cerrada: lo cerramos con lo que respondió
          if (st?.ids) { await finishAttempt(a, st, questions); setNotice(a.id); }
          else await supabase.from('attempts').update({ finished_at: new Date().toISOString(), score: 0, correct: 0, total: 0 }).eq('id', a.id);
        }
        setPhase('intro');
      } catch (e) {
        setErr('No se pudo cargar el simulacro. Revisa tu conexión y vuelve a intentar.'); setPhase('error');
      }
    })();
  }, [slug, user.id]);

  async function start() {
    const ids = shuffle(sim.question_ids.filter((id) => qs[id]));
    const ord = {};
    ids.forEach((id) => { const o = qs[id].options.map((_, i) => i); ord[id] = qs[id].no_shuffle ? o : shuffle(o); });
    const st = { ids, ord, ans: {}, flag: {}, cur: 0, savedAt: Date.now() };
    const ends = new Date(Date.now() + sim.time_seconds * 1000).toISOString();
    const { data, error } = await supabase.from('attempts').insert({ simulacro_id: sim.id, ends_at: ends, state: st }).select().single();
    if (error) return setErr('No se pudo iniciar. Revisa tu conexión e intenta de nuevo.');
    setAttempt(data); setState(st); setPhase('exam');
  }

  if (phase === 'loading') return <Loading text="Preparando tu simulacro…" />;
  if (phase === 'error') return <div className="wrap stack"><p>{err}</p><Link className="btn" style={{ justifySelf: 'start' }} to="/">Volver al inicio</Link></div>;
  const c = careerOf(sim.career);
  if (phase === 'intro') {
    return (
      <div className="wrap stack">
        <Link className="back" to={`/carrera/${sim.career}`}>← Volver</Link>
        <p className="eyebrow">{c?.name}{sim.component ? ' · ' + sim.component : ''}</p>
        <h1 className="title">{sim.name}</h1>
        {notice && <div className="share">Tu intento anterior se cerró porque se acabó el tiempo. <Link to={`/resultado/${notice}`}>Ver ese resultado</Link>.</div>}
        <p><b>{sim.question_ids.length} preguntas · {Math.round(sim.time_seconds / 60)} minutos.</b> El tiempo corre aunque cierres la página. Tu avance se guarda en tu cuenta: puedes seguir desde otro dispositivo.</p>
        <div className="share"><b>Hazlo a conciencia.</b> Trátalo como el día del examen: sin apuntes, sin pausas y con el tiempo completo. Así tu nota te dice de verdad cómo vas.</div>
        {err && <p className="err">{err}</p>}
        <div className="row"><button className="btn" onClick={start}>Empezar ahora</button></div>
        <Footer />
      </div>
    );
  }
  return <Runner sim={sim} qs={qs} attempt={attempt} state={state} setState={setState} onDone={(id) => nav(`/resultado/${id}`, { replace: true })} />;
}

function Runner({ sim, qs, attempt, state, setState, onDone }) {
  const [left, setLeft] = useState(() => (new Date(attempt.ends_at) - Date.now()) / 1000);
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState('');
  const [busy, setBusy] = useState(false);
  const stRef = useRef(state);
  const timer = useRef(null);
  const finishing = useRef(false);

  const persist = useCallback(async () => {
    clearTimeout(timer.current);
    const { error } = await supabase.from('attempts').update({ state: stRef.current }).eq('id', attempt.id);
    setSaving(error ? 'Sin conexión: tu avance queda guardado en este dispositivo' : 'Guardado');
  }, [attempt.id]);

  function update(fn) {
    const next = { ...fn(stRef.current), savedAt: Date.now() };
    stRef.current = next;
    setState(next);
    localStorage.setItem(LS(attempt.id), JSON.stringify(next));
    setSaving('Guardando…');
    clearTimeout(timer.current);
    timer.current = setTimeout(persist, 1500);
  }

  const finish = useCallback(async () => {
    if (finishing.current) return;
    finishing.current = true; setBusy(true);
    try { await finishAttempt(attempt, stRef.current, qs); onDone(attempt.id); }
    catch { finishing.current = false; setBusy(false); alert('No se pudo enviar tu simulacro. Revisa tu conexión y toca “Finalizar” otra vez. Tus respuestas siguen guardadas.'); }
  }, [attempt, qs, onDone]);

  useEffect(() => {
    const t = setInterval(() => {
      const r = (new Date(attempt.ends_at) - Date.now()) / 1000;
      setLeft(r);
      if (r <= 0) { clearInterval(t); finish(); }
    }, 1000);
    const vis = () => document.visibilityState === 'hidden' && persist();
    const before = (e) => { if (!finishing.current) { persist(); e.preventDefault(); e.returnValue = ''; } };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('beforeunload', before);
    return () => { clearInterval(t); clearTimeout(timer.current); document.removeEventListener('visibilitychange', vis); window.removeEventListener('beforeunload', before); };
  }, [attempt.ends_at, finish, persist]);

  const n = state.ids.length, id = state.ids[state.cur], q = qs[id];
  const done = Object.keys(state.ans).length;
  const go = (i) => { update((s) => ({ ...s, cur: i })); window.scrollTo(0, 0); };

  return (
    <>
      <div className="bar"><div className="in">
        <span className={'timer' + (left < 600 ? ' low' : '')}>{fmtTime(left)}</span>
        <div className="prog">Pregunta {state.cur + 1} de {n} · {done} respondidas <span className="saving">· {saving}</span><div className="track"><i style={{ width: (done / n) * 100 + '%' }} /></div></div>
        <button className="btn gold" onClick={() => setConfirm(true)} disabled={busy}>Finalizar</button>
      </div></div>
      <div className="wrap stack">
        <div className="q">
          <div className="qhead">
            <span>{q.component}</span>
            <button className={'flag' + (state.flag[id] ? ' on' : '')} onClick={() => update((s) => ({ ...s, flag: { ...s.flag, [id]: !s.flag[id] } }))}>{state.flag[id] ? '★ Marcada' : '☆ Marcar para revisar'}</button>
          </div>
          <div className="stem" dangerouslySetInnerHTML={{ __html: q.stem }} />
          <div className="opts">
            {state.ord[id].map((oi, j) => (
              <button key={oi} className={'opt' + (state.ans[id] === oi ? ' sel' : '')} onClick={() => update((s) => ({ ...s, ans: { ...s.ans, [id]: oi } }))}>
                <span className="l">{'abcde'[j]}</span><span dangerouslySetInnerHTML={{ __html: q.options[oi] }} />
              </button>
            ))}
          </div>
          <div className="nav">
            <button className="btn ghost" disabled={!state.cur} onClick={() => go(state.cur - 1)}>← Anterior</button>
            <button className="btn" onClick={() => (state.cur < n - 1 ? go(state.cur + 1) : setConfirm(true))}>{state.cur < n - 1 ? 'Siguiente →' : 'Revisar y finalizar'}</button>
          </div>
        </div>
        <details className="panel">
          <summary>Ir a una pregunta</summary>
          <div className="qgrid">
            {state.ids.map((x, i) => <button key={x} onClick={() => go(i)} className={(state.ans[x] != null ? 'a ' : '') + (state.flag[x] ? 'f ' : '') + (i === state.cur ? 'cur' : '')}>{i + 1}</button>)}
          </div>
          <p className="small muted" style={{ marginTop: 8 }}>Azul: respondida · línea dorada: marcada</p>
        </details>
        <p className="small muted center">{sim.name}</p>
      </div>
      {confirm && (
        <Modal onClose={() => setConfirm(false)}>
          <h3>¿Finalizar el simulacro?</h3>
          <p>{n - done ? <>Te faltan <b>{n - done}</b> preguntas sin responder. Cuentan como incorrectas.</> : 'Respondiste todas las preguntas.'}</p>
          <div className="row">
            <button className="btn" disabled={busy} onClick={finish}>{busy ? 'Enviando…' : 'Sí, finalizar'}</button>
            <button className="btn ghost" onClick={() => setConfirm(false)}>Seguir respondiendo</button>
          </div>
        </Modal>
      )}
    </>
  );
}
