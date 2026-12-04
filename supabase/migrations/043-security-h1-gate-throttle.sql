-- 043: security H1 (storage buckets) + H4 completion (gate brute-force throttle).
-- Apply AFTER 042. Rollback: supabase/rollback/043-security-h1-gate-throttle.down.sql
--
-- H1 — storage.objects had "... FOR ALL USING (bucket_id = '…')" policies with no
--      TO clause, so they applied to EVERY role, anon included. With the public anon
--      key anyone could overwrite or DELETE any object in `audio` or `cartoon-images`
--      (e.g. replace a victim's voice note) or upload arbitrary files for free hosting.
--      Same mistake 037 fixed for tables. The service role bypasses RLS, so these
--      policies were never needed by the API routes.
--
-- H4 (completion) — verify_memory_gate() (042) checks the PIN/answer server-side but
--      had NO attempt limiting, so a 4-digit PIN (10^4 space) was brute-forceable.
--      Add a per-(memory, client IP) failed-attempt limiter. Enforced INSIDE the
--      SECURITY DEFINER RPC; the counter table is unreachable by anon/authenticated.

begin;

-- ===========================================================================
-- H1. Lock down storage.objects.
-- ===========================================================================
-- The real hole: FOR ALL (every role) with only a bucket_id predicate.
drop policy if exists "Service role full access cartoon images" on storage.objects;
drop policy if exists "Service role full access audio" on storage.objects;

-- cartoon-images is written ONLY by /api/cartoon/generate with the SERVICE ROLE
-- (paths originals/<uid>/… and results/<uid>/…). The browser never uploads cartoon
-- images, so these two authenticated-role INSERT policies are dead — they only let a
-- signed-in user drop arbitrary files into the bucket (free hosting). Drop them; the
-- service role still uploads (it bypasses RLS), and /api/cartoon/delete (service role)
-- still deletes.
drop policy if exists "Users can upload cartoon originals" on storage.objects;
drop policy if exists "Users can upload cartoon results" on storage.objects;

-- KEPT, intentionally:
--   "Public read cartoon images" / "Public read audio"  — public buckets, needed for
--       the public URLs shown in shared memories.
--   "Users can upload voices" (audio, voices/ folder, authenticated) — the ONLY
--       browser upload path (src/lib/upload.ts uploads voices/<file> from the client).
-- After this migration neither bucket has any UPDATE or DELETE policy for anon or
-- authenticated, so nobody but the service role can overwrite or delete objects.
--
-- RESIDUAL (follow-up, needs a client change + logged-in preview test): the voices/
-- INSERT path is not yet scoped to an auth.uid() subfolder, because the client uploads
-- voices/<file> (no uid prefix). Tightening it to voices/<uid>/<file> requires editing
-- src/lib/upload.ts and re-testing the voice-note flow, so it is deliberately left for a
-- flow-touching PR. The write is already limited to authenticated users + the voices/
-- folder, and overwrite/delete are now closed.

-- ===========================================================================
-- H4 completion. Brute-force throttle for verify_memory_gate.
-- ===========================================================================
-- Per (memory_id, client_ip) failed-attempt counter. No RLS policies and no grants to
-- anon/authenticated: only the SECURITY DEFINER function (runs as the table owner) and
-- the service role can read or write it.
create table if not exists public.memory_gate_attempts (
  memory_id    uuid        not null,
  client_ip    text        not null,
  fail_count   integer     not null default 0,
  window_start timestamptz not null default now(),
  locked_until timestamptz,
  updated_at   timestamptz not null default now(),
  primary key (memory_id, client_ip)
);
alter table public.memory_gate_attempts enable row level security;
revoke all on public.memory_gate_attempts from anon, authenticated;
-- Helps a future GC cron prune expired rows without a full scan.
create index if not exists memory_gate_attempts_updated_at_idx
  on public.memory_gate_attempts (updated_at);

-- Re-create verify_memory_gate (042) with attempt limiting added. Behaviour on a correct
-- answer is unchanged; the only new outputs are {ok:false, locked:true,
-- retry_after_seconds:N} when the caller is locked out. Old clients that read only `.ok`
-- treat a lockout as a normal failed attempt (fail-safe).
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
  -- throttle knobs
  c_window   constant interval := interval '15 minutes';
  c_max_fail constant integer  := 5;
  c_lockout  constant interval := interval '15 minutes';
  v_headers  json;
  v_xff      text;
  v_ip       text;
  v_att      public.memory_gate_attempts%rowtype;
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

  -- Only password/question stories are real gates worth throttling. A non-gate story
  -- needs no verification and no counter.
  if gate.type in ('password', 'question') then
    -- Resolve the caller IP from the PostgREST request headers. Trust order:
    --   1) cf-connecting-ip — set by the CDN, single-valued, NOT client-spoofable.
    --   2) the LAST hop of x-forwarded-for — the value appended by the trusted gateway.
    -- The FIRST/leftmost XFF hop is attacker-controlled (a client can send its own
    -- X-Forwarded-For), so keying on it would let an attacker rotate it every request to
    -- dodge the limit. Take the last comma-separated hop via reverse/split_part/reverse.
    v_headers := nullif(current_setting('request.headers', true), '')::json;
    v_xff := v_headers ->> 'x-forwarded-for';
    v_ip := coalesce(
      nullif(v_headers ->> 'cf-connecting-ip', ''),
      nullif(trim(reverse(split_part(reverse(coalesce(v_xff, '')), ',', 1))), ''),
      'unknown');

    select * into v_att from public.memory_gate_attempts
    where memory_id = p_memory_id and client_ip = v_ip;

    -- currently locked out?
    if found and v_att.locked_until is not null and v_att.locked_until > now() then
      return jsonb_build_object(
        'ok', false, 'locked', true,
        'retry_after_seconds', ceil(extract(epoch from (v_att.locked_until - now())))::int);
    end if;

    -- evaluate the answer
    if gate.type = 'password' then
      ok := (p_answer is not null and p_answer = (gate.content ->> 'password'));
    else
      ok := (p_answer is not null and p_answer = (gate.content ->> 'correctIndex'));
    end if;

    if not ok then
      -- record the failure (reset the window if it has elapsed)
      if not found or v_att.window_start < now() - c_window then
        insert into public.memory_gate_attempts (memory_id, client_ip, fail_count, window_start, updated_at)
        values (p_memory_id, v_ip, 1, now(), now())
        on conflict (memory_id, client_ip) do update
          set fail_count = 1, window_start = now(), locked_until = null, updated_at = now();
        return jsonb_build_object('ok', false);
      end if;

      v_att.fail_count := v_att.fail_count + 1;
      if v_att.fail_count >= c_max_fail then
        update public.memory_gate_attempts
          set fail_count = v_att.fail_count, locked_until = now() + c_lockout, updated_at = now()
          where memory_id = p_memory_id and client_ip = v_ip;
        return jsonb_build_object(
          'ok', false, 'locked', true,
          'retry_after_seconds', ceil(extract(epoch from c_lockout))::int);
      end if;

      update public.memory_gate_attempts
        set fail_count = v_att.fail_count, updated_at = now()
        where memory_id = p_memory_id and client_ip = v_ip;
      return jsonb_build_object('ok', false);
    end if;

    -- success: clear the counter for this (memory, ip)
    delete from public.memory_gate_attempts
      where memory_id = p_memory_id and client_ip = v_ip;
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

commit;
