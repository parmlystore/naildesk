// Daily job: email the registered address 90 days before a studio's 5-year access period ends.
// Access runs for 5 years from paid_at. Studios without paid_at (free pilot or test accounts) are skipped.
// Each studio is emailed once (claim() records it in notices_sent). Service email, not marketing.
// The wording below is a template: finalise it before the first notice is due (earliest is years away).
import { db, sydneyToday, addDays, claim, sendEmail, wrap, esc, APP_URL } from './_lib.js';

const ACCESS_YEARS = 5;
const NOTICE_DAYS = 90;

// The date access ends: 5 years after the purchase, as YYYY-MM-DD in Sydney time.
export function accessEnds(paidAtIso) {
  const sydney = new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(paidAtIso));
  const [y, m, d] = sydney.split('-').map(Number);
  return `${y + ACCESS_YEARS}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function niceDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export default async function handler(req, res) {
  if (process.env.CRON_SECRET && req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const today = sydneyToday();
  const log = { today, sent: 0, skipped: 0, errors: [] };

  // Anyone whose end date is within the next 90 days (and has not passed yet) is due.
  const { data: studios } = await db.from('studios')
    .select('id,name,owner_email,paid_at').eq('unlocked', true).not('paid_at', 'is', null);

  for (const s of studios || []) {
    try {
      const ends = accessEnds(s.paid_at);
      if (ends <= today || ends > addDays(today, NOTICE_DAYS)) { log.skipped++; continue; }
      if (!s.owner_email) { log.skipped++; continue; }
      if (!(await claim(s.id, 'renewal_notice', ends))) continue;
      await sendEmail(s.owner_email, `Your NailDesk access ends on ${niceDate(ends)}`, wrap('Your access period is ending',
        `<p>Hi ${esc(s.name)},</p>
         <p>Your NailDesk access period ends on <strong>${esc(niceDate(ends))}</strong>. We are writing 90 days ahead so you have time to decide.</p>
         <p>To renew, or to ask about renewal, reply to this email or write to account@ollieconsult.com.</p>
         <p>You can export your data and leave at any time. If you do not renew, your account becomes read-only for 90 days after the end date and then closes.</p>
         <p><a href="${APP_URL}">${APP_URL}</a></p>`));
      log.sent++;
    } catch (e) { log.errors.push(`${s.id}: ${e.message}`); }
  }
  return res.status(200).json(log);
}
