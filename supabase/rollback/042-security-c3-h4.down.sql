-- Rollback for 042-security-c3-h4.sql. Restores the pre-042 state.
-- WARNING: this re-opens C3 (anon can enumerate every active memory + stories,
-- incl. PIN, quiz answers, Stripe ids) and H4. Fix forward where possible.

begin;

-- Drop the RPCs + sanitizer.
drop function if exists public.verify_memory_gate(uuid, uuid, text);
drop function if exists public.get_shared_memory(uuid);
drop function if exists public.sanitize_story_content(text, jsonb);

-- Restore the original public SELECT policies (002 / 003).
drop policy if exists "Owner can view own memories" on public.memories;
create policy "Anyone can view active memories or own memories"
  on public.memories for select
  using (status = 'active' or auth.uid() = user_id);

drop policy if exists "Owner can view own stories" on public.stories;
create policy "Anyone can view stories of active memories or own memories"
  on public.stories for select
  using (exists (
    select 1 from public.memories
    where memories.id = stories.memory_id
      and (memories.status = 'active' or memories.user_id = auth.uid())
  ));

drop policy if exists "Owner can view own nodes" on public.nodes;
create policy "Anyone can view nodes of active memories or own memories"
  on public.nodes for select
  using (exists (
    select 1 from public.memories
    where memories.id = nodes.memory_id
      and (memories.status = 'active' or memories.user_id = auth.uid())
  ));

commit;
