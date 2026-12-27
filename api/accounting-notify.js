// Emails triggered by actions in the Bookkeeping tab. The caller must be logged in.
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
      const { data: studio } = await db.from('studios').select('id,name,owner_email,owner_phone').eq('owner_email', user.email).maybeSingle();
      if (!studio) return res.status(403).json({ error: 'No studio' });
      // Contact name, if they filled in the onboarding form.
      const { data: ob } = await db.from('onboarding_submissions').select('owner_name,owner_phone').eq('owner_email', user.email).order('created_at', { ascending: false }).limit(1).maybeSingle();
      const contact = ob?.owner_name || '';
      const phone = ob?.owner_phone || studio.owner_phone || '';
      let detail = '';
      if (kind === 'client_message') {
        const { data: last } = await db.from('accounting_messages').select('body').eq('studio_id', studio.id).eq('sender', 'client').order('created_at', { ascending: false }).limit(1).maybeSingle();
        if (last?.body) detail = `<p style="background:#F7F1E5;border-radius:8px;padding:12px 14px;margin:14px 0"><strong>Their message:</strong><br>${esc(last.body).replace(/\n/g, '<br>')}</p>`;
      }
      let links = '';
      if (kind === 'client_upload' && month) {
        const { data: per } = await db.from('accounting_periods').select('id').eq('studio_id', studio.id).eq('month', month).maybeSingle();
        const { data: fl } = per ? await db.from('accounting_files').select('path,filename').eq('period_id', per.id).eq('kind', 'statement').order('created_at', { ascending: false }).limit(5) : { data: [] };
        const items = [];
        for (const f of fl || []) {
          const { data: u } = await db.storage.from('accounting').createSignedUrl(f.path, 7 * 86400);
          if (u?.signedUrl) items.push(`<li><a href="${u.signedUrl}">${esc(f.filename)}</a></li>`);
        }
        if (items.length) links = `<p><strong>Statement files (download links, valid for 7 days):</strong></p><ul>${items.join('')}</ul>`;
      }
      const what = kind === 'client_upload' ? `uploaded their ${month ? monthName(month) : ''} statement` : 'sent you a message';
      const subject = kind === 'client_upload'
        ? `[Bookkeeping] ${studio.name} uploaded ${month ? monthName(month) : 'a statement'}`
        : `[Bookkeeping] ${studio.name} sent a message`;
      const info = `<p><strong>${esc(studio.name)}</strong> ${what}.</p>
        <p>Studio: <strong>${esc(studio.name)}</strong><br>${contact ? 'Contact: ' + esc(contact) + '<br>' : ''}Email: <a href="mailto:${esc(studio.owner_email)}">${esc(studio.owner_email)}</a>${phone ? '<br>Phone: ' + esc(phone) : ''}</p>${detail}${links}
        <p>To reply or send the finished file: sign in at <a href="${APP_URL}/login">${APP_URL}/login</a> with ${esc(ADMIN_EMAIL)}. You will see the admin console. You can also reply to this client directly at ${esc(studio.owner_email)}.</p>`;
      await sendEmail(ADMIN_EMAIL, subject, wrap(subject, info), { replyTo: studio.owner_email });
      return res.status(200).json({ ok: true });
    }

    if (kind === 'admin_reply' || kind === 'admin_result') {
      if (user.email !== ADMIN_EMAIL) return res.status(403).json({ error: 'Forbidden' });
      const { data: studio } = await db.from('studios').select('id,name,owner_email').eq('id', studioId).maybeSingle();
      if (!studio) return res.status(404).json({ error: 'Unknown studio' });
      let subject, body;
      if (kind === 'admin_result') {
        const label = month ? monthName(month) : 'your';
        subject = `Your ${label} bookkeeping is ready`;
        body = `<p>Hi ${esc(studio.name)},</p><p>Your bookkeeping file is ready. Log in to NailDesk, open <strong>Bookkeeping</strong>, and download it.</p><p><a href="${APP_URL}/login">${APP_URL}/login</a></p><p style="color:#9C8E84;font-size:12px">Bookkeeping only. This is not tax, GST or BAS advice.</p>`;
        await db.from('accounting_messages').insert({
          studio_id: studio.id, sender: 'system',
          body: `Your ${label} bookkeeping is ready. You can download the file above.`,
        });
      } else {
        subject = 'New reply about your bookkeeping';
        body = `<p>Hi ${esc(studio.name)},</p><p>You have a new reply in your Bookkeeping messages. Log in to read it.</p><p><a href="${APP_URL}/login">${APP_URL}/login</a></p>`;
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
