-- Rollback for 041-security-c1-c2.sql. Restores the pre-041 state exactly.
-- WARNING: this re-opens the C1 payment-bypass and C2 credit-minting holes.
-- Only run to recover from a regression; fix forward instead where possible.

begin;

-- Undo C1: remove the payment-column guard trigger + function.
drop trigger if exists trg_memories_guard_payment_columns on public.memories;
drop function if exists public.memories_guard_payment_columns();

-- Undo C2: recreate the owner INSERT/UPDATE policies exactly as in 011 / 013.
-- user_credits (011:89-95)
create policy "Users can insert own credits"
  on public.user_credits for insert
  with check (auth.uid() = user_id);
create policy "Users can update own credits"
  on public.user_credits for update
  using (auth.uid() = user_id);

-- credit_transactions (011:104-106)
create policy "Users can insert own transactions"
  on public.credit_transactions for insert
  with check (auth.uid() = user_id);

-- user_profiles (013:57-60 and the INSERT above it)
create policy "Users can insert own profile"
  on public.user_profiles for insert
  with check (auth.uid() = user_id);
create policy "Users can update own profile"
  on public.user_profiles for update
  using (auth.uid() = user_id);

commit;
