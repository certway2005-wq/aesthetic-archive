import assert from 'node:assert/strict';
import test from 'node:test';

import { POST } from '../../app/api/chat/route';

test('chat uses kimi-k2.7 when AI_MODEL is missing', async () => {
  const previousModel = process.env.AI_MODEL;
  const previousBaseUrl = process.env.PROXY_BASE_URL;
  const previousApiKey = process.env.PROXY_API_KEY;
  const previousFetch = globalThis.fetch;
  let capturedBody: Record<string, unknown> | undefined;

  delete process.env.AI_MODEL;
  process.env.PROXY_BASE_URL = 'https://proxy.example.test/v1';
  process.env.PROXY_API_KEY = 'test-secret';
  globalThis.fetch = async (_input, init) => {
    capturedBody = JSON.parse(String(init?.body));
    return new Response('data: [DONE]\n\n', {
      status: 200,
      headers: { 'content-type': 'text/event-stream' },
    });
  };

  try {
    const response = await POST(new Request('http://localhost/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        messages: [{ role: 'user', content: '今天穿什么？' }],
        wardrobeContext: {
          wardrobe: {
            id: 'wardrobe:test',
            name: '测试衣橱',
            type: 'personal',
            setting: {
              useCases: [],
              stylePreferences: [],
              colorPreferences: [],
              constraints: [],
              avoid: [],
              notes: [],
              tags: [],
            },
          },
          wearableItems: [],
          referenceItems: [],
        },
      }),
    }));

    assert.equal(response.status, 200);
    assert.equal(capturedBody?.model, 'kimi-k2.7');
  } finally {
    globalThis.fetch = previousFetch;
    if (previousModel === undefined) delete process.env.AI_MODEL;
    else process.env.AI_MODEL = previousModel;
    if (previousBaseUrl === undefined) delete process.env.PROXY_BASE_URL;
    else process.env.PROXY_BASE_URL = previousBaseUrl;
    if (previousApiKey === undefined) delete process.env.PROXY_API_KEY;
    else process.env.PROXY_API_KEY = previousApiKey;
  }
});
