begin;
drop view if exists public.memories_maybe_paid_old_qr;
alter table public.checkout_failures drop column if exists qr_shown;
commit;
