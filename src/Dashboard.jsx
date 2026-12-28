import React, { useEffect, useState } from 'react';
import { supabase } from './supabaseClient.js';
import { policyOf, policyLines } from './policy.js';
import { Reminders } from './Reminders.jsx';
import { Subscription } from './Subscription.jsx';
import { AccountantPack } from './AccountantPack.jsx';
import { billingPreview } from './bookkeepingPeriod.js';
import { THEMES, applyTheme } from './themes.js';
import { Help } from './Help.jsx';
import { Accounting, AccountingBox, AdminConsole, AgreeModal, ADMIN_EMAIL } from './Accounting.jsx';

const NAV = [
{ key: 'overview', label: 'Dashboard' },
{ key: 'bookings', label: 'Appointments' },
{ key: 'bookingsettings', label: 'Appointment settings' },
{ key: 'clients', label: 'Clients' },
{ key: 'reminders', label: 'Reminders' },
{ key: 'finance', label: 'Income & Expenses' },
{ key: 'pricelist', label: 'Price list' },
{ key: 'todo', label: 'To-do' },
{ key: 'stock', label: 'Stock' },
{ key: 'accounting', label: 'Bookkeeping' },
{ key: 'subscription', label: 'Subscription' },
{ key: 'help', label: 'Help' },
{ key: 'support', label: 'Support' },
{ key: 'settings', label: 'Settings' },
];

const PLANS = [
{ key: 'basic', label: 'Basic', price: '$99', blurb: 'Books and client records. Clients, income and expenses, price list. You enter bookings yourself.' },
{ key: 'pro', label: 'Pro', price: '$399', blurb: 'Books and bookings. Everything in Basic, plus a 24/7 online booking link, email confirmations and reminders.' },
];

export default function Dashboard({ session }) {
const [page, setPage] = useState('overview');
const [studio, setStudio] = useState(null);
const [loadingStudio, setLoadingStudio] = useState(true);

useEffect(() => {
(async () => {
const { data } = await supabase.from('studios').select('*').eq('owner_email', session.user.email).maybeSingle();
setStudio(data);
setLoadingStudio(false);
})();
}, [session]);

useEffect(() => {
if (studio) document.title = studio.name + ' · Dashboard';
}, [studio]);
useEffect(() => { if (studio) applyTheme(studio.theme); }, [studio && studio.theme]);

if (session.user.email === ADMIN_EMAIL) return <AdminConsole />;

if (loadingStudio) return <div className="main">Loading…</div>;

if (!studio) {
return <Onboarding session={session} onCreated={setStudio} />;
}

if (!studio.unlocked) {
const checkoutStatus = new URLSearchParams(window.location.search).get('checkout');
return <Locked studio={studio} onUpdate={setStudio} checkoutStatus={checkoutStatus} />;
}

return (
<div className="app">
<nav className="sidebar">
<div className="brand">{studio.name}</div>
<span className="brand-sub">{(NAV.find(n => n.key === page) || {}).label?.toUpperCase()}</span>
{NAV.filter(item => studio.tier !== 'basic' || item.key !== 'bookingsettings').map(item => (
<div key={item.key} className={'nav-item' + (page === item.key ? ' active' : '')} onClick={() => setPage(item.key)}>
<span className="nav-dot"></span>{item.label}
</div>
))}
<div className="nav-item logout-item" onClick={() => supabase.auth.signOut()}>
<span className="nav-dot"></span>Sign out
</div>
</nav>
<div className="main">
{page === 'overview' && <Overview studio={studio} onOpen={setPage} />}
{page === 'bookings' && <Bookings studio={studio} />}
{page === 'bookingsettings' && <BookingSettings studio={studio} />}
{page === 'clients' && <Clients studio={studio} />}
{page === 'reminders' && <Reminders studio={studio} />}
{page === 'finance' && <Finance studio={studio} onOpen={setPage} />}
{page === 'pricelist' && <PriceList studio={studio} />}
{page === 'todo' && <Todo studio={studio} />}
{page === 'stock' && <Stock studio={studio} />}
{page === 'accounting' && <Accounting studio={studio} onOpen={setPage} />}
{page === 'subscription' && <Subscription studio={studio} />}
{page === 'help' && <Help />}
{page === 'support' && <Support studio={studio} session={session} />}
{page === 'settings' && <StudioSettings studio={studio} onSaved={setStudio} />}
</div>
</div>
);
}

function StudioSettings({ studio, onSaved }) {
const [name, setName] = useState(studio.name || '');
const [abn, setAbn] = useState(studio.abn || '');
const [address, setAddress] = useState(studio.address || '');
const [theme, setTheme] = useState(studio.theme || 'gold');
const [error, setError] = useState('');
const [saved, setSaved] = useState(false);
const [busy, setBusy] = useState(false);

async function save() {
setError('');
const cleanAbn = abn.replace(/\s/g, '');
if (!name.trim()) { setError('Studio name cannot be empty.'); return; }
if (cleanAbn && !/^\d{11}$/.test(cleanAbn)) { setError('An ABN has 11 digits. Leave it blank if you do not have one.'); return; }
setBusy(true);
const patch = { name: name.trim(), abn: cleanAbn || null, address: address.trim() || null, theme };
const { error: err } = await supabase.from('studios').update(patch).eq('id', studio.id);
setBusy(false);
if (err) { setError('Could not save. Please try again.'); return; }
onSaved({ ...studio, ...patch });
setSaved(true); setTimeout(() => setSaved(false), 2500);
}

return (
<>
<div className="page-head"><span className="eyebrow">Settings</span><h1>Studio settings</h1></div>
<div className="settings-card">
<div className="settings-card-head">Your studio</div>
<div className="field"><label>Studio name</label><input value={name} onChange={e => setName(e.target.value)} /></div>
<div className="field"><label>ABN (optional)</label><input inputMode="numeric" placeholder="11 digits" value={abn} onChange={e => setAbn(e.target.value)} /></div>
<div className="field"><label>Studio address</label><textarea rows="2" placeholder="Street, suburb, state, postcode" value={address} onChange={e => setAddress(e.target.value)} style={{width:'100%', padding:'11px 13px', border:'1px solid var(--border)', borderRadius:6, fontFamily:'inherit', fontSize:16}} /></div>
<p className="sub" style={{margin:'0 0 18px'}}>The address is shown in the confirmation email your clients get when they book.</p>
<div className="field"><label>Page colour</label>
<div style={{display:'flex', gap:14, flexWrap:'wrap'}}>
{Object.entries(THEMES).map(([k, t]) => (
<button key={k} type="button" onClick={() => { setTheme(k); applyTheme(k); }} aria-pressed={theme === k}
style={{display:'flex', alignItems:'center', gap:10, padding:'10px 16px', borderRadius:10, cursor:'pointer', fontFamily:'inherit', fontSize:16, background:'#fff', border: theme === k ? `3px solid ${t.accent}` : '1px solid var(--border)'}}>
<span style={{display:'flex'}}><span style={{width:22, height:22, borderRadius:'50%', background:t.side}} /><span style={{width:22, height:22, borderRadius:'50%', background:t.accent, marginLeft:-6}} /><span style={{width:22, height:22, borderRadius:'50%', background:t.light, marginLeft:-6, border:'1px solid #ddd'}} /></span>
{t.label}{theme === k ? ' ✓' : ''}
</button>
))}
</div>
<p className="sub" style={{margin:'8px 0 0'}}>Used on your dashboard and your client booking page. Click Save settings to keep it.</p>
</div>
{error && <div className="error-msg">{error}</div>}
<div style={{display:'flex', alignItems:'center', gap:14}}>
<button type="button" className="btn btn-solid" style={{padding:'12px 24px', fontSize:16}} onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button>
{saved && <span style={{color:'var(--green)', fontWeight:600}}>✓ Saved</span>}
</div>
</div>
</>
);
}

function Onboarding({ session, onCreated }) {
const [name, setName] = useState('');
const [slug, setSlug] = useState('');
const [error, setError] = useState('');
const [saving, setSaving] = useState(false);

async function create(e) {
e.preventDefault();
setSaving(true);
setError('');
const { data, error } = await supabase.from('studios').insert({
name,
owner_email: session.user.email,
booking_slug: slug.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
}).select().single();
if (error) {
setError(error.message.includes('duplicate') ? 'That booking link is already taken. Try another.' : error.message);
setSaving(false);
return;
}
await supabase.from('booking_settings').insert({ studio_id: data.id });
onCreated(data);
setSaving(false);
}

return (
<div className="login-shell">
<div className="login-card">
<div className="login-brand">Set up your studio</div>
<p className="sub center" style={{margin:'0 0 24px'}}>You can change these later.</p>
<form onSubmit={create}>
<div className="field"><label>Studio name</label><input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Bloom Nails" required /></div>
<div className="field"><label>Booking link</label><input value={slug} onChange={e => setSlug(e.target.value)} placeholder="e.g. bloom-nails" required /></div>
{error && <div className="error-msg">{error}</div>}
<button className="btn btn-solid" type="submit" style={{width:'100%', justifyContent:'center'}} disabled={saving}>{saving ? 'Creating…' : 'Create studio'}</button>
</form>
</div>
</div>
);
}

function Locked({ studio, onUpdate, checkoutStatus }) {
const [selectedTier, setSelectedTier] = useState(() => {
const t = (() => { try { return localStorage.getItem('nd_plan'); } catch (e) { return null; } })();
return ['basic', 'pro'].includes(t) ? t : (studio.tier || 'pro');
});
const [addon, setAddon] = useState(() => { try { return localStorage.getItem('nd_addon') === '1'; } catch (e) { return false; } });
const [period, setPeriod] = useState('month');
const [redirecting, setRedirecting] = useState(false);
const [error, setError] = useState('');
const [confirming, setConfirming] = useState(checkoutStatus === 'success');
const [showAgree, setShowAgree] = useState(false);

useEffect(() => {
if (checkoutStatus !== 'success') return;
let attempts = 0;
const interval = setInterval(async () => {
attempts += 1;
const { data } = await supabase.from('studios').select('*').eq('id', studio.id).maybeSingle();
if (data?.unlocked) {
clearInterval(interval);
onUpdate(data);
} else if (attempts >= 10) {
clearInterval(interval);
setConfirming(false);
}
}, 2000);
return () => clearInterval(interval);
}, [checkoutStatus, studio.id, onUpdate]);

async function goToCheckout() {
setRedirecting(true);
setError('');
try {
const res = await fetch('/api/create-checkout-session', {
method: 'POST',
headers: { 'Content-Type': 'application/json' },
body: JSON.stringify({ studioId: studio.id, tier: selectedTier, ownerEmail: studio.owner_email, addon, addonPeriod: period }),
});
const data = await res.json();
if (!res.ok || !data.url) {
setError('Checkout did not start. Please try again.');
setRedirecting(false);
return;
}
window.location.href = data.url;
} catch (e) {
setError('Checkout did not start. Please try again.');
setRedirecting(false);
}
}

if (confirming) {
return (
<div className="login-shell">
<div className="login-card center">
<div className="login-brand">NailDesk</div>
<p className="sub" style={{margin:'16px 0 0'}}>Confirming your payment…</p>
</div>
</div>
);
}

return (
<div className="login-shell">
<div className="login-card" style={{maxWidth:600}}>
<div className="login-brand">{studio.name}</div>
<p className="sub center" style={{margin:'8px 0 28px'}}>Pick a plan to unlock your dashboard.</p>
{checkoutStatus === 'cancelled' && <div className="error-msg" style={{marginBottom:16}}>Payment was cancelled. Pick a plan to try again.</div>}
<div style={{display:'grid', gridTemplateColumns:'repeat(2, 1fr)', gap:12, marginBottom:24}}>
{PLANS.map(p => (
<div key={p.key} onClick={() => setSelectedTier(p.key)}
style={{
border: selectedTier === p.key ? '2px solid var(--pink-dark)' : '1px solid var(--border)',
borderRadius:6, padding:16, cursor:'pointer', background: selectedTier === p.key ? 'var(--pink-light)' : 'transparent',
}}>
<div style={{fontFamily:'var(--fb)', fontSize: '0.84rem', letterSpacing:'0.06em', textTransform:'uppercase', color:'var(--ink-soft)'}}>{p.label}</div>
<div style={{fontFamily:'var(--fd)', fontWeight:500, fontSize: '1.72rem', margin:'6px 0'}}>{p.price}</div>
<div style={{fontSize: '0.92rem', color:'var(--ink-soft)', lineHeight:1.5}}>{p.blurb}</div>
</div>
))}
</div>
<label style={{display:'flex', gap:12, alignItems:'flex-start', border:'1px solid var(--border)', borderRadius:6, padding:16, marginBottom:24, cursor:'pointer', background: addon ? 'var(--pink-light)' : 'transparent'}}>
<input type="checkbox" checked={addon} onChange={e => setAddon(e.target.checked)} style={{marginTop:4}} />
<span>
<strong>Add bookkeeping by a qualified CPA: $110 a month</strong>
<span style={{display:'block', fontSize: '0.92rem', color:'var(--ink-soft)', lineHeight:1.5, marginTop:4}}>$110 every month, or $300 every 3 months. Up to 2 statements and 300 transactions a month, then $0.50 each extra. Cancel before your next billing date. Bookkeeping only. No tax or BAS advice.</span>
{addon && (<span style={{display:'block', marginTop:8, fontSize: '0.97rem'}} onClick={e => e.stopPropagation()}>
<label style={{marginRight:16}}><input type="radio" name="bk-period" checked={period === 'month'} onChange={() => setPeriod('month')} /> $110 a month</label>
<label><input type="radio" name="bk-period" checked={period === 'quarter'} onChange={() => setPeriod('quarter')} /> $300 a quarter</label>
{(() => { const b = billingPreview(period); return (<span style={{display:'block', marginTop:8, fontSize:'0.92rem', color:'var(--ink-soft)', lineHeight:1.5}}>Your first payment today is for <strong>{b.covers}</strong>. Your next bill is on <strong>{b.nextDate}</strong>, for <strong>{b.nextCovers}</strong>.</span>); })()}
</span>)}
</span>
</label>
{error && <div className="error-msg">{error}</div>}
<button className="btn btn-solid" style={{width:'100%', justifyContent:'center'}} onClick={() => setShowAgree(true)} disabled={redirecting}>
{redirecting ? 'Redirecting to payment…' : `Continue to payment: ${PLANS.find(p => p.key === selectedTier)?.price}${addon ? (period === 'quarter' ? ' + $300 a quarter' : ' + $110 a month') : ''}`}
</button>
<div style={{textAlign:'center', marginTop:16}}>
<span className="nav-item logout-item" style={{display:'inline', cursor:'pointer'}} onClick={() => supabase.auth.signOut()}>Sign out</span>
</div>
</div>
{showAgree && (
<AgreeModal studio={studio} title="Before you pay" confirmLabel="I agree and continue to payment"
onCancel={() => setShowAgree(false)}
onConfirm={() => { setShowAgree(false); goToCheckout(); }} />
)}
</div>
);
}

function Overview({ studio, onOpen }) {
const [stats, setStats] = useState({ todayBookings: 0, monthNet: 0, lowStock: 0, openTodos: 0 });
const [recent, setRecent] = useState([]);
useEffect(() => {
(async () => {
const today = new Date().toISOString().slice(0, 10);
const monthStart = new Date(); monthStart.setDate(1);
const monthStartStr = monthStart.toISOString().slice(0, 10);
const [{ count: todayBookings }, { data: inc }, { data: exp }, { data: stock }, { count: openTodos }, { data: appts }] = await Promise.all([
supabase.from('appointments').select('id', { count: 'exact', head: true }).eq('studio_id', studio.id).eq('appointment_date', today),
supabase.from('income').select('amount').eq('studio_id', studio.id).gte('date', monthStartStr),
supabase.from('expenses').select('amount').eq('studio_id', studio.id).gte('date', monthStartStr),
supabase.from('stock_items').select('id').eq('studio_id', studio.id).lte('qty', 0),
supabase.from('todos').select('id', { count: 'exact', head: true }).eq('studio_id', studio.id).eq('done', false),
supabase.from('appointments').select('service_name, client_name, appointment_date, appointment_time, created_at').eq('studio_id', studio.id).neq('status', 'cancelled').gte('appointment_date', new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' })).order('appointment_date', { ascending: true }).order('appointment_time', { ascending: true }).limit(5),
]);
const incomeTotal = (inc || []).reduce((s, r) => s + Number(r.amount), 0);
const expenseTotal = (exp || []).reduce((s, r) => s + Number(r.amount), 0);
setStats({ todayBookings: todayBookings || 0, monthNet: incomeTotal - expenseTotal, lowStock: (stock || []).length, openTodos: openTodos || 0 });
setRecent(appts || []);
})();
}, [studio]);

const hour = new Date().getHours();
const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

return (
<>
<div className="page-head">
<span className="eyebrow">Overview</span>
<h1>{greeting}, {studio.name}</h1>
</div>
{studio.tier !== 'basic' && studio.booking_slug && (
<div className="booking-banner">
<div>
<div className="bb-title"><span aria-hidden="true">🔗</span> Online booking active</div>
<div className="bb-sub">Share your booking link. Clients book themselves 24/7.</div>
</div>
<a className="btn btn-solid" href={`/book/${studio.booking_slug}`} target="_blank" rel="noopener noreferrer">Try booking page →</a>
</div>
)}
<div className="stat-grid">
<div className="stat"><div className="num">{stats.todayBookings}</div><div className="lbl">Bookings today</div></div>
<div className="stat"><div className="num">${stats.monthNet.toFixed(0)}</div><div className="lbl">Net this month</div></div>
<div className="stat"><div className="num">{stats.lowStock}</div><div className="lbl">Low stock items</div></div>
<div className="stat"><div className="num">{stats.openTodos}</div><div className="lbl">Open to-dos</div></div>
</div>
<AccountingBox studio={studio} onOpen={() => onOpen('accounting')} />
<h3 className="acc-h">Upcoming appointments</h3>
<div className="activity">
{recent.map((a, i) => (
<div className="row" key={i}><span><strong>{new Date(a.appointment_date + 'T00:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}, {String(a.appointment_time).slice(0, 5)}</strong> · {a.service_name}{a.client_name ? ', ' + a.client_name : ''}</span><span></span></div>
))}
{recent.length === 0 && <div className="row"><span>No upcoming appointments</span><span></span></div>}
</div>
</>
);
}

const pad2 = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const mondayOf = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const addDaysTo = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const timeMins = t => { const [h, m] = String(t).split(':'); return Number(h) * 60 + Number(m || 0); };

function CalendarView({ rows, events, mode, onDeleteEvent }) {
const [cursor, setCursor] = useState(() => new Date());
const [picked, setPicked] = useState(null);
const live = rows.filter(r => r.status !== 'cancelled');
const byDay = {};
live.forEach(r => { (byDay[r.appointment_date] = byDay[r.appointment_date] || []).push(r); });
(events || []).forEach(ev => { (byDay[ev.event_date] = byDay[ev.event_date] || []).push({ ...ev, kind: 'event', appointment_time: ev.start_time || '00:00:00', client_name: ev.title }); });
Object.values(byDay).forEach(a => a.sort((x, y) => String(x.appointment_time).localeCompare(String(y.appointment_time))));
const todayStr = ymd(new Date());
const first = (a) => String(a.client_name || '').split(' ')[0];

function step(dir) { setPicked(null); setCursor(c => addDaysTo(c, (mode === 'month' ? 28 : 7) * dir)); }

let title, body;
if (mode === 'month') {
const start = mondayOf(cursor);
const cells = Array.from({ length: 28 }, (_, i) => addDaysTo(start, i));
const last = cells[27];
title = `${start.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })} to ${last.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}`;
body = (
<div className="cal-month">
{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <div key={d} className="cal-dow">{d}</div>)}
{cells.map(d => {
const key = ymd(d); const items = byDay[key] || [];
return (
<div key={key} className={'cal-cell' + (d.getDate() === 1 ? ' firstday' : '') + (key === todayStr ? ' today' : '')}>
<div className="cal-num">{d.getDate() === 1 || key === ymd(cells[0]) ? d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' }) : d.getDate()}</div>
{items.slice(0, 3).map(r => <div key={r.id} className={'cal-chip' + (r.kind === 'event' ? ' ev' : '')} onClick={() => setPicked(r)} title={r.service_name || r.title}>{r.kind === 'event' && !r.start_time ? '' : String(r.appointment_time).slice(0, 5)} {r.kind === 'event' ? r.title : first(r)}</div>)}
{items.length > 3 && <div className="cal-more" onClick={() => setPicked(items[3])}>+{items.length - 3} more</div>}
</div>
);
})}
</div>
);
} else {
const start = mondayOf(cursor);
const days = Array.from({ length: 7 }, (_, i) => addDaysTo(start, i));
const end = addDaysTo(start, 6);
title = `${start.toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })} to ${end.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })}`;
const startH = 8, endH = 20, px = 48;
const hours = Array.from({ length: endH - startH }, (_, i) => startH + i);
body = (
<div className="cal-week">
<div className="cal-week-head"><div />{days.map(d => <div key={ymd(d)} className={'cal-dow' + (ymd(d) === todayStr ? ' today' : '')}>{d.toLocaleDateString('en-AU', { weekday: 'short' })} {d.getDate()}</div>)}</div>
<div className="cal-week-body" style={{ height: hours.length * px }}>
<div className="cal-hours">{hours.map(h => <div key={h} style={{ height: px }}>{pad2(h)}:00</div>)}</div>
{days.map(d => (
<div key={ymd(d)} className={'cal-col' + (ymd(d) === todayStr ? ' today' : '')}>
{hours.map(h => <div key={h} className="cal-line" style={{ height: px }} />)}
{(byDay[ymd(d)] || []).map(r => {
const top = Math.max(0, (timeMins(r.appointment_time) - startH * 60) * px / 60);
const dur = r.kind === 'event' ? (r.end_time && r.start_time ? timeMins(r.end_time) - timeMins(r.start_time) : 60) : (r.duration_mins || 60);
const h = Math.max(24, dur * px / 60 - 2);
return <div key={r.id} className={'cal-event' + (r.kind === 'event' ? ' ev' : '')} style={{ top, height: h }} onClick={() => setPicked(r)}><strong>{String(r.appointment_time).slice(0, 5)}</strong> {r.kind === 'event' ? r.title : first(r)}<div>{r.kind === 'event' ? (r.notes || '') : r.service_name}</div></div>;
})}
</div>
))}
</div>
</div>
);
}

return (
<div className="cal">
<div className="cal-bar">
<button className="btn btn-outline btn-sm" onClick={() => step(-1)} aria-label="Previous">‹</button>
<button className="btn btn-outline btn-sm" onClick={() => { setCursor(new Date()); setPicked(null); }}>Today</button>
<button className="btn btn-outline btn-sm" onClick={() => step(1)} aria-label="Next">›</button>
<span className="cal-title">{title}</span>
</div>
{body}
{picked && picked.kind === 'event' && (
<div className="cal-detail">
<div style={{ display: 'flex', justifyContent: 'space-between' }}><strong style={{ fontSize: 18 }}>{picked.title}</strong><a className="link" onClick={() => setPicked(null)} style={{ cursor: 'pointer' }}>Close</a></div>
<div>{new Date(picked.event_date + 'T00:00:00').toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' })}{picked.start_time ? ' · ' + String(picked.start_time).slice(0, 5) + (picked.end_time ? ' to ' + String(picked.end_time).slice(0, 5) : '') : ' · All day'}</div>
{picked.notes && <div>{picked.notes}</div>}
<button type="button" className="btn btn-outline btn-sm" style={{ marginTop: 8 }} onClick={() => { onDeleteEvent(picked.id); setPicked(null); }}>Delete event</button>
</div>
)}
{picked && picked.kind !== 'event' && (
<div className="cal-detail">
<div style={{ display: 'flex', justifyContent: 'space-between' }}><strong style={{ fontSize: 18 }}>{picked.client_name}</strong><a className="link" onClick={() => setPicked(null)} style={{ cursor: 'pointer' }}>Close</a></div>
<div>{picked.service_name} · {new Date(picked.appointment_date + 'T00:00:00').toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' })} at {String(picked.appointment_time).slice(0, 5)} ({picked.duration_mins || 60} min) · ${Number(picked.price).toFixed(0)}</div>
{picked.client_phone && <div>{picked.client_phone}</div>}
{picked.client_email && <div>{picked.client_email}</div>}
<div className="sub" style={{ fontSize: 13 }}>Ref {picked.reference} · Deposit {picked.deposit_paid ? 'paid' : 'not paid'}</div>
</div>
)}
</div>
);
}

function Bookings({ studio }) {
const [rows, setRows] = useState([]);
const [completing, setCompleting] = useState(null);
const [recorded, setRecorded] = useState([]);
const [doneMsg, setDoneMsg] = useState('');
const [sortCol, setSortCol] = useState(null);
const [sortDir, setSortDir] = useState('asc');
function clickSort(col) { if (sortCol === col) setSortDir(sortDir === 'asc' ? 'desc' : 'asc'); else { setSortCol(col); setSortDir('asc'); } }
const [cMethod, setCMethod] = useState('Cash');
const [cAmount, setCAmount] = useState('');
const [cOther, setCOther] = useState('');
const [cLast4, setCLast4] = useState('');
const [cErr, setCErr] = useState('');
const [services, setServices] = useState([]);
const [linkCopied, setLinkCopied] = useState(false);
const [showAddAppt, setShowAddAppt] = useState(false);
const [newApptDate, setNewApptDate] = useState(() => new Date().toISOString().slice(0,10));
const [newApptTime, setNewApptTime] = useState('09:00');
const [newApptServiceId, setNewApptServiceId] = useState('');
const [newApptClientName, setNewApptClientName] = useState('');
const [newApptClientPhone, setNewApptClientPhone] = useState('');
const [newApptClientEmail, setNewApptClientEmail] = useState('');
const [addApptError, setAddApptError] = useState('');
const [view, setView] = useState('month');
const [events, setEvents] = useState([]);
const [showAddEvent, setShowAddEvent] = useState(false);
const [evTitle, setEvTitle] = useState('');
const [evDate, setEvDate] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }));
const [evStart, setEvStart] = useState('');
const [evEnd, setEvEnd] = useState('');
const [evNotes, setEvNotes] = useState('');

async function completeAppt() {
const r = completing; if (!r) return;
setCErr('');
const got = Number(cAmount);
if (!(got > 0)) { setCErr('Enter the amount you received.'); return; }
const finalMethod = cMethod === 'Other' && cOther.trim() ? cOther.trim() : cMethod;
const needs4 = cMethod === 'Card' || cMethod === 'Bank transfer';
const { data: had } = await supabase.from('income').select('id').eq('appointment_id', r.id).limit(1);
if (!had || had.length === 0) {
const { error } = await supabase.from('income').insert({ studio_id: studio.id, appointment_id: r.id, date: r.appointment_date, type: r.service_name + (r.client_name ? ' - ' + r.client_name : ''), amount: got, method: finalMethod, last4: needs4 && cLast4 ? cLast4 : null });
if (error) { setCErr('Could not record the income. Please try again.'); return; }
}
await supabase.from('appointments').update({ status: 'completed' }).eq('id', r.id);
setCompleting(null); setCMethod('Cash'); setCOther(''); setCLast4('');
setDoneMsg('✓ Recorded in Income & Expenses: $' + got.toFixed(2).replace(/\.00$/, '') + ', ' + finalMethod + ' (' + r.client_name + ', ' + r.service_name + '). No need to enter it again.');
load();
}
async function load() {
const { data: recs } = await supabase.from('income').select('appointment_id').eq('studio_id', studio.id).not('appointment_id', 'is', null);
setRecorded((recs || []).map(x => x.appointment_id).filter(Boolean));
const [{ data: appts }, { data: svc }, { data: evs }] = await Promise.all([
supabase.from('appointments').select('*').eq('studio_id', studio.id).order('appointment_date', { ascending: false }).order('appointment_time'),
supabase.from('services').select('*').eq('studio_id', studio.id).order('created_at'),
supabase.from('calendar_events').select('*').eq('studio_id', studio.id),
]);
setEvents(evs || []);
setRows(appts || []);
setServices(svc || []);
if (!newApptServiceId && svc && svc.length) setNewApptServiceId(svc[0].id);
}
useEffect(() => { load(); }, [studio]);

async function addEvent() {
if (!evTitle.trim() || !evDate) return;
await supabase.from('calendar_events').insert({ studio_id: studio.id, title: evTitle.trim(), event_date: evDate, start_time: evStart || null, end_time: evEnd || null, notes: evNotes.trim() || null });
setEvTitle(''); setEvStart(''); setEvEnd(''); setEvNotes(''); setShowAddEvent(false);
load();
}
async function deleteEvent(id) { await supabase.from('calendar_events').delete().eq('id', id); load(); }

async function addManualAppt() {
if (!newApptClientName || !newApptDate || !newApptTime) return;
const svc = services.find(s => s.id === newApptServiceId);
if (!svc) { setAddApptError('Add a service to your price list first.'); return; }
setAddApptError('');
const reference = 'ND-' + Math.random().toString(36).slice(2, 8).toUpperCase();
const { error } = await supabase.from('appointments').insert({
studio_id: studio.id,
reference,
appointment_date: newApptDate,
appointment_time: newApptTime,
duration_mins: svc.duration_mins || 60,
price: svc.price,
service_name: svc.name,
client_name: newApptClientName,
client_phone: newApptClientPhone || null,
client_email: newApptClientEmail.trim() || null,
source: 'manual',
});
if (error) { setAddApptError(error.message.includes('unique') ? 'That time slot is already booked.' : error.message); return; }
setNewApptClientName(''); setNewApptClientPhone(''); setNewApptClientEmail(''); setNewApptTime('09:00'); setShowAddAppt(false);
load();
}

const todayStr = new Date().toLocaleDateString("en-CA", { timeZone: "Australia/Sydney" });
const keyOf = r => String(r.appointment_date) + " " + String(r.appointment_time);
const sortVal = (r, c) => c === 'date' ? keyOf(r) : c === 'time' ? String(r.appointment_time) : c === 'service' ? String(r.service_name || '').toLowerCase() : c === 'client' ? String(r.client_name || '').toLowerCase() : c === 'price' ? Number(r.price) : c === 'deposit' ? (r.deposit_paid ? 1 : 0) : c === 'status' ? (r.status === 'completed' ? 2 : r.status === 'confirmed' ? 1 : 0) : '';
const sortedRows = rows.slice().sort((a, b) => {
  if (sortCol) {
    const x = sortVal(a, sortCol), y = sortVal(b, sortCol);
    const c = typeof x === 'number' ? x - y : String(x).localeCompare(String(y));
    return (sortDir === 'asc' ? c : -c) || keyOf(a).localeCompare(keyOf(b));
  }
  const au = String(a.appointment_date) >= todayStr, bu = String(b.appointment_date) >= todayStr;
  if (au !== bu) return au ? -1 : 1;
  return au ? keyOf(a).localeCompare(keyOf(b)) : keyOf(b).localeCompare(keyOf(a));
});
return (
<>
<div className="page-head" style={{display:'flex', justifyContent:'space-between', alignItems:'flex-start'}}>
<div><span className="eyebrow">Appointments</span><h1>Appointments</h1></div>
<div style={{display:'flex', gap:10, alignItems:'flex-start', flexWrap:'wrap', justifyContent:'flex-end'}}>
<button className="btn btn-outline" style={{padding:'14px 22px', fontSize:16}} onClick={() => { setShowAddAppt(true); setShowAddEvent(false); }}>+ Manual</button>
<button className="btn btn-outline" style={{padding:'14px 22px', fontSize:16}} onClick={() => { setShowAddEvent(true); setShowAddAppt(false); }}>+ Add event</button>
{studio.tier === 'basic' ? (
<span className="sub" style={{fontSize: '0.92rem'}}>Online booking is on the Pro plan.</span>
) : (
<div style={{display:'flex', flexDirection:'column', alignItems:'center', maxWidth:260}}>
<button className="btn btn-solid" style={{padding:'14px 26px', fontSize:17, fontWeight:600, width:'100%', boxShadow:'0 4px 14px rgba(168,134,63,.45)', background: linkCopied ? 'var(--green)' : undefined}} onClick={() => { navigator.clipboard.writeText(`https://app.naildesk.shop/book/${studio.booking_slug}`); setLinkCopied(true); setTimeout(() => setLinkCopied(false), 2000); }}>{linkCopied ? '✓ Copied' : 'Copy booking link'}</button>
<span style={{fontSize:13, color:'var(--ink-soft)', marginTop:7, textAlign:'center', lineHeight:1.4}}>Send this to your clients, or put it in your social media profile.</span>
</div>
)}
</div>
</div>
{showAddEvent && (
<div className="manual-form">
<div className="field"><label>Event title</label><input value={evTitle} onChange={e => setEvTitle(e.target.value)} placeholder="e.g. Dentist, supplier visit, day off" /></div>
<div className="two-col">
<div className="field"><label>Date</label><input type="date" value={evDate} onChange={e => setEvDate(e.target.value)} /></div>
<div className="field"><label>Start (leave blank for all day)</label><input type="time" value={evStart} onChange={e => setEvStart(e.target.value)} /></div>
</div>
<div className="two-col">
<div className="field"><label>End</label><input type="time" value={evEnd} onChange={e => setEvEnd(e.target.value)} /></div>
<div className="field"><label>Notes (optional)</label><input value={evNotes} onChange={e => setEvNotes(e.target.value)} /></div>
</div>
<div style={{display:'flex', gap:10, justifyContent:'flex-end'}}>
<button className="btn btn-outline" onClick={() => setShowAddEvent(false)}>Cancel</button>
<button className="btn btn-solid" disabled={!evTitle.trim()} onClick={addEvent}>Add event</button>
</div>
</div>
)}
{showAddAppt && (
<div className="manual-form">
<div className="two-col">
<div className="field"><label>Date</label><input type="date" value={newApptDate} onChange={e => setNewApptDate(e.target.value)} /></div>
<div className="field"><label>Time</label><input type="time" value={newApptTime} onChange={e => setNewApptTime(e.target.value)} /></div>
</div>
<div className="two-col">
<div className="field"><label>Client name</label><input value={newApptClientName} onChange={e => setNewApptClientName(e.target.value)} /></div>
<div className="field"><label>Phone</label><input value={newApptClientPhone} onChange={e => setNewApptClientPhone(e.target.value)} /></div>
</div>
<div className="field"><label>Email (optional)</label><input type="email" value={newApptClientEmail} onChange={e => setNewApptClientEmail(e.target.value)} /></div>
<div className="field"><label>Service</label><select value={newApptServiceId} onChange={e => setNewApptServiceId(e.target.value)}>{services.map(s => <option key={s.id} value={s.id}>{s.name} (${Number(s.price).toFixed(0)})</option>)}{services.length === 0 && <option value="">Add a service first</option>}</select></div>
{addApptError && <div className="error-msg">{addApptError}</div>}
<div style={{display:'flex', gap:10, justifyContent:'flex-end'}}>
<button className="btn btn-outline" onClick={() => { setShowAddAppt(false); setAddApptError(''); }}>Cancel</button>
<button className="btn btn-solid" disabled={!newApptClientName || !services.length} onClick={addManualAppt}>Add appointment</button>
</div>
</div>
)}
<div className="view-toggle">
{[['month', 'Month'], ['week', 'Week']].map(([k, l]) => <button key={k} type="button" className={view === k ? 'on' : ''} onClick={() => setView(k)}>{l}</button>)}
</div>
<CalendarView rows={rows} events={events} mode={view} onDeleteEvent={deleteEvent} />
<div style={{display:'flex', justifyContent:'space-between', alignItems:'center', gap:12, flexWrap:'wrap', marginTop:28}}>
<h3 className="acc-h" style={{margin:0}}>All appointments</h3>
{sortCol ? <button className="btn btn-outline btn-sm" onClick={() => setSortCol(null)}>Back to closest to today</button> : <span style={{fontSize:'0.9rem', color:'var(--ink-soft)'}}>Closest to today first. Click a column title to sort.</span>}
</div>
{doneMsg && <div className="booking-banner" style={{marginBottom:16, display:'flex', justifyContent:'space-between', gap:12}}><span>{doneMsg}</span><button className="btn btn-outline btn-sm" onClick={() => setDoneMsg('')}>OK</button></div>}
{completing && (
<div className="settings-card" style={{marginBottom:16, border:'2px solid var(--pink-dark)'}}>
<h3 style={{marginTop:0}}>Mark complete: {completing.service_name}, {completing.client_name}</h3>
<p style={{color:'var(--ink-soft)', marginTop:0}}>Booked price: ${Number(completing.price).toFixed(0)}. Enter what you actually received, including add-ons or tips and the deposit. This amount goes into Income, dated {completing.appointment_date}.</p>
<div className="field"><label>Amount received (AUD)</label><input inputMode="decimal" value={cAmount} onChange={e => setCAmount(e.target.value.replace(/[^0-9.]/g, ''))} style={{maxWidth:180}} /></div>
<div className="field"><label>How did they pay?</label>
<select value={cMethod} onChange={e => setCMethod(e.target.value)}><option>Cash</option><option>Bank transfer</option><option>Card</option><option>Petty cash</option><option>Other</option></select></div>
{cMethod === 'Other' && <div className="field"><label>Payment method</label><input type="text" maxLength={40} value={cOther} onChange={e => setCOther(e.target.value)} /></div>}
{(cMethod === 'Card' || cMethod === 'Bank transfer') && <div className="field"><label>Last 4 digits (optional)</label><input inputMode="numeric" maxLength={4} value={cLast4} onChange={e => setCLast4(e.target.value.replace(/\D/g, ''))} style={{maxWidth:140}} /></div>}
{cErr && <div className="error-msg">{cErr}</div>}
<div style={{display:'flex', gap:10, justifyContent:'flex-end'}}>
<button className="btn btn-outline" onClick={() => setCompleting(null)}>Cancel</button>
<button className="btn btn-solid" onClick={completeAppt}>Complete and record income</button>
</div>
</div>
)}
<table>
<thead><tr><th onClick={() => clickSort('date')} style={{cursor:'pointer', userSelect:'none', whiteSpace:'nowrap'}}>Date <span style={{opacity: sortCol === 'date' ? 1 : 0.3}}>{sortCol === 'date' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}</span></th><th onClick={() => clickSort('time')} style={{cursor:'pointer', userSelect:'none', whiteSpace:'nowrap'}}>Time <span style={{opacity: sortCol === 'time' ? 1 : 0.3}}>{sortCol === 'time' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}</span></th><th onClick={() => clickSort('service')} style={{cursor:'pointer', userSelect:'none', whiteSpace:'nowrap'}}>Service <span style={{opacity: sortCol === 'service' ? 1 : 0.3}}>{sortCol === 'service' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}</span></th><th onClick={() => clickSort('client')} style={{cursor:'pointer', userSelect:'none', whiteSpace:'nowrap'}}>Client <span style={{opacity: sortCol === 'client' ? 1 : 0.3}}>{sortCol === 'client' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}</span></th><th onClick={() => clickSort('price')} style={{cursor:'pointer', userSelect:'none', whiteSpace:'nowrap'}}>Price <span style={{opacity: sortCol === 'price' ? 1 : 0.3}}>{sortCol === 'price' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}</span></th><th onClick={() => clickSort('deposit')} style={{cursor:'pointer', userSelect:'none', whiteSpace:'nowrap'}}>Deposit <span style={{opacity: sortCol === 'deposit' ? 1 : 0.3}}>{sortCol === 'deposit' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}</span></th><th onClick={() => clickSort('status')} style={{cursor:'pointer', userSelect:'none', whiteSpace:'nowrap'}}>Status <span style={{opacity: sortCol === 'status' ? 1 : 0.3}}>{sortCol === 'status' ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}</span></th></tr></thead>
<tbody>
{sortedRows.map(r => (
<tr key={r.id}><td>{r.appointment_date}</td><td>{String(r.appointment_time).slice(0, 5)}</td><td>{r.service_name}</td><td><div style={{fontWeight:600}}>{r.client_name}</div><div style={{fontSize:14, color:'var(--ink-soft)', lineHeight:1.5}}>{r.client_phone ? <div>{r.client_phone}</div> : null}{r.client_email ? <div style={{wordBreak:'break-all'}}>{r.client_email}</div> : null}{!r.client_phone && !r.client_email ? <div>No contact details</div> : null}<div style={{fontSize:12}}>Ref {r.reference}</div></div></td><td>${Number(r.price).toFixed(0)}</td><td>{r.status !== 'cancelled' && <button className="btn btn-outline btn-sm" onClick={async () => { await supabase.from('appointments').update({ deposit_paid: !r.deposit_paid }).eq('id', r.id); load(); }}>{r.deposit_paid ? 'Paid' : 'Mark paid'}</button>}</td><td>{r.status === 'confirmed' && r.appointment_date <= new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }) ? <button className="btn btn-outline btn-sm" onClick={() => { setCompleting(r); setCAmount(String(r.price)); setCErr(''); }}>Mark complete</button> : r.status === 'confirmed' ? 'upcoming' : r.status === 'completed' ? <span>completed{recorded.includes(r.id) && <span style={{display:'block', color:'var(--pink-dark)', fontSize:'0.85rem', fontWeight:600}}>✓ In Income &amp; Expenses</span>}</span> : r.status}</td></tr>
))}
{rows.length === 0 && <tr><td colSpan={7}>No appointments yet.</td></tr>}
</tbody>
</table>
</>
);
}

function BookingSettings({ studio }) {
const [settings, setSettings] = useState(null);
const [blocked, setBlocked] = useState([]);
const [showAddBlock, setShowAddBlock] = useState(false);
const [newBlockDate, setNewBlockDate] = useState('');
const [newBlockNote, setNewBlockNote] = useState('Closed');
const [depositAmt, setDepositAmt] = useState('');
const [bankName, setBankName] = useState('');
const [bankBsb, setBankBsb] = useState('');
const [bankAccount, setBankAccount] = useState('');
const [customMessage, setCustomMessage] = useState('');
const [saved, setSaved] = useState(false);

async function load() {
const { data: bs } = await supabase.from('booking_settings').select('*').eq('studio_id', studio.id).maybeSingle();
setSettings(bs || { studio_id: studio.id });
setDepositAmt(bs?.deposit_amount || '');
setBankName(bs?.bank_account_name || '');
setBankBsb(bs?.bank_bsb || '');
setBankAccount(bs?.bank_account_number || '');
setCustomMessage(bs?.custom_message || '');
const { data: bd } = await supabase.from('blocked_dates').select('*').eq('studio_id', studio.id).order('date');
setBlocked(bd || []);
}
useEffect(() => { load(); }, [studio]);

async function save(patch) {
await supabase.from('booking_settings').upsert({ studio_id: studio.id, ...patch }, { onConflict: 'studio_id' });
load();
}
async function saveDepositFields(showTick) {
await save({
deposit_amount: depositAmt === '' ? 0 : Number(depositAmt),
bank_account_name: bankName || null,
bank_bsb: bankBsb || null,
bank_account_number: bankAccount || null,
custom_message: customMessage || null,
});
if (showTick === true) { setSaved(true); setTimeout(() => setSaved(false), 2500); }
}
function toggleDeposit() {
const next = !settings.require_deposit;
save({ require_deposit: next, deposit_amount: next ? (Number(depositAmt) || 15) : (settings.deposit_amount || 0) });
}

async function confirmAddBlocked() {
if (!newBlockDate) return;
await supabase.from('blocked_dates').insert({ studio_id: studio.id, date: newBlockDate, reason: newBlockNote || 'Closed', all_day: true });
setNewBlockDate(''); setNewBlockNote('Closed'); setShowAddBlock(false);
load();
}
async function removeBlocked(id) {
await supabase.from('blocked_dates').delete().eq('id', id);
load();
}
function formatDate(iso) {
const d = new Date(iso + 'T00:00:00');
if (isNaN(d)) return iso;
return d.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
}

if (!settings) return null;
const depositOn = !!settings.require_deposit;
const slotOptions = [15, 30, 45, 60, 90];
const slotLabels = { 15: '15m', 30: '30m', 45: '45m', 60: '1hr', 90: '1h30' };
const currentSlot = settings.slot_length_mins || 30;

return (
<>
<div className="page-head"><span className="eyebrow">Appointment settings</span><h1>Appointment settings</h1></div>

<div className="settings-card">
<div className="settings-card-head">Time slot length</div>
<div className="slot-options">
{slotOptions.map(opt => (
<button key={opt} className={'slot-pill' + (currentSlot === opt ? ' selected' : '')} onClick={() => save({ slot_length_mins: opt })}>{slotLabels[opt]}</button>
))}
</div>
</div>

<div className="settings-card">
<div className="settings-card-head">Cancelling and rescheduling</div>
<p className="sub" style={{fontSize: '0.92rem', margin:'0 0 14px'}}>Clients cancel or reschedule with their booking reference and email. You choose the rules. They are shown on your booking page.</p>
<div className="field"><label>Free cancellation until this long before the appointment</label>
<select value={policyOf(settings).cancel_cutoff_hours} onChange={e => save({ cancel_cutoff_hours: Number(e.target.value) })}>
{[2, 6, 12, 24, 48, 72].map(h => <option key={h} value={h}>{h} hours</option>)}
</select></div>
<div className="field"><label>If they cancel later than that</label>
<select value={policyOf(settings).late_cancel_rule} onChange={e => save({ late_cancel_rule: e.target.value })}>
<option value="fee_kept">Deposit or booking fee is not refundable</option>
<option value="free">Still free</option>
</select></div>
<div className="field"><label>Rescheduling</label>
<select value={policyOf(settings).reschedule_rule} onChange={e => save({ reschedule_rule: e.target.value })}>
<option value="free_before_cutoff">Free until the cut-off, then treated as a late cancellation</option>
<option value="always_free">Always free</option>
</select></div>
<p className="sub" style={{fontSize: '0.92rem', margin:0}}>Clients will see: {policyLines(settings).join(' ')}</p>
</div>

<div className="settings-card">
<div className="settings-card-head-row">
<span className="settings-card-head" style={{marginBottom:0}}>Blocked dates</span>
<button className="btn btn-solid btn-sm" onClick={() => setShowAddBlock(true)}>+ Block</button>
</div>
{showAddBlock && (
<div className="manual-form">
<div className="two-col">
<div className="field"><label>Date</label><input type="date" value={newBlockDate} onChange={e => setNewBlockDate(e.target.value)} /></div>
<div className="field"><label>Reason (optional)</label><input type="text" value={newBlockNote} onChange={e => setNewBlockNote(e.target.value)} placeholder="e.g. Holiday" /></div>
</div>
<div style={{display:'flex', gap:10, justifyContent:'flex-end'}}>
<button className="btn btn-outline" onClick={() => { setShowAddBlock(false); setNewBlockDate(''); }}>Cancel</button>
<button className="btn btn-solid" disabled={!newBlockDate} onClick={confirmAddBlocked}>Add blocked date</button>
</div>
</div>
)}
{blocked.map(b => (
<div className="blocked-row" key={b.id}>
<div><strong>{formatDate(b.date)}</strong><div className="blocked-note">{b.reason}</div></div>
<button className="icon-btn" onClick={() => removeBlocked(b.id)} title="Remove">×</button>
</div>
))}
{blocked.length === 0 && <p className="sub" style={{margin:0}}>No blocked dates.</p>}
</div>

<div className="settings-card">
<div className="settings-card-head">Deposit and bank details</div>
<label className="toggle-row">
<span className={'toggle-switch' + (depositOn ? ' on' : '')} onClick={toggleDeposit}>
<span className="toggle-knob"></span>
</span>
Request a deposit
</label>
{depositOn && (
<div>
<div className="field"><label>Deposit amount ($)</label><input type="number" value={depositAmt} onChange={e => setDepositAmt(e.target.value)} onBlur={() => saveDepositFields()} /></div>
<div className="field"><label>Account name</label><input value={bankName} onChange={e => setBankName(e.target.value)} onBlur={() => saveDepositFields()} /></div>
<div className="two-col">
<div className="field"><label>BSB</label><input value={bankBsb} onChange={e => setBankBsb(e.target.value)} onBlur={() => saveDepositFields()} /></div>
<div className="field"><label>Account No.</label><input value={bankAccount} onChange={e => setBankAccount(e.target.value)} onBlur={() => saveDepositFields()} /></div>
</div>
<div className="field"><label>Custom message</label><textarea rows="2" value={customMessage} onChange={e => setCustomMessage(e.target.value)} onBlur={() => saveDepositFields()} /></div>
<div style={{display:'flex', alignItems:'center', gap:14, marginTop:6}}>
<button type="button" className="btn btn-solid" style={{padding:'12px 24px', fontSize:16}} onClick={() => saveDepositFields(true)}>Save details</button>
{saved && <span style={{color:'var(--green)', fontWeight:600}}>✓ Saved</span>}
</div>
</div>
)}
</div>
</>
);
}

function Clients({ studio }) {
const [rows, setRows] = useState([]);
const [name, setName] = useState('');
const [phone, setPhone] = useState('');
const [email, setEmail] = useState('');
const [notes, setNotes] = useState('');
const [editingId, setEditingId] = useState(null);
const [editName, setEditName] = useState('');
const [editPhone, setEditPhone] = useState('');
const [editEmail, setEditEmail] = useState('');
const [editNotes, setEditNotes] = useState('');

async function load() {
const { data } = await supabase.from('clients').select('*').eq('studio_id', studio.id).order('created_at', { ascending: false });
setRows(data || []);
}
useEffect(() => { load(); }, [studio]);

async function addClient() {
if (!name) return;
await supabase.from('clients').insert({ studio_id: studio.id, name, phone: phone || null, email: email || null, notes: notes || null });
setName(''); setPhone(''); setEmail(''); setNotes('');
load();
}

function startEdit(r) {
setEditingId(r.id);
setEditName(r.name || '');
setEditPhone(r.phone || '');
setEditEmail(r.email || '');
setEditNotes(r.notes || '');
}
function cancelEdit() {
setEditingId(null);
}
async function saveEdit(id) {
await supabase.from('clients').update({ name: editName, phone: editPhone || null, email: editEmail || null, notes: editNotes || null }).eq('id', id);
setEditingId(null);
load();
}
async function removeClient(id) {
await supabase.from('clients').delete().eq('id', id);
load();
}

return (
<>
<div className="page-head"><span className="eyebrow">Clients</span><h1>Clients</h1></div>
<div className="inline-form">
<input type="text" placeholder="Full name" value={name} onChange={e => setName(e.target.value)} />
<input type="text" placeholder="Phone" value={phone} onChange={e => setPhone(e.target.value)} style={{maxWidth:160}} />
<input type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} style={{maxWidth:200}} />
<input type="text" placeholder="Notes" value={notes} onChange={e => setNotes(e.target.value)} style={{maxWidth:200}} />
<button className="btn btn-solid" disabled={!name} onClick={addClient}>Add</button>
</div>
<table>
<thead><tr><th>Name</th><th>Phone</th><th>Email</th><th>Notes</th><th></th></tr></thead>
<tbody>
{rows.map(r => editingId === r.id ? (
<tr key={r.id}>
<td><input value={editName} onChange={e => setEditName(e.target.value)} /></td>
<td><input value={editPhone} onChange={e => setEditPhone(e.target.value)} /></td>
<td><input value={editEmail} onChange={e => setEditEmail(e.target.value)} /></td>
<td><input value={editNotes} onChange={e => setEditNotes(e.target.value)} /></td>
<td style={{whiteSpace:'nowrap'}}>
<button className="btn btn-solid btn-sm" onClick={() => saveEdit(r.id)}>Save</button>
<button className="btn btn-outline btn-sm" style={{marginLeft:6}} onClick={cancelEdit}>Cancel</button>
</td>
</tr>
) : (
<tr key={r.id}>
<td>{r.name}</td><td>{r.phone}</td><td>{r.email}</td><td>{r.notes}</td>
<td style={{whiteSpace:'nowrap'}}>
<button className="icon-btn" title="Edit" onClick={() => startEdit(r)}>✎</button>
<button className="icon-btn" title="Delete" onClick={() => removeClient(r.id)}>×</button>
</td>
</tr>
))}
{rows.length === 0 && <tr><td colSpan={5}>No clients yet.</td></tr>}
</tbody>
</table>
</>
);
}

function Finance({ studio, onOpen }) {
const [income, setIncome] = useState([]);
const [expenses, setExpenses] = useState([]);
const [type, setType] = useState('income');
const [desc, setDesc] = useState('');
const [amount, setAmount] = useState('');
const [date, setDate] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }));
const [method, setMethod] = useState('Card');
const [last4, setLast4] = useState('');
const [otherMethod, setOtherMethod] = useState('');
const [fromD, setFromD] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }).slice(0, 8) + '01');
const [toD, setToD] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }));
const [monthSel, setMonthSel] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }).slice(0, 7));

async function load() {
const [{ data: inc }, { data: exp }] = await Promise.all([
supabase.from('income').select('*').eq('studio_id', studio.id).order('date', { ascending: false }),
supabase.from('expenses').select('*').eq('studio_id', studio.id).order('date', { ascending: false }),
]);
setIncome(inc || []);
setExpenses(exp || []);
}
useEffect(() => { load(); }, [studio]);

const needs4 = method === 'Card' || method === 'Bank transfer';
async function addEntry() {
const finalMethod = method === 'Other' && otherMethod.trim() ? otherMethod.trim() : method;
if (!desc || !amount) return;
const d = date || new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
if (type === 'income') {
await supabase.from('income').insert({ studio_id: studio.id, date: d, type: desc, amount: Number(amount), method: finalMethod, last4: needs4 && last4 ? last4 : null });
} else {
await supabase.from('expenses').insert({ studio_id: studio.id, date: d, category: desc, amount: Number(amount), method: finalMethod, last4: needs4 && last4 ? last4 : null });
}
setLast4(''); setOtherMethod('');
setDesc(''); setAmount('');
load();
}

const allRows = [
...income.map(r => ({ ...r, kind: 'income', label: r.type })),
...expenses.map(r => ({ ...r, kind: 'expense', label: r.category })),
].sort((a, b) => new Date(b.date) - new Date(a.date));
const thisMonth = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }).slice(0, 7);
const monthList = Array.from(new Set([thisMonth, ...allRows.map(r => String(r.date).slice(0, 7))])).sort().reverse();
const monthName = ym => new Date(ym + '-01T00:00:00').toLocaleDateString('en-AU', { month: 'long', year: 'numeric' });
const rows = monthSel === 'all' ? allRows : monthSel === 'custom' ? allRows.filter(r => (!fromD || String(r.date).slice(0, 10) >= fromD) && (!toD || String(r.date).slice(0, 10) <= toD)) : allRows.filter(r => String(r.date).slice(0, 7) === monthSel);
const fd = iso => iso ? new Date(iso + 'T00:00:00').toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const rangeLabel = monthSel === 'all' ? 'all months' : monthSel === 'custom' ? `${fd(fromD)} to ${fd(toD)}` : monthName(monthSel);
const inc = rows.filter(r => r.kind === 'income').reduce((t, r) => t + Number(r.amount), 0);
const exp = rows.filter(r => r.kind === 'expense').reduce((t, r) => t + Number(r.amount), 0);
const total = inc - exp;

return (
<>
<div className="page-head"><span className="eyebrow">Income &amp; Expenses</span><h1>Income and expenses</h1></div>
<p className="sub" style={{margin:'-4px 0 16px'}}>NailDesk is not a bookkeeping or accounting system. It keeps simple records for you and your accountant. You still need an accountant for your books, GST, BAS and tax.</p>
<AccountantPack studio={studio} />
<button type="button" className="btn btn-outline btn-sm" style={{margin:"0 0 18px"}} onClick={() => onOpen && onOpen('accounting')}>Get help with your books</button>
<div className="inline-form">
<select value={type} onChange={e => setType(e.target.value)}>
<option value="income">Income</option>
<option value="expense">Expense</option>
</select>
<input type="date" aria-label="Date" value={date} onChange={e => setDate(e.target.value)} />
<input type="text" placeholder="Description, e.g. Rent" value={desc} onChange={e => setDesc(e.target.value)} />
<select aria-label="Payment method" value={method} onChange={e => setMethod(e.target.value)}>
<option>Cash</option><option>Bank transfer</option><option>Card</option><option>Petty cash</option><option>Other</option>
</select>
{method === 'Other' && <input type="text" maxLength={40} placeholder="Type the payment method" value={otherMethod} onChange={e => setOtherMethod(e.target.value)} style={{maxWidth:200}} />}
{needs4 && <input type="text" inputMode="numeric" maxLength={4} placeholder={method === 'Card' ? 'Card last 4 digits' : 'Account last 4 digits'} value={last4} onChange={e => setLast4(e.target.value.replace(/\D/g, '').slice(0, 4))} style={{maxWidth:170}} />}
<input type="number" placeholder="Amount" value={amount} onChange={e => setAmount(e.target.value)} style={{maxWidth:120}} />
<button className="btn btn-solid" onClick={addEntry}>Add entry</button>
</div>
<div className="field" style={{maxWidth:260}}>
<label>Month</label>
<select value={monthSel} onChange={e => setMonthSel(e.target.value)}>
{monthList.map(m => <option key={m} value={m}>{monthName(m)}</option>)}
<option value="all">All months</option>
<option value="custom">Custom dates</option>
</select>
</div>
{monthSel === 'custom' && (
<div className="inline-form" style={{alignItems:'flex-end'}}>
<div className="field" style={{margin:0}}><label>From</label><input type="date" value={fromD} onChange={e => setFromD(e.target.value)} /></div>
<div className="field" style={{margin:0}}><label>To</label><input type="date" value={toD} onChange={e => setToD(e.target.value)} /></div>
</div>
)}
<div className="stat-grid" style={{marginBottom:18, gridTemplateColumns:'repeat(3, 1fr)'}}>
<div className="stat"><div className="num" style={{color:'var(--green)'}}>${inc.toFixed(0)}</div><div className="lbl">Income</div></div>
<div className="stat"><div className="num" style={{color:'var(--red)'}}>${exp.toFixed(0)}</div><div className="lbl">Expenses</div></div>
<div className="stat"><div className="num">${total.toFixed(0)}</div><div className="lbl">Net total, {rangeLabel}</div></div>
</div>
<table>
<thead><tr><th>Date</th><th>Description</th><th>Paid by</th><th>Amount</th></tr></thead>
<tbody>
{rows.map((r, i) => (
<tr key={i}><td>{new Date(r.date).toLocaleDateString('en-AU')}</td><td>{r.label}{r.appointment_id && <span style={{marginLeft:8, fontSize:'0.8rem', color:'var(--ink-soft)', border:'1px solid var(--border)', borderRadius:999, padding:'1px 8px', whiteSpace:'nowrap'}}>From appointment</span>}</td><td>{r.method ? r.method + (r.last4 ? ' ••' + r.last4 : '') : '-'}</td>
<td className={r.kind === 'income' ? 'amt-in' : 'amt-out'}>{r.kind === 'income' ? '+' : '−'}${Number(r.amount).toFixed(0)}</td></tr>
))}
</tbody>
</table>
</>
);
}

function PriceList({ studio }) {
const [rows, setRows] = useState([]);
const [name, setName] = useState('');
const [price, setPrice] = useState('');
const [duration, setDuration] = useState('');
const [details, setDetails] = useState('');

async function load() {
const { data } = await supabase.from('services').select('*').eq('studio_id', studio.id).order('created_at');
setRows(data || []);
}
useEffect(() => { load(); }, [studio]);

async function addService() {
if (!name || !price) return;
await supabase.from('services').insert({ studio_id: studio.id, name, price: Number(price), duration_mins: duration ? Number(duration) : 60, details: details.trim() || null });
setName(''); setPrice(''); setDuration(''); setDetails('');
load();
}

return (
<>
<div className="page-head"><span className="eyebrow">Price list</span><h1>Services and prices</h1></div>
<div className="inline-form" style={{alignItems:'flex-end'}}>
<div className="field" style={{margin:0, flex:1, minWidth:200}}><label>Service name</label><input type="text" placeholder="e.g. Gel manicure" value={name} onChange={e => setName(e.target.value)} /></div>
<div className="field" style={{margin:0, width:150}}><label>Duration (mins)</label><input type="number" placeholder="60" value={duration} onChange={e => setDuration(e.target.value)} /></div>
<div className="field" style={{margin:0, width:120}}><label>Price (AUD)</label><input type="number" placeholder="65" value={price} onChange={e => setPrice(e.target.value)} /></div>
<div className="field" style={{margin:0, flexBasis:'100%'}}><label>Details (optional)</label><input type="text" placeholder="e.g. Includes soak-off, shaping and gel colour. Nail art is extra." value={details} onChange={e => setDetails(e.target.value)} /></div>
<button className="btn btn-solid" style={{padding:'12px 24px'}} onClick={addService}>Add service</button>
</div>
<p className="sub" style={{margin:'4px 0 16px'}}>Deposits are set once for your whole studio in Appointment settings.</p>
<div className="price-sheet">
<h2 style={{fontFamily:'var(--fd)', fontWeight:600, marginBottom:20}}>{studio.name}</h2>
<div className="price-row price-head"><div>Service</div><div>Price (AUD)</div></div>
{rows.map(r => (
<div className="price-row" key={r.id}>
<div><div className="pname">{r.name}</div>{r.duration_mins && <span className="pmeta">{r.duration_mins} min</span>}
{r.details && <div className="sub" style={{fontSize:14, marginTop:4, maxWidth:460}}>{r.details}</div>}
</div>
<div className="pval">${Number(r.price).toFixed(0)} <span style={{fontSize:13, fontWeight:500, color:'var(--ink-soft)'}}>AUD</span></div>
</div>
))}
{rows.length === 0 && <p className="sub">No services yet. Add one above.</p>}
</div>
</>
);
}

function Todo({ studio }) {
const [rows, setRows] = useState([]);
const [text, setText] = useState('');
const [due, setDue] = useState('');

async function load() {
const { data } = await supabase.from('todos').select('*').eq('studio_id', studio.id).order('created_at');
setRows(data || []);
}
useEffect(() => { load(); }, [studio]);

async function addTodo() {
if (!text) return;
await supabase.from('todos').insert({ studio_id: studio.id, text, due_date: due || null });
setText(''); setDue('');
load();
}
async function toggle(row) {
await supabase.from('todos').update({ done: !row.done }).eq('id', row.id);
load();
}

return (
<>
<div className="page-head"><span className="eyebrow">To-do</span><h1>To-do</h1></div>
<div className="inline-form">
<input type="text" placeholder="Add a task" value={text} onChange={e => setText(e.target.value)} />
<input type="date" aria-label="Deadline" title="Deadline" value={due} onChange={e => setDue(e.target.value)} />
<button className="btn btn-solid" onClick={addTodo}>Add task</button>
</div>
<div className="todo-list">
{[...rows].sort((a, b) => (a.done - b.done) || ((a.due_date || '9999') < (b.due_date || '9999') ? -1 : (a.due_date || '9999') > (b.due_date || '9999') ? 1 : 0)).map(r => {
const overdue = !r.done && r.due_date && r.due_date < new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
return (
<div className={'todo-item' + (r.done ? ' done' : '')} key={r.id}>
<input type="checkbox" checked={r.done} onChange={() => toggle(r)} /><span style={{flex:1}}>{r.text}</span>
<span style={{fontSize: '0.87rem', color: overdue ? '#b3261e' : 'var(--ink-soft)', fontWeight: overdue ? 600 : 400, flexShrink:0, marginLeft:10}}>{r.due_date ? 'Due ' + new Date(r.due_date + 'T00:00:00').toLocaleDateString('en-AU') : 'No deadline'}</span>
</div>
);
})}
{rows.length === 0 && <div className="todo-item">Nothing to do yet.</div>}
</div>
</>
);
}

function Stock({ studio }) {
const [rows, setRows] = useState([]);
const [name, setName] = useState('');
const [qty, setQty] = useState('');
const [reorderAt, setReorderAt] = useState('');

async function load() {
const { data } = await supabase.from('stock_items').select('*').eq('studio_id', studio.id).order('name');
setRows(data || []);
}
useEffect(() => { load(); }, [studio]);

async function addItem() {
if (!name) return;
await supabase.from('stock_items').insert({ studio_id: studio.id, name, qty: Number(qty) || 0, reorder_at: Number(reorderAt) || 0 });
setName(''); setQty(''); setReorderAt('');
load();
}

return (
<>
<div className="page-head"><span className="eyebrow">Stock</span><h1>Stock</h1></div>
<div className="inline-form">
<input type="text" placeholder="Item name" value={name} onChange={e => setName(e.target.value)} />
<input type="number" placeholder="Qty on hand" value={qty} onChange={e => setQty(e.target.value)} style={{maxWidth:140}} />
<input type="number" placeholder="Reorder at" value={reorderAt} onChange={e => setReorderAt(e.target.value)} style={{maxWidth:140}} />
<button className="btn btn-solid" onClick={addItem}>Add item</button>
</div>
<table>
<thead><tr><th>Item</th><th>On hand</th><th>Reorder at</th><th>Status</th></tr></thead>
<tbody>
{rows.map(r => (
<tr key={r.id}>
<td>{r.name}</td><td>{r.qty}</td><td>{r.reorder_at}</td>
<td><span className={'tag ' + (r.qty <= r.reorder_at ? 'low' : 'ok')}>{r.qty <= r.reorder_at ? 'Low' : 'OK'}</span></td>
</tr>
))}
{rows.length === 0 && <tr><td colSpan={4}>No stock items yet.</td></tr>}
</tbody>
</table>
</>
);
}

function Support({ studio, session }) {
const CPA_TOPICS = ['Bookkeeping', 'Payroll', 'Tax return', 'Business advice'];
const [tab, setTab] = useState('cpa');
const [name, setName] = useState('');
const [email, setEmail] = useState((session && session.user && session.user.email) || '');
const [phone, setPhone] = useState('');
const [topics, setTopics] = useState([]);
const [message, setMessage] = useState('');
const [urgent, setUrgent] = useState(false);
const [sent, setSent] = useState(false);
const [sending, setSending] = useState(false);

function toggleTopic(t) {
setTopics(topics.includes(t) ? topics.filter(x => x !== t) : [...topics, t]);
}

async function send() {
setSending(true);
const payload = tab === 'cpa'
? { type: 'cpa', topics, message, studioName: studio.name, clientName: name, clientEmail: email, clientPhone: phone }
: { type: 'it', message, urgent, studioName: studio.name, clientName: name, clientEmail: email, clientPhone: phone };
try {
await fetch('/api/send-support', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
} catch (e) {}
setSending(false);
setSent(true);
}

if (sent) {
return (
<>
<div className="page-head"><span className="eyebrow">Support</span><h1>Get help</h1></div>
<div className="settings-card">
<div className="settings-card-head">Request sent!</div>
<p className="sub">We'll get back to you within 1–2 business days.</p>
<button className="btn btn-outline" onClick={() => { setSent(false); setMessage(''); setTopics([]); setUrgent(false); }}>Send another request</button>
</div>
</>
);
}

return (
<>
<div className="page-head"><span className="eyebrow">Support</span><h1>Get help</h1></div>

<div style={{display:'flex', gap:10, marginBottom:16}}>
<button className={'btn ' + (tab === 'cpa' ? 'btn-solid' : 'btn-outline')} onClick={() => setTab('cpa')}>Business support</button>
<button className={'btn ' + (tab === 'it' ? 'btn-solid' : 'btn-outline')} onClick={() => setTab('it')}>IT support</button>
</div>

{tab === 'cpa' && (
<div className="settings-card">
<p className="sub" style={{marginTop:0}}>We can refer you to a registered professional for bookkeeping, payroll, or tax support. Select what you need below.</p>
<div style={{display:'flex', flexWrap:'wrap', gap:10, margin:'12px 0'}}>
{CPA_TOPICS.map(t => (
<label key={t} style={{display:'flex', alignItems:'center', gap:6, fontSize: '0.97rem'}}>
<input type="checkbox" checked={topics.includes(t)} onChange={() => toggleTopic(t)} />{t}
</label>
))}
</div>
<div className="field"><label>Your name</label><input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Sarah Chen" /></div>
<div className="field"><label>Your email</label><input type="email" value={email} onChange={e => setEmail(e.target.value)} /></div>
<div className="field"><label>Your phone</label><input type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="0412 345 678" /></div>
<div className="field"><label>Details (optional)</label><textarea rows="3" value={message} onChange={e => setMessage(e.target.value)} /></div>
<button className="btn btn-solid" style={{opacity: topics.length ? 1 : 0.4}} disabled={!topics.length || sending} onClick={send}>{sending ? 'Sending…' : 'Send Request'}</button>
</div>
)}

{tab === 'it' && (
<div className="settings-card">
<p className="sub" style={{marginTop:0}}>Having trouble with the app? Tell us what's going on and we'll help you sort it out.</p>
<div className="field"><label>Your name</label><input value={name} onChange={e => setName(e.target.value)} /></div>
<div className="field"><label>Your email</label><input type="email" value={email} onChange={e => setEmail(e.target.value)} /></div>
<div className="field"><label>Your phone</label><input type="tel" value={phone} onChange={e => setPhone(e.target.value)} /></div>
<div className="field"><label>What's wrong?</label><textarea rows="4" value={message} onChange={e => setMessage(e.target.value)} /></div>
<label style={{display:'flex', alignItems:'center', gap:6, fontSize: '0.97rem', marginBottom:14}}>
<input type="checkbox" checked={urgent} onChange={e => setUrgent(e.target.checked)} />This is urgent — my studio's operations are affected
</label>
<button className="btn btn-solid" style={{opacity: message ? 1 : 0.4}} disabled={!message || sending} onClick={send}>{sending ? 'Sending…' : 'Send to IT Support →'}</button>
</div>
)}
</>
);
}
