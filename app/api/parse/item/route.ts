import {
  requestJsonSuggestion,
  validateSuggestionDescription,
  validateSuggestionImageDataUrl,
} from '../../../lib/ai/server';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({
      error: 'INVALID_REQUEST',
      message: '请求内容不是有效的 JSON。',
    }, { status: 400 });
  }
  const description = typeof body === 'object'
    && body !== null
    && 'description' in body
    ? body.description
    : undefined;
  const imageDataUrl = typeof body === 'object'
    && body !== null
    && 'imageDataUrl' in body
    ? body.imageDataUrl
    : undefined;
  const hasDescription = typeof description === 'string' && Boolean(description.trim());
  const hasImage = typeof imageDataUrl === 'string' && Boolean(imageDataUrl.trim());

  if (!hasDescription && !hasImage) {
    return Response.json({
      error: 'INVALID_REQUEST',
      message: '请先写一段描述，或上传一张衣物图片。',
    }, { status: 400 });
  }

  const validatedDescription = hasDescription
    ? validateSuggestionDescription(description)
    : { ok: true as const, description: '' };
  if (!validatedDescription.ok) {
    return Response.json({
      error: 'INVALID_REQUEST',
      message: validatedDescription.message,
    }, { status: 400 });
  }

  const validatedImage = hasImage
    ? validateSuggestionImageDataUrl(imageDataUrl)
    : undefined;
  if (validatedImage && !validatedImage.ok) {
    return Response.json({
      error: 'INVALID_REQUEST',
      message: validatedImage.message,
    }, { status: 400 });
  }

  const result = await requestJsonSuggestion(
    'item',
    validatedDescription.description,
    { log: (event, details) => console.error(event, details) },
    { imageDataUrl: validatedImage?.imageDataUrl },
  );
  return result.ok
    ? Response.json({ suggestion: result.suggestion })
    : Response.json(result.error, { status: result.status });
}
