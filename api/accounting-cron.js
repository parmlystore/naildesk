// Daily job (runs 22:00 UTC = 08:00/09:00 Sydney). Vercel cron calls it with
// "Authorization: Bearer $CRON_SECRET" (set CRON_SECRET in Vercel).
//  1st of month: create last month's period, post an inbox message, send reminder email.
//  8th: one gentle nudge if the statement is still missing.
//  30 and 7 days before the A$110 discount ends: service email (not marketing).
//  After 'delete_after': remove uploaded files from storage.
import { db, esc, sydneyToday, monthName, addDays, claim, sendEmail, wrap, APP_URL } from './_lib.js';

function prevMonthFirst(today) {
  const [y, m] = today.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1));
  return d.toISOString().slice(0, 10);
}

export default async function handler(req, res) {
  if (process.env.CRON_SECRET && req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const today = sydneyToday();
  const day = Number(today.slice(8, 10));
  const log = { today, reminders: 0, nudges: 0, discount: 0, deleted: 0, errors: [] };

  const { data: studios } = await db.from('studios')
    .select('id,name,owner_email,accounting_addon,accounting_discount_ends').eq('accounting_addon', true);

  for (const s of studios || []) {
    try {
      const month = prevMonthFirst(today);
      const label = monthName(month);

      if (day === 1 && await claim(s.id, 'monthly_due', month)) {
        await db.from('accounting_periods').upsert({ studio_id: s.id, month, status: 'due' }, { onConflict: 'studio_id,month', ignoreDuplicates: true });
        await db.from('accounting_messages').insert({
          studio_id: s.id, sender: 'system',
          body: `Hi! Please upload your ${label} bank statement (CSV or PDF) in this tab. We reply within 5 business days of receiving a complete statement.`,
        });
        await sendEmail(s.owner_email, `Please upload your ${label} bank statement`, wrap(`Your ${label} statement`,
          `<p>Hi ${esc(s.name)},</p><p>It's the start of the month. Please log in and upload your ${esc(label)} bank statement (CSV or PDF) in the <strong>Accounting</strong> tab.</p><p><a href="${APP_URL}">${APP_URL}</a></p>`));
        log.reminders++;
      }

      if (day === 8) {
        const { data: p } = await db.from('accounting_periods').select('status').eq('studio_id', s.id).eq('month', month).maybeSingle();
        if (p && p.status === 'due' && await claim(s.id, 'nudge', month)) {
          await sendEmail(s.owner_email, `Reminder: ${label} statement`, wrap('Still waiting for your statement',
            `<p>Hi ${esc(s.name)},</p><p>We haven't received your ${esc(label)} statement yet. Upload it in the <strong>Accounting</strong> tab when you can.</p><p><a href="${APP_URL}">${APP_URL}</a></p>`));
          log.nudges++;
        }
      }

      const end = s.accounting_discount_ends;
      if (end) {
        for (const n of [30, 7]) {
          if (addDays(today, n) === end && await claim(s.id, `discount_${n}d`, end)) {
            await sendEmail(s.owner_email, `Your A$110 reconciliation price ends in ${n} days`, wrap('Your discount is ending',
              `<p>Hi ${esc(s.name)},</p><p>Your NailDesk reconciliation price of A$110 a month ends on ${esc(end)}. After that the standard price of A$150 a month applies.</p><p>Questions? Reply to this email.</p>`));
            log.discount++;
          }
        }
      }
    } catch (e) { log.errors.push(`${s.id}: ${e.message}`); }
  }

  // Delete files past retention
  try {
    const { data: due } = await db.from('accounting_periods').select('id,studio_id')
      .lte('delete_after', today).eq('files_deleted', false);
    for (const p of due || []) {
      const { data: files } = await db.from('accounting_files').select('id,path').eq('period_id', p.id);
      const paths = (files || []).map(f => f.path);
      if (paths.length) await db.storage.from('accounting').remove(paths);
      await db.from('accounting_files').delete().eq('period_id', p.id);
      await db.from('accounting_periods').update({ files_deleted: true }).eq('id', p.id);
      log.deleted++;
    }
  } catch (e) { log.errors.push('delete: ' + e.message); }

  console.log('accounting-cron', JSON.stringify(log));
  return res.status(200).json(log);
}
