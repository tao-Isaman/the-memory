-- 044: security H2 — cartoon credit race + credit minting via refund.
-- Apply AFTER 043. Rollback: supabase/rollback/044-security-h2-cartoon-credit.down.sql
--
-- H2 — the cartoon deduct read the balance, then UPDATE ... WHERE balance = <read value>
--      ("optimistic lock"), but a zero-row update was NOT treated as failure, so N
--      concurrent POST /api/cartoon/generate all "succeeded" for one deduction. And the
--      refund was unconditional (+10 every failure, not tied to a deduction), so an
--      invalid upload that makes OpenAI fail could inflate the balance to ~10·N.
--
-- Fix (DB side): two SECURITY INVOKER RPCs the API route calls with the SERVICE ROLE.
--   * deduct is ONE atomic statement: UPDATE ... WHERE balance >= cost RETURNING. No row
--     returned ⇒ insufficient (or no account). Concurrent requests serialise on the row.
--   * refund is tied to the exact deduction transaction and is idempotent: at most one
--     refund per deduction, enforced by a unique index as the hard backstop.
-- The TS side (src/lib/cartoon.ts) is rewritten to call these and to validate the upload
-- (MIME/magic-bytes/size) BEFORE deducting; see the PR.

begin;

-- Link a refund to the 'use' transaction it reverses, and allow at most one.
alter table public.credit_transactions
  add column if not exists refund_of uuid references public.credit_transactions(id);
create unique index if not exists credit_transactions_refund_of_uniq
  on public.credit_transactions (refund_of)
  where refund_of is not null;

-- ---------------------------------------------------------------------------
-- Atomic deduct. Returns {ok, new_balance, txn_id, error}.
-- ---------------------------------------------------------------------------
create or replace function public.deduct_cartoon_credit(p_user_id uuid, p_cost int)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_new_balance int;
  v_txn_id uuid;
begin
  if p_cost is null or p_cost <= 0 then
    return jsonb_build_object('ok', false, 'error', 'CREDIT_DEDUCTION_FAILED');
  end if;

  -- The single atomic gate: only decrements if enough balance; row-locks on conflict.
  update public.user_credits
     set balance = balance - p_cost,
         total_used = total_used + p_cost
   where user_id = p_user_id
     and balance >= p_cost
  returning balance into v_new_balance;

  if not found then
    -- Distinguish "no credit account" from "not enough" to keep the UI error codes stable.
    if exists (select 1 from public.user_credits where user_id = p_user_id) then
      return jsonb_build_object('ok', false, 'error', 'INSUFFICIENT_CREDITS');
    end if;
    return jsonb_build_object('ok', false, 'error', 'CREDIT_ACCOUNT_NOT_FOUND');
  end if;

  insert into public.credit_transactions (user_id, type, amount, balance_after, description)
  values (p_user_id, 'use', -p_cost, v_new_balance,
          'Cartoon generation (' || p_cost || ' credits)')
  returning id into v_txn_id;

  return jsonb_build_object('ok', true, 'new_balance', v_new_balance, 'txn_id', v_txn_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Idempotent refund, tied to a specific deduction. Returns {ok, new_balance, already}.
-- ---------------------------------------------------------------------------
create or replace function public.refund_cartoon_credit(
  p_user_id uuid, p_cost int, p_deduct_txn_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_new_balance int;
begin
  -- The deduction must exist, belong to this user, and be a 'use' row. Lock it so two
  -- concurrent refunds serialise.
  perform 1 from public.credit_transactions
    where id = p_deduct_txn_id and user_id = p_user_id and type = 'use'
    for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'NO_DEDUCTION');
  end if;

  -- Already refunded? (idempotent no-op)
  if exists (select 1 from public.credit_transactions where refund_of = p_deduct_txn_id) then
    return jsonb_build_object('ok', true, 'already', true);
  end if;

  update public.user_credits
     set balance = balance + p_cost,
         total_used = greatest(0, total_used - p_cost)
   where user_id = p_user_id
  returning balance into v_new_balance;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'CREDIT_ACCOUNT_NOT_FOUND');
  end if;

  -- The unique index on refund_of is the hard backstop against a race; if two refunds
  -- slip past the exists() check, the second insert raises unique_violation → treat as
  -- already refunded and undo this balance bump by failing the whole statement.
  begin
    insert into public.credit_transactions (user_id, type, amount, balance_after, refund_of, description)
    values (p_user_id, 'refund', p_cost, v_new_balance, p_deduct_txn_id,
            'Refund — cartoon generation failed');
  exception when unique_violation then
    raise exception 'cartoon refund already recorded for %', p_deduct_txn_id
      using errcode = 'unique_violation';
  end;

  return jsonb_build_object('ok', true, 'new_balance', v_new_balance);
end;
$$;

-- Only the service role (API route) may run these. Never anon/authenticated — otherwise a
-- signed-in user could call refund_cartoon_credit to mint credits. (They are also
-- SECURITY INVOKER, so a direct call by a user would hit user_credits RLS, which has no
-- UPDATE policy for users since 041 — defence in depth.)
revoke all on function public.deduct_cartoon_credit(uuid, int) from public, anon, authenticated;
revoke all on function public.refund_cartoon_credit(uuid, int, uuid) from public, anon, authenticated;
grant execute on function public.deduct_cartoon_credit(uuid, int) to service_role;
grant execute on function public.refund_cartoon_credit(uuid, int, uuid) to service_role;

commit;
