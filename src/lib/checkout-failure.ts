// What a checkout that ended without payment tells us about the payer (pure, unit-tested).
//
// Why: a PromptPay QR is tied to one PaymentIntent attempt. If the customer reloads or the
// attempt is retried, Stripe shows a NEW QR; a banking app that scans an OLD one may send money
// that never lands on this session. When the session then expires, the memory stays pending
// even though the customer believes they paid (memory 95f12380, 31 Dec 2026). We cannot see
// their bank, so we only flag the case: a QR was actually put on screen and the session
// still expired. An admin then checks Stripe / asks for the slip before unlocking.

export type PiLike = {
  status?: string | null;
  payment_method?: string | { type?: string | null } | null;
  payment_method_types?: string[] | null;
  last_payment_error?: {
    payment_method?: { type?: string | null } | null;
    decline_code?: string | null;
    code?: string | null;
    message?: string | null;
  } | null;
};

export type FailureDetail = {
  paymentMethod: string | null;
  qrShown: boolean;
  failureCode: string | null;
  failureMessage: string | null;
};

export function describeFailedPayment(pi: PiLike | null | undefined): FailureDetail {
  if (!pi) return { paymentMethod: null, qrShown: false, failureCode: null, failureMessage: null };
  const err = pi.last_payment_error ?? null;
  // The method the customer actually chose (attached PM), not the session's first allowed type:
  // payment_method_types[0] is 'card' on every session, which hid PromptPay attempts before.
  const attached =
    pi.payment_method && typeof pi.payment_method === 'object'
      ? pi.payment_method.type ?? null
      : null;
  const paymentMethod = err?.payment_method?.type ?? attached ?? pi.payment_method_types?.[0] ?? null;
  const qrShown = (err?.payment_method?.type ?? attached) === 'promptpay';
  return {
    paymentMethod,
    qrShown,
    failureCode: err?.decline_code ?? err?.code ?? null,
    failureMessage: err?.message ?? null,
  };
}
