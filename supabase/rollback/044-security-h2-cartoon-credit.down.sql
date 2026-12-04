-- Rollback for 044-security-h2-cartoon-credit.sql.
-- WARNING: re-opens H2 only if the OLD TS (read-then-update deduct + unconditional refund)
-- is also restored. The new RPCs are simply dropped here. The `refund_of` column is kept
-- by default because existing refund rows reference it; set DROP_COLUMN below to also drop
-- it (safe only if no rows use it).

begin;

drop function if exists public.refund_cartoon_credit(uuid, int, uuid);
drop function if exists public.deduct_cartoon_credit(uuid, int);

drop index if exists public.credit_transactions_refund_of_uniq;

-- To fully revert the schema (only if no refund rows reference it), uncomment:
-- alter table public.credit_transactions drop column if exists refund_of;

commit;
