-- 045: UTM attribution (Option B, xmas26 campaign). Additive + nullable — the existing
-- payment flow is unchanged (a memory with no UTM pays and activates exactly as before).
-- Rollback: supabase/rollback/045-utm-attribution.down.sql
--
-- First-touch UTM is captured client-side (localStorage), carried through the Stripe
-- Checkout session metadata, and written here by the payment webhook / reconcile cron
-- (service role) when a memory is activated. No new personal data — UTM tags only.

begin;

alter table public.memories
  add column if not exists utm_source   text,
  add column if not exists utm_medium   text,
  add column if not exists utm_campaign text,
  add column if not exists utm_content  text;

-- cost-per-paid is grouped by campaign+source over paid_at; a partial index on paid rows
-- keeps that report cheap without touching the hot create/pay path.
create index if not exists memories_utm_paid_idx
  on public.memories (utm_campaign, utm_source, paid_at)
  where paid_at is not null;

commit;
