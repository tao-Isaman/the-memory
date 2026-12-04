-- Post-apply verification for migration 043 (H1 + gate throttle). Read-only.
-- Run as the service role (dashboard SQL editor) AFTER applying 043.

-- 1. storage.objects: the two "FOR ALL" holes and the two dead cartoon INSERT policies
--    must be GONE; only the three kept policies remain.
select policyname, cmd, roles
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
order by policyname;
-- EXPECT present: "Public read cartoon images" (SELECT), "Public read audio" (SELECT),
--   "Users can upload voices" (INSERT).
-- EXPECT ABSENT: "Service role full access cartoon images", "Service role full access audio",
--   "Users can upload cartoon originals", "Users can upload cartoon results".
-- EXPECT: no UPDATE or DELETE policy for the audio / cartoon-images buckets.

-- 2. H1 "needs verification": audit the `images` bucket's policies (they were set in the
--    Supabase dashboard, per 021). Confirm none is a FOR ALL / anon-writable hole.
select policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
  and (qual ilike '%images%' or with_check ilike '%images%');
-- EXPECT: review by hand — any FOR ALL with only bucket_id = 'images' and no TO clause is
--   the same hole and should be dropped in a follow-up.

-- 3. Throttle table exists, RLS on, and is NOT reachable by anon/authenticated.
select relrowsecurity as rls_enabled
from pg_class where oid = 'public.memory_gate_attempts'::regclass;
-- EXPECT: rls_enabled = true.
select has_table_privilege('anon', 'public.memory_gate_attempts', 'SELECT')        as anon_select,
       has_table_privilege('anon', 'public.memory_gate_attempts', 'INSERT')        as anon_insert,
       has_table_privilege('authenticated', 'public.memory_gate_attempts', 'SELECT') as auth_select;
-- EXPECT: all false.

-- 4. verify_memory_gate is still SECURITY DEFINER and anon-executable.
select p.prosecdef as security_definer,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_exec
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'verify_memory_gate';
-- EXPECT: security_definer = true, anon_can_exec = true.

-- 5. Smoke (manual): on a known memory with a PIN gate, call verify_memory_gate with a
--    WRONG answer 6 times from the same client. The 6th call should return
--    {"ok": false, "locked": true, "retry_after_seconds": <~900>}. A correct answer
--    before lockout clears the row:
--      select public.verify_memory_gate('<memory>', '<gate-story>', 'wrong');  -- x5
--      select public.verify_memory_gate('<memory>', '<gate-story>', 'wrong');  -- 6th → locked
--    NOTE: in the dashboard SQL editor there are no request headers, so client_ip resolves
--    to 'unknown' and all editor calls share one bucket — good enough for a smoke test.
