import React, {useEffect, useRef, useState} from 'react';
import {Turnstile, TS_KEY} from './turnstile.jsx';
import {SLOTS} from './portal.jsx';
import {Folder, FileText, ArrowLeft, ArrowUpRight, LogOut, RefreshCw, ZoomIn, ZoomOut, Download, X} from 'lucide-react';

const label = slot => SLOTS.find(s => s[0] === slot)?.[1] || `File ${slot}`;
const isTest = code => /^tc?\W*12$/i.test(code);   // TC-12 is the organisers' dummy team; delete once it is gone

function saveFile(data, filename, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], {type})); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function ScoreForm({criteria, saved, save, setDirty}) {
  const [marks, setMarks] = useState(() => criteria.map((_, i) => saved?.[i] ?? '')), [busy, setBusy] = useState(false), [note, setNote] = useState(saved ? 'Saved' : '');
  const total = marks.reduce((a, m) => a + (Number(m) || 0), 0);
  async function submit(e) {
    e.preventDefault(); setBusy(true); setNote('Saving…');
    try { await save(marks.map(Number)); setDirty(false); setNote('Saved'); }
    catch (err) { setNote(err.message); } finally { setBusy(false); }
  }
  return <form className="score-form" onSubmit={submit}>
    <b>Scores</b>
    {criteria.map((c, i) => <label key={c.name}><span>{c.name} <small>(max {c.max})</small></span>
      <input type="number" required min="0" max={c.max} step="0.5" value={marks[i]} onChange={e => { setMarks(marks.map((m, j) => j === i ? e.target.value : m)); setDirty(true); setNote('Not saved'); }}/></label>)}
    <p>Total <b>{total} / 100</b></p>
    <button className="primary full" disabled={busy || !criteria.length}>Save scores</button>
    <small role="status">{note}</small>
  </form>;
}

// Faculty evaluation site (/#faculty): team codes as folders, memorial PDFs read in the built-in viewer.
export function Faculty({API}) {
  const [cred, setCred] = useState({username:'', password:''}), [cap, setCap] = useState(''), [capKey, setCapKey] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [name, setName] = useState(''), [sheet, setSheet] = useState({criteria:[], scores:{}});
  const [token, setToken] = useState(''), [teams, setTeams] = useState(null), [code, setCode] = useState(null), [doc, setDoc] = useState(null), [q, setQ] = useState('');
  const out = msg => { setToken(''); setTeams(null); setCode(null); setDoc(null); setError(msg || ''); };
  async function call(path, opt = {}, tok = token) {
    const r = await fetch(API + path, {...opt, headers:{Authorization:`Bearer ${tok}`, ...(opt.body ? {'Content-Type':'application/json'} : {})}});
    if (r.ok) return r.headers.get('content-type')?.includes('json') ? r.json() : r.arrayBuffer();
    const d = await r.json().catch(() => ({}));
    if (r.status === 401 && tok) out('Your session expired. Please sign in again.');
    throw new Error(typeof d.detail === 'string' ? d.detail : 'Request failed');
  }
  const who = () => `faculty=${encodeURIComponent(name.trim())}`;
  const load = (tok = token) => Promise.all([call('/api/faculty/teams', {}, tok), call(`/api/faculty/scores?${who()}`, {}, tok)]).then(([t, s]) => { setTeams(t.items); setSheet(s); }).catch(e => setError(e.message));
  const save = async (team, slot, marks) => { const d = await call('/api/faculty/scores', {method:'PUT', body:JSON.stringify({faculty:name, team, slot, marks})}); setSheet(x => ({...x, scores:d.scores})); };
  async function downloadSheet() {
    setError('');
    try { saveFile(await call(`/api/faculty/score-sheet?${who()}`), `${name.trim()} - Memo Substantive Scoring- 2027.docx`, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'); }
    catch (e) { setError(e.message); }
  }
  async function signIn(e) {
    e.preventDefault(); setBusy(true); setError('');
    try { const d = await call('/api/faculty/login', {method:'POST', body:JSON.stringify({...cred, captcha:cap})}, ''); setToken(d.token); setCred({username:'', password:''}); await load(d.token); }
    catch (err) { setCapKey(k => k + 1); setCap(''); setError(err.message); }
    finally { setBusy(false); }
  }
  async function open(slot) {
    setBusy(true); setError('');
    try { setDoc({team:code, slot, title:`${code} · ${label(slot)}`, data:await call(`/api/faculty/memorial?team=${encodeURIComponent(code)}&slot=${slot}`)}); }
    catch (e) { setError(e.message); } finally { setBusy(false); }
  }
  const team = teams?.find(t => t.team_code === code);
  return <div className="app-shell"><header className="topbar"><a className="brand" href="./"><img className="logo" src="https://www.sastra.edu/templates/santosh/images/sastratransp.png" alt="SASTRA Deemed to be University"/><span className="brand-text"><strong>SCHOOL OF LAW</strong><small>THANJAVUR · INDIA</small></span></a>
    <nav className="main-nav"><span className="admin-badge">Faculty evaluation</span></nav><div className="secure"><span className="live-dot"/> Secure sign-in</div></header>
    <main id="main" tabIndex="-1">
      {error && <div className="alert error" role="alert"><span>{error}</span><button onClick={() => setError('')} aria-label="Dismiss">×</button></div>}
      {!token && <section className="admin-login form-card"><div className="section-kicker">FACULTY EVALUATION</div><h2>Faculty sign in</h2>
        <form onSubmit={signIn}>
          <label className="field"><span>Your name (printed on your score sheet)</span><input required minLength={2} maxLength={80} autoComplete="name" placeholder="e.g. Dr. A. Kumar" value={name} onChange={e => setName(e.target.value)}/></label>
          <label className="field"><span>Username</span><input required autoComplete="username" value={cred.username} onChange={e => setCred({...cred, username:e.target.value})}/></label>
          <label className="field"><span>Password</span><input type="password" required autoComplete="current-password" value={cred.password} onChange={e => setCred({...cred, password:e.target.value})}/></label>
          <Turnstile key={capKey} onToken={setCap}/>
          <button className="primary full" disabled={busy || (!!TS_KEY && !cap)}>{busy ? 'Signing in…' : 'Sign in'} <ArrowUpRight size={17}/></button>
        </form></section>}
      {token && <section className="admin-panel">
        <div className="admin-title"><div><div className="section-kicker">FACULTY EVALUATION</div><h2>{code ? `Team ${code}` : 'Memorials'}</h2><p className="muted">Evaluating as <b>{name}</b></p></div>
          <div className="admin-actions"><button className="secondary" onClick={downloadSheet}><Download size={15}/> Score sheet (Word)</button><button className="secondary" onClick={() => load()}><RefreshCw size={15}/> Refresh</button><button className="secondary" onClick={() => out()}><LogOut size={16}/> Sign out</button></div></div>
        {!teams ? <p className="muted">Loading…</p> : !code ? <>
          <input className="folder-search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search team code" aria-label="Search team code"/>
          <div className="folders">{teams.filter(t => t.team_code.toLowerCase().includes(q.trim().toLowerCase())).map(t => <button key={t.team_code} className="folder" onClick={() => setCode(t.team_code)}><Folder size={34}/><b>{t.team_code}</b>{isTest(t.team_code) && <small>Testing</small>}<small>{t.slots.length} file{t.slots.length === 1 ? '' : 's'}</small></button>)}</div>
          {teams.length === 0 && <p className="empty-note">No team codes have been allotted yet.</p>}
        </> : <>
          <button className="text-action back" onClick={() => setCode(null)}><ArrowLeft size={15}/> All teams</button>
          {isTest(code) && <p className="empty-note">Testing: this folder is for testing only. Do not evaluate it.</p>}
          <div className="slots">{team?.slots.map(slot => <button key={slot} className="slot file" disabled={busy} onClick={() => open(slot)}><b><FileText size={16}/> {label(slot)}</b><small>{sheet.scores[`${slot}|${code}`] ? `Scored ${sheet.scores[`${slot}|${code}`].reduce((a, b) => a + b, 0)} / 100` : 'Open'}</small></button>)}</div>
          {!team?.slots.length && <p className="empty-note">No memorial submitted yet.</p>}
        </>}
      </section>}
    </main>
    {doc && <PdfViewer {...doc} criteria={sheet.criteria} saved={sheet.scores[`${doc.slot}|${doc.team}`]} save={marks => save(doc.team, doc.slot, marks)} close={() => setDoc(null)}/>}
  </div>;
}

// In-house viewer: pdf.js draws each page on a canvas.
function PdfViewer({title, data, slot, criteria, saved, save, close}) {
  const [dirty, setDirty] = useState(false);
  const leave = () => !dirty || confirm('Close without saving these marks?');
  const dialog = useRef(null), pages = useRef(null), [zoom, setZoom] = useState(1), [pdf, setPdf] = useState(null), [note, setNote] = useState('Loading…');
  useEffect(() => {
    dialog.current.showModal();
    let task, gone = false;
    (async () => {   // loaded on demand so the public site does not carry pdf.js
      const lib = await import('pdfjs-dist/legacy/build/pdf.mjs');
      lib.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default;
      if (gone) return;
      task = lib.getDocument({data:data.slice(0)});
      const d = await task.promise;
      if (!gone) setPdf(d);
    })().catch(() => !gone && setNote('This PDF could not be displayed.'));
    return () => { gone = true; task?.destroy(); };
  }, []);
  useEffect(() => {
    if (!pdf) return;
    let gone = false;
    (async () => {
      pages.current.textContent = '';
      for (let n = 1; n <= pdf.numPages && !gone; n++) {
        const page = await pdf.getPage(n), fit = Math.min(pages.current.clientWidth - 44, 900) / page.getViewport({scale:1}).width;
        const view = page.getViewport({scale:fit * zoom}), dpr = window.devicePixelRatio || 1, canvas = document.createElement('canvas');
        canvas.width = view.width * dpr; canvas.height = view.height * dpr; canvas.style.width = `${view.width}px`;
        canvas.setAttribute('aria-label', `Page ${n} of ${pdf.numPages}`);
        if (gone) return;
        pages.current.append(canvas);
        setNote(`${pdf.numPages} page${pdf.numPages === 1 ? '' : 's'}`);
        await page.render({canvas, canvasContext:canvas.getContext('2d'), viewport:view, transform:[dpr, 0, 0, dpr, 0, 0]}).promise;
      }
    })().catch(() => !gone && setNote('A page could not be displayed.'));
    return () => { gone = true; };
  }, [pdf, zoom]);
  const download = () => saveFile(data, `${title.replace(' · ', ' - ')}.pdf`, 'application/pdf');   // named from the team code, never the team's own file name
  return <dialog ref={dialog} className="viewer" aria-label={title} onClose={close} onCancel={e => { if (!leave()) e.preventDefault(); }} onContextMenu={e => e.preventDefault()}>
    <div className="viewer-bar"><b>{title}</b><small role="status">{note}</small>
      <button type="button" aria-label="Zoom out" disabled={zoom <= 0.5} onClick={() => setZoom(z => z - 0.25)}><ZoomOut size={18}/></button><span>{Math.round(zoom * 100)}%</span>
      <button type="button" aria-label="Zoom in" disabled={zoom >= 2.5} onClick={() => setZoom(z => z + 0.25)}><ZoomIn size={18}/></button>
      <button type="button" aria-label="Download" title="Download" onClick={download}><Download size={18}/></button>
      <button type="button" aria-label="Close" onClick={() => leave() && dialog.current.close()}><X size={18}/></button></div>
    <div className="viewer-main"><div ref={pages} className="viewer-pages"/>
      {(slot === 1 || slot === 2) && <ScoreForm criteria={criteria} saved={saved} save={save} setDirty={setDirty}/>}</div>
  </dialog>;
}
