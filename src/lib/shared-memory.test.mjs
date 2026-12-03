// Unit tests for the C3/H4 pure helpers (no Supabase/Next imports).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jsonToStory, mergeUnlockedStories } from './shared-memory.ts';

test('jsonToStory maps snake_case RPC JSON to a MemoryStory', () => {
  const s = jsonToStory({
    id: 'a', memory_id: 'm', type: 'text', priority: 2,
    title: 'hi', created_at: '2026-01-01', content: { text: 'yo' },
  });
  assert.equal(s.id, 'a');
  assert.equal(s.type, 'text');
  assert.equal(s.priority, 2);
  assert.equal(s.title, 'hi');
  assert.equal(s.createdAt, '2026-01-01');
  assert.deepEqual(s.content, { text: 'yo' });
});

test('jsonToStory tolerates a withheld/locked placeholder content', () => {
  const s = jsonToStory({ id: 'b', type: 'image', priority: 5, title: null, created_at: 't', content: { locked: true } });
  assert.equal(s.title, undefined);
  assert.deepEqual(s.content, { locked: true });
});

test('mergeUnlockedStories swaps content by id, preserving order and length', () => {
  const stories = [
    { id: '1', type: 'password', priority: 0, content: { has_password: true } },
    { id: '2', type: 'text', priority: 1, content: { locked: true } },
    { id: '3', type: 'image', priority: 2, content: { locked: true } },
  ];
  const unlocked = [
    { id: '2', type: 'text', priority: 1, content: { text: 'secret' } },
  ];
  const merged = mergeUnlockedStories(stories, unlocked);
  assert.equal(merged.length, 3);
  assert.deepEqual(merged.map((s) => s.id), ['1', '2', '3']); // order kept
  assert.deepEqual(merged[1].content, { text: 'secret' });    // story 2 filled in
  assert.deepEqual(merged[0].content, { has_password: true }); // gate untouched
  assert.deepEqual(merged[2].content, { locked: true });       // still withheld
});

test('mergeUnlockedStories with no unlocked stories returns the input unchanged', () => {
  const stories = [{ id: '1', type: 'text', priority: 0, content: { text: 'a' } }];
  assert.strictEqual(mergeUnlockedStories(stories, []), stories);
});
