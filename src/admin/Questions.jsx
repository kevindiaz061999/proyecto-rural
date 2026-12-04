import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
import { CAREERS, careerOf } from '../lib/config.js';
import { Modal } from '../components/Layout.jsx';

const PAGE = 25;
const STATUS = { draft: 'Borrador', published: 'Publicada', archived: 'Archivada' };

export default function Questions() {
  const [f, setF] = useState({ career: 'med', status: '', component: '', q: '' });
  const [comps, setComps] = useState([]);
  const [rows, setRows] = useState(null);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(0);
  const [edit, setEdit] = useState(null);
  const [counts, setCounts] = useState({});

  useEffect(() => {
    supabase.from('questions').select('component').eq('career', f.career).then(({ data }) => setComps([...new Set((data || []).map((x) => x.component))].sort()));
    Promise.all(['draft', 'published'].map((s) => supabase.from('questions').select('id', { count: 'exact', head: true }).eq('career', f.career).eq('status', s)))
      .then(([d, p]) => setCounts({ draft: d.count, published: p.count }));
  }, [f.career, edit]);

  useEffect(() => {
    setRows(null);
    let qb = supabase.from('questions').select('*', { count: 'exact' }).eq('career', f.career).order('id');
    if (f.status) qb = qb.eq('status', f.status);
    if (f.component) qb = qb.eq('component', f.component);
    if (f.q.trim()) qb = qb.or(`stem.ilike.%${f.q.trim().replace(/[%,()]/g, ' ')}%,id.ilike.%${f.q.trim().replace(/[%,()]/g, ' ')}%`);
    const t = setTimeout(() => qb.range(page * PAGE, page * PAGE + PAGE - 1).then(({ data, count }) => { setRows(data || []); setCount(count || 0); }), 250);
    return () => clearTimeout(t);
  }, [f, page, edit]);

  useEffect(() => setPage(0), [f]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value, ...(k === 'career' ? { component: '' } : {}) });

  async function setStatus(q, status) {
    await supabase.from('questions').update({ status, updated_at: new Date().toISOString() }).eq('id', q.id);
    setRows(rows.map((r) => (r.id === q.id ? { ...r, status } : r)));
  }

  const strip = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const pages = Math.ceil(count / PAGE);

  return (
    <>
      <div className="filters">
        <select className="inp" value={f.career} onChange={set('career')}>{CAREERS.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</select>
        <select className="inp" value={f.status} onChange={set('status')}><option value="">Todos los estados</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select className="inp" value={f.component} onChange={set('component')}><option value="">Todos los componentes</option>{comps.map((c) => <option key={c}>{c}</option>)}</select>
        <input className="inp" placeholder="Buscar en el enunciado o ID…" value={f.q} onChange={set('q')} />
      </div>
      <div className="row between">
        <span><b>{count}</b> preguntas · {counts.published ?? '…'} publicadas · <b style={{ color: 'var(--gold)' }}>{counts.draft ?? '…'} por revisar</b></span>
        <button className="btn sm" onClick={() => setEdit({ id: '', career: f.career, component: f.component || comps[0] || '', stem: '', options: ['', '', '', ''], answer: 0, feedback: '', no_shuffle: false, status: 'draft', _new: true })}>+ Nueva pregunta</button>
      </div>
      {!rows ? <p className="loading">Cargando…</p> : (
        <div className="list">
          {rows.map((q) => (
            <div key={q.id} className="card stack" style={{ gap: 8, padding: 14 }}>
              <div className="row between small">
                <span><b>{q.id}</b> · {q.component} · <span className={'pill ' + (q.status === 'published' ? 'ok' : q.status === 'draft' ? 'gold' : 'hard')}>{STATUS[q.status]}</span>{q.source !== 'banco-2026' && <span className="muted"> · {q.source}</span>}</span>
                <span className="row">
                  {q.status === 'draft' && <button className="btn sm" onClick={() => setStatus(q, 'published')}>Aprobar y publicar</button>}
                  {q.status === 'published' && <button className="btn ghost sm" onClick={() => setStatus(q, 'archived')}>Archivar</button>}
                  {q.status === 'archived' && <button className="btn ghost sm" onClick={() => setStatus(q, 'published')}>Publicar</button>}
                  <button className="btn ghost sm" onClick={() => setEdit(q)}>Editar</button>
                </span>
              </div>
              <p>{strip(q.stem).slice(0, 260)}{strip(q.stem).length > 260 ? '…' : ''}</p>
              <p className="small muted">✔ {strip(q.options[q.answer] || '')}</p>
            </div>
          ))}
        </div>
      )}
      {pages > 1 && (
        <div className="row">
          <button className="btn ghost sm" disabled={!page} onClick={() => setPage(page - 1)}>← Anterior</button>
          <span className="muted small">Página {page + 1} de {pages}</span>
          <button className="btn ghost sm" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Siguiente →</button>
        </div>
      )}
      {edit && <Editor q={edit} comps={comps} onClose={() => setEdit(null)} />}
    </>
  );
}

function Editor({ q, comps, onClose }) {
  const [v, setV] = useState(q);
  const [err, setErr] = useState('');
  const [preview, setPreview] = useState(false);
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value });

  async function save() {
    if (!v.stem.trim() || v.options.some((o) => !o.trim()) || !v.component.trim()) return setErr('Completa el componente, el enunciado y todas las opciones.');
    const row = { career: v.career, component: v.component.trim(), stem: v.stem, options: v.options, answer: +v.answer, feedback: v.feedback, no_shuffle: v.no_shuffle, status: v.status, updated_at: new Date().toISOString() };
    let error;
    if (v._new) {
      const id = `${v.career.toUpperCase()}-${Date.now().toString(36).toUpperCase()}`;
      ({ error } = await supabase.from('questions').insert({ id, source: 'panel', ...row }));
    } else ({ error } = await supabase.from('questions').update(row).eq('id', v.id));
    if (error) return setErr(error.message);
    onClose();
  }

  return (
    <Modal>
      <div className="row between"><h3>{v._new ? 'Nueva pregunta' : `Editar ${v.id}`} · {careerOf(v.career)?.name}</h3><button className="linkbtn" onClick={() => setPreview(!preview)}>{preview ? 'Editar' : 'Vista previa'}</button></div>
      {preview ? (
        <div className="q">
          <div className="stem" dangerouslySetInnerHTML={{ __html: v.stem }} />
          <div className="opts">{v.options.map((o, i) => <div key={i} className={'opt' + (i === +v.answer ? ' right' : '')}><span className="l">{'abcde'[i]}</span><span dangerouslySetInnerHTML={{ __html: o }} /></div>)}</div>
          <div className="fb" dangerouslySetInnerHTML={{ __html: v.feedback }} />
        </div>
      ) : (
        <>
          <label className="fld"><span>Componente</span><input value={v.component} onChange={set('component')} list="comps" /><datalist id="comps">{comps.map((c) => <option key={c} value={c} />)}</datalist></label>
          <label className="fld"><span>Enunciado <span className="hint">(admite HTML: &lt;p&gt;, &lt;b&gt;, tablas)</span></span><textarea value={v.stem} onChange={set('stem')} rows={6} /></label>
          {v.options.map((o, i) => (
            <label className="fld" key={i}>
              <span><input type="radio" name="ans" checked={+v.answer === i} onChange={() => setV({ ...v, answer: i })} /> Opción {'abcde'[i]} {+v.answer === i && <span className="pill ok">correcta</span>}</span>
              <input value={o} onChange={(e) => setV({ ...v, options: v.options.map((x, j) => (j === i ? e.target.value : x)) })} />
            </label>
          ))}
          <label className="fld"><span>Justificación y Tip MEDUCATORS</span><textarea value={v.feedback} onChange={set('feedback')} rows={6} /></label>
          <div className="grid2">
            <label className="fld"><span>Estado</span><select value={v.status} onChange={set('status')}>{Object.entries(STATUS).map(([k, s]) => <option key={k} value={k}>{s}</option>)}</select></label>
            <label className="chk" style={{ alignSelf: 'end' }}><input type="checkbox" checked={v.no_shuffle} onChange={(e) => setV({ ...v, no_shuffle: e.target.checked })} /><span>No mezclar opciones (p. ej. “todas las anteriores”)</span></label>
          </div>
        </>
      )}
      {err && <p className="err">{err}</p>}
      <div className="row"><button className="btn" onClick={save}>Guardar</button><button className="btn ghost" onClick={onClose}>Cancelar</button></div>
    </Modal>
  );
}
