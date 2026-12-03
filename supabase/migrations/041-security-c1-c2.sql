-- 041: security C1 + C2 (Mythos review 2026-12-03). Confirmed on prod "Jeep".
-- Rollback: supabase/rollback/041-security-c1-c2.down.sql
--
-- C1 — payment bypass through memories RLS:
--   The owner INSERT/UPDATE policies on `memories` check ownership only, with no
--   column guard. A signed-in user could PostgREST-update their own row to
--   status='active' (free publish, 99 THB bypass) or rewrite paid_at / the
--   stripe_* columns. We keep the owner policies (the browser legitimately edits
--   title/theme/etc.) and add a BEFORE INSERT/UPDATE trigger that pins the
--   payment columns for every non-service_role writer.
--
-- C2 — credit minting through RLS:
--   `user_credits`, `credit_transactions` and `user_profiles` carry owner-scoped
--   INSERT/UPDATE policies, but every write in the app goes through a
--   service-role API route (verified: all writers take getSupabaseServiceClient();
--   no browser code inserts/updates these tables — only SELECT-own). Drop the
--   INSERT/UPDATE policies; service_role bypasses RLS, so server writes are
--   unaffected. SELECT-own stays.

begin;

-- ---------------------------------------------------------------------------
-- C1: pin payment-controlled columns on `memories` to service_role only.
-- ---------------------------------------------------------------------------
-- A writer is "privileged" when PostgREST has switched the DB role to
-- service_role (the service key path), or a direct service_role connection.
-- anon / authenticated writers hit the ELSE branch and have the payment
-- columns forced/preserved regardless of what they submit.
create or replace function public.memories_guard_payment_columns()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  jwt_role text := coalesce(
    current_setting('request.jwt.claims', true)::jsonb ->> 'role', '');
  -- Privileged = the service_role JWT (PostgREST sets request.jwt.claims.role),
  -- OR a direct DB session with no JWT (dashboard SQL / admin) running as an
  -- admin role. A PostgREST request ALWAYS carries a JWT role, so an
  -- authenticated/anon user (jwt_role <> '') can never reach this branch.
  is_service boolean := (jwt_role = 'service_role')
    or (jwt_role = '' and current_user in ('service_role', 'postgres', 'supabase_admin'));
begin
  if is_service then
    return new;  -- server (Stripe webhook / verify / reconcile) may set these
  end if;

  if (tg_op = 'INSERT') then
    -- A client-created memory always starts unpaid; payment fields are server-only.
    new.status := 'pending';
    new.paid_at := null;
    new.stripe_checkout_session_id := null;
    new.stripe_payment_intent_id := null;
  elsif (tg_op = 'UPDATE') then
    -- Preserve whatever the server last set; ignore any client attempt to change it.
    new.status := old.status;
    new.paid_at := old.paid_at;
    new.stripe_checkout_session_id := old.stripe_checkout_session_id;
    new.stripe_payment_intent_id := old.stripe_payment_intent_id;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_memories_guard_payment_columns on public.memories;
create trigger trg_memories_guard_payment_columns
  before insert or update on public.memories
  for each row execute function public.memories_guard_payment_columns();

-- ---------------------------------------------------------------------------
-- C2: drop owner INSERT/UPDATE on the three service-only-written tables.
-- ---------------------------------------------------------------------------
-- user_credits: keep "Users can view own credits" (SELECT). Remove write.
drop policy if exists "Users can insert own credits" on public.user_credits;
drop policy if exists "Users can update own credits" on public.user_credits;

-- credit_transactions: keep "Users can view own transactions" (SELECT). Remove write.
drop policy if exists "Users can insert own transactions" on public.credit_transactions;

-- user_profiles: keep "Users can view own profile" (SELECT). Remove write.
drop policy if exists "Users can insert own profile" on public.user_profiles;
drop policy if exists "Users can update own profile" on public.user_profiles;

commit;
