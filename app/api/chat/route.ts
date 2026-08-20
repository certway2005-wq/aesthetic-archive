import { NextResponse } from 'next/server';

import {
  buildChatModelMessages,
  normalizeChatRequest,
} from '../../lib/ai/chat';

export const dynamic = 'force-dynamic';

const errorResponse = (
  error: string,
  message: string,
  status: number,
) => NextResponse.json({ error, message }, { status });

export async function POST(req: Request) {
  try {
    const normalized = normalizeChatRequest(await req.json());
    if (!normalized.ok) {
      return errorResponse('INVALID_CHAT_REQUEST', normalized.message, 400);
    }

    const apiKey = process.env.PROXY_API_KEY?.trim();
    const baseUrl = process.env.PROXY_BASE_URL?.trim();
    const model = process.env.AI_MODEL?.trim() || 'kimi-k2.7';

    if (!apiKey || !baseUrl) {
      console.error('AI service configuration is incomplete', {
        hasApiKey: Boolean(apiKey),
        hasBaseUrl: Boolean(baseUrl),
      });
      return errorResponse(
        'AI_CONFIG_ERROR',
        'AI 服务配置不完整，请联系管理员。',
        500,
      );
    }

    const response = await fetch(
      `${baseUrl.replace(/\/+$/, '')}/chat/completions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: buildChatModelMessages(normalized.value),
          stream: true,
        }),
      },
    );

    if (!response.ok) {
      console.error('AI upstream request failed', {
        status: response.status,
        statusText: response.statusText,
        model,
        requestId: response.headers.get('x-request-id'),
        wardrobeId: normalized.value.wardrobeContext.wardrobe.id,
      });
      return errorResponse(
        'AI_SERVICE_ERROR',
        'AI 服务暂时不可用，请稍后重试。',
        response.status,
      );
    }

    if (!response.body) {
      console.error('AI upstream returned an empty stream', {
        model,
        wardrobeId: normalized.value.wardrobeContext.wardrobe.id,
      });
      return errorResponse(
        'AI_SERVICE_ERROR',
        'AI 服务没有返回内容，请稍后重试。',
        502,
      );
    }

    return new Response(response.body, {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  } catch (error) {
    console.error('AI route request failed', {
      name: error instanceof Error ? error.name : 'UnknownError',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
    return errorResponse(
      'AI_SERVICE_ERROR',
      'AI 服务暂时不可用，请稍后重试。',
      502,
    );
  }
}
