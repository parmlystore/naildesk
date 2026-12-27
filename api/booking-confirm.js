// Sends the booking confirmation to the client, and a "new booking" note to the studio owner.
// Called by the booking page right after the appointment is saved. Sends once per booking.
import { db, esc, sendEmail, wrap, claim, APP_URL } from './_lib.js';

const niceDate = iso => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { reference, email } = req.body || {};
  const ref = String(reference || '').trim().toUpperCase();
  const { data: a } = await db.from('appointments').select('*').eq('reference', ref).maybeSingle();
  // Must match the email used, be an online booking, and be brand new.
  if (!a || a.source !== 'online' || String(a.client_email || '').trim().toLowerCase() !== String(email || '').trim().toLowerCase()
    || Date.now() - new Date(a.created_at).getTime() > 20 * 60000) return res.status(404).json({ error: 'Not found' });
  if (!(await claim(a.studio_id, 'booking_confirm', ref))) return res.status(200).json({ ok: true, already: true });

  const [{ data: studio }, { data: bs }, { data: svc }] = await Promise.all([
    db.from('studios').select('name,owner_email,booking_slug,address').eq('id', a.studio_id).maybeSingle(),
    db.from('booking_settings').select('*').eq('studio_id', a.studio_id).maybeSingle(),
    a.service_id ? db.from('services').select('deposit_info').eq('id', a.service_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (!studio) return res.status(404).json({ error: 'Not found' });

  const when = `${niceDate(a.appointment_date)} at ${a.appointment_time.slice(0, 5)}`;
  let deposit = '';
  if (svc?.deposit_info) {
    deposit = `<p><strong>Deposit:</strong> ${esc(svc.deposit_info)}<br>Please use your name or reference <strong>${esc(a.reference)}</strong> as the payment reference.</p>`;
  } else if (bs?.require_deposit && Number(bs.deposit_amount) > 0) {
    deposit = `<p><strong>Deposit of $${esc(Number(bs.deposit_amount).toFixed(0))} requested.</strong><br>${bs.bank_account_name ? 'Account name: ' + esc(bs.bank_account_name) + '<br>' : ''}${bs.bank_bsb ? 'BSB: ' + esc(bs.bank_bsb) + '<br>' : ''}${bs.bank_account_number ? 'Account no: ' + esc(bs.bank_account_number) + '<br>' : ''}Reference: <strong>${esc(a.reference)}</strong></p>`;
  }
  const note = bs?.custom_message ? `<p>${esc(bs.custom_message)}</p>` : '';
  const manage = `${APP_URL}/manage?ref=${encodeURIComponent(a.reference)}&e=${encodeURIComponent(a.client_email)}`;
  const body = `<p>Hi ${esc(a.client_name)},</p>
    <p>Your booking is confirmed.</p>
    <p><strong>${esc(a.service_name)}</strong><br>${esc(when)}<br>${esc(studio.name)}</p>${studio.address ? `<p><strong>Address:</strong><br>${esc(studio.address).replace(/\n/g, '<br>')}</p>` : ''}
    <p>Booking reference: <strong>${esc(a.reference)}</strong></p>${deposit}${note}
    <p>To cancel or change your booking, <a href="${manage}">use this link</a>.</p>`;

  const out = { client: false, owner: false };
  try {
    await sendEmail(a.client_email, `Booking confirmed: ${a.service_name}, ${niceDate(a.appointment_date)}`, wrap('Booking confirmed', body),
      { from: `${studio.name} <hello@naildesk.shop>`, replyTo: studio.owner_email || undefined });
    out.client = true;
  } catch (e) { console.error('booking-confirm client', e.message); }
  try {
    if (studio.owner_email) {
      await sendEmail(studio.owner_email, `New booking: ${a.client_name}, ${niceDate(a.appointment_date)} ${a.appointment_time.slice(0, 5)}`,
        wrap('New booking', `<p><strong>${esc(a.client_name)}</strong> booked <strong>${esc(a.service_name)}</strong>.</p><p>${esc(when)}<br>Phone: ${esc(a.client_phone || '-')}<br>Email: ${esc(a.client_email)}<br>Reference: ${esc(a.reference)}</p>`));
      out.owner = true;
    }
  } catch (e) { console.error('booking-confirm owner', e.message); }
  return res.status(200).json({ ok: true, ...out });
}
