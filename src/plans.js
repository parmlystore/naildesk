// DRAFT: upgrade pricing for Basic customers. Stripe links to be filled in once
// the A$300 and A$330 payment links exist (needs Leona's Stripe login).
export const UPGRADE_LINKS = { within30: '', after30: '' };

export function upgradeOffer(paidAt, now = new Date()) {
  const days = (now - new Date(paidAt)) / 86400000;
  const early = days <= 30;
  return { price: early ? 300 : 330, link: early ? UPGRADE_LINKS.within30 : UPGRADE_LINKS.after30 };
}
