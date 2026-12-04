import { SupabaseClient } from '@supabase/supabase-js';
import { Database } from '@/types/database';
import { CartoonGeneration } from '@/types/cartoon';
import { CARTOON_CREDIT_COST } from '@/lib/constants';

export function toCartoonGeneration(
  row: Database['public']['Tables']['cartoon_generations']['Row']
): CartoonGeneration {
  return {
    id: row.id,
    userId: row.user_id,
    originalImageUrl: row.original_image_url,
    cartoonImageUrl: row.cartoon_image_url,
    creditsUsed: row.credits_used,
    prompt: row.prompt,
    status: row.status as CartoonGeneration['status'],
    createdAt: row.created_at,
  };
}

/**
 * Error codes returned to the client. The UI is localised, so these must stay
 * stable, language-neutral identifiers — components map them to translated copy
 * (messages/<locale>/credits.json → "errors"). Never return prose from here.
 */
export type CartoonCreditError =
  | 'CREDIT_ACCOUNT_NOT_FOUND'
  | 'INSUFFICIENT_CREDITS'
  | 'CREDIT_DEDUCTION_FAILED';

// Server-side upload validation (H2) lives in a pure, dependency-free module so it
// can be unit-tested directly; re-exported here for existing import sites.
export {
  validateCartoonUpload,
  CARTOON_MAX_UPLOAD_BYTES,
  type CartoonUploadError,
} from './cartoon-upload';

/**
 * Deduct cartoon credits atomically (H2). Delegates to the DB RPC
 * `deduct_cartoon_credit`, which does a single `UPDATE ... WHERE balance >= cost
 * RETURNING`, so N concurrent generate requests can never all succeed on one
 * balance. Returns the deduction's transaction id so the caller can tie a refund
 * to exactly this deduction.
 */
export async function deductCreditsForCartoon(
  supabase: SupabaseClient<Database>,
  userId: string
): Promise<{ success: boolean; newBalance: number; txnId?: string; error?: CartoonCreditError }> {
  const { data, error } = await supabase.rpc('deduct_cartoon_credit', {
    p_user_id: userId,
    p_cost: CARTOON_CREDIT_COST,
  });

  if (error || !data) {
    console.error('deduct_cartoon_credit failed:', error);
    return { success: false, newBalance: 0, error: 'CREDIT_DEDUCTION_FAILED' };
  }

  const r = data as {
    ok: boolean;
    new_balance?: number;
    txn_id?: string;
    error?: CartoonCreditError;
  };

  if (!r.ok) {
    return {
      success: false,
      newBalance: r.new_balance ?? 0,
      error: r.error ?? 'CREDIT_DEDUCTION_FAILED',
    };
  }

  return { success: true, newBalance: r.new_balance ?? 0, txnId: r.txn_id };
}

/**
 * Refund one cartoon deduction (H2). Idempotent and tied to the exact deduction
 * transaction via the DB RPC `refund_cartoon_credit` — at most one refund per
 * deduction (a unique index is the hard backstop), so a failed/invalid generation
 * can no longer inflate the balance by refunding more than it deducted. Pass the
 * `txnId` returned by {@link deductCreditsForCartoon}; if it is missing (the deduct
 * never happened) there is nothing to refund.
 */
export async function refundCreditsForCartoon(
  supabase: SupabaseClient<Database>,
  userId: string,
  deductTxnId: string | undefined
): Promise<void> {
  if (!deductTxnId) return;

  const { error } = await supabase.rpc('refund_cartoon_credit', {
    p_user_id: userId,
    p_cost: CARTOON_CREDIT_COST,
    p_deduct_txn_id: deductTxnId,
  });

  // A unique_violation here means a concurrent refund already recorded one — the
  // balance is correct either way. Any other error is logged for the operator.
  if (error) {
    console.error('refund_cartoon_credit failed (balance left unchanged):', error);
  }
}

export async function saveCartoonGeneration(
  supabase: SupabaseClient<Database>,
  data: {
    userId: string;
    originalImageUrl: string | null;
    cartoonImageUrl: string | null;
    creditsUsed: number;
    prompt: string | null;
    status: string;
  }
): Promise<CartoonGeneration | null> {
  const { data: row, error } = await supabase
    .from('cartoon_generations')
    .insert({
      user_id: data.userId,
      original_image_url: data.originalImageUrl,
      cartoon_image_url: data.cartoonImageUrl,
      credits_used: data.creditsUsed,
      prompt: data.prompt,
      status: data.status,
    })
    .select()
    .single();

  if (error || !row) {
    console.error('Error saving cartoon generation:', error);
    return null;
  }

  return toCartoonGeneration(row);
}

export async function getUserCartoonGenerations(
  supabase: SupabaseClient<Database>,
  userId: string,
  limit: number = 9,
  offset: number = 0
): Promise<{ generations: CartoonGeneration[]; total: number }> {
  const { count } = await supabase
    .from('cartoon_generations')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('status', 'completed');

  const { data, error } = await supabase
    .from('cartoon_generations')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'completed')
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (error || !data) {
    return { generations: [], total: 0 };
  }

  return {
    generations: data.map(toCartoonGeneration),
    total: count || 0,
  };
}
