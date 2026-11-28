import React, {useEffect, useRef, useState} from 'react';
import {Send, Users} from 'lucide-react';

const emails = t => [...new Set([t.coach_email, ...t.participants.map(p => p.email)].map(e => e.toLowerCase()))];
const NO_FILTER = {q:'', country:'', round:'', code:'', files:'', questions:'', password:''};

// [filter key, label, options, value of a team]
const filtersFor = teams => [
  ['country', 'All countries', [...new Set(teams.map(t => t.country))].sort().map(c => [c, c]), t => t.country],
  ['round', 'Any round status', [['PENDING', 'Pending'], ['SELECTED', 'Selected'], ['REJECTED', 'Rejected']], t => t.round_status],
  ['code', 'Team code: any', [['yes', 'Team code assigned'], ['no', 'No team code']], t => t.team_code ? 'yes' : 'no'],
  ['files', 'Memorials: any', [['none', 'No memorial files'], ['some', 'Partly uploaded (1–3)'], ['all', 'All 4 uploaded']], t => !t.files ? 'none' : t.files < 4 ? 'some' : 'all'],
  ['questions', 'Questions: any', [['yes', 'Questions submitted'], ['no', 'No questions']], t => t.questions ? 'yes' : 'no'],
  ['password', 'Portal password: any', [['changed', 'Password changed'], ['temporary', 'Still temporary password']], t => t.must_change_password ? 'temporary' : 'changed'],
];

// Gmail-style compose window. A native <dialog> gives the overlay, focus trap and Escape key.
export function Announce({call, close}) {
  const dialog = useRef(null);
  const [teams, setTeams] = useState(null), [defaults, setDefaults] = useState(null), [picked, setPicked] = useState(new Set()), [manage, setManage] = useState(false),
    [filter, setFilter] = useState(NO_FILTER), [cc, setCc] = useState([]), [ccText, setCcText] = useState(''), [subject, setSubject] = useState(''), [body, setBody] = useState(''),
    [busy, setBusy] = useState(false), [note, setNote] = useState('');
  useEffect(() => {
    dialog.current.showModal();
    Promise.all([call('/api/admin/teams'), call('/api/admin/announcement-defaults')]).then(([t, d]) => {
      setTeams(t.items.map(x => ({...x, participants:[...(x.participants || [])].sort((a, b) => a.position - b.position)}))); setDefaults(d); setSubject(d.subject);
    }).catch(e => setNote(e.message));
  }, []);
  const filters = filtersFor(teams || []);
  const shown = (teams || []).filter(t => filters.every(([k, , , get]) => !filter[k] || get(t) === filter[k]) &&
    [t.university, t.team_code, t.request_id, t.coach_name, ...emails(t), ...t.participants.map(p => p.name)].join(' ').toLowerCase().includes(filter.q.trim().toLowerCase()));
  const chosen = (teams || []).filter(t => picked.has(t.request_id));
  const allShown = shown.length > 0 && shown.every(t => picked.has(t.request_id));
  const toggle = (ids, on) => setPicked(p => { const n = new Set(p); ids.forEach(id => on ? n.add(id) : n.delete(id)); return n; });
  // Returns the full CC list including whatever is still typed in the box, or null if that isn't a valid address.
  function addCc() {
    const typed = ccText.split(/[,;\s]+/).filter(Boolean);
    if (typed.some(a => !/^[^@<>]+@[^@<>]+\.[^@<>]+$/.test(a))) { setNote('That CC address is not a valid email.'); return null; }
    const have = new Set([...(defaults?.cc || []), ...cc].map(a => a.toLowerCase())), next = [...cc, ...new Set(typed.filter(a => !have.has(a.toLowerCase())))];
    if (next.length > 20) { setNote('You can add at most 20 CC addresses.'); return null; }
    setCc(next); setCcText(''); setNote(''); return next;
  }
  // ponytail: one request per team from the browser (no serverless timeout), so the page must stay open; use a server-side queue if teams reach the hundreds.
  async function send() {
    const allCc = addCc();
    if (!allCc || !confirm(`Send this announcement to ${chosen.length} team(s)?`)) return;
    setBusy(true); setManage(false);
    const failed = []; let reason = '';
    for (const [i, t] of chosen.entries()) {
      setNote(`Sending ${i + 1} of ${chosen.length}… keep this page open.`);
      try { const d = await call(`/api/admin/teams/${t.request_id}/announcement`, {method:'POST', body:JSON.stringify({subject, body, cc:allCc})}); if (d.email !== 'sent') failed.push(t); }
      catch (e) { failed.push(t); reason = e.message; }
    }
    setPicked(new Set(failed.map(t => t.request_id)));
    if (!failed.length) setBody('');
    setNote(`Sent to ${chosen.length - failed.length} of ${chosen.length} team(s).` + (failed.length ? ` Not sent to: ${failed.map(t => t.university).join(', ')}. ${reason} They are still selected, so press Send to retry only these.` : ''));
    setBusy(false);
  }
  return <dialog ref={dialog} className="compose" aria-label="New announcement" onClose={close} onCancel={e => { if (busy || (body.trim() && !confirm('Discard this announcement?'))) e.preventDefault(); }}>
    <div className="compose-head"><b>New announcement</b><button type="button" aria-label="Close" disabled={busy} onClick={() => (!body.trim() || confirm('Discard this announcement?')) && dialog.current.close()}>×</button></div>
    {defaults?.test_mode && <p className="compose-warn">Email test mode is on: mails go only to the test inboxes, and added CC addresses are ignored.</p>}
    <div className="compose-row"><span>To</span>
      <div className="compose-chips">{chosen.length === 0 ? <em>No recipients selected</em> : chosen.map(t => <i key={t.request_id}>{t.team_code ? `${t.team_code} · ` : ''}{t.university}<button type="button" disabled={busy} aria-label={`Remove ${t.university}`} onClick={() => toggle([t.request_id], false)}>×</button></i>)}</div>
      <button type="button" className="secondary" disabled={busy || !teams} aria-expanded={manage} onClick={() => setManage(!manage)}><Users size={15}/> {manage ? 'Done' : 'Manage recipients'}</button></div>
    {manage && <div className="compose-manage">
      <div className="compose-filters">
        <input value={filter.q} onChange={e => setFilter({...filter, q:e.target.value})} placeholder="Search university, team code, request ID, name or email" aria-label="Search teams"/>
        {filters.map(([k, all, options]) => <select key={k} aria-label={all} value={filter[k]} onChange={e => setFilter({...filter, [k]:e.target.value})}><option value="">{all}</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>)}
        <button type="button" className="text-action" onClick={() => setFilter(NO_FILTER)}>Clear filters</button>
      </div>
      <div className="table-scroll"><table><thead><tr><th><input type="checkbox" checked={allShown} onChange={e => toggle(shown.map(t => t.request_id), e.target.checked)} aria-label="Select all teams shown"/></th><th>TEAM CODE</th><th>TEAM</th><th>MAIL GOES TO (BCC)</th></tr></thead><tbody>
        {shown.map(t => <tr key={t.request_id}><td><input type="checkbox" checked={picked.has(t.request_id)} onChange={e => toggle([t.request_id], e.target.checked)} aria-label={`Select ${t.university}`}/></td><td><b>{t.team_code || '—'}</b></td><td><b>{t.university}</b><small>{t.country}</small></td>
          <td><small>Coach: {t.coach_name} · {t.coach_email}</small>{t.participants.map(p => <small key={p.position}>{p.name} · {p.email}</small>)}</td></tr>)}
        {shown.length === 0 && <tr><td colSpan="4" className="empty">No teams match these filters.</td></tr>}
      </tbody></table></div>
      <p className="muted">{shown.length} shown · {chosen.length} selected</p>
    </div>}
    <div className="compose-row"><span>Cc</span>
      <div className="compose-chips">{(defaults?.cc || []).map(a => <i key={a} title="Always copied">{a}</i>)}{cc.map(a => <i key={a}>{a}<button type="button" disabled={busy} aria-label={`Remove ${a}`} onClick={() => setCc(cc.filter(x => x !== a))}>×</button></i>)}
        <input type="email" multiple value={ccText} disabled={busy} onChange={e => setCcText(e.target.value)} onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), addCc())} placeholder="Add email" aria-label="Add CC email"/></div>
      <button type="button" className="secondary" disabled={busy || !ccText.trim()} onClick={addCc}>Add</button></div>
    <div className="compose-row"><span>Subject</span><input value={subject} disabled={busy} maxLength={200} onChange={e => setSubject(e.target.value)} aria-label="Subject"/></div>
    <textarea className="compose-body" rows="10" maxLength={3000} value={body} disabled={busy} onChange={e => setBody(e.target.value)} placeholder="Type your announcement…" aria-label="Message"/>
    <div className="compose-foot"><button type="button" className="approve" disabled={busy || !defaults || !chosen.length || !body.trim() || !subject.trim()} onClick={send}><Send size={15}/> Send</button>
      <small className="muted" role="status">{note || 'Each team gets its own mail (team in Bcc) with the usual greeting, Request ID and sign-off. CC addresses get one copy per team.'}</small></div>
  </dialog>;
}
