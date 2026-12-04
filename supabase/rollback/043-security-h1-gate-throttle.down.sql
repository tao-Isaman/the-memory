-- Rollback for 043-security-h1-gate-throttle.sql. Restores the pre-043 state.
-- WARNING: this re-opens H1 (anon can overwrite/delete objects in audio + cartoon-images,
-- and signed-in users can free-host in cartoon-images) and removes the gate brute-force
-- throttle (H4). Fix forward where possible.

begin;

-- ---------------------------------------------------------------------------
-- 1. Restore the storage.objects policies dropped by 043 (verbatim from 012 / 021).
-- ---------------------------------------------------------------------------
create policy "Service role full access cartoon images"
  on storage.objects for all
  using (bucket_id = 'cartoon-images')
  with check (bucket_id = 'cartoon-images');

create policy "Service role full access audio"
  on storage.objects for all
  using (bucket_id = 'audio')
  with check (bucket_id = 'audio');

create policy "Users can upload cartoon originals"
  on storage.objects for insert
  with check (
    bucket_id = 'cartoon-images'
    and (storage.foldername(name))[1] = 'originals'
    and auth.role() = 'authenticated'
  );

create policy "Users can upload cartoon results"
  on storage.objects for insert
  with check (
    bucket_id = 'cartoon-images'
    and (storage.foldername(name))[1] = 'results'
    and auth.role() = 'authenticated'
  );

-- ---------------------------------------------------------------------------
-- 2. Restore verify_memory_gate to the pre-throttle (042) version.
-- ---------------------------------------------------------------------------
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
-- 3. Drop the attempt counter.
-- ---------------------------------------------------------------------------
drop table if exists public.memory_gate_attempts;

commit;
