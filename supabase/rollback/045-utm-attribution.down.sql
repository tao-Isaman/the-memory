-- Rollback for 045-utm-attribution.sql. Drops the attribution columns + index.
-- Safe: these columns are written only by the payment webhook / reconcile cron and read
-- only by the cost-per-paid report; no create/pay code path depends on them.

begin;

drop index if exists public.memories_utm_paid_idx;

alter table public.memories
  drop column if exists utm_source,
  drop column if exists utm_medium,
  drop column if exists utm_campaign,
  drop column if exists utm_content;

commit;
