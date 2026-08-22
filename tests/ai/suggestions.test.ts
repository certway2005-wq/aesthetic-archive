import assert from 'node:assert/strict';
import test from 'node:test';

import {
  normalizeItemSuggestion,
  normalizeWardrobeSuggestion,
} from '../../app/lib/ai/suggestions';
import {
  requestJsonSuggestion,
  validateSuggestionDescription,
} from '../../app/lib/ai/server';

const jpegDataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==';

const requestSuggestionWithImage = requestJsonSuggestion as unknown as (
  kind: 'wardrobe' | 'item',
  description: string,
  dependencies?: Parameters<typeof requestJsonSuggestion>[2],
  options?: { imageDataUrl?: string },
) => ReturnType<typeof requestJsonSuggestion>;

const suggestionResponse = (content = '{"suggestedName":"黑色直筒裤","category":"Pants","styleTags":["Casual"],"sceneTags":[]}') =>
  new Response(JSON.stringify({
    choices: [{ message: { content } }],
  }), { status: 200, headers: { 'content-type': 'application/json' } });

test('drops model-generated ids and unknown storage fields', () => {
  const suggestion = normalizeItemSuggestion({
    suggestedName: '棕色直筒裤',
    homeWardrobeId: 'do-not-accept',
    createdAt: 'do-not-accept',
    assetId: 'do-not-accept',
    styleTags: ['复古', '复古'],
  });

  assert.deepEqual(suggestion, {
    suggestedName: '棕色直筒裤',
    styleTags: ['复古'],
    sceneTags: [],
  });
});

test('keeps color season and visual weight separate from wear fields', () => {
  const suggestion = normalizeItemSuggestion({
    suggestedName: '冬季黑色针织',
    season: '秋冬可穿',
    thickness: '偏厚',
    colorSeason: '冬季色',
    visualWeight: '中量级',
    itemNotes: '领口有一点紧',
  });

  assert.deepEqual(suggestion, {
    suggestedName: '冬季黑色针织',
    season: '秋冬可穿',
    thickness: '偏厚',
    colorSeason: '冬季色',
    visualWeight: '中量级',
    itemNotes: '领口有一点紧',
    styleTags: [],
    sceneTags: [],
  });
});

test('normalizes category and known tag aliases before the confirmation UI', () => {
  const suggestion = normalizeItemSuggestion({
    suggestedName: '棕色宽松直筒裤',
    category: 'Pants',
    material: 'Corduroy',
    styleTags: ['Casual', 'Vintage', 'UnknownCore', '复古'],
    sceneTags: ['Gym', 'Fitness', 'Office', '周末'],
  });

  assert.deepEqual(suggestion, {
    suggestedName: '棕色宽松直筒裤',
    category: 'bottom',
    material: 'Corduroy',
    styleTags: ['休闲', '复古'],
    sceneTags: ['健身', '通勤', '周末'],
  });
  assert.equal(JSON.stringify(suggestion).includes('Casual'), false);
  assert.equal(JSON.stringify(suggestion).includes('Gym'), false);
  assert.equal(JSON.stringify(suggestion).includes('Fitness'), false);
  assert.equal(JSON.stringify(suggestion).includes('Vintage'), false);
});

test('normalizes wardrobe allowlist fields and drops empty uncertain values', () => {
  const suggestion = normalizeWardrobeSuggestion({
    suggestedName: '东京五日',
    suggestedType: 'travel',
    summary: '  ',
    owner: 'Victor',
    useCases: ['步行', '', '步行'],
    stylePreferences: ['克制'],
    colorPreferences: null,
    constraints: ['只带登机箱'],
    avoid: ['厚重'],
    notes: ['十月出发'],
    tags: Array.from({ length: 20 }, (_, index) => `tag-${index}`),
    revision: 9,
    wardrobes: ['do-not-accept'],
  });

  assert.deepEqual(suggestion, {
    suggestedName: '东京五日',
    suggestedType: 'travel',
    owner: 'Victor',
    useCases: ['步行'],
    stylePreferences: ['克制'],
    colorPreferences: [],
    constraints: ['只带登机箱'],
    avoid: ['厚重'],
    notes: ['十月出发'],
    tags: [
      'tag-0', 'tag-1', 'tag-2', 'tag-3', 'tag-4', 'tag-5',
      'tag-6', 'tag-7', 'tag-8', 'tag-9', 'tag-10', 'tag-11',
    ],
  });
});

test('parses fenced JSON from a non-streaming upstream response', async () => {
  const previousModel = process.env.AI_MODEL;
  delete process.env.AI_MODEL;
  let capturedBody: Record<string, unknown> | undefined;
  let result: Awaited<ReturnType<typeof requestJsonSuggestion>>;
  try {
    result = await requestJsonSuggestion('item', '棕色宽松直筒裤', {
      configuration: {
        baseUrl: 'https://proxy.example.test/v1/',
        apiKey: 'test-secret',
      },
      fetchImpl: async (_input, init) => {
        capturedBody = JSON.parse(String(init?.body));
        return new Response(JSON.stringify({
          choices: [{
            message: {
              content: '```json\n{"suggestedName":"棕色直筒裤","styleTags":["复古"]}\n```',
            },
          }],
        }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      },
    });
  } finally {
    if (previousModel === undefined) delete process.env.AI_MODEL;
    else process.env.AI_MODEL = previousModel;
  }

  assert.deepEqual(result, {
    ok: true,
    status: 200,
    suggestion: {
      suggestedName: '棕色直筒裤',
      styleTags: ['复古'],
      sceneTags: [],
    },
  });
  assert.equal(capturedBody?.model, 'kimi-k2.7');
  assert.equal(capturedBody?.stream, false);
  const messages = capturedBody?.messages as Array<{ role: string; content: string }>;
  assert.equal(messages[0].content.includes('简体中文'), true);
  assert.equal(messages[0].content.includes('top, bottom, outerwear, dress, shoes, accessory, other'), true);
  assert.equal(messages[0].content.includes('不要输出中英混排标签'), true);
});

test('returns the real upstream status with a secret-free error object', async () => {
  const logs: Array<Record<string, unknown>> = [];
  const result = await requestJsonSuggestion('wardrobe', 'private description', {
    configuration: {
      baseUrl: 'https://proxy.example.test/v1',
      apiKey: 'super-secret-key',
      model: 'kimi-k2.6',
    },
    fetchImpl: async () => new Response('unavailable', {
      status: 503,
      headers: { 'x-request-id': 'request-123' },
    }),
    log: (_event, details) => logs.push(details),
  });

  assert.deepEqual(result, {
    ok: false,
    status: 503,
    error: {
      error: 'AI_SERVICE_ERROR',
      message: 'AI 服务暂时不可用，请稍后重试。',
    },
  });
  const serialized = JSON.stringify({ result, logs });
  assert.equal(serialized.includes('super-secret-key'), false);
  assert.equal(serialized.includes('private description'), false);
  assert.deepEqual(logs, [{
    status: 503,
    model: 'kimi-k2.6',
    requestId: 'request-123',
  }]);
});

test('returns a configuration error before making a request', async () => {
  let called = false;
  const result = await requestJsonSuggestion('item', '一件白衬衫', {
    configuration: { baseUrl: '', apiKey: '', model: '' },
    fetchImpl: async () => {
      called = true;
      return new Response();
    },
  });

  assert.deepEqual(result, {
    ok: false,
    status: 500,
    error: {
      error: 'AI_CONFIG_ERROR',
      message: 'AI 服务配置不完整，请稍后手动填写。',
    },
  });
  assert.equal(called, false);
});

test('maps malformed model JSON to a structured response error', async () => {
  const result = await requestJsonSuggestion('item', '一件白衬衫', {
    configuration: {
      baseUrl: 'https://proxy.example.test/v1',
      apiKey: 'test-secret',
      model: 'kimi-k2.6',
    },
    fetchImpl: async () => new Response(JSON.stringify({
      choices: [{ message: { content: 'not json' } }],
    }), { status: 200 }),
  });

  assert.deepEqual(result, {
    ok: false,
    status: 502,
    error: {
      error: 'AI_RESPONSE_ERROR',
      message: 'AI 返回的整理结果无法读取，请重试或手动填写。',
    },
  });
});

test('validates parse descriptions before an upstream request', () => {
  assert.deepEqual(validateSuggestionDescription(''), {
    ok: false,
    message: '请先写一段描述。',
  });
  assert.deepEqual(validateSuggestionDescription('x'.repeat(2001)), {
    ok: false,
    message: '描述请控制在 2000 个字符以内。',
  });
  assert.deepEqual(validateSuggestionDescription('  一件白衬衫  '), {
    ok: true,
    description: '一件白衬衫',
  });
});

test('keeps text-only suggestion requests on the text model with string content', async () => {
  let capturedBody: Record<string, unknown> | undefined;
  const result = await requestJsonSuggestion('item', '棕色直筒裤', {
    configuration: {
      baseUrl: 'https://proxy.example.test/v1',
      apiKey: 'test-secret',
      model: 'text-model',
    },
    fetchImpl: async (_input, init) => {
      capturedBody = JSON.parse(String(init?.body));
      return suggestionResponse();
    },
  });

  assert.equal(result.ok, true);
  assert.equal(capturedBody?.model, 'text-model');
  const messages = capturedBody?.messages as Array<{ role: string; content: unknown }>;
  assert.equal(typeof messages[1].content, 'string');
  assert.equal(String(messages[1].content).includes('image_url'), false);
});

test('sends image suggestions as multimodal content on the configured vision model', async () => {
  let capturedBody: Record<string, unknown> | undefined;
  const configuration = {
    baseUrl: 'https://proxy.example.test/v1',
    apiKey: 'test-secret',
    model: 'text-model',
    visionModel: 'vision-model',
  } as NonNullable<Parameters<typeof requestJsonSuggestion>[2]>['configuration'] & {
    visionModel: string;
  };

  const result = await requestSuggestionWithImage('item', '', {
    configuration,
    fetchImpl: async (_input, init) => {
      capturedBody = JSON.parse(String(init?.body));
      return suggestionResponse();
    },
  }, { imageDataUrl: jpegDataUrl });

  assert.deepEqual(result, {
    ok: true,
    status: 200,
    suggestion: {
      suggestedName: '黑色直筒裤',
      category: 'bottom',
      styleTags: ['休闲'],
      sceneTags: [],
    },
  });
  assert.equal(capturedBody?.model, 'vision-model');
  assert.equal(capturedBody?.stream, false);
  assert.deepEqual(capturedBody?.response_format, { type: 'json_object' });
  const messages = capturedBody?.messages as Array<{ role: string; content: unknown }>;
  assert.equal(
    String(messages[0].content).includes('即使图片中没有可识别衣物'),
    true,
  );
  assert.ok(Array.isArray(messages[1].content));
  assert.deepEqual(messages[1].content[0], {
    type: 'image_url',
    image_url: { url: jpegDataUrl },
  });
  assert.equal(messages[1].content[1].type, 'text');
});

test('includes user-supplied garment facts beside the image', async () => {
  let capturedBody: Record<string, unknown> | undefined;
  await requestSuggestionWithImage('item', '这是冬天穿的灯芯绒裤子，比较厚', {
    configuration: {
      baseUrl: 'https://proxy.example.test/v1',
      apiKey: 'test-secret',
      model: 'text-model',
    },
    fetchImpl: async (_input, init) => {
      capturedBody = JSON.parse(String(init?.body));
      return suggestionResponse();
    },
  }, { imageDataUrl: jpegDataUrl });

  const messages = capturedBody?.messages as Array<{
    role: string;
    content: Array<{ type: string; text?: string }>;
  }>;
  assert.equal(messages[1].content[1].type, 'text');
  assert.equal(
    messages[1].content[1].text?.includes('这是冬天穿的灯芯绒裤子，比较厚'),
    true,
  );
});

test('falls back from an absent vision model to the normal AI model', async () => {
  let capturedBody: Record<string, unknown> | undefined;
  await requestSuggestionWithImage('item', '', {
    configuration: {
      baseUrl: 'https://proxy.example.test/v1',
      apiKey: 'test-secret',
      model: 'current-model',
    },
    fetchImpl: async (_input, init) => {
      capturedBody = JSON.parse(String(init?.body));
      return suggestionResponse();
    },
  }, { imageDataUrl: jpegDataUrl });

  assert.equal(capturedBody?.model, 'current-model');
  const messages = capturedBody?.messages as Array<{ role: string; content: unknown }>;
  assert.ok(Array.isArray(messages[1].content));
});

test('keeps image data and garment text out of upstream error logs', async () => {
  const logs: Array<Record<string, unknown>> = [];
  const configuration = {
    baseUrl: 'https://proxy.example.test/v1',
    apiKey: 'super-secret-key',
    model: 'text-model',
    visionModel: 'vision-model',
  } as NonNullable<Parameters<typeof requestJsonSuggestion>[2]>['configuration'] & {
    visionModel: string;
  };

  const result = await requestSuggestionWithImage('item', 'private garment text', {
    configuration,
    fetchImpl: async () => new Response('unavailable', {
      status: 503,
      headers: { 'x-request-id': 'vision-request-123' },
    }),
    log: (_event, details) => logs.push(details),
  }, { imageDataUrl: jpegDataUrl });

  assert.equal(result.ok, false);
  assert.deepEqual(logs, [{
    status: 503,
    model: 'vision-model',
    requestId: 'vision-request-123',
  }]);
  const serialized = JSON.stringify(logs);
  assert.equal(serialized.includes(jpegDataUrl), false);
  assert.equal(serialized.includes('private garment text'), false);
  assert.equal(serialized.includes('super-secret-key'), false);
});
