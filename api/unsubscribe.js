// One-click unsubscribe from marketing emails. Link: /api/unsubscribe?s=<studioId>&t=<token>
import { db, esc, unsubToken } from './_lib.js';

export default async function handler(req, res) {
  const { s, t } = req.query || {};
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (!s || !t || t !== unsubToken(s)) {
    return res.status(400).send('<p style="font-family:sans-serif">This unsubscribe link is not valid. Email account@ollieconsult.com and we will remove you.</p>');
  }
  const { data: studio } = await db.from('studios').select('id,name').eq('id', s).maybeSingle();
  if (studio) {
    await db.from('consents').insert({ studio_id: s, kind: 'marketing', granted: false, version: 'unsubscribe-link' });
    await db.from('studios').update({ marketing_unsubscribed: true }).eq('id', s);
  }
  return res.status(200).send(`<div style="font-family:sans-serif;max-width:420px;margin:60px auto;text-align:center">
  <h2>You are unsubscribed</h2><p>${esc(studio?.name || '')} will no longer receive news and offers. You will still get service emails about your account.</p></div>`);
}
