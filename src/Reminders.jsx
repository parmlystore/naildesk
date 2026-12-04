import React, { useState } from 'react';
import { supabase } from './supabaseClient.js';

export const STD_SUBJECT = 'Ready for your next appointment?';
export const STD_BODY = "Hi {name},\n\nIt's time for your next appointment! We'd love to see you again at {studio}. Ready for your next visit? Use the button below to book.";

const fill = (t, studio) => t.replace(/\{name\}/g, 'Ling').replace(/\{studio\}/g, studio.name);

export function Reminders({ studio }) {
  const [enabled, setEnabled] = useState(studio.rebook_enabled !== false);
  const [subject, setSubject] = useState(studio.rebook_subject || STD_SUBJECT);
  const [body, setBody] = useState(studio.rebook_body || STD_BODY);
  const [days, setDays] = useState(studio.rebook_days || 30);
  const [saved, setSaved] = useState(false);

  async function save(patch) {
    await supabase.from('studios').update(patch).eq('id', studio.id);
    setSaved(true); setTimeout(() => setSaved(false), 1800);
  }
  function toggle() { const next = !enabled; setEnabled(next); save({ rebook_enabled: next }); }
  function saveText() {
    save({ rebook_subject: subject === STD_SUBJECT ? null : subject, rebook_body: body === STD_BODY ? null : body });
  }
  function reset() { setSubject(STD_SUBJECT); setBody(STD_BODY); save({ rebook_subject: null, rebook_body: null }); }

  return (
    <>
      <div className="page-head"><span className="eyebrow">Reminders</span><h1>Rebooking reminder</h1></div>
      <div className="settings-card">
        <div className="toggle-row" onClick={toggle}>
          <span className={'toggle-switch' + (enabled ? ' on' : '')}><span className="toggle-knob"></span></span>
          <span>Email online clients a reminder after their appointment</span>
        </div>
        <p style={{ color: 'var(--ink-soft)', fontSize: 13, margin: 0 }}>
          Sent automatically to clients who book through your booking link and tick the reminder box. Never sent to anyone who did not agree,
          once per visit, and not if they have already booked again. Every email has an unsubscribe link and replies come to you.
        </p>
        <div className="field" style={{ marginTop: 16, maxWidth: 260 }}><label>Send it after</label>
          <select value={days} onChange={e => { const d = Number(e.target.value); setDays(d); save({ rebook_days: d }); }}>
            {[14, 21, 30, 45, 60].map(d => <option key={d} value={d}>{d} days</option>)}
          </select></div>
      </div>

      <div className="settings-card">
        <div className="settings-card-head">Your email</div>
        <div className="field"><label>Subject</label>
          <input type="text" value={subject} onChange={e => setSubject(e.target.value)} /></div>
        <div className="field"><label>Message. Use {'{name}'} for the client's first name and {'{studio}'} for your studio name.</label>
          <textarea rows="6" value={body} onChange={e => setBody(e.target.value)} /></div>
        <button className="btn btn-solid" onClick={saveText}>{saved ? 'Saved' : 'Save'}</button>
        <button className="btn btn-outline" style={{ marginLeft: 8 }} onClick={reset}>Use standard email</button>
      </div>

      <div className="settings-card">
        <div className="settings-card-head">Preview</div>
        <div style={{ background: '#f1f1f1', padding: 18, borderRadius: 8 }}>
          <div style={{ maxWidth: 480, margin: '0 auto', background: '#fff', borderRadius: 16, padding: '26px 24px', fontSize: 14, lineHeight: 1.6 }}>
            <div style={{ color: 'var(--ink-soft)', fontSize: 12, marginBottom: 12 }}>Subject: {fill(subject, studio)}</div>
            <div style={{ fontSize: 19, fontWeight: 600, marginBottom: 14 }}>{studio.name}</div>
            <div style={{ whiteSpace: 'pre-wrap' }}>{fill(body, studio)}</div>
            {studio.booking_slug
              ? <div style={{ marginTop: 20 }}><span style={{ background: '#111', color: '#fff', padding: '10px 20px', borderRadius: 999, fontWeight: 600, display: 'inline-block' }}>Book new appointment</span></div>
              : <div style={{ marginTop: 16 }}>To book, just reply to this email.</div>}
          </div>
        </div>
      </div>
    </>
  );
}
