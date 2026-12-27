import { applyTheme } from './themes.js';
import React, { useEffect, useState } from 'react';
import { policyLines } from './policy.js';
import { supabase } from './supabaseClient.js';

function nextDays(n) {
const out = [];
const today = new Date();
for (let i = 0; i < n; i++) {
const d = new Date(today);
d.setDate(today.getDate() + i);
out.push(d);
}
return out;
}
// Shows a pasted payment link as a clickable link, or plain text such as a PayID.
function DepositText({ text }) {
  const t = String(text || '').trim();
  if (/^https:\/\/\S+$/i.test(t)) return <a href={t} target="_blank" rel="noopener noreferrer" style={{color:'inherit', textDecoration:'underline'}}>Pay your deposit here</a>;
  return <span>{t}</span>;
}
function fmtDate(d) { return d.toISOString().slice(0, 10); }
function dayLabel(d) { return d.toLocaleDateString('en-AU', { weekday: 'short' }).toUpperCase(); }
function dayNum(d) { return d.getDate(); }
function generateSlots(mins) {
const stepMins = mins || 30;
const out = [];
let cur = 9 * 60;
const end = 18 * 60;
while (cur < end) {
const h = Math.floor(cur / 60);
const m = cur % 60;
out.push(String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'));
cur += stepMins;
}
return out;
}

export default function Booking({ slug }) {
const [loading, setLoading] = useState(true);
const [notFound, setNotFound] = useState(false);
const [studio, setStudio] = useState(null);
const [services, setServices] = useState([]);
const [settings, setSettings] = useState(null);
const [blockedDates, setBlockedDates] = useState([]);

const [step, setStep] = useState(1);
const [service, setService] = useState(null);
const [dateIdx, setDateIdx] = useState(0);
const [takenSlots, setTakenSlots] = useState([]);
const [slot, setSlot] = useState(null);
const [name, setName] = useState('');
const [phone, setPhone] = useState('');
const [email, setEmail] = useState('');
const [submitting, setSubmitting] = useState(false);
const [submitError, setSubmitError] = useState('');
const [confirmed, setConfirmed] = useState(null);
const [showConsent, setShowConsent] = useState(false);
const [marketingOk, setMarketingOk] = useState(false);
const __q = new URLSearchParams(window.location.search);
const rescheduleRef = __q.get('reschedule');
const rescheduleEmail = __q.get('e');
const [rescheduleInfo, setRescheduleInfo] = useState(null);

const blockedSet = new Set(blockedDates.filter(x => x.all_day !== false).map(x => x.date));
const dates = nextDays(45).filter(d => !blockedSet.has(fmtDate(d))).slice(0, 31);
const DAILY_SLOTS = generateSlots(settings?.slot_length_mins);

useEffect(() => {
(async () => {
const { data: studioRow } = await supabase.from('studios').select('id, name, tier, theme').eq('booking_slug', slug).maybeSingle();
if (!studioRow) { setNotFound(true); setLoading(false); return; }
setStudio(studioRow);
applyTheme(studioRow.theme, { sidebar: false });
const [{ data: svc }, { data: bs }, { data: bd }] = await Promise.all([
supabase.from('services').select('*').eq('studio_id', studioRow.id).eq('active', true).order('created_at'),
supabase.from('booking_settings').select('*').eq('studio_id', studioRow.id).maybeSingle(),
supabase.from('blocked_dates').select('date, all_day').eq('studio_id', studioRow.id),
]);
setServices(svc || []);
setSettings(bs || null);
setBlockedDates(bd || []);
setLoading(false);
if (rescheduleRef && rescheduleEmail) {
try {
const r = await fetch('/api/booking-manage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'lookup', ref: rescheduleRef, email: rescheduleEmail }) });
if (r.ok) {
const b = await r.json();
if (b.canChange) { setRescheduleInfo(b); setName(b.name || ''); setPhone(b.phone || ''); setEmail(b.email || ''); const sv = (svc || []).find(x => x.name === b.service); if (sv) setService(sv); }
}
} catch (e) { /* fall back to a normal booking */ }
}
})();
}, [slug]);

useEffect(() => {
if (studio) document.title = studio.name;
}, [studio]);

useEffect(() => {
if (!studio || dates.length === 0) return;
(async () => {
const dateStr = fmtDate(dates[dateIdx]);
const { data } = await supabase.from('appointments')
.select('appointment_time')
.eq('studio_id', studio.id)
.eq('appointment_date', dateStr)
.neq('status', 'cancelled');
const taken = (data || []).map(r => r.appointment_time.slice(0, 5));
// Events the studio added to its own calendar (supplier visit, day off...) also hold the time.
const { data: evs } = await supabase.rpc('public_blocked_events', { p_studio: studio.id, p_date: dateStr });
const len = Number(settings?.slot_length_mins) || 30;
const toM = t => { const [h, m] = String(t).split(':'); return Number(h) * 60 + Number(m || 0); };
(evs || []).forEach(ev => {
  DAILY_SLOTS.forEach(t => {
    if (!ev.start_time) { taken.push(t); return; }
    const st = toM(t), en = st + len, es = toM(ev.start_time), ee = ev.end_time ? toM(ev.end_time) : es + 60;
    if (st < ee && en > es) taken.push(t);
  });
});
setTakenSlots(taken);
setSlot(null);
})();
}, [studio, dateIdx]);

async function confirmBooking() {
setShowConsent(false);
setSubmitting(true);
setSubmitError('');

const reference = 'ND-' + Math.random().toString(36).slice(2, 8).toUpperCase();
const { error: apptErr } = await supabase.from('appointments').insert({
studio_id: studio.id,
service_id: service.id,
reference,
appointment_date: fmtDate(dates[dateIdx]),
appointment_time: slot,
duration_mins: service.duration_mins || 60,
price: service.price,
service_name: service.name,
client_name: name,
client_phone: phone,
client_email: email,
source: 'online',
client_marketing_ok: marketingOk,
marketing_consent_at: marketingOk ? new Date().toISOString() : null,
});
if (apptErr) {
if (apptErr.code === '23505') {
setSubmitError('Sorry — that time was just booked by someone else. Please pick another slot.');
setSlot(null);
setStep(2);
} else {
setSubmitError('Something went wrong — please try again.');
}
setSubmitting(false);
return;
}
fetch('/api/booking-confirm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reference, email }) }).catch(() => {});
let moveNote = '';
if (rescheduleInfo) {
try {
const r = await fetch('/api/booking-manage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'reschedule_done', ref: rescheduleInfo.reference, email, newRef: reference }) });
const j = await r.json().catch(() => ({}));
moveNote = r.ok ? (j.late ? 'Your first booking was inside the free period, so its deposit or booking fee is not refundable.' : 'Your first booking has been cancelled at no cost.') : '';
} catch (e) { /* studio can fix manually */ }
}
setConfirmed({ reference, moveNote });
setSubmitting(false);
setStep(4);
}

if (loading) return <div className="login-shell">Loading…</div>;
if (notFound) return <div className="login-shell"><div className="login-card center"><h1>Studio not found</h1><p className="sub">This booking link doesn't match any studio.</p></div></div>;
if (studio.tier === 'basic') return <div className="login-shell"><div className="login-card center"><h1>Online booking not available</h1><p className="sub">This studio takes bookings by phone or in person.</p></div></div>;

return (
<div>
<div style={{background:'var(--card)', borderBottom:'1px solid var(--border)', padding:'18px 24px', display:'flex', alignItems:'center', justifyContent:'space-between', flexWrap:'wrap', gap:12}}>
<div className="brand" style={{color:'var(--ink)'}}>{studio.name}</div>
<div style={{display:'flex', gap:8, fontFamily:'var(--fb)', fontSize:'0.75rem', letterSpacing:'0.04em', textTransform:'uppercase', color:'var(--ink-soft)'}}>
{['Service', 'Time', 'Details', 'Confirmed'].map((label, i) => {
const n = i + 1;
return <span key={label} style={{fontWeight: n === step ? 600 : 400, color: n === step ? 'var(--pink-dark)' : 'var(--ink-soft)'}}>{n < step ? '✓ ' : ''}{label}</span>;
})}
</div>
</div>

<div className="login-shell" style={{alignItems:'flex-start', paddingTop:48}}>
<div className="login-card" style={{maxWidth:520, textAlign:'left'}}>

{step === 1 && (
<>
<span className="eyebrow">Step 1 of 4</span>
<h1>Pick a service</h1>
<div style={{marginBottom:20}}>
{services.map(s => (
<div key={s.id} onClick={() => setService(s)}
style={{display:'flex', justifyContent:'space-between', alignItems:'center', padding:14, border: service?.id === s.id ? '2px solid var(--pink-dark)' : '1px solid var(--border)', borderRadius:5, marginBottom:10, cursor:'pointer', background: service?.id === s.id ? 'var(--pink-light)' : 'transparent'}}>
<div>
<div style={{fontWeight:500}}>{s.name}</div>
<div style={{fontSize:'0.78rem', color:'var(--ink-soft)'}}>{s.duration_mins} min</div>
{s.details && <div style={{fontSize:'0.82rem', color:'var(--ink-soft)', marginTop:3, maxWidth:420}}>{s.details}</div>}
</div>
<div style={{fontFamily:'var(--fd)', fontWeight:500}}>${Number(s.price).toFixed(0)}</div>
</div>
))}
{services.length === 0 && <p className="sub">No services are set up yet — check back soon.</p>}
</div>
<button className="btn btn-solid" style={{width:'100%', justifyContent:'center'}} disabled={!service} onClick={() => setStep(2)}>Continue</button>
</>
)}

{step === 2 && (
<>
<span className="eyebrow">Step 2 of 4</span>
<h1>Pick a time</h1>
<div style={{display:'flex', gap:8, flexWrap:'wrap', marginBottom:18}}>
{dates.map((d, i) => (
<div key={i} onClick={() => setDateIdx(i)}
style={{textAlign:'center', padding:'10px 14px', borderRadius:5, cursor:'pointer', flexShrink:0, border: dateIdx === i ? '2px solid var(--pink-dark)' : '1px solid var(--border)', background: dateIdx === i ? 'var(--pink-light)' : 'transparent'}}>
<div style={{fontSize:'0.68rem', letterSpacing:'0.06em', color:'var(--ink-soft)'}}>{dayLabel(d)}</div>
<div style={{fontFamily:'var(--fd)', fontWeight:500, fontSize:'1.1rem'}}>{dayNum(d)}</div>
<div style={{fontSize:'0.68rem', color:'var(--ink-soft)'}}>{d.toLocaleDateString('en-AU', { month: 'short' })}</div>
</div>
))}
</div>
<div style={{display:'grid', gridTemplateColumns:'repeat(3, 1fr)', gap:8, marginBottom:20}}>
{DAILY_SLOTS.map(t => {
const isFull = takenSlots.includes(t);
return (
<div key={t}
style={{textAlign:'center', padding:'10px 6px', borderRadius:5, fontSize:'0.85rem', cursor: isFull ? 'not-allowed' : 'pointer', opacity: isFull ? 0.4 : 1, border: slot === t ? '2px solid var(--pink-dark)' : '1px solid var(--border)', background: slot === t ? 'var(--pink-light)' : 'transparent'}}
onClick={() => !isFull && setSlot(t)}>
{t}{isFull ? ' · Full' : ''}
</div>
);
})}
</div>
<div style={{display:'flex', justifyContent:'space-between'}}>
<button className="btn btn-outline" onClick={() => setStep(1)}>← Back</button>
<button className="btn btn-solid" disabled={!slot} onClick={() => setStep(3)}>Continue</button>
</div>
</>
)}

{step === 3 && (
<>
<span className="eyebrow">Step 3 of 4</span>
<h1>Confirm your details</h1>
<div className="field"><label>Full name</label><input value={name} onChange={e => setName(e.target.value)} /></div>
<div className="field"><label>Mobile</label><input value={phone} onChange={e => setPhone(e.target.value)} /></div>
<div className="field"><label>Email</label><input type="email" value={email} onChange={e => setEmail(e.target.value)} /></div>
{rescheduleInfo && <div style={{background:'var(--pink-light)', padding:'12px 14px', borderRadius:5, marginBottom:16, fontSize:'0.85rem'}}>You are rescheduling booking {rescheduleInfo.reference}. Choose your new time, then confirm.</div>}
<p className="sub" style={{fontSize:'0.8rem', margin:'0 0 14px'}}>{policyLines(settings).join(' ')}</p>
{service?.deposit_info && (
<div style={{background:'var(--amber-light)', color:'var(--amber)', fontSize:'0.85rem', padding:'12px 14px', borderRadius:5, marginBottom:16}}>
<strong>Deposit</strong><br/>
<DepositText text={service.deposit_info} /> Use your name or booking reference as the payment reference.
</div>
)}
{settings?.require_deposit && settings?.deposit_amount > 0 && (
<div style={{background:'var(--amber-light)', color:'var(--amber)', fontSize:'0.85rem', padding:'12px 14px', borderRadius:5, marginBottom:16}}>
<strong>Deposit — ${Number(settings.deposit_amount).toFixed(0)}</strong><br/>
Transfer to {settings.bank_account_name} · BSB {settings.bank_bsb} · Acc {settings.bank_account_number} · Reference: your name.
{settings.custom_message && <><br/>{settings.custom_message}</>}
</div>
)}
{submitError && <div className="error-msg">{submitError}</div>}
<div style={{display:'flex', justifyContent:'space-between'}}>
<button className="btn btn-outline" onClick={() => setStep(2)}>← Back</button>
<button className="btn btn-solid" disabled={!name || !phone || !email || submitting} onClick={() => setShowConsent(true)}>
{submitting ? 'Confirming…' : 'Confirm booking'}
</button>
</div>
</>
)}

{showConsent && (
<div style={{position:'fixed', inset:0, background:'rgba(0,0,0,.45)', display:'flex', alignItems:'center', justifyContent:'center', padding:20, zIndex:100}}>
<div style={{background:'#fff', borderRadius:10, padding:'26px 24px', maxWidth:440, width:'100%', fontSize:14, lineHeight:1.6}}>
<h2 style={{margin:'0 0 10px', fontSize:20}}>Before we confirm</h2>
<p style={{margin:'0 0 12px'}}><strong>Your details.</strong> {studio.name} will use your name, mobile and email to manage this booking and send your confirmation and reminder. They are stored securely in Australia and are never sold.</p>
<label style={{display:'flex', gap:10, alignItems:'flex-start', cursor:'pointer', margin:'0 0 18px'}}>
<input type="checkbox" checked={marketingOk} onChange={e => setMarketingOk(e.target.checked)} style={{marginTop:4}} />
<span>Yes, email me a reminder when it is time for my next appointment (optional). I can unsubscribe at any time.</span>
</label>
<div style={{display:'flex', gap:10, justifyContent:'flex-end'}}>
<button className="btn btn-outline" onClick={() => setShowConsent(false)}>Back</button>
<button className="btn btn-solid" onClick={confirmBooking}>Agree and confirm booking</button>
</div>
</div></div>
)}

{step === 4 && confirmed && (
<div style={{textAlign:'center'}}>
<div style={{width:56, height:56, borderRadius:'50%', background:'var(--pink-dark)', color:'#fff', display:'flex', alignItems:'center', justifyContent:'center', fontSize:'1.4rem', margin:'0 auto 16px'}}>✓</div>
<span className="eyebrow">Step 4 of 4</span>
<h1>Booking confirmed</h1>
<div style={{background:'var(--pink-light)', borderRadius:5, padding:18, textAlign:'left', margin:'20px 0'}}>
<div style={{display:'flex', justifyContent:'space-between', padding:'6px 0'}}><span>Reference</span><span>{confirmed.reference}</span></div>
<div style={{display:'flex', justifyContent:'space-between', padding:'6px 0'}}><span>Service</span><span>{service.name}</span></div>
<div style={{display:'flex', justifyContent:'space-between', padding:'6px 0'}}><span>When</span><span>{dates[dateIdx].toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' })}, {slot}</span></div>
<div style={{display:'flex', justifyContent:'space-between', padding:'6px 0'}}><span>Price</span><span>${Number(service.price).toFixed(0)}</span></div>
</div>
{service?.deposit_info && (
<div style={{background:'var(--amber-light)', color:'var(--amber)', fontSize:'0.85rem', padding:'12px 14px', borderRadius:5, margin:'0 0 16px', textAlign:'left'}}>
<strong>Deposit to secure your booking</strong><br/>
<DepositText text={service.deposit_info} /> Reference: {confirmed.reference}
</div>
)}
{confirmed.moveNote && <p className="sub">{confirmed.moveNote}</p>}
<p className="sub"><a href={`/manage?ref=${encodeURIComponent(confirmed.reference)}&e=${encodeURIComponent(email)}`} style={{textDecoration:'underline'}}>Need to cancel or reschedule? Manage your booking</a><br/>{policyLines(settings).join(' ')}</p>
<p className="sub">A confirmation has been recorded — the studio has been notified instantly.</p>
</div>
)}

</div>
</div>
</div>
);
}
