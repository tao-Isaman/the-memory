-- 042: security C3 + H4 (Mythos review 2026-12-03). Apply AFTER 041.
-- Rollback: supabase/rollback/042-security-c3-h4.down.sql
--
-- C3 — anyone could list every active memory and all its stories (content, PIN,
--      quiz answers, Stripe ids) with the public anon key, because the SELECT
--      policy returned every active row.
-- H4 — the PIN / quiz answer and all post-gate content were shipped to the
--      browser; the gate only compared client-side.
--
-- Fix:
--   1. Close the public SELECT on memories/stories/nodes to OWNER ONLY. Link
--      privacy no longer relies on the anon role reading active rows.
--   2. A viewer reads ONE memory by exact id through get_shared_memory(), a
--      SECURITY DEFINER RPC that:
--        - returns a row only if it is active, or the caller owns it (preview);
--        - never returns stripe_* / paid_at, and returns user_id only to the owner;
--        - strips gate secrets: a 'password' story loses content.password (keeps
--          {has_password:true}); a 'question' story loses content.correctIndex
--          (keeps question + options);
--        - withholds post-gate content: every story after the first gate has its
--          content replaced by {"locked":true}. The array shape (ids, order,
--          titles, types) is preserved so the viewer still knows how many
--          segments exist, but the hidden content never leaves the server.
--   3. verify_memory_gate() checks the PIN / answer SERVER-SIDE against the
--      stored value and, on success, returns the real (still-sanitized) content
--      of the stories from just after the gate up to and including the next
--      gate. The browser merges them in by id.
--
-- NOTE: PIN/answer are compared against the stored plaintext here (that is where
-- the data lives today). Hashing the stored PIN is a separate follow-up; the
-- vuln being closed is that the secret and the hidden content no longer reach
-- the client, and the check is server-side.

begin;

-- ---------------------------------------------------------------------------
-- 1. Owner-only SELECT.
-- ---------------------------------------------------------------------------
-- memories (was: "Anyone can view active memories or own memories", 002)
drop policy if exists "Anyone can view active memories or own memories" on public.memories;
drop policy if exists "Anyone can view memories" on public.memories;
create policy "Owner can view own memories"
  on public.memories for select
  using (auth.uid() = user_id);

-- stories (was the same active-or-own pattern, 003)
drop policy if exists "Anyone can view stories of active memories or own memories" on public.stories;
drop policy if exists "Anyone can view active stories or own stories" on public.stories;
drop policy if exists "Anyone can view stories" on public.stories;
create policy "Owner can view own stories"
  on public.stories for select
  using (exists (
    select 1 from public.memories m
    where m.id = stories.memory_id and m.user_id = auth.uid()
  ));

-- nodes (legacy table kept in sync, 002)
drop policy if exists "Anyone can view nodes of active memories or own memories" on public.nodes;
drop policy if exists "Anyone can view nodes" on public.nodes;
create policy "Owner can view own nodes"
  on public.nodes for select
  using (exists (
    select 1 from public.memories m
    where m.id = nodes.memory_id and m.user_id = auth.uid()
  ));

-- ---------------------------------------------------------------------------
-- 2. Sanitizer + shared-memory reader.
-- ---------------------------------------------------------------------------
-- Strip the gate secret from one story's content (never post-gate hiding here).
create or replace function public.sanitize_story_content(p_type text, p_content jsonb)
returns jsonb
language sql
immutable
set search_path = public, pg_temp
as $$
  select case
    when p_type = 'password'
      then (coalesce(p_content, '{}'::jsonb) - 'password') || '{"has_password": true}'::jsonb
    when p_type = 'question'
      then coalesce(p_content, '{}'::jsonb) - 'correctIndex'
    else coalesce(p_content, '{}'::jsonb)
  end
$$;

-- Returns {memory:{...}, stories:[...]} for one memory by id, or null.
create or replace function public.get_shared_memory(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  m public.memories%rowtype;
  is_owner boolean;
  gate_priority integer;
  result jsonb;
begin
  select * into m from public.memories where id = p_id;
  if not found then
    return null;
  end if;

  is_owner := (auth.uid() is not null and auth.uid() = m.user_id);
  if not (m.status = 'active' or is_owner) then
    return null;  -- pending/failed memory is visible only to its owner
  end if;

  -- priority of the first gate story (password/question), if any.
  select min(priority) into gate_priority
  from public.stories
  where memory_id = p_id and type in ('password', 'question');

  select jsonb_build_object(
    'id', m.id,
    'user_id', case when is_owner then m.user_id else null end,
    'title', m.title,
    'theme', m.theme,
    'locale', m.locale,
    'share_to_universe', m.share_to_universe,
    'status', m.status,
    'created_at', m.created_at,
    'updated_at', m.updated_at,
    'stories', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'memory_id', s.memory_id,
          'type', s.type,
          'priority', s.priority,
          'title', s.title,
          'created_at', s.created_at,
          'content', case
            -- post-gate stories: content withheld until the gate is passed
            when gate_priority is not null and s.priority > gate_priority
              then '{"locked": true}'::jsonb
            else public.sanitize_story_content(s.type, s.content)
          end
        ) order by s.priority
      )
      from public.stories s where s.memory_id = p_id
    ), '[]'::jsonb)
  ) into result;

  return result;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Server-side gate verification.
-- ---------------------------------------------------------------------------
-- Checks the PIN / answer for one gate story; on success returns the next
-- segment's real (sanitized) stories: priority > this gate, up to AND including
-- the next gate. Shape: {ok:boolean, stories:[...]}.
create or replace function public.verify_memory_gate(
  p_memory_id uuid, p_story_id uuid, p_answer text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  m public.memories%rowtype;
  is_owner boolean;
  gate public.stories%rowtype;
  ok boolean := false;
  next_gate_priority integer;
begin
  select * into m from public.memories where id = p_memory_id;
  if not found then return jsonb_build_object('ok', false); end if;
  is_owner := (auth.uid() is not null and auth.uid() = m.user_id);
  if not (m.status = 'active' or is_owner) then
    return jsonb_build_object('ok', false);
  end if;

  select * into gate from public.stories
  where id = p_story_id and memory_id = p_memory_id;
  if not found then return jsonb_build_object('ok', false); end if;

  if gate.type = 'password' then
    ok := (p_answer is not null and p_answer = (gate.content ->> 'password'));
  elsif gate.type = 'question' then
    ok := (p_answer is not null and p_answer = (gate.content ->> 'correctIndex'));
  else
    ok := true;  -- not a gate; nothing to verify
  end if;

  if not ok then
    return jsonb_build_object('ok', false);
  end if;

  -- next gate after this one
  select min(priority) into next_gate_priority
  from public.stories
  where memory_id = p_memory_id and type in ('password', 'question')
    and priority > gate.priority;

  return jsonb_build_object(
    'ok', true,
    'stories', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', s.id, 'memory_id', s.memory_id, 'type', s.type,
          'priority', s.priority, 'title', s.title, 'created_at', s.created_at,
          'content', public.sanitize_story_content(s.type, s.content)
        ) order by s.priority
      )
      from public.stories s
      where s.memory_id = p_memory_id
        and s.priority > gate.priority
        and (next_gate_priority is null or s.priority <= next_gate_priority)
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Grants: both RPCs callable by anon (logged-out recipient) and authenticated.
-- SECURITY DEFINER lets them read past the now owner-only SELECT policy.
-- ---------------------------------------------------------------------------
revoke all on function public.get_shared_memory(uuid) from public;
grant execute on function public.get_shared_memory(uuid) to anon, authenticated;
revoke all on function public.verify_memory_gate(uuid, uuid, text) from public;
grant execute on function public.verify_memory_gate(uuid, uuid, text) to anon, authenticated;

commit;
