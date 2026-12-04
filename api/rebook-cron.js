// Daily job: email a studio's online clients "time for your next appointment" a
// preset number of days after their last visit (default 30). Only clients who
// ticked the marketing box on the booking page, who have not unsubscribed and
// who have no later booking are emailed. Each appointment is emailed at most once.
import { db, sydneyToday, addDays, claim, sendEmail, renderRebook } from './_lib.js';

const MAX_PER_STUDIO = 50;

export default async function handler(req, res) {
  if (process.env.CRON_SECRET && req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const today = sydneyToday();
  const log = { sent: 0, skipped: 0, errors: [] };

  const { data: studios } = await db.from('studios')
    .select('id,name,owner_email,address,booking_slug,rebook_enabled,rebook_days,rebook_subject,rebook_body')
    .eq('unlocked', true).neq('rebook_enabled', false);

  for (const s of studios || []) {
    const days = s.rebook_days || 30;
    // A 3-day window so one missed run never loses a client; claim() stops repeats.
    const { data: appts } = await db.from('appointments')
      .select('id,client_name,client_email,appointment_date')
      .eq('studio_id', s.id).eq('client_marketing_ok', true).neq('status', 'cancelled')
      .gte('appointment_date', addDays(today, -days - 3)).lte('appointment_date', addDays(today, -days))
      .not('client_email', 'is', null).limit(MAX_PER_STUDIO);
    let sentHere = 0;
    for (const a of appts || []) {
      const email = String(a.client_email).trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(email)) { log.skipped++; continue; }
      try {
        const { data: out } = await db.from('rebook_optouts').select('email').eq('studio_id', s.id).eq('email', email).maybeSingle();
        if (out) { log.skipped++; continue; }
        const { data: later } = await db.from('appointments').select('id').eq('studio_id', s.id).ilike('client_email', email)
          .neq('status', 'cancelled').gt('appointment_date', a.appointment_date).limit(1);
        if (later?.length) { log.skipped++; continue; }
        if (!(await claim(s.id, 'rebook', a.id))) continue;
        const { subject, html } = renderRebook(s, { name: a.client_name, email });
        const safeName = String(s.name).replace(/["<>,;]/g, '');
        await sendEmail(email, subject, html, { from: `${safeName} via NailDesk <hello@naildesk.shop>`, replyTo: s.owner_email });
        log.sent++; if (++sentHere >= MAX_PER_STUDIO) break;
      } catch (e) { log.errors.push(`${a.id}: ${e.message}`); }
    }
  }
  return res.status(200).json(log);
}
