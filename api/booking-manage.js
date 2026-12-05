// Client self-service: look up, cancel or reschedule a booking with reference + email.
// The rules (cut-off hours, late cancellation, reschedule) come from the studio's settings
// and are enforced here, never in the browser.
import { db, esc, sendEmail, wrap } from './_lib.js';

const DEFAULTS = { cancel_cutoff_hours: 24, late_cancel_rule: 'fee_kept', reschedule_rule: 'free_before_cutoff' };

// Epoch ms for a local date + time in the studio's timezone.
function zonedEpoch(dateStr, timeStr, tz) {
  const t = timeStr.slice(0, 5);
  const guess = Date.parse(`${dateStr}T${t}:00Z`);
  const part = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(new Date(guess)).find(p => p.type === 'timeZoneName')?.value || 'GMT';
  const m = part.match(/GMT([+-])(\d{2}):(\d{2})/);
  const off = m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0;
  return guess - off * 60000;
}

async function find(ref, email) {
  const { data: a } = await db.from('appointments').select('*').eq('reference', String(ref || '').trim().toUpperCase()).maybeSingle();
  if (!a || String(a.client_email || '').trim().toLowerCase() !== String(email || '').trim().toLowerCase()) return null;
  const [{ data: studio }, { data: bs }] = await Promise.all([
    db.from('studios').select('id,name,owner_email,booking_slug,timezone').eq('id', a.studio_id).maybeSingle(),
    db.from('booking_settings').select('cancel_cutoff_hours,late_cancel_rule,reschedule_rule').eq('studio_id', a.studio_id).maybeSingle(),
  ]);
  const policy = { ...DEFAULTS, ...Object.fromEntries(Object.entries(bs || {}).filter(([, v]) => v != null)) };
  const start = zonedEpoch(a.appointment_date, a.appointment_time, studio?.timezone || 'Australia/Sydney');
  const hoursLeft = (start - Date.now()) / 3600000;
  return { a, studio, policy, hoursLeft, late: hoursLeft < policy.cancel_cutoff_hours, past: hoursLeft <= 0 };
}

function view({ a, studio, policy, hoursLeft, late, past }) {
  return {
    reference: a.reference, service: a.service_name, date: a.appointment_date, time: a.appointment_time.slice(0, 5),
    name: a.client_name, phone: a.client_phone, email: a.client_email, status: a.status,
    depositPaid: !!a.deposit_paid, studio: { name: studio.name, slug: studio.booking_slug },
    policy, late, canChange: a.status === 'confirmed' && !past,
  };
}

async function notify(studio, subject, body) {
  try { await sendEmail(studio.owner_email, subject, wrap(subject, body)); } catch (e) { /* best effort */ }
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { action, ref, email, newRef } = req.body || {};
  const f = await find(ref, email);
  if (!f) return res.status(404).json({ error: 'We could not find that booking. Check the reference and email.' });
  const { a, studio, policy } = f;

  if (action === 'lookup') return res.status(200).json(view(f));
  if (a.status !== 'confirmed' || f.past) return res.status(400).json({ error: 'This booking can no longer be changed.' });

  if (action === 'cancel') {
    const late = f.late && policy.late_cancel_rule === 'fee_kept';
    await db.from('appointments').update({ status: 'cancelled', cancelled_at: new Date().toISOString(), late_cancel: late }).eq('id', a.id);
    await notify(studio, `Cancelled: ${a.client_name}, ${a.appointment_date} ${a.appointment_time.slice(0, 5)}`,
      `<p><strong>${esc(a.client_name)}</strong> cancelled ${esc(a.service_name)} on ${esc(a.appointment_date)} at ${esc(a.appointment_time.slice(0, 5))}.</p>
       <p>${late ? 'This is inside your cancellation window, so the deposit or booking fee is kept' : 'This is within your free cancellation period'}${a.deposit_paid && !late ? ', so a paid deposit is due back to the client' : ''}.</p>`);
    return res.status(200).json({ ok: true, late, refundDue: !!a.deposit_paid && !late });
  }

  if (action === 'reschedule_done') {
    // The new booking was already created on the booking page. Close the old one.
    const { data: n } = await db.from('appointments').select('id,studio_id,client_email,reference,appointment_date,appointment_time').eq('reference', String(newRef || '').toUpperCase()).maybeSingle();
    if (!n || n.studio_id !== a.studio_id || String(n.client_email || '').toLowerCase() !== String(email).trim().toLowerCase()) return res.status(400).json({ error: 'New booking not found.' });
    const late = f.late && policy.reschedule_rule === 'free_before_cutoff' && policy.late_cancel_rule === 'fee_kept';
    await db.from('appointments').update({ status: 'cancelled', cancelled_at: new Date().toISOString(), late_cancel: late }).eq('id', a.id);
    await db.from('appointments').update({ rescheduled_from: a.reference, deposit_paid: !late && !!a.deposit_paid }).eq('id', n.id);
    await notify(studio, `Rescheduled: ${a.client_name}`,
      `<p><strong>${esc(a.client_name)}</strong> moved ${esc(a.service_name)} from ${esc(a.appointment_date)} ${esc(a.appointment_time.slice(0, 5))} to ${esc(n.appointment_date)} ${esc(n.appointment_time.slice(0, 5))}.</p>
       <p>${late ? 'This was inside your cancellation window, so the first deposit is kept and a new one is needed.' : 'No fee. Any paid deposit carries over to the new booking.'}</p>`);
    return res.status(200).json({ ok: true, late });
  }
  return res.status(400).json({ error: 'Unknown action' });
}
