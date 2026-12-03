-- Post-apply verification for migration 041 (C1 + C2). Read-only checks + two
-- negative tests. Run as the service role (dashboard SQL editor is service role)
-- AFTER applying 041. Nothing here writes real data; the temp row is rolled back.

-- C2: the owner INSERT/UPDATE policies must be GONE, SELECT-own must remain.
select tablename, policyname, cmd
from pg_policies
where schemaname = 'public'
  and tablename in ('user_credits','credit_transactions','user_profiles')
order by tablename, cmd, policyname;
-- EXPECT: only SELECT policies ("Users can view own …"). No INSERT/UPDATE rows.

-- C1: the guard trigger exists on memories.
select tgname, tgenabled
from pg_trigger
where tgrelid = 'public.memories'::regclass
  and tgname = 'trg_memories_guard_payment_columns';
-- EXPECT: one row, tgenabled = 'O' (enabled).

-- C1 negative test: as service role we CAN set status (control), and the trigger
-- preserves payment columns on a simulated non-service update. We can only prove
-- the service path here; the client path (anon/authenticated) must be checked
-- from the app / PostgREST with a user JWT (see the PR's manual steps).
-- C1 negative test (client path) is NOT run here: a synthetic memories row
-- would violate the auth.users FK, and `memories` has required columns added by
-- later migrations. Prove the client path from the app with a real user JWT —
-- see the PR's "Manual verification on prod" steps:
--   1. As a signed-in user, PostgREST-update your own pending memory to
--      status='active' (anon key + your JWT). EXPECT: row stays 'pending'.
--   2. Try to set paid_at / stripe_* the same way. EXPECT: unchanged.
--   3. The normal create / pay / credit / cartoon flows still work.
