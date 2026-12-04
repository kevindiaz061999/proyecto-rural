import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { CAREERS, careerOf } from '../lib/config.js';
import { shuffle } from '../lib/util.js';
import { Modal } from '../components/Layout.jsx';

const KIND = { general: 'General', mini: 'Mini', feria: 'Feria' };

export default function Simulacros() {
  const [career, setCareer] = useState('med');
  const [rows, setRows] = useState(null);
  const [creating, setCreating] = useState(false);

  const load = () => supabase.from('simulacros').select('id,slug,kind,name,component,time_seconds,hard,question_ids,sort,published').eq('career', career).order('kind').order('sort').then(({ data }) => setRows(data || []));
  useEffect(() => { setRows(null); load(); }, [career]); // eslint-disable-line

  async function toggle(s) {
    await supabase.from('simulacros').update({ published: !s.published }).eq('id', s.id);
    load();
  }

  return (
    <>
      <div className="row between">
        <select className="inp" style={{ maxWidth: 260 }} value={career} onChange={(e) => setCareer(e.target.value)}>{CAREERS.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select>
        <button className="btn sm" onClick={() => setCreating(true)}>+ Crear simulacro</button>
      </div>
      <p className="muted small">Los simulacros publicados aparecen en la carrera. Crear uno arma un examen al azar con las preguntas <b>publicadas</b> del banco.</p>
      {!rows ? <p className="loading">Cargando…</p> : !rows.length ? <p className="muted">Esta carrera todavía no tiene simulacros. Publica preguntas en “Preguntas” y luego crea uno aquí.</p> : (
        <div className="tbl-wrap">
          <table className="tbl">
            <thead><tr><th>Tipo</th><th>Nombre</th><th>Componente</th><th className="num">Preguntas</th><th className="num">Min</th><th>Estado</th><th></th></tr></thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id}>
                  <td>{KIND[s.kind]}{s.hard ? ' · alta' : ''}</td>
                  <td>{s.name}</td>
                  <td>{s.component || '—'}</td>
                  <td className="num">{s.question_ids.length}</td>
                  <td className="num">{Math.round(s.time_seconds / 60)}</td>
                  <td>{s.published ? <span className="pill ok">Publicado</span> : <span className="pill gold">Oculto</span>}</td>
                  <td><button className="linkbtn" onClick={() => toggle(s)}>{s.published ? 'Ocultar' : 'Publicar'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {creating && <Creator career={career} existing={rows || []} onClose={() => { setCreating(false); load(); }} />}
    </>
  );
}

function Creator({ career, existing, onClose }) {
  const [comps, setComps] = useState(null);
  const [v, setV] = useState({ kind: 'mini', component: '', n: 20, minutes: 32, name: '', hard: false });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setV({ ...v, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  useEffect(() => {
    supabase.from('questions').select('id,component').eq('career', career).eq('status', 'published').then(({ data }) => {
      const m = {};
      (data || []).forEach((q) => (m[q.component] = m[q.component] || []).push(q.id));
      setComps(m);
    });
  }, [career]);

  if (!comps) return <Modal><p>Cargando banco…</p></Modal>;
  const pool = v.component ? comps[v.component] || [] : Object.values(comps).flat();

  async function create() {
    const n = +v.n;
    if (!v.name.trim()) return setErr('Ponle un nombre.');
    if (n < 5 || n > pool.length) return setErr(`Elige entre 5 y ${pool.length} preguntas.`);
    let ids;
    if (!v.component && v.kind !== 'mini') {
      // Reparte proporcionalmente por componente
      const total = pool.length;
      ids = Object.values(comps).flatMap((list) => shuffle(list).slice(0, Math.round((list.length / total) * n)));
      ids = shuffle([...ids, ...shuffle(pool.filter((x) => !ids.includes(x)))]).slice(0, n);
    } else ids = shuffle(pool).slice(0, n);
    const sort = Math.max(0, ...existing.filter((s) => s.kind === v.kind).map((s) => s.sort)) + 1;
    const { error } = await supabase.from('simulacros').insert({
      slug: `${career}-${v.kind}-${Date.now().toString(36)}`, career, kind: v.kind, name: v.name.trim(), component: v.component || null,
      time_seconds: Math.round(+v.minutes * 60), hard: v.hard, question_ids: ids, sort, published: false
    });
    if (error) return setErr(error.message);
    onClose();
  }

  return (
    <Modal onClose={onClose}>
      <h3>Crear simulacro · {careerOf(career)?.name}</h3>
      <label className="fld"><span>Tipo</span><select value={v.kind} onChange={set('kind')}>{Object.entries(KIND).map(([k, s]) => <option key={k} value={k}>{s}</option>)}</select></label>
      <label className="fld"><span>Componente</span><select value={v.component} onChange={set('component')}><option value="">Todos (proporcional)</option>{Object.keys(comps).sort().map((c) => <option key={c} value={c}>{c} ({comps[c].length})</option>)}</select></label>
      <label className="fld"><span>Nombre</span><input value={v.name} onChange={set('name')} placeholder={v.kind === 'mini' ? `${v.component || 'Componente'} · Mini 1` : 'Simulacro General 4'} /></label>
      <div className="grid2">
        <label className="fld"><span>Preguntas (hay {pool.length})</span><input type="number" value={v.n} onChange={set('n')} min={5} max={pool.length} /></label>
        <label className="fld"><span>Minutos</span><input type="number" value={v.minutes} onChange={set('minutes')} min={5} /></label>
      </div>
      <label className="chk"><input type="checkbox" checked={v.hard} onChange={set('hard')} /><span>Alta complejidad</span></label>
      <p className="small muted">Se crea oculto: revísalo y publícalo desde la tabla.</p>
      {err && <p className="err">{err}</p>}
      <div className="row"><button className="btn" onClick={create}>Crear</button><button className="btn ghost" onClick={onClose}>Cancelar</button></div>
    </Modal>
  );
}
