import React, { useState } from 'react';

const PLAN_LABEL = { basic: 'Basic', pro: 'Pro' };
const fmt = d => d.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });

export function Subscription({ studio }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const plan = PLAN_LABEL[studio.tier] || 'NailDesk';
  const paid = studio.paid_at ? new Date(studio.paid_at) : null;
  const ends = paid ? new Date(paid) : null;
  if (ends) ends.setFullYear(ends.getFullYear() + 5);
  const daysLeft = ends ? Math.ceil((ends - new Date()) / 86400000) : null;

  async function addBookkeeping() {
    setBusy(true); setError('');
    try {
      const res = await fetch('/api/create-checkout-session', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studioId: studio.id, addonOnly: true, ownerEmail: studio.owner_email }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error('x');
      window.location.href = data.url;
    } catch (e) { setError('Payment page did not open. Please try again.'); setBusy(false); }
  }

  return (
    <div>
      <div className="settings-card">
        <div className="settings-card-head">Your plan</div>
        <p style={{ margin: '0 0 6px', fontSize: 18, fontWeight: 600 }}>NailDesk {plan}</p>
        {paid ? (
          <>
            <p style={{ margin: 0 }}>Active until <strong>{fmt(ends)}</strong></p>
            <p style={{ color: 'var(--ink-soft)', fontSize: 13, margin: '6px 0 0' }}>
              Paid on {fmt(paid)}. Your payment includes 5 years of access, updates and email support.
              {daysLeft !== null && daysLeft <= 90 && daysLeft > 0 ? ` Your access ends in ${daysLeft} days. We will email you about renewing.` : ''}
            </p>
          </>
        ) : (
          <p style={{ margin: 0 }}>Free pilot access. No end date.</p>
        )}
      </div>

      <div className="settings-card">
        <div className="settings-card-head">Monthly bookkeeping</div>
        {studio.accounting_addon ? (
          <p style={{ margin: 0 }}>Switched on. Upload your statements in the Accounting tab.</p>
        ) : (
          <>
            <p style={{ margin: '0 0 6px' }}>We match your bank statements to your records each month.</p>
            <p style={{ color: 'var(--ink-soft)', fontSize: 13, margin: '0 0 14px' }}>
              $110 a month for your first 12 months, then $150. Up to 2 statements and 300 transactions a month, then $0.50 each extra.
              Done within 5 business days of a complete statement. Bookkeeping only. We do not give tax, GST or BAS advice.
            </p>
            {error && <div className="error-msg">{error}</div>}
            <button className="btn btn-solid" onClick={addBookkeeping} disabled={busy}>{busy ? 'Opening payment page…' : 'Add bookkeeping'}</button>
          </>
        )}
      </div>
    </div>
  );
}
