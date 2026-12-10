import React, { useEffect, useState } from 'react';
import { supabase } from './supabaseClient.js';
import { PARTNER_SECTIONS, PARTNER_AGREE_LABEL } from './partnerText.js';

// Partner page at /partner. DRAFT for Leona's review.
const C = { cream: '#F7F1E5', gold: '#A8863F', ink: '#2A2118', line: '#E3D9C4', mute: '#7a6e5c' };
const box = { background: '#fff', border: `1px solid ${C.line}`, borderRadius: 12, padding: 18, marginBottom: 16 };
const inp = { width: '100%', padding: '10px 12px', border: `1px solid ${C.line}`, borderRadius: 8, font: 'inherit', boxSizing: 'border-box', marginBottom: 8 };
const btn = { background: C.gold, color: '#fff', border: 0, borderRadius: 999, padding: '10px 22px', font: 'inherit', fontWeight: 500, cursor: 'pointer' };
const aud = c => 'A$' + (c / 100).toFixed(2);
const day = d => new Date(d).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Australia/Sydney' });
const STATUS = { pending: 'Pending', payable: 'Payable', refunded: 'Refunded' };

async function api(session, method, body) {
  const r = await fetch('/api/partner', {
    method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, data };
}

export default function Partner() {
  const [session, setSession] = useState(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session || null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);
  return (
    <div style={{ background: C.cream, minHeight: '100vh', color: C.ink, fontFamily: 'Outfit, system-ui, sans-serif' }}>
      <div style={{ maxWidth: 720, margin: '0 auto', padding: '28px 16px 60px' }}>
        <h1 style={{ fontSize: 26, fontWeight: 500, margin: '0 0 4px' }}>Parmly partners</h1>
        <p style={{ color: C.mute, margin: '0 0 20px' }}>Earn a commission when schools and tutors you refer start with NailDesk.</p>
        {session === undefined ? <p>Loading…</p> : session ? <Page session={session} /> : <SignIn />}
      </div>
    </div>
  );
}

function SignIn() {
  const [email, setEmail] = useState(''); const [sent, setSent] = useState(false); const [err, setErr] = useState('');
  const [apply, setApply] = useState(false);
  async function go(e) {
    e.preventDefault(); setErr('');
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: `${window.location.origin}/partner` } });
    if (error) setErr(error.message); else setSent(true);
  }
  if (apply) return <Apply back={() => setApply(false)} />;
  return (
    <div style={box}>
      <h3 style={{ marginTop: 0 }}>Sign in</h3>
      {sent ? <p>Check your email. Click the link to open your page.</p> : (
        <form onSubmit={go}>
          <input style={inp} type="email" required placeholder="Your email" value={email} onChange={e => setEmail(e.target.value)} />
          <button style={btn} type="submit">Email me a sign-in link</button>
          {err && <p style={{ color: '#a33' }}>{err}</p>}
        </form>
      )}
      <p style={{ color: C.mute, fontSize: 14, marginBottom: 0 }}>New here? <a href="#" onClick={e => { e.preventDefault(); setApply(true); }} style={{ color: C.gold }}>Apply to be a partner</a></p>
    </div>
  );
}

function Agreement({ onAgree, ready }) {
  const [tick, setTick] = useState(false);
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ maxHeight: 240, overflow: 'auto', fontSize: 14, border: `1px solid ${C.line}`, borderRadius: 8, padding: 12, background: C.cream }}>
        {PARTNER_SECTIONS.map(([h, t]) => <p key={h} style={{ margin: '0 0 8px' }}><strong>{h}</strong> {t}</p>)}
      </div>
      <label style={{ display: 'flex', gap: 8, margin: '10px 0', fontSize: 14 }}>
        <input type="checkbox" checked={tick} onChange={e => { setTick(e.target.checked); onAgree(e.target.checked); }} />{PARTNER_AGREE_LABEL}
      </label>
    </div>
  );
}

function Apply({ back }) {
  const [f, setF] = useState({ name: '', email: '', agree: false, website: '' }); const [done, setDone] = useState(false); const [err, setErr] = useState('');
  async function submit(e) {
    e.preventDefault(); setErr('');
    const r = await fetch('/api/partner-public', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) });
    if (r.ok) setDone(true); else setErr('Please check your details and tick the box.');
  }
  return (
    <div style={box}>
      <h3 style={{ marginTop: 0 }}>Apply to be a partner</h3>
      {done ? <p>Thanks. We will email you once you are approved.</p> : (
        <form onSubmit={submit}>
          <input style={inp} required placeholder="Your name or business name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
          <input style={inp} type="email" required placeholder="Email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} />
          <input style={{ display: 'none' }} tabIndex={-1} autoComplete="off" value={f.website} onChange={e => setF({ ...f, website: e.target.value })} />
          <Agreement onAgree={v => setF(x => ({ ...x, agree: v }))} />
          <button style={{ ...btn, opacity: f.agree ? 1 : .5 }} disabled={!f.agree} type="submit">Apply</button> <a href="#" onClick={e => { e.preventDefault(); back(); }} style={{ color: C.mute, marginLeft: 8 }}>Back</a>
          {err && <p style={{ color: '#a33' }}>{err}</p>}
        </form>
      )}
    </div>
  );
}

function Page({ session }) {
  const [d, setD] = useState(null); const [msg, setMsg] = useState(''); const [copied, setCopied] = useState('');
  const [bank, setBank] = useState({ name: '', bsb: '', account: '' }); const [amount, setAmount] = useState('');
  async function load() {
    const r = await api(session, 'GET');
    if (r.status === 401) setD({ none: true }); else setD(r.data);
  }
  useEffect(() => { load(); }, []);
  async function act(body, ok) {
    setMsg('');
    const r = await api(session, 'POST', body);
    if (r.ok) { setD(r.data); if (ok) setMsg(ok); } else setMsg(r.data.error || 'Something went wrong');
  }
  const copy = (k, t) => { navigator.clipboard?.writeText(t); setCopied(k); setTimeout(() => setCopied(''), 1500); };
  const out = <p><a href="#" onClick={e => { e.preventDefault(); supabase.auth.signOut(); }} style={{ color: C.mute }}>Sign out</a></p>;

  if (!d) return <p>Loading…</p>;
  if (d.none) return <div style={box}><p>This email is not a partner yet. <a href="/partner" onClick={() => supabase.auth.signOut()} style={{ color: C.gold }}>Apply</a>.</p>{out}</div>;
  const p = d.partner;
  if (p.status !== 'active') return <div style={box}><p>Thanks, {p.name}. Your application is waiting for approval. We will email you.</p>{out}</div>;
  if (!p.agreed) return (
    <div style={box}><h3 style={{ marginTop: 0 }}>Partner Agreement</h3>
      <Agreement ready onAgree={v => v && act({ action: 'agree', agree: true })} />
      {msg && <p style={{ color: '#a33' }}>{msg}</p>}{out}</div>
  );

  const can = d.payable_cents >= d.minPayoutCents;
  const open = d.payouts.some(x => x.status === 'requested');
  return (
    <>
      <div style={box}>
        <h3 style={{ marginTop: 0 }}>Your link and code</h3>
        <p style={{ margin: '0 0 8px' }}>Link: <strong>{d.link}</strong> <button style={{ ...btn, padding: '4px 14px', marginLeft: 6 }} onClick={() => copy('l', d.link)}>{copied === 'l' ? 'Copied' : 'Copy'}</button></p>
        <p style={{ margin: 0 }}>Code: <strong>{p.code}</strong> <button style={{ ...btn, padding: '4px 14px', marginLeft: 6 }} onClick={() => copy('c', p.code)}>{copied === 'c' ? 'Copied' : 'Copy'}</button></p>
        <p style={{ color: C.mute, fontSize: 13, marginBottom: 0 }}>Always tell people you earn a commission when you recommend NailDesk.</p>
      </div>

      <div style={box}>
        <h3 style={{ marginTop: 0 }}>This quarter ({d.quarter})</h3>
        <p style={{ margin: 0 }}>Sales: <strong>{d.thisQuarterCount}</strong> &nbsp; Your rate now: <strong>{d.currentRate}%</strong></p>
        {d.nextTierAt && <p style={{ color: C.mute, fontSize: 14, margin: '6px 0 0' }}>{d.nextTierAt - d.thisQuarterCount} more {d.nextTierAt - d.thisQuarterCount === 1 ? 'sale' : 'sales'} to reach {d.nextTierAt === 11 ? '35%' : '40% (Pro sales)'}.</p>}
      </div>

      <div style={box}>
        <h3 style={{ marginTop: 0 }}>Your money</h3>
        <p style={{ margin: 0 }}>Pending: <strong>{aud(d.pending_cents)}</strong> (payable 14 days after the client pays)</p>
        <p style={{ margin: '4px 0' }}>Payable now: <strong>{aud(d.payable_cents)}</strong></p>
        <p style={{ margin: 0 }}>Paid so far: <strong>{aud(d.paid_cents)}</strong></p>
        {d.adjustment_cents < 0 && <p style={{ color: C.mute, fontSize: 13 }}>A refund after payout will come off your next payout ({aud(-d.adjustment_cents)}).</p>}
      </div>

      <div style={box}>
        <h3 style={{ marginTop: 0 }}>Payout</h3>
        {p.bank && <p style={{ margin: '0 0 8px' }}>Bank: {p.bank.name}, BSB {p.bank.bsb}, account ending {p.bank.last}</p>}
        <input style={inp} placeholder="Account name" value={bank.name} onChange={e => setBank({ ...bank, name: e.target.value })} />
        <div style={{ display: 'flex', gap: 8 }}>
          <input style={inp} placeholder="BSB (6 digits)" value={bank.bsb} onChange={e => setBank({ ...bank, bsb: e.target.value })} />
          <input style={inp} placeholder="Account number" value={bank.account} onChange={e => setBank({ ...bank, account: e.target.value })} />
        </div>
        <button style={btn} onClick={() => act({ action: 'save_bank', ...bank }, 'Bank details saved.')}>{p.bank ? 'Update bank details' : 'Save bank details'}</button>
        <hr style={{ border: 0, borderTop: `1px solid ${C.line}`, margin: '16px 0' }} />
        <input style={{ ...inp, maxWidth: 200 }} type="number" min="50" step="0.01" placeholder="Amount (A$, min 50)" value={amount} onChange={e => setAmount(e.target.value)} />
        <div><button style={{ ...btn, opacity: can && !open && p.bank ? 1 : .5 }} disabled={!can || open || !p.bank}
          onClick={() => act({ action: 'payout_request', amount }, 'Payout requested. We will pay within 14 days.')}>Payout request</button></div>
        <p style={{ color: C.mute, fontSize: 13, marginBottom: 0 }}>{open ? 'You have a request waiting.' : !p.bank ? 'Save your bank details first.' : !can ? 'You can request a payout when your payable balance reaches A$50.' : 'We pay by bank transfer within 14 days of your request.'}</p>
        {msg && <p style={{ color: msg.includes('requested') || msg.includes('saved') ? '#3E7A5E' : '#a33', marginBottom: 0 }}>{msg}</p>}
      </div>

      <div style={box}>
        <h3 style={{ marginTop: 0 }}>Sales</h3>
        {d.sales.length === 0 ? <p style={{ color: C.mute, margin: 0 }}>No sales yet.</p> : (
          <table style={{ width: '100%', fontSize: 14, borderCollapse: 'collapse' }}>
            <thead><tr style={{ textAlign: 'left', color: C.mute }}><th>Date</th><th>Plan</th><th>Rate</th><th>Commission</th><th>Status</th></tr></thead>
            <tbody>{d.sales.map(s => (
              <tr key={s.id} style={{ borderTop: `1px solid ${C.line}` }}>
                <td>{day(s.paid_at)}</td><td>{s.tier === 'pro' ? 'Pro' : 'Basic'}</td><td>{s.status === 'refunded' ? '-' : s.rate + '%'}</td>
                <td>{aud(s.commission_cents)}</td><td>{STATUS[s.status]}{s.status === 'pending' ? ` until ${day(s.payable_at)}` : ''}</td>
              </tr>))}</tbody>
          </table>)}
      </div>

      {d.payouts.length > 0 && (
        <div style={box}><h3 style={{ marginTop: 0 }}>Payout history</h3>
          {d.payouts.map(x => <p key={x.id} style={{ margin: '0 0 4px' }}>{day(x.requested_at)}: {aud(x.amount_cents)}, {x.status === 'paid' ? `paid ${day(x.paid_at)}` : 'requested'}</p>)}
        </div>)}
      {out}
    </>
  );
}
