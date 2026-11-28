import React, {useEffect, useRef, useState} from 'react';

const when = s => new Date(s).toLocaleString('en-IN', {day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit'});

// Past announcement emails, newest first. Attachments are deliberately not stored.
export function MailHistory({call, close}) {
  const dialog = useRef(null), [items, setItems] = useState(null), [error, setError] = useState('');
  useEffect(() => { dialog.current.showModal(); call('/api/admin/mail-history').then(d => setItems(d.items)).catch(e => setError(e.message)); }, []);
  return <dialog ref={dialog} className="compose" aria-label="Mail history" onClose={close}>
    <div className="compose-head"><b>Mail history</b><button type="button" aria-label="Close" onClick={() => dialog.current.close()}>×</button></div>
    {!items && <p className="history-empty muted" role="status">{error || 'Loading…'}</p>}
    {items?.length === 0 && <p className="history-empty muted">No announcements have been recorded yet.</p>}
    {items?.map(m => <details className="history-item" key={m.id}>
      <summary><b>{m.subject}</b><small>{when(m.sent_at)} · {m.teams.length} team(s){m.test ? ' · test mode (test inboxes only)' : ''}</small></summary>
      <p><b>Teams:</b> {m.teams.join(', ')}</p>
      <p><b>Cc:</b> {m.cc.join(', ') || '—'}</p>
      <p><b>Sent by:</b> {m.sender}</p>
      <p className="msg-text">{m.body}</p>
    </details>)}
  </dialog>;
}
