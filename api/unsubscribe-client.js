// One-click unsubscribe for a studio's client. Link: /api/unsubscribe-client?c=<clientId>&t=<token>
import { db, esc, clientUnsubToken } from './_lib.js';

export default async function handler(req, res) {
  const { c, t } = req.query || {};
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (!c || !t || t !== clientUnsubToken(c)) {
    return res.status(400).send('<p style="font-family:sans-serif">This unsubscribe link is not valid. Reply to the email and ask to be removed.</p>');
  }
  const { data: client } = await db.from('clients').update({ rebook_optout: true }).eq('id', c).select('studio_id').maybeSingle();
  let name = '';
  if (client) { const { data: s } = await db.from('studios').select('name').eq('id', client.studio_id).maybeSingle(); name = s?.name || ''; }
  return res.status(200).send(`<div style="font-family:sans-serif;max-width:420px;margin:60px auto;text-align:center">
  <h2>You are unsubscribed</h2><p>${esc(name)} will not send you appointment reminders again.</p></div>`);
}
