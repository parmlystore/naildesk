import React, { useState } from 'react';
import { paidForLabel, nextBillLabel, billingPreview } from './bookkeepingPeriod.js';

const PLAN_LABEL = { basic: 'Basic', pro: 'Pro' };
const fmt = d => d.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' });

export function Subscription({ studio }) {
  const [busy, setBusy] = useState(false);
  const [period, setPeriod] = useState('month');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [sent, setSent] = useState(false);

  const plan = PLAN_LABEL[studio.tier] || 'NailDesk';
  const paid = studio.paid_at ? new Date(studio.paid_at) : null;
  const ends = paid ? new Date(paid) : null;
  if (ends) ends.setFullYear(ends.getFullYear() + 5);
  const started = studio.created_at ? new Date(studio.created_at) : null;
  const pilotEnds = started ? new Date(started) : null;
  if (pilotEnds) pilotEnds.setFullYear(pilotEnds.getFullYear() + 5);
  const daysLeft = ends ? Math.ceil((ends - new Date()) / 86400000) : null;

  async function sendEnquiry() {
    setBusy(true); setError('');
    try {
      const res = await fetch('/api/send-support', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'cpa', topics: ['Bookkeeping quote: more than 2 statements a month'], message: note, studioName: studio.name, clientName: studio.name, clientEmail: studio.owner_email, clientPhone: '' }),
      });
      if (!res.ok) throw new Error('x');
      setSent(true);
    } catch (e) { setError('Could not send. Please try again.'); }
    setBusy(false);
  }

  async function addBookkeeping() {
    setBusy(true); setError('');
    try {
      const res = await fetch('/api/create-checkout-session', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studioId: studio.id, addonOnly: true, addonPeriod: period, ownerEmail: studio.owner_email }),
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
            <p style={{ color: 'var(--ink-soft)', fontSize: 15, margin: '6px 0 0' }}>
              Paid on {fmt(paid)}. Your payment includes 5 years of access, updates and email support.
              {daysLeft !== null && daysLeft <= 90 && daysLeft > 0 ? ` Your access ends in ${daysLeft} days. We will email you about renewing.` : ''}
            </p>
          </>
        ) : (
          <>
            <p style={{ margin: 0 }}>Free pilot access{pilotEnds ? <> until <strong>{fmt(pilotEnds)}</strong></> : ''}</p>
            <p style={{ color: 'var(--ink-soft)', fontSize: 15, margin: '6px 0 0' }}>Your pilot includes 5 years of access, updates and email support. We will email you before it ends.</p>
          </>
        )}
      </div>

      <div className="settings-card">
        <div className="settings-card-head">Bookkeeping by a qualified CPA</div>
        {studio.accounting_addon ? (
          <>
            <p style={{ margin: '0 0 4px', fontSize: 18, fontWeight: 600 }}>Active{studio.accounting_plan ? (studio.accounting_plan === 'quarter' ? ': $300 a quarter' : ': $110 a month') : ''}</p>
            {studio.accounting_paid_until ? (
              <>
                <p style={{ margin: '0 0 2px' }}>Paid for: <strong>{paidForLabel(studio.accounting_paid_until, studio.accounting_plan)}</strong></p>
                <p style={{ margin: 0 }}>Next bill: <strong>{fmt(new Date(studio.accounting_paid_until))}</strong>, for <strong>{nextBillLabel(studio.accounting_paid_until, studio.accounting_plan)}</strong>.</p>
              </>
            ) : <p style={{ margin: 0 }}>Free access, switched on by us. No bill will be charged.</p>}
            <p style={{ color: 'var(--ink-soft)', fontSize: 15, margin: '8px 0 0' }}>Upload your statements in the Bookkeeping tab. You choose which month each statement is for. To cancel, message us in the Bookkeeping tab before your next billing date.</p>
          </>
        ) : (
          <>
            <p style={{ margin: '0 0 6px' }}>A CPA matches your bank statements to your records, so everything is ready for your accountant.</p>
            <p style={{ color: 'var(--ink-soft)', fontSize: 15, margin: '0 0 14px' }}>
              $110 a month, or $300 every 3 months. Renews until you cancel. Up to 2 statements and 300 transactions a month, then $0.50 each extra.
              Done within 5 business days of a complete statement. Bookkeeping only. We do not give tax, GST or BAS advice.
            </p>
            <p style={{ margin: '0 0 14px', fontSize: 16 }}>
              <label style={{ marginRight: 18 }}><input type="radio" name="bk" checked={period === 'month'} onChange={() => setPeriod('month')} /> $110 a month</label>
              <label style={{ marginRight: 18 }}><input type="radio" name="bk" checked={period === 'quarter'} onChange={() => setPeriod('quarter')} /> $300 a quarter</label>
              <label><input type="radio" name="bk" checked={period === 'enquiry'} onChange={() => setPeriod('enquiry')} /> More than 2 statements a month? Ask for a quote</label>
            </p>
            {period !== 'enquiry' && (() => { const b = billingPreview(period); return (<p style={{ margin: '0 0 14px', color: 'var(--ink-soft)', fontSize: 15 }}>Your first payment today is for <strong>{b.covers}</strong>. Your next bill is on <strong>{b.nextDate}</strong>, for <strong>{b.nextCovers}</strong>.</p>); })()}
            {error && <div className="error-msg">{error}</div>}
            {period === 'enquiry' ? (
              sent ? <p style={{ margin: 0 }}>Thanks. We have your enquiry and will reply to {studio.owner_email} soon.</p> : (
                <>
                  <textarea value={note} onChange={e => setNote(e.target.value)} rows={3} placeholder="How many statements a month (bank, card, Stripe, EFTPOS), and roughly how many transactions?" style={{ width: '100%', maxWidth: 520, padding: '10px 12px', border: '1px solid var(--border)', borderRadius: 6, fontFamily: 'inherit', fontSize: 16, display: 'block', marginBottom: 12 }} />
                  <button className="btn btn-solid" onClick={sendEnquiry} disabled={busy || !note.trim()}>{busy ? 'Sending…' : 'Send enquiry'}</button>
                </>
              )
            ) : (
              <button className="btn btn-solid" onClick={addBookkeeping} disabled={busy}>{busy ? 'Opening payment page…' : 'Add bookkeeping'}</button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
