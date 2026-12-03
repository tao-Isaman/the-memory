import { Memory, MemoryStory, MemoryStatus, MemoryTheme } from '@/types/memory';
import { getSupabaseBrowserClient } from './supabase';
import { Database, Json } from '@/types/database';
import { jsonToStory, mergeUnlockedStories } from './shared-memory';

export { mergeUnlockedStories };

type DbMemory = Database['public']['Tables']['memories']['Row'];
type DbStory = Database['public']['Tables']['stories']['Row'];

// Convert database memory + stories to app Memory format
function toMemory(dbMemory: DbMemory, dbStories: DbStory[]): Memory {
  const stories = dbStories.map((story) => ({
    id: story.id,
    type: story.type as MemoryStory['type'],
    priority: story.priority,
    title: story.title || undefined,
    content: story.content as MemoryStory['content'],
    createdAt: story.created_at,
  })) as MemoryStory[];

  return {
    id: dbMemory.id,
    userId: dbMemory.user_id,
    title: dbMemory.title,
    stories: stories.sort((a, b) => a.priority - b.priority),
    createdAt: dbMemory.created_at,
    updatedAt: dbMemory.updated_at,
    status: (dbMemory.status || 'pending') as MemoryStatus,
    paidAt: dbMemory.paid_at || undefined,
    theme: (dbMemory.theme || 'love') as MemoryTheme,
    shareToUniverse: dbMemory.share_to_universe ?? true,
  };
}

// Type for memory with embedded stories from Supabase join
type DbMemoryWithStories = DbMemory & {
  stories: DbStory[];
};

// Get all memories for a user - OPTIMIZED: Single query with join
export async function getMemories(userId: string): Promise<Memory[]> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return [];

  // Single query with join instead of N+1
  const { data: memoriesWithStories, error } = await supabase
    .from('memories')
    .select('*, stories(*)')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });

  if (error || !memoriesWithStories) {
    console.error('Error fetching memories:', error);
    return [];
  }

  return (memoriesWithStories as DbMemoryWithStories[]).map((memory) =>
    toMemory(memory, memory.stories || [])
  );
}

// Get a single memory by ID (public - no auth required for viewing)
// OPTIMIZED: Single query with join
export async function getMemoryById(id: string): Promise<Memory | null> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;

  const { data: memoryWithStories, error } = await supabase
    .from('memories')
    .select('*, stories(*)')
    .eq('id', id)
    .single();

  if (error || !memoryWithStories) {
    console.error('Error fetching memory:', error);
    return null;
  }

  const memory = memoryWithStories as DbMemoryWithStories;
  // Sort stories by priority
  const sortedStories = (memory.stories || []).sort((a, b) => a.priority - b.priority);
  return toMemory(memory, sortedStories);
}

/**
 * Viewer load path (C3/H4): read ONE memory by exact id through the
 * get_shared_memory RPC. The public table SELECT is owner-only, so a logged-out
 * recipient reaches a memory only via this RPC, which returns an active memory
 * (or the owner's own) with Stripe ids / paid_at removed, gate secrets
 * (PIN / quiz answer) stripped, and post-gate story content withheld
 * (content = { locked: true }) until the gate is passed.
 */
export async function getSharedMemory(id: string): Promise<Memory | null> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;

  const { data, error } = await supabase.rpc('get_shared_memory', { p_id: id });
  if (error || !data) {
    if (error) console.error('Error fetching shared memory:', error);
    return null;
  }
  const d = data as Record<string, unknown>;
  const stories = ((d.stories as Record<string, unknown>[]) || [])
    .map(jsonToStory)
    .sort((a, b) => a.priority - b.priority);
  return {
    id: String(d.id),
    userId: (d.user_id as string) || '',
    title: (d.title as string) || '',
    stories,
    createdAt: String(d.created_at),
    updatedAt: String(d.updated_at),
    status: ((d.status as string) || 'pending') as MemoryStatus,
    theme: ((d.theme as string) || 'love') as MemoryTheme,
    shareToUniverse: (d.share_to_universe as boolean) ?? true,
  };
}

/**
 * H4: verify a PIN / quiz answer SERVER-SIDE via the verify_memory_gate RPC.
 * On success returns the newly-unlocked stories (content filled in, still
 * sanitized), to be merged with mergeUnlockedStories. Returns null on a wrong
 * answer or any error — the secret is never sent to or compared in the browser.
 */
export async function verifyMemoryGate(
  memoryId: string, storyId: string, answer: string
): Promise<MemoryStory[] | null> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('verify_memory_gate', {
    p_memory_id: memoryId, p_story_id: storyId, p_answer: String(answer),
  });
  if (error || !data) return null;
  const d = data as Record<string, unknown>;
  if (!d.ok) return null;
  return ((d.stories as Record<string, unknown>[]) || []).map(jsonToStory);
}

// Save (create or update) a memory - OPTIMIZED: Reduced round-trips
export async function saveMemory(
  memory: Memory,
  userId: string,
  // Creator's language, persisted so reaction notifications to the owner (rendered
  // server-side in an API route) can be written in the language they built this in.
  locale: string = 'th',
): Promise<Memory | null> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;

  const now = new Date().toISOString();

  // Use upsert for memory (insert or update in single query)
  const { error: upsertError } = await supabase
    .from('memories')
    .upsert({
      id: memory.id,
      user_id: userId,
      title: memory.title,
      theme: memory.theme,
      share_to_universe: memory.shareToUniverse ?? true,
      locale,
      created_at: memory.createdAt,
      updated_at: now,
      // `status` (and paid_at / stripe_*) is NOT written here: it is a
      // payment-controlled column, set only by the server (Stripe webhook /
      // verify / reconcile) and pinned for client writers by the DB trigger
      // trg_memories_guard_payment_columns (migration 041, finding C1). A new
      // row defaults to 'pending'.
    }, {
      onConflict: 'id',
    });

  if (upsertError) {
    console.error('Error upserting memory:', upsertError);
    return null;
  }

  // Delete existing stories and re-insert (needed to handle reordering/deletions)
  const { error: deleteError } = await supabase
    .from('stories')
    .delete()
    .eq('memory_id', memory.id);

  if (deleteError) {
    console.error('Error deleting stories:', deleteError);
    return null;
  }

  // Insert stories if any
  if (memory.stories.length > 0) {
    const storiesToInsert = memory.stories.map((story, index) => ({
      id: story.id,
      memory_id: memory.id,
      type: story.type,
      priority: index,
      title: story.title || null,
      content: story.content as Json,
      created_at: story.createdAt,
    }));

    const { error: storiesError } = await supabase
      .from('stories')
      .insert(storiesToInsert);

    if (storiesError) {
      console.error('Error inserting stories:', storiesError);
      return null;
    }
  }

  // Return constructed memory instead of re-fetching
  return {
    ...memory,
    userId,
    updatedAt: now,
    status: memory.status || 'pending',
  };
}

// Toggle a memory's universe sharing flag without touching its stories
export async function setMemoryUniverseShare(
  id: string,
  userId: string,
  share: boolean
): Promise<boolean> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return false;

  // Deliberately does NOT bump updated_at: the dashboard sorts by it, and a quick
  // toggle must not reshuffle the user's memory list.
  const { error } = await supabase
    .from('memories')
    .update({ share_to_universe: share })
    .eq('id', id)
    .eq('user_id', userId);

  if (error) {
    console.error('Error updating universe share:', error);
    return false;
  }

  return true;
}

// Delete a memory
export async function deleteMemory(id: string, userId: string): Promise<boolean> {
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return false;

  const { error } = await supabase
    .from('memories')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);

  if (error) {
    console.error('Error deleting memory:', error);
    return false;
  }

  return true;
}

// Generate a UUID for new memories
export function generateId(): string {
  return crypto.randomUUID();
}
