-- 046: "จ่ายแล้วแต่ยังไม่ปลดล็อก?" — a customer whose memory is still pending after paying
-- attaches the bank slip. NOT applied yet: Zerem backs up and applies after review.
-- Rollback: supabase/rollback/046-payment-reports.down.sql
--
-- Flow (src/app/api/payment/report/route.ts, service role): Stripe is asked first; if any
-- Checkout Session of the memory is paid the memory is activated on the spot and no row is
-- written. Only an unconfirmed payment becomes a row here + a slip in the private bucket,
-- and the admin sees it at /admin/payment-reports.

begin;

create table if not exists public.payment_reports (
  id           uuid primary key default gen_random_uuid(),
  memory_id    uuid not null references public.memories(id) on delete cascade,
  user_id      uuid not null references auth.users(id) on delete cascade,
  slip_path    text not null,                       -- object path in bucket payment-slips
  -- open = รอตรวจ, unlocked = ปลดล็อกแล้ว, not_found = ไม่พบยอด (set by an admin)
  status       text not null default 'open' check (status in ('open', 'unlocked', 'not_found')),
  stripe_check jsonb not null default '{}'::jsonb,  -- what Stripe said when the report came in
  admin_note   text,
  created_at   timestamptz not null default now(),
  resolved_at  timestamptz
);

-- One open report per memory: a second press while one is open is answered "already reported".
create unique index if not exists payment_reports_one_open_per_memory
  on public.payment_reports (memory_id) where status = 'open';
create index if not exists payment_reports_status_created_idx
  on public.payment_reports (status, created_at desc);

alter table public.payment_reports enable row level security;

-- Supabase grants new tables to anon/authenticated by default: take that back, then grant
-- only what the policies below allow. The server (service role) does everything else.
revoke all on public.payment_reports from anon, authenticated;
grant select, insert on public.payment_reports to authenticated;
grant all on public.payment_reports to service_role;

drop policy if exists payment_reports_owner_select on public.payment_reports;
create policy payment_reports_owner_select on public.payment_reports
  for select to authenticated
  using (user_id = (select auth.uid()));

-- Owner may file a report only for their own memory, only as 'open', with no admin fields.
drop policy if exists payment_reports_owner_insert on public.payment_reports;
create policy payment_reports_owner_insert on public.payment_reports
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and status = 'open'
    and resolved_at is null
    and admin_note is null
    and exists (
      select 1 from public.memories m
      where m.id = memory_id and m.user_id = (select auth.uid())
    )
  );

-- Private bucket: 5 MB, images only. No storage.objects policies on purpose — only the
-- server (service role) uploads and reads slips; the browser gets them through the API.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-slips', 'payment-slips', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

commit;
