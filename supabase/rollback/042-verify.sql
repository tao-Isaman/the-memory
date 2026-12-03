-- Post-apply verification for migration 042 (C3 + H4). Read-only. Run as the
-- service role (dashboard SQL editor) AFTER applying 042.

-- 1. SELECT on memories/stories/nodes must be OWNER-ONLY now (no active-or-anon).
select tablename, policyname, qual
from pg_policies
where schemaname = 'public'
  and tablename in ('memories', 'stories', 'nodes')
  and cmd = 'SELECT'
order by tablename;
-- EXPECT: one SELECT policy per table, named "Owner can view own …", and its
-- USING clause references only auth.uid() = user_id (no status = 'active').

-- 2. The two RPCs exist, are SECURITY DEFINER, and are executable by anon.
select p.proname, p.prosecdef as security_definer,
       has_function_privilege('anon', p.oid, 'EXECUTE') as anon_can_exec
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('get_shared_memory', 'verify_memory_gate', 'sanitize_story_content')
order by p.proname;
-- EXPECT: get_shared_memory + verify_memory_gate: security_definer = true,
-- anon_can_exec = true. sanitize_story_content is an internal helper.

-- 3. Smoke: get_shared_memory on a known ACTIVE memory returns no secrets.
-- Replace :mid with a real active memory id, then eyeball the JSON:
--   select public.get_shared_memory('<active-memory-uuid>');
-- EXPECT: no stripe_checkout_session_id / stripe_payment_intent_id / paid_at;
--         user_id is null (anon context in the editor is service, so this is a
--         smoke check only); a 'password' story has no "password" (has
--         "has_password":true); a 'question' story has no "correctIndex";
--         any story after the first gate has content {"locked": true}.
