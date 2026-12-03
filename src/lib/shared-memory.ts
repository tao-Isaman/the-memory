// Pure helpers for the C3/H4 shared-memory viewer path. No Supabase / Next
// imports so they can be unit-tested directly (see shared-memory.test.mjs).
import type { MemoryStory } from '@/types/memory';

/** Map one story from the share/verify RPC JSON (snake_case, secrets already
 *  stripped server-side, post-gate content withheld) to the app's MemoryStory. */
export function jsonToStory(s: Record<string, unknown>): MemoryStory {
  return {
    id: String(s.id),
    type: s.type as MemoryStory['type'],
    priority: Number(s.priority),
    title: (s.title as string) || undefined,
    content: (s.content ?? {}) as MemoryStory['content'],
    createdAt: String(s.created_at),
  } as MemoryStory;
}

/** Replace the content of any story whose id is in `unlocked` with the newly
 *  unlocked (still sanitized) version, keeping array order and length so the
 *  viewer's navigation/progress are unaffected. */
export function mergeUnlockedStories(
  stories: MemoryStory[], unlocked: MemoryStory[]
): MemoryStory[] {
  if (!unlocked.length) return stories;
  const byId = new Map(unlocked.map((u) => [u.id, u]));
  return stories.map((s) => byId.get(s.id) ?? s);
}
