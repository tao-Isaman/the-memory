import OpenAI from 'openai';
import { toFile } from 'openai';

// gpt-image-1.5 was shut down by OpenAI on 2026-12-01 (every call returned
// "400 The model 'gpt-image-1.5' does not exist"). OpenAI's listed replacements are
// gpt-image-2.6-flare / -sunburst; Flare is the fast one and is enough for this style transfer.
// Overridable with OPENAI_IMAGE_MODEL so the next deprecation is an env change, not a deploy.
const CARTOON_MODEL = process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2.6-flare';

export async function generateCartoonImage(
  templateBuffer: Buffer,
  userImageBuffer: Buffer
): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY is not set');
  }

  const openai = new OpenAI({ apiKey });

  const templateFile = await toFile(templateBuffer, 'template.png', {
    type: 'image/png',
  });
  const userFile = await toFile(userImageBuffer, 'photo.png', {
    type: 'image/png',
  });

  const response = await openai.images.edit({
    model: CARTOON_MODEL,
    image: [templateFile, userFile],
    prompt:
      'Use style of first image apply to second image, Change the background to a soft pastel pink color.',
    size: '1024x1024',
    quality: 'medium',
  });

  // Token usage (image models bill per token) so cost per cartoon is visible in the Vercel logs.
  if (response.usage) {
    console.log('cartoon usage', JSON.stringify({ model: CARTOON_MODEL, ...response.usage }));
  }

  const imageData = response.data?.[0]?.b64_json;
  if (!imageData) {
    throw new Error('No image data returned from OpenAI');
  }

  return imageData;
}
