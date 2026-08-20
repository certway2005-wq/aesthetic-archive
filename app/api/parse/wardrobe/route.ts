import {
  requestJsonSuggestion,
  validateSuggestionDescription,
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
  const validated = validateSuggestionDescription(description);
  if (!validated.ok) {
    return Response.json({
      error: 'INVALID_REQUEST',
      message: validated.message,
    }, { status: 400 });
  }

  const result = await requestJsonSuggestion(
    'wardrobe',
    validated.description,
    { log: (event, details) => console.error(event, details) },
  );
  return result.ok
    ? Response.json({ suggestion: result.suggestion })
    : Response.json(result.error, { status: result.status });
}
