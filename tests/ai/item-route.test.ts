import assert from 'node:assert/strict';
import test from 'node:test';

import { POST } from '../../app/api/parse/item/route';

const jpegDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==';

const callRoute = async (
  body: Record<string, unknown>,
  upstream?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>,
) => {
  const previousBaseUrl = process.env.PROXY_BASE_URL;
  const previousApiKey = process.env.PROXY_API_KEY;
  const previousModel = process.env.AI_MODEL;
  const previousFetch = globalThis.fetch;
  let upstreamCalled = false;

  process.env.PROXY_BASE_URL = 'https://proxy.example.test/v1';
  process.env.PROXY_API_KEY = 'test-secret';
  process.env.AI_MODEL = 'current-model';
  globalThis.fetch = async (input, init) => {
    upstreamCalled = true;
    return upstream
      ? upstream(input, init)
      : new Response(JSON.stringify({
          choices: [{
            message: {
              content: '{"suggestedName":"红色衣物","styleTags":[],"sceneTags":[]}',
            },
          }],
        }), { status: 200, headers: { 'content-type': 'application/json' } });
  };

  try {
    const response = await POST(new Request('http://localhost/api/parse/item', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }));
    const payload: unknown = await response.json();
    return { response, payload, upstreamCalled };
  } finally {
    globalThis.fetch = previousFetch;
    if (previousBaseUrl === undefined) delete process.env.PROXY_BASE_URL;
    else process.env.PROXY_BASE_URL = previousBaseUrl;
    if (previousApiKey === undefined) delete process.env.PROXY_API_KEY;
    else process.env.PROXY_API_KEY = previousApiKey;
    if (previousModel === undefined) delete process.env.AI_MODEL;
    else process.env.AI_MODEL = previousModel;
  }
};

test('accepts a valid image without requiring a text description', async () => {
  let capturedBody: Record<string, unknown> | undefined;
  const result = await callRoute({
    description: '',
    imageDataUrl: jpegDataUrl,
  }, async (_input, init) => {
    capturedBody = JSON.parse(String(init?.body));
    return new Response(JSON.stringify({
      choices: [{
        message: {
          content: '{"suggestedName":"红色衣物","styleTags":[],"sceneTags":[]}',
        },
      }],
    }), { status: 200 });
  });

  assert.equal(result.response.status, 200);
  assert.deepEqual(result.payload, {
    suggestion: {
      suggestedName: '红色衣物',
      styleTags: [],
      sceneTags: [],
    },
  });
  const messages = capturedBody?.messages as Array<{ role: string; content: unknown }>;
  assert.ok(Array.isArray(messages[1].content));
});

test('rejects a request without either text or image', async () => {
  const result = await callRoute({ description: '', imageDataUrl: '' });

  assert.equal(result.response.status, 400);
  assert.deepEqual(result.payload, {
    error: 'INVALID_REQUEST',
    message: '请先写一段描述，或上传一张衣物图片。',
  });
  assert.equal(result.upstreamCalled, false);
});

test('rejects non-data, remote, and non-image inputs before the upstream call', async () => {
  for (const imageDataUrl of [
    'data:text/plain;base64,SGVsbG8=',
    'http://example.com/a.jpg',
    'blob:http://localhost/example',
    'not-an-image',
  ]) {
    const result = await callRoute({ imageDataUrl });
    assert.equal(result.response.status, 400);
    assert.deepEqual(result.payload, {
      error: 'INVALID_REQUEST',
      message: '图片格式无效，请使用 JPG、PNG 或 WebP 图片。',
    });
    assert.equal(result.upstreamCalled, false);
  }
});

test('rejects an oversized image before the upstream call', async () => {
  const oversized = `data:image/jpeg;base64,${'A'.repeat(3 * 1024 * 1024 + 1)}`;
  const result = await callRoute({ imageDataUrl: oversized });

  assert.equal(result.response.status, 400);
  assert.deepEqual(result.payload, {
    error: 'INVALID_REQUEST',
    message: '图片处理后仍然太大，请换一张尺寸更小的图片。',
  });
  assert.equal(result.upstreamCalled, false);
});
