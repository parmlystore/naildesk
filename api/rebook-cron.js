// Daily job: send each studio's clients one "time for your next appointment" email
// about a month after the client was added. Runs with the other crons (CRON_SECRET).
// Only clients added 30 to 37 days ago are picked up, so switching this on never
// emails a studio's whole old client list at once.
import { db, sendEmail, renderRebook } from './_lib.js';

const DAY = 86400000;
const MAX_PER_STUDIO = 50;

export default async function handler(req, res) {
  if (process.env.CRON_SECRET && req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const now = Date.now();
  const from = new Date(now - 37 * DAY).toISOString();
  const to = new Date(now - 30 * DAY).toISOString();
  const log = { sent: 0, skipped: 0, errors: [] };

  const { data: studios } = await db.from('studios')
    .select('id,name,owner_email,address,booking_slug,rebook_enabled,rebook_subject,rebook_body')
    .eq('unlocked', true).neq('rebook_enabled', false);

  for (const s of studios || []) {
    const { data: clients } = await db.from('clients').select('id,name,email')
      .eq('studio_id', s.id).is('rebook_sent_at', null).neq('rebook_optout', true)
      .not('email', 'is', null).gte('created_at', from).lte('created_at', to).limit(MAX_PER_STUDIO);
    for (const c of clients || []) {
      if (!/^\S+@\S+\.\S+$/.test(c.email || '')) { log.skipped++; continue; }
      try {
        // Mark first, so a failed run can never send the same client twice.
        const { data: claimed } = await db.from('clients').update({ rebook_sent_at: new Date().toISOString() })
          .eq('id', c.id).is('rebook_sent_at', null).select('id');
        if (!claimed?.length) continue;
        const { subject, html } = renderRebook(s, c);
        const safeName = String(s.name).replace(/["<>,;]/g, '');
        await sendEmail(c.email, subject, html, { from: `${safeName} via NailDesk <hello@naildesk.shop>`, replyTo: s.owner_email });
        log.sent++;
      } catch (e) { log.errors.push(`${c.id}: ${e.message}`); }
    }
  }
  return res.status(200).json(log);
}
