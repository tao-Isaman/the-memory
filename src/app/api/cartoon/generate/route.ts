// Returns stable error CODES, not prose — the UI is localised (see messages/<locale>/credits.json "errors").
import { NextRequest, NextResponse } from 'next/server';
import { readFileSync } from 'fs';
import { join } from 'path';
import { getSupabaseServiceClient, requireUser } from '@/lib/supabase-server';
import { generateCartoonImage } from '@/lib/openai';
import {
  deductCreditsForCartoon,
  refundCreditsForCartoon,
  saveCartoonGeneration,
  validateCartoonUpload,
} from '@/lib/cartoon';
import { CARTOON_CREDIT_COST } from '@/lib/constants';

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth.response) return auth.response;
  const userId = auth.user.id;

  try {
    const formData = await request.formData();
    const imageFile = formData.get('image') as File;

    if (!imageFile) {
      return NextResponse.json(
        { error: 'Missing image' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseServiceClient();

    // 0. Validate the upload SERVER-SIDE (magic bytes + size) BEFORE spending any
    //    credit or calling OpenAI (H2). A junk file no longer deducts-then-refunds.
    const arrayBuffer = await imageFile.arrayBuffer();
    const userImageBuffer = Buffer.from(arrayBuffer);
    const valid = validateCartoonUpload(userImageBuffer);
    if (!valid.ok) {
      return NextResponse.json({ error: valid.error }, { status: 400 });
    }

    // 1. Deduct credits atomically (fail fast). txnId ties the refund to THIS deduction.
    const deductResult = await deductCreditsForCartoon(supabase, userId);
    if (!deductResult.success) {
      return NextResponse.json(
        { error: deductResult.error, balance: deductResult.newBalance },
        { status: 402 }
      );
    }
    const deductTxnId = deductResult.txnId;

    try {
      // 2. Read template image
      const templatePath = join(process.cwd(), 'public', 'template', 'example.png');
      const templateBuffer = readFileSync(templatePath);

      // 3. (upload already converted to a Buffer and validated above)

      // 4. Generate cartoon image via OpenAI
      const b64Image = await generateCartoonImage(templateBuffer, userImageBuffer);

      // 5. Upload original image to Supabase Storage (cartoon-images bucket)
      const originalFileName = `originals/${userId}/${Date.now()}-${Math.random().toString(36).substring(2)}.webp`;
      await supabase.storage
        .from('cartoon-images')
        .upload(originalFileName, userImageBuffer, {
          contentType: imageFile.type || 'image/png',
        });

      const { data: originalUrlData } = supabase.storage
        .from('cartoon-images')
        .getPublicUrl(originalFileName);

      // 6. Upload cartoon result to Supabase Storage
      const cartoonBuffer = Buffer.from(b64Image, 'base64');
      const cartoonFileName = `results/${userId}/${Date.now()}-${Math.random().toString(36).substring(2)}.png`;
      await supabase.storage
        .from('cartoon-images')
        .upload(cartoonFileName, cartoonBuffer, {
          contentType: 'image/png',
        });

      const { data: cartoonUrlData } = supabase.storage
        .from('cartoon-images')
        .getPublicUrl(cartoonFileName);

      // 7. Save generation record
      await saveCartoonGeneration(supabase, {
        userId,
        originalImageUrl: originalUrlData.publicUrl,
        cartoonImageUrl: cartoonUrlData.publicUrl,
        creditsUsed: CARTOON_CREDIT_COST,
        prompt: 'cartoon style transfer with pastel pink background',
        status: 'completed',
      });

      return NextResponse.json({
        success: true,
        cartoonUrl: cartoonUrlData.publicUrl,
        newBalance: deductResult.newBalance,
      });
    } catch (genError) {
      // OpenAI or upload failed — refund credits
      console.error('Cartoon generation failed, refunding credits:', genError);
      await refundCreditsForCartoon(supabase, userId, deductTxnId);

      // Save failed record
      await saveCartoonGeneration(supabase, {
        userId,
        originalImageUrl: null,
        cartoonImageUrl: null,
        creditsUsed: CARTOON_CREDIT_COST,
        prompt: 'cartoon style transfer with pastel pink background',
        status: 'failed',
      });

      return NextResponse.json(
        { error: 'GENERATION_FAILED', refunded: true },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error('Cartoon generate error:', error);
    return NextResponse.json(
      { error: 'GENERIC' },
      { status: 500 }
    );
  }
}
