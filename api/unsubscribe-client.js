// One-click unsubscribe from one studio's reminders. Link: ?s=<studioId>&e=<email>&t=<token>
import { db, esc, clientUnsubToken } from './_lib.js';

export default async function handler(req, res) {
  const { s, e, t } = req.query || {};
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (!s || !e || !t || t !== clientUnsubToken(s, e)) {
    return res.status(400).send('<p style="font-family:sans-serif">This unsubscribe link is not valid. Reply to the email and ask to be removed.</p>');
  }
  await db.from('rebook_optouts').upsert({ studio_id: s, email: String(e).toLowerCase() }, { onConflict: 'studio_id,email', ignoreDuplicates: true });
  const { data: studio } = await db.from('studios').select('name').eq('id', s).maybeSingle();
  return res.status(200).send(`<div style="font-family:sans-serif;max-width:420px;margin:60px auto;text-align:center">
  <h2>You are unsubscribed</h2><p>${esc(studio?.name || 'This studio')} will not send you appointment reminders again.</p></div>`);
}
