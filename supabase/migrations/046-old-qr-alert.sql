-- 046: "may have paid an old PromptPay QR" alert (boss 2027-01-01). Additive only.
-- Rollback: supabase/rollback/046-old-qr-alert.down.sql
--
-- The webhook now records whether the expired checkout had a PromptPay QR on screen
-- (qr_shown). The view lists memories that are STILL unpaid after such an expiry, so an
-- admin checks Stripe / asks the customer for the slip before unlocking (never auto-unlock).

begin;

alter table public.checkout_failures
  add column if not exists qr_shown boolean not null default false;

create or replace view public.memories_maybe_paid_old_qr
with (security_invoker = true) as
select distinct on (m.id)
  m.id            as memory_id,
  m.user_id,
  m.status,
  f.checkout_session_id,
  f.session_created_at,
  f.created_at    as expired_at
from public.checkout_failures f
join public.memories m on m.id = f.memory_id
where f.outcome = 'expired'
  and f.qr_shown
  and f.purchase_type = 'memory'
  and m.paid_at is null
order by m.id, f.created_at desc;

-- Admin-only: service role reads it; no anon/authenticated access.
revoke all on public.memories_maybe_paid_old_qr from anon, authenticated;

commit;
