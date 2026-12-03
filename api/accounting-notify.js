// Emails triggered by actions in the Accounting tab. The caller must be logged in.
// Client actions email Leona; Leona's actions (admin login only) email the client.
import { db, ADMIN_EMAIL, APP_URL, esc, monthName, sendEmail, wrap } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  const { data: u } = await db.auth.getUser(token);
  const user = u?.user;
  if (!user?.email) return res.status(401).json({ error: 'Not signed in' });

  const { kind, month, studioId } = req.body || {};
  try {
    if (kind === 'client_upload' || kind === 'client_message') {
      const { data: studio } = await db.from('studios').select('id,name').eq('owner_email', user.email).maybeSingle();
      if (!studio) return res.status(403).json({ error: 'No studio' });
      const subject = kind === 'client_upload'
        ? `[Accounting] ${studio.name} uploaded ${month ? monthName(month) : 'a statement'}`
        : `[Accounting] New message from ${studio.name}`;
      await sendEmail(ADMIN_EMAIL, subject, wrap(subject, `<p>Open the admin console to review: <a href="${APP_URL}">${APP_URL}</a></p>`));
      return res.status(200).json({ ok: true });
    }

    if (kind === 'admin_reply' || kind === 'admin_result') {
      if (user.email !== ADMIN_EMAIL) return res.status(403).json({ error: 'Forbidden' });
      const { data: studio } = await db.from('studios').select('id,name,owner_email').eq('id', studioId).maybeSingle();
      if (!studio) return res.status(404).json({ error: 'Unknown studio' });
      let subject, body;
      if (kind === 'admin_result') {
        const label = month ? monthName(month) : 'your';
        subject = `Your ${label} reconciliation is ready`;
        body = `<p>Hi ${esc(studio.name)},</p><p>Your reconciled file is ready. Log in to NailDesk, open <strong>Accounting</strong>, and download it.</p><p><a href="${APP_URL}">${APP_URL}</a></p><p style="color:#9C8E84;font-size:12px">Bookkeeping only. This is not tax, GST or BAS advice.</p>`;
        await db.from('accounting_messages').insert({
          studio_id: studio.id, sender: 'system',
          body: `Your ${label} reconciliation is ready. You can download the file above.`,
        });
      } else {
        subject = 'New reply about your reconciliation';
        body = `<p>Hi ${esc(studio.name)},</p><p>You have a new reply in your Accounting messages. Log in to read it.</p><p><a href="${APP_URL}">${APP_URL}</a></p>`;
      }
      await sendEmail(studio.owner_email, subject, wrap(subject, body));
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: 'Unknown kind' });
  } catch (e) {
    console.error('accounting-notify', e);
    return res.status(500).json({ error: 'Email failed' });
  }
}
