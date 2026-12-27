import React, { useEffect, useState } from 'react';
import { supabase } from './supabaseClient.js';
import { TERMS_VERSION, AGREE_LABEL, MARKETING_LABEL, LEGAL_SECTIONS } from './legalText.js';

export const ADMIN_EMAIL = 'account@ollieconsult.com';
const MAX_BYTES = 10 * 1024 * 1024;
const OK_EXT = ['csv', 'pdf'];

const STATUS = {
  due: { label: 'Waiting for your statement', cls: 'amber' },
  received: { label: 'Received', cls: 'ok' },
  in_progress: { label: 'In progress', cls: 'ok' },
  done: { label: 'Done', cls: 'done' },
};

function monthLabel(iso) {
  const [y, m] = iso.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-AU', { month: 'long', year: 'numeric' });
}

const fmtDay = iso => new Date(iso).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });
// Which month(s) the last payment covers, from the date it is paid until.
function coverLabel(untilIso, plan) {
  const end = new Date(untilIso);
  end.setDate(end.getDate() - 1);
  const start = new Date(end.getFullYear(), end.getMonth() - (plan === 'quarter' ? 2 : 0), 1);
  const f = d => d.toLocaleDateString('en-AU', { month: 'long', year: 'numeric' });
  return plan === 'quarter' ? `${f(start)} to ${f(end)}` : f(end);
}

// First days of the last six months, newest first (last month first).
function recentMonths(n = 6) {
  const out = [];
  const d = new Date();
  d.setDate(1);
  for (let i = 0; i < n; i++) {
    d.setMonth(d.getMonth() - 1);
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`);
  }
  return out;
}

function safeName(name) {
  return name.replace(/[^a-zA-Z0-9._-]+/g, '_').slice(-80);
}

async function notify(kind, extra = {}) {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) return;
    await fetch('/api/accounting-notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ kind, ...extra }),
    });
  } catch (e) { /* the email is a courtesy; the message itself is already saved */ }
}

async function download(path) {
  const { data, error } = await supabase.storage.from('accounting').createSignedUrl(path, 60);
  if (error || !data?.signedUrl) { alert('Could not open that file. Please try again.'); return; }
  window.open(data.signedUrl, '_blank', 'noopener');
}

export async function hasCurrentConsent(studioId) {
  const { data } = await supabase.from('consents').select('id')
    .eq('studio_id', studioId).eq('kind', 'terms').eq('granted', true).eq('version', TERMS_VERSION).limit(1);
  return !!(data && data.length);
}

export async function recordConsent(studioId, marketing) {
  const ua = (navigator.userAgent || '').slice(0, 200);
  const rows = [
    { studio_id: studioId, kind: 'terms', granted: true, version: TERMS_VERSION, user_agent: ua },
    { studio_id: studioId, kind: 'marketing', granted: !!marketing, version: TERMS_VERSION, user_agent: ua },
  ];
  const { error } = await supabase.from('consents').insert(rows);
  return !error;
}

// ── Agree pop-up: required terms box + separate, unticked marketing box ──
export function AgreeModal({ studio, title, confirmLabel, onConfirm, onCancel }) {
  const [agree, setAgree] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function confirm() {
    setBusy(true);
    setError('');
    const ok = await recordConsent(studio.id, marketing);
    if (!ok) { setError('We could not save your agreement. Please try again.'); setBusy(false); return; }
    onConfirm();
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal">
        <h2>{title || 'Before you continue'}</h2>
        <p className="sub">Please read and accept the terms below.</p>
        <div className="legal-scroll">
          {LEGAL_SECTIONS.map(s => (
            <div key={s.title}>
              <h3>{s.title}</h3>
              {s.items.map(([h, body]) => (
                <p key={h}><strong>{h}</strong> {body}</p>
              ))}
            </div>
          ))}
        </div>
        <label className="check-row">
          <input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} />
          <span>{AGREE_LABEL}</span>
        </label>
        <label className="check-row">
          <input type="checkbox" checked={marketing} onChange={e => setMarketing(e.target.checked)} />
          <span>{MARKETING_LABEL}</span>
        </label>
        {error && <div className="error-msg">{error}</div>}
        <div className="modal-actions">
          <button className="btn btn-outline" onClick={onCancel} disabled={busy}>Cancel</button>
          <button className="btn btn-solid" onClick={confirm} disabled={!agree || busy}>
            {busy ? 'Saving…' : (confirmLabel || 'I agree')}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Dashboard box on the Overview page ───────────────────────────
export function AccountingBox({ studio, onOpen }) {
  const [period, setPeriod] = useState(null);
  const [unread, setUnread] = useState(0);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!studio.accounting_addon) { setLoaded(true); return; }
    (async () => {
      const [{ data: p }, { count }] = await Promise.all([
        supabase.from('accounting_periods').select('*').eq('studio_id', studio.id).order('month', { ascending: false }).limit(1),
        supabase.from('accounting_messages').select('id', { count: 'exact', head: true })
          .eq('studio_id', studio.id).neq('sender', 'client').eq('read_by_client', false),
      ]);
      setPeriod(p && p[0] ? p[0] : null);
      setUnread(count || 0);
      setLoaded(true);
    })();
  }, [studio]);

  if (!loaded) return null;

  if (!studio.accounting_addon) {
    return (
      <div className="acc-box">
        <div>
          <div className="eyebrow">Bookkeeping</div>
          <div className="acc-title">Bookkeeping by a qualified CPA</div>
          <p className="sub" style={{ margin: '4px 0 0' }}>Upload your statement once a month and we match it to your records. Bookkeeping only.</p>
        </div>
        <button className="btn btn-outline" onClick={onOpen}>Learn more</button>
      </div>
    );
  }

  const st = period ? STATUS[period.status] : null;
  const needsAction = !period || period.status === 'due';
  return (
    <div className="acc-box">
      <div>
        <div className="eyebrow">Bookkeeping</div>
        <div className="acc-title">
          {period ? `${monthLabel(period.month)} statement` : 'Your first statement'}
          {st && <span className={'tag ' + st.cls} style={{ marginLeft: 10 }}>{st.label}</span>}
          {unread > 0 && <span className="tag low" style={{ marginLeft: 8 }}>{unread} new {unread === 1 ? 'reply' : 'replies'}</span>}
        </div>
        <p className="sub" style={{ margin: '4px 0 0' }}>
          {needsAction ? 'Upload last month’s bank statement (CSV or PDF) to start your bookkeeping.' : 'Open Bookkeeping to see progress and messages.'}
        </p>
      </div>
      <button className="btn btn-solid" onClick={onOpen}>{needsAction ? 'Upload statement' : 'Open'}</button>
    </div>
  );
}

// ── Accounting page (client) ─────────────────────────────────────
export function Accounting({ studio, onOpen }) {
  const months = recentMonths();
  const [periods, setPeriods] = useState([]);
  const [files, setFiles] = useState([]);
  const [messages, setMessages] = useState([]);
  const [month, setMonth] = useState(months[0]);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState(null); // files waiting for the agree pop-up

  async function load() {
    const [{ data: p }, { data: f }, { data: m }] = await Promise.all([
      supabase.from('accounting_periods').select('*').eq('studio_id', studio.id).order('month', { ascending: false }).limit(12),
      supabase.from('accounting_files').select('*').eq('studio_id', studio.id).order('created_at', { ascending: false }),
      supabase.from('accounting_messages').select('*').eq('studio_id', studio.id).order('created_at', { ascending: true }),
    ]);
    setPeriods(p || []);
    setFiles(f || []);
    setMessages(m || []);
    const { error: rerr } = await supabase.rpc('mark_accounting_read');
    if (rerr) console.error('mark_accounting_read', rerr.message);
  }
  useEffect(() => { if (studio.accounting_addon) load(); }, [studio]);

  if (!studio.accounting_addon) {
    return (
      <>
        <div className="page-head">
          <span className="eyebrow">Bookkeeping</span>
          <h1>Bookkeeping by a qualified CPA</h1>
          <p className="sub">Upload your bank statement each month. A CPA matches it to your NailDesk records and sends back your finished bookkeeping file.</p>
        </div>
        <div className="acc-card">
          <ul className="acc-list">
            <li>$110 a month, or $300 a quarter. Renews until you cancel</li>
            <li>Up to 2 statements and 300 transactions a month, then $0.50 for each extra</li>
            <li>Ready within 5 business days of a complete statement</li>
            <li>Bookkeeping only. No tax, GST or BAS advice</li>
          </ul>
          <button className="btn btn-solid" style={{ padding: '14px 26px', fontSize: 16 }} onClick={() => onOpen && onOpen('subscription')}>Get bookkeeping</button>
        </div>
      </>
    );
  }

  function pick(e) {
    const chosen = Array.from(e.target.files || []);
    e.target.value = '';
    setError(''); setNotice('');
    if (!chosen.length) return;
    for (const f of chosen) {
      const ext = (f.name.split('.').pop() || '').toLowerCase();
      if (!OK_EXT.includes(ext)) { setError('Please upload CSV or PDF files only.'); return; }
      if (f.size > MAX_BYTES) { setError('Each file must be under 10 MB.'); return; }
    }
    if (chosen.length > 2) { setError('Please upload up to 2 statements at a time.'); return; }
    startUpload(chosen);
  }

  async function startUpload(chosen) {
    if (!(await hasCurrentConsent(studio.id))) { setPending(chosen); return; }
    doUpload(chosen);
  }

  async function doUpload(chosen) {
    setBusy(true); setError(''); setNotice('');
    try {
      const { data: existing } = await supabase.from('accounting_periods').select('*')
        .eq('studio_id', studio.id).eq('month', month).maybeSingle();
      let period = existing;
      if (period && !['due', 'received'].includes(period.status)) {
        setError('That month is already being worked on. Send us a message below if you need to add something.');
        setBusy(false); return;
      }
      if (!period) {
        const { data, error: e1 } = await supabase.from('accounting_periods')
          .insert({ studio_id: studio.id, month, status: 'received', uploaded_at: new Date().toISOString() })
          .select().single();
        if (e1) throw e1;
        period = data;
      } else {
        const { error: e2 } = await supabase.from('accounting_periods')
          .update({ status: 'received', uploaded_at: new Date().toISOString() }).eq('id', period.id);
        if (e2) throw e2;
      }
      for (const f of chosen) {
        const path = `${studio.id}/${month}/${Date.now()}-${safeName(f.name)}`;
        const { error: up } = await supabase.storage.from('accounting').upload(path, f, { upsert: false });
        if (up) throw up;
        const { error: ins } = await supabase.from('accounting_files')
          .insert({ studio_id: studio.id, period_id: period.id, kind: 'statement', path, filename: f.name, size_bytes: f.size });
        if (ins) throw ins;
      }
      setNotice(`Your ${monthLabel(month)} statement is uploaded. Your bookkeeping for ${monthLabel(month)} will be ready within 5 business days. We will email you when it is done.`);
      notify('client_upload', { month });
      await load();
    } catch (e) {
      setError('The upload did not work. Please check your file and try again.');
    }
    setBusy(false);
  }

  async function send() {
    const text = body.trim();
    if (!text) return;
    setBusy(true);
    const { error: e } = await supabase.from('accounting_messages').insert({ studio_id: studio.id, sender: 'client', body: text });
    if (!e) { setBody(''); notify('client_message'); await load(); }
    else setError('Your message was not sent. Please try again.');
    setBusy(false);
  }

  const filesFor = (pid, kind) => files.filter(f => f.period_id === pid && f.kind === kind);

  return (
    <>
      <div className="page-head">
        <span className="eyebrow">Bookkeeping</span>
        <h1>Bookkeeping</h1>
        <p className="sub">Upload your bank statement each month. We reply within 5 business days of a complete statement. Bookkeeping only: we can’t give tax, GST or BAS advice.</p>
      </div>

      <div className="acc-card" style={{ marginBottom: 18 }}>
        <div className="settings-card-head" style={{ marginBottom: 8 }}>Your plan</div>
        <p style={{ margin: '0 0 4px', fontSize: 18, fontWeight: 600 }}>Active{studio.accounting_plan ? (studio.accounting_plan === 'quarter' ? ': $300 a quarter' : ': $110 a month') : ''}</p>
        {studio.accounting_paid_until ? (
          <>
            <p style={{ margin: '0 0 2px' }}>Paid for: <strong>{coverLabel(studio.accounting_paid_until, studio.accounting_plan)}</strong></p>
            <p style={{ margin: 0 }}>Paid until: <strong>{fmtDay(studio.accounting_paid_until)}</strong>. It renews then, until you cancel.</p>
            <p className="sub" style={{ margin: '6px 0 0' }}>To cancel, send us a message below before that date.</p>
          </>
        ) : <p className="sub" style={{ margin: 0 }}>Switched on by us.</p>}
      </div>

      <div className="acc-card">
        <div className="field" style={{ maxWidth: 320 }}>
          <label>Which month is this statement for?</label>
          <select value={month} onChange={e => setMonth(e.target.value)}>
            {months.map(m => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
        </div>
        <label className={'upload-drop' + (busy ? ' disabled' : '')} style={{ cursor: busy ? 'default' : 'pointer' }}>
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 16V4" /><path d="M7 9l5-5 5 5" /><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></svg>
          <span className="upload-title">{busy ? 'Uploading…' : `Upload your ${monthLabel(month)} statement`}</span>
          <span className="upload-sub">CSV or PDF, up to 10 MB each, up to 2 files</span>
          <input type="file" accept=".csv,.pdf" multiple onChange={pick} disabled={busy} style={{ display: 'none' }} />
        </label>
        {error && <div className="error-msg" style={{ marginTop: 14 }}>{error}</div>}
        {notice && <div className="ok-msg" style={{ marginTop: 14 }}>{notice}</div>}
      </div>

      <h3 className="acc-h">Your months</h3>
      <table>
        <thead><tr><th>Month</th><th>Status</th><th>Your files</th><th>Finished file</th></tr></thead>
        <tbody>
          {periods.map(p => {
            const st = STATUS[p.status];
            const results = filesFor(p.id, 'result');
            return (
              <tr key={p.id}>
                <td>{monthLabel(p.month)}</td>
                <td><span className={'tag ' + st.cls}>{st.label}</span></td>
                <td>{p.files_deleted ? <span className="sub">Deleted</span> : (filesFor(p.id, 'statement').map(f => <div key={f.id}>{f.filename}</div>))}</td>
                <td>
                  {p.files_deleted ? <span className="sub">Deleted</span>
                    : results.length === 0 ? '—'
                    : results.map(f => <div key={f.id}><a className="link" onClick={() => download(f.path)}>{f.filename}</a></div>)}
                </td>
              </tr>
            );
          })}
          {periods.length === 0 && <tr><td colSpan={4}>Nothing uploaded yet.</td></tr>}
        </tbody>
      </table>

      <h3 className="acc-h">Ask a question or check progress</h3>
      <p className="sub" style={{ margin: '-6px 0 12px' }}>Your message is sent to our email. We reply here and by email.</p>
      <div className="thread">
        {messages.map(m => (
          <div key={m.id} className={'msg ' + (m.sender === 'client' ? 'mine' : 'theirs')}>
            <div className="msg-meta">{m.sender === 'client' ? 'You' : 'Ollie Consult'} · {new Date(m.created_at).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}</div>
            <div>{m.body}</div>
          </div>
        ))}
        {messages.length === 0 && <div className="msg theirs">No messages yet. Ask us anything about your bookkeeping.</div>}
      </div>
      <div className="inline-form" style={{ marginTop: 14 }}>
        <input type="text" placeholder="Type your question, e.g. when will my statement be ready?" value={body} maxLength={4000}
          onChange={e => setBody(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') send(); }} />
        <button className="btn btn-solid" onClick={send} disabled={busy}>Send</button>
      </div>

      {pending && (
        <AgreeModal
          studio={studio}
          title="Before you upload a statement"
          confirmLabel="I agree and upload"
          onCancel={() => setPending(null)}
          onConfirm={() => { const f = pending; setPending(null); doUpload(f); }}
        />
      )}
    </>
  );
}

// ── Admin console (Leona only; shown when logged in as ADMIN_EMAIL) ──
export function AdminConsole() {
  const [page, setPage] = useState('todo');
  const [allFiles, setAllFiles] = useState([]);
  const [allMsgs, setAllMsgs] = useState([]);
  const [docClient, setDocClient] = useState('');
  const [msgStudio, setMsgStudio] = useState('');
  const [pw, setPw] = useState('');
  const [pwNote, setPwNote] = useState('');
  const [studios, setStudios] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [unread, setUnread] = useState({});
  const [open, setOpen] = useState(null); // selected period
  const [files, setFiles] = useState([]);
  const [messages, setMessages] = useState([]);
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function loadList() {
    const [{ data: s }, { data: p }, { data: m }] = await Promise.all([
      supabase.from('studios').select('id,name,owner_email,accounting_addon,accounting_plan,paid_at,accounting_paid_until,created_at').order('created_at', { ascending: false }),
      supabase.from('accounting_periods').select('*').order('month', { ascending: false }).limit(200),
      supabase.from('accounting_messages').select('studio_id').eq('sender', 'client').eq('read_by_admin', false),
    ]);
    setStudios(s || []);
    setPeriods(p || []);
    const counts = {};
    (m || []).forEach(r => { counts[r.studio_id] = (counts[r.studio_id] || 0) + 1; });
    setUnread(counts);
  }
  useEffect(() => { loadList(); }, []);

  const studioOf = id => studios.find(s => s.id === id) || {};

  async function toggleAddon(s) {
    setError('');
    const turningOn = !s.accounting_addon;
    const { error: e } = await supabase.from('studios').update(
      turningOn ? { accounting_addon: true }
                : { accounting_addon: false }
    ).eq('id', s.id);
    if (e) setError(e.message);
    loadList();
  }

  async function openPeriod(p) {
    setOpen(p); setReply('');
    const [{ data: f }, { data: m }] = await Promise.all([
      supabase.from('accounting_files').select('*').eq('period_id', p.id).order('created_at'),
      supabase.from('accounting_messages').select('*').eq('studio_id', p.studio_id).order('created_at'),
    ]);
    setFiles(f || []);
    setMessages(m || []);
    await supabase.from('accounting_messages').update({ read_by_admin: true }).eq('studio_id', p.studio_id).eq('sender', 'client');
    loadList();
  }

  async function setStatus(status) {
    setBusy(true); setError('');
    const patch = { status };
    if (status === 'done') {
      patch.completed_at = new Date().toISOString();
      const d = new Date(); d.setDate(d.getDate() + 90);
      patch.delete_after = d.toISOString().slice(0, 10);
    }
    const { data, error: e } = await supabase.from('accounting_periods').update(patch).eq('id', open.id).select().single();
    if (e) setError(e.message); else {
      setOpen(data);
      if (status === 'done') notify('admin_result', { studioId: open.studio_id, month: open.month });
    }
    setBusy(false); loadList();
  }

  async function uploadResult(e) {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    if (f.size > MAX_BYTES) { setError('File must be under 10 MB.'); return; }
    setBusy(true); setError('');
    const path = `${open.studio_id}/${open.month}/results/${Date.now()}-${safeName(f.name)}`;
    const { error: up } = await supabase.storage.from('accounting').upload(path, f);
    if (up) { setError(up.message); setBusy(false); return; }
    await supabase.from('accounting_files').insert({ studio_id: open.studio_id, period_id: open.id, kind: 'result', path, filename: f.name, size_bytes: f.size });
    const { data } = await supabase.from('accounting_files').select('*').eq('period_id', open.id).order('created_at');
    setFiles(data || []);
    setBusy(false);
  }

  async function sendReply() {
    const text = reply.trim();
    if (!text) return;
    setBusy(true);
    const { error: e } = await supabase.from('accounting_messages').insert({ studio_id: open.studio_id, sender: 'admin', body: text });
    if (!e) {
      setReply('');
      notify('admin_reply', { studioId: open.studio_id });
      const { data } = await supabase.from('accounting_messages').select('*').eq('studio_id', open.studio_id).order('created_at');
      setMessages(data || []);
    } else setError(e.message);
    setBusy(false);
  }

  async function loadDocs() {
    const { data } = await supabase.from('accounting_files').select('*').order('created_at', { ascending: false }).limit(400);
    setAllFiles(data || []);
  }
  async function loadMsgs() {
    const { data } = await supabase.from('accounting_messages').select('*').order('created_at', { ascending: true }).limit(1000);
    setAllMsgs(data || []);
  }
  useEffect(() => {
    if (page === 'docs') loadDocs();
    if (page === 'messages') loadMsgs();
  }, [page]);

  async function readThread(studioId) {
    setMsgStudio(studioId); setReply('');
    await supabase.from('accounting_messages').update({ read_by_admin: true }).eq('studio_id', studioId).eq('sender', 'client');
    loadMsgs(); loadList();
  }
  async function sendThreadReply() {
    const text = reply.trim();
    if (!text || !msgStudio) return;
    setBusy(true); setError('');
    const { error: e } = await supabase.from('accounting_messages').insert({ studio_id: msgStudio, sender: 'admin', body: text });
    if (e) setError(e.message); else { setReply(''); notify('admin_reply', { studioId: msgStudio }); loadMsgs(); }
    setBusy(false);
  }
  async function changePassword() {
    setPwNote('');
    if (pw.length < 8) { setPwNote('Use at least 8 characters.'); return; }
    const { error: e } = await supabase.auth.updateUser({ password: pw });
    setPwNote(e ? e.message : 'Password changed.');
    if (!e) setPw('');
  }

  const queue = periods.filter(p => p.status !== 'done');
  const done = periods.filter(p => p.status === 'done').slice(0, 20);
  const subscribers = studios.filter(s => s.accounting_addon);
  const periodsOf = id => periods.filter(p => p.studio_id === id);
  const totalUnread = Object.values(unread).reduce((a, b) => a + b, 0);
  const NAV_ADMIN = [
    ['todo', 'To do', queue.length || ''],
    ['clients', 'Bookkeeping clients', subscribers.length || ''],
    ['docs', 'Documents', ''],
    ['messages', 'Messages', totalUnread || ''],
    ['studios', 'All studios', ''],
    ['settings', 'Settings', ''],
  ];
  const planLabel = s => s.accounting_plan === 'quarter' ? '$300 a quarter' : s.accounting_plan === 'month' ? '$110 a month' : '—';
  const shortDate = iso => iso ? new Date(iso).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

  const detail = open && (
    <div className="acc-card" style={{ marginTop: 24 }}>
      <h3 className="acc-h" style={{ marginTop: 0 }}>{studioOf(open.studio_id).name} · {monthLabel(open.month)}</h3>
      <p className="sub" style={{ margin: '0 0 12px' }}>{studioOf(open.studio_id).owner_email}</p>
      <div style={{ marginBottom: 12 }}>
        <strong>Client statements (click to download):</strong>{' '}
        {files.filter(f => f.kind === 'statement').map(f => <a key={f.id} className="link" style={{ marginRight: 12 }} onClick={() => download(f.path)}>{f.filename}</a>)}
        {files.filter(f => f.kind === 'statement').length === 0 && '—'}
      </div>
      <div style={{ marginBottom: 12 }}>
        <strong>Finished files:</strong>{' '}
        {files.filter(f => f.kind === 'result').map(f => <a key={f.id} className="link" style={{ marginRight: 12 }} onClick={() => download(f.path)}>{f.filename}</a>)}
        {files.filter(f => f.kind === 'result').length === 0 && '—'}
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
        <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => setStatus('in_progress')}>Mark in progress</button>
        <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>Upload finished file
          <input type="file" accept=".csv,.pdf,.xlsx" onChange={uploadResult} style={{ display: 'none' }} />
        </label>
        <button className="btn btn-solid btn-sm" disabled={busy} onClick={() => setStatus('done')}>Mark done and notify</button>
      </div>
      <div className="thread">
        {messages.map(m => (
          <div key={m.id} className={'msg ' + (m.sender === 'admin' ? 'mine' : 'theirs')}>
            <div className="msg-meta">{m.sender} · {new Date(m.created_at).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}</div>
            <div>{m.body}</div>
          </div>
        ))}
      </div>
      <div className="inline-form" style={{ marginTop: 12 }}>
        <input type="text" placeholder="Reply to client" value={reply} onChange={e => setReply(e.target.value)} />
        <button className="btn btn-solid" disabled={busy} onClick={sendReply}>Send</button>
      </div>
    </div>
  );

  const threadMsgs = allMsgs.filter(m => m.studio_id === msgStudio);
  const msgStudios = studios.filter(s => subscribers.includes(s) || allMsgs.some(m => m.studio_id === s.id));
  const docRows = allFiles.filter(f => !docClient || f.studio_id === docClient);
  const periodOf = id => periods.find(p => p.id === id);

  return (
    <div className="app">
      <nav className="sidebar">
        <div className="brand">Bookkeeping admin</div>
        <span className="brand-sub">{ADMIN_EMAIL}</span>
        {NAV_ADMIN.map(([k, label, badge]) => (
          <div key={k} className={'nav-item' + (page === k ? ' active' : '')} onClick={() => setPage(k)}>
            <span style={{ flex: 1 }}>{label}</span>{badge ? <span className="tag low" style={{ background: '#fff', color: 'var(--red)' }}>{badge}</span> : null}
          </div>
        ))}
        <div className="nav-item logout-item" onClick={() => supabase.auth.signOut()}>Log out</div>
      </nav>
      <div className="main">
        {error && <div className="error-msg">{error}</div>}

        {page === 'todo' && (
          <>
            <div className="page-head"><span className="eyebrow">To do</span><h1>Waiting for you</h1><p className="sub">Statements to work on and clients waiting for a reply.</p></div>
            <table>
              <thead><tr><th>Studio</th><th>Client email</th><th>Month</th><th>Status</th><th>Messages</th><th></th></tr></thead>
              <tbody>
                {queue.map(p => (
                  <tr key={p.id}>
                    <td>{studioOf(p.studio_id).name}</td><td>{studioOf(p.studio_id).owner_email}</td><td>{monthLabel(p.month)}</td>
                    <td><span className={'tag ' + STATUS[p.status].cls}>{STATUS[p.status].label}</span></td>
                    <td>{unread[p.studio_id] ? <span className="tag low">{unread[p.studio_id]} new</span> : '—'}</td>
                    <td><button className="btn btn-outline btn-sm" onClick={() => openPeriod(p)}>Open</button></td>
                  </tr>
                ))}
                {queue.length === 0 && <tr><td colSpan={6}>Nothing waiting.</td></tr>}
              </tbody>
            </table>
            {detail}
            {done.length > 0 && (
              <>
                <h3 className="acc-h">Recently done</h3>
                <table>
                  <thead><tr><th>Studio</th><th>Month</th><th>Files deleted after</th></tr></thead>
                  <tbody>{done.map(p => <tr key={p.id}><td>{studioOf(p.studio_id).name}</td><td>{monthLabel(p.month)}</td><td>{p.files_deleted ? 'Deleted' : p.delete_after}</td></tr>)}</tbody>
                </table>
              </>
            )}
          </>
        )}

        {page === 'clients' && (
          <>
            <div className="page-head"><span className="eyebrow">Clients</span><h1>Bookkeeping clients</h1><p className="sub">Studios with bookkeeping switched on.</p></div>
            <table>
              <thead><tr><th>Studio</th><th>Email</th><th>Plan</th><th>Paid until</th><th>Latest month</th><th></th></tr></thead>
              <tbody>
                {subscribers.map(s => {
                  const last = periodsOf(s.id)[0];
                  return (
                    <tr key={s.id}>
                      <td><strong>{s.name}</strong></td><td>{s.owner_email}</td><td>{planLabel(s)}</td><td>{shortDate(s.accounting_paid_until)}</td>
                      <td>{last ? <>{monthLabel(last.month)} <span className={'tag ' + STATUS[last.status].cls}>{STATUS[last.status].label}</span></> : 'No statement yet'}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <button className="btn btn-outline btn-sm" onClick={() => { setMsgStudio(s.id); setPage('messages'); readThread(s.id); }}>Message</button>{' '}
                        <button className="btn btn-outline btn-sm" onClick={() => { setDocClient(s.id); setPage('docs'); }}>Documents</button>
                      </td>
                    </tr>
                  );
                })}
                {subscribers.length === 0 && <tr><td colSpan={6}>No bookkeeping clients yet.</td></tr>}
              </tbody>
            </table>
          </>
        )}

        {page === 'docs' && (
          <>
            <div className="page-head"><span className="eyebrow">Documents</span><h1>Documents from clients</h1><p className="sub">Statements clients uploaded, and the finished files you sent back.</p></div>
            <div className="field" style={{ maxWidth: 320 }}>
              <label>Client</label>
              <select value={docClient} onChange={e => setDocClient(e.target.value)}>
                <option value="">All clients</option>
                {studios.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <table>
              <thead><tr><th>Client</th><th>Month</th><th>Type</th><th>File</th><th>Uploaded</th></tr></thead>
              <tbody>
                {docRows.map(f => {
                  const per = periodOf(f.period_id);
                  return (
                    <tr key={f.id}>
                      <td>{studioOf(f.studio_id).name}</td><td>{per ? monthLabel(per.month) : '—'}</td>
                      <td><span className={'tag ' + (f.kind === 'result' ? 'ok' : 'amber')}>{f.kind === 'result' ? 'Finished' : 'Client statement'}</span></td>
                      <td><a className="link" onClick={() => download(f.path)}>{f.filename}</a></td>
                      <td>{shortDate(f.created_at)}</td>
                    </tr>
                  );
                })}
                {docRows.length === 0 && <tr><td colSpan={5}>No documents yet.</td></tr>}
              </tbody>
            </table>
          </>
        )}

        {page === 'messages' && (
          <>
            <div className="page-head"><span className="eyebrow">Messages</span><h1>Client messages</h1></div>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(200px, 280px) 1fr', gap: 18, alignItems: 'start' }}>
              <div className="todo-list">
                {msgStudios.map(s => (
                  <div key={s.id} className="todo-item" style={{ cursor: 'pointer', background: msgStudio === s.id ? 'var(--pink-light)' : undefined }} onClick={() => readThread(s.id)}>
                    <span style={{ flex: 1 }}><strong>{s.name}</strong><br /><span className="sub" style={{ fontSize: 13 }}>{s.owner_email}</span></span>
                    {unread[s.id] ? <span className="tag low">{unread[s.id]}</span> : null}
                  </div>
                ))}
                {msgStudios.length === 0 && <div className="todo-item">No clients yet.</div>}
              </div>
              <div>
                {!msgStudio ? <p className="sub">Choose a client on the left.</p> : (
                  <>
                    <h3 className="acc-h" style={{ marginTop: 0 }}>{studioOf(msgStudio).name} <span className="sub" style={{ fontSize: 14 }}>{studioOf(msgStudio).owner_email}</span></h3>
                    <div className="thread">
                      {threadMsgs.map(m => (
                        <div key={m.id} className={'msg ' + (m.sender === 'admin' ? 'mine' : 'theirs')}>
                          <div className="msg-meta">{m.sender === 'admin' ? 'You' : m.sender} · {new Date(m.created_at).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })}</div>
                          <div>{m.body}</div>
                        </div>
                      ))}
                      {threadMsgs.length === 0 && <div className="msg theirs">No messages yet.</div>}
                    </div>
                    <div className="inline-form" style={{ marginTop: 12 }}>
                      <input type="text" placeholder="Reply to client" value={reply} onChange={e => setReply(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') sendThreadReply(); }} />
                      <button className="btn btn-solid" disabled={busy} onClick={sendThreadReply}>Send</button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </>
        )}

        {page === 'studios' && (
          <>
            <div className="page-head"><span className="eyebrow">Studios</span><h1>All studios</h1><p className="sub">Switch bookkeeping on or off by hand, for example for a free pilot.</p></div>
            <table>
              <thead><tr><th>Studio</th><th>Email</th><th>Joined</th><th>Bookkeeping</th><th></th></tr></thead>
              <tbody>
                {studios.map(s => (
                  <tr key={s.id}>
                    <td>{s.name}</td><td>{s.owner_email}</td><td>{shortDate(s.created_at)}</td>
                    <td><span className={'tag ' + (s.accounting_addon ? 'ok' : 'done')}>{s.accounting_addon ? 'On' : 'Off'}</span></td>
                    <td><button className="btn btn-outline btn-sm" onClick={() => toggleAddon(s)}>{s.accounting_addon ? 'Turn off' : 'Turn on'}</button></td>
                  </tr>
                ))}
                {studios.length === 0 && <tr><td colSpan={5}>No studios yet.</td></tr>}
              </tbody>
            </table>
          </>
        )}

        {page === 'settings' && (
          <>
            <div className="page-head"><span className="eyebrow">Settings</span><h1>Admin settings</h1></div>
            <div className="settings-card">
              <div className="settings-card-head">Your account</div>
              <p style={{ margin: '0 0 6px' }}>Signed in as <strong>{ADMIN_EMAIL}</strong></p>
              <p className="sub" style={{ margin: 0 }}>Notices (uploads, messages) are sent to this address. Clients' replies come here too.</p>
            </div>
            <div className="settings-card" style={{ marginTop: 18 }}>
              <div className="settings-card-head">Change password</div>
              <div className="field" style={{ maxWidth: 320 }}><label>New password</label><input type="password" value={pw} onChange={e => setPw(e.target.value)} /></div>
              <button className="btn btn-solid" onClick={changePassword}>Change password</button>
              {pwNote && <p style={{ margin: '10px 0 0' }}>{pwNote}</p>}
            </div>
            <div className="settings-card" style={{ marginTop: 18 }}>
              <div className="settings-card-head">How it works</div>
              <p className="sub" style={{ margin: 0 }}>Bookkeeping is $110 a month or $300 a quarter. Ready within 5 business days of a complete statement. Client files are deleted 90 days after you mark a month done. Bookkeeping only: no tax, GST or BAS advice.</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
