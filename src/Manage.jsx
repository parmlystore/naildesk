import React, { useEffect, useState } from 'react';
import { policyLines } from './policy.js';

async function call(body) {
  const r = await fetch('/api/booking-manage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Something went wrong. Please try again.');
  return j;
}

export default function Manage() {
  const q = new URLSearchParams(window.location.search);
  const [ref, setRef] = useState(q.get('ref') || '');
  const [email, setEmail] = useState(q.get('e') || '');
  const [b, setB] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState(null);

  async function lookup(r = ref, e = email) {
    setBusy(true); setError('');
    try { setB(await call({ action: 'lookup', ref: r, email: e })); } catch (x) { setError(x.message); }
    setBusy(false);
  }
  useEffect(() => { if (ref && email) lookup(); /* eslint-disable-next-line */ }, []);

  async function cancel() {
    setBusy(true); setError('');
    try { setResult(await call({ action: 'cancel', ref: b.reference, email })); setConfirming(false); setB({ ...b, status: 'cancelled', canChange: false }); }
    catch (x) { setError(x.message); }
    setBusy(false);
  }

  const lines = b ? policyLines(b.policy) : [];
  const day = b ? new Date(b.date + 'T00:00:00').toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' }) : '';

  return (
    <div className="login-shell"><div className="login-card" style={{ maxWidth: 460 }}>
      <h1 style={{ marginTop: 0 }}>Manage your booking</h1>
      {!b && (
        <>
          <div className="field"><label>Booking reference</label><input value={ref} onChange={e => setRef(e.target.value)} placeholder="ND-ABC123" /></div>
          <div className="field"><label>Email used to book</label><input type="email" value={email} onChange={e => setEmail(e.target.value)} /></div>
          {error && <div className="error-msg">{error}</div>}
          <button className="btn btn-solid" disabled={!ref || !email || busy} onClick={() => lookup()}>{busy ? 'Looking…' : 'Find my booking'}</button>
        </>
      )}
      {b && (
        <>
          <p style={{ margin: '0 0 4px', color: 'var(--ink-soft)' }}>{b.studio.name}</p>
          <div style={{ background: 'var(--pink-light)', borderRadius: 8, padding: 16, margin: '8px 0 16px' }}>
            <div style={{ fontWeight: 600 }}>{b.service}</div>
            <div>{day}, {b.time}</div>
            <div style={{ color: 'var(--ink-soft)', fontSize: 13 }}>Reference {b.reference}</div>
          </div>
          {b.status === 'cancelled' && !result && <p>This booking is cancelled.</p>}
          {result && (
            <p>Your booking is cancelled.{result.late ? ' Your deposit or booking fee is not refundable.' : result.refundDue ? ' Your deposit will be returned by the studio.' : ''}</p>
          )}
          {b.canChange && (
            <>
              <p style={{ fontSize: 14 }}>{lines.map((l, i) => <span key={i}>{l}{' '}</span>)}</p>
              {b.late && b.policy.late_cancel_rule === 'fee_kept' && (
                <div className="error-msg" style={{ marginBottom: 12 }}>This is inside the free cancellation period. Cancelling now means your deposit or booking fee is not refundable.</div>
              )}
              {error && <div className="error-msg">{error}</div>}
              {!confirming ? (
                <div style={{ display: 'flex', gap: 10 }}>
                  <a className="btn btn-solid" href={`/book/${b.studio.slug}?reschedule=${encodeURIComponent(b.reference)}&e=${encodeURIComponent(email)}`}>Reschedule</a>
                  <button className="btn btn-outline" onClick={() => setConfirming(true)}>Cancel booking</button>
                </div>
              ) : (
                <div style={{ display: 'flex', gap: 10 }}>
                  <button className="btn btn-solid" disabled={busy} onClick={cancel}>{busy ? 'Cancelling…' : 'Yes, cancel it'}</button>
                  <button className="btn btn-outline" onClick={() => setConfirming(false)}>Keep it</button>
                </div>
              )}
            </>
          )}
          {!b.canChange && b.status === 'confirmed' && <p>This booking can no longer be changed online. Please contact {b.studio.name}.</p>}
        </>
      )}
    </div></div>
  );
}
