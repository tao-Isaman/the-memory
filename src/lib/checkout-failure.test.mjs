// Unit tests for src/lib/checkout-failure.ts (old-QR alert signal).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeFailedPayment } from './checkout-failure.ts';

test('no PaymentIntent (QR never requested) -> nothing shown', () => {
  assert.deepEqual(describeFailedPayment(null), {
    paymentMethod: null, qrShown: false, failureCode: null, failureMessage: null,
  });
});

test('canceled PI with an attached PromptPay method -> QR was on screen', () => {
  const d = describeFailedPayment({
    status: 'canceled',
    payment_method: { type: 'promptpay' },
    payment_method_types: ['card', 'promptpay'],
  });
  assert.equal(d.paymentMethod, 'promptpay');
  assert.equal(d.qrShown, true);
});

test('session default types alone never count as a QR (the old "card" mislabel)', () => {
  const d = describeFailedPayment({ status: 'canceled', payment_method: null, payment_method_types: ['card', 'promptpay'] });
  assert.equal(d.paymentMethod, 'card');
  assert.equal(d.qrShown, false);
});

test('unexpanded payment_method id string -> no guess', () => {
  const d = describeFailedPayment({ payment_method: 'pm_123', payment_method_types: ['promptpay'] });
  assert.equal(d.qrShown, false);
});

test('card decline keeps its code and is not a QR case', () => {
  const d = describeFailedPayment({
    payment_method: { type: 'card' },
    last_payment_error: { payment_method: { type: 'card' }, decline_code: 'insufficient_funds', message: 'declined' },
  });
  assert.deepEqual(d, { paymentMethod: 'card', qrShown: false, failureCode: 'insufficient_funds', failureMessage: 'declined' });
});
