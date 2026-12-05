// Cancellation and rescheduling wording, built from the studio's settings.
// Used on the booking page, the confirmation screen and the manage page.
export const DEFAULT_POLICY = { cancel_cutoff_hours: 24, late_cancel_rule: 'fee_kept', reschedule_rule: 'free_before_cutoff' };

export function policyOf(settings) {
  return { ...DEFAULT_POLICY, ...Object.fromEntries(Object.entries(settings || {}).filter(([k, v]) => k in DEFAULT_POLICY && v != null)) };
}

export function policyLines(settings) {
  const p = policyOf(settings);
  const h = p.cancel_cutoff_hours;
  const hours = h === 1 ? '1 hour' : `${h} hours`;
  const cancel = p.late_cancel_rule === 'free'
    ? 'You can cancel for free at any time.'
    : `You can cancel for free up to ${hours} before your appointment. After that, your deposit or booking fee is not refundable.`;
  const resched = p.reschedule_rule === 'always_free'
    ? 'Rescheduling is always free.'
    : `Rescheduling is free up to ${hours} before your appointment. After that it counts as a late cancellation.`;
  return [cancel, resched];
}
