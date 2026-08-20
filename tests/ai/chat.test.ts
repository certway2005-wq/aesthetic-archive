import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildChatModelMessages,
  normalizeChatRequest,
} from '../../app/lib/ai/chat';

const setting = {
  useCases: [],
  stylePreferences: [],
  colorPreferences: [],
  constraints: [],
  avoid: [],
  notes: [],
  tags: [],
};

test('builds the second model request with same-wardrobe history and real fields', () => {
  const normalized = normalizeChatRequest({
    messages: [{ role: 'user', content: '我今天要去健身。' }, {
      role: 'assistant',
      content: '可以先看轻薄运动上衣。',
    }, { role: 'user', content: '那换成黑色呢？' }],
    wardrobeContext: {
      wardrobe: {
        id: 'wardrobe:mine',
        name: '我的衣橱',
        type: 'personal',
        setting,
      },
      wearableItems: [{
        id: 'item:gym',
        name: '轻薄运动上衣',
        category: 'Top',
        color: '黑色',
        season: '夏季',
        thickness: '轻薄',
        sceneTags: ['健身'],
        relation: 'owned',
        sourceWardrobeName: '我的衣橱',
      }],
      referenceItems: [],
    },
  });
  assert.equal(normalized.ok, true);
  assert.ok(normalized.ok);

  const messages = buildChatModelMessages(normalized.value);

  assert.deepEqual(messages.slice(1), [
    { role: 'user', content: '我今天要去健身。' },
    { role: 'assistant', content: '可以先看轻薄运动上衣。' },
    { role: 'user', content: '那换成黑色呢？' },
  ]);
  assert.equal(messages[0].role, 'system');
  assert.equal(messages[0].content.includes('"season":"夏季"'), true);
  assert.equal(messages[0].content.includes('"sceneTags":["健身"]'), true);
  assert.equal(
    messages[0].content.includes('不要仅凭材质推断运动适配或冷热舒适度'),
    true,
  );
  assert.equal(
    messages[0].content.includes('缺乏 season、thickness、sceneTags 等信息时，应表达不确定'),
    true,
  );
  assert.equal(messages[0].content.includes('你叫王小丽'), true);
  assert.equal(messages[0].content.includes('全站只有一个王小丽'), true);
  assert.equal(
    messages[0].content.includes('明确事实、合理推测和未知信息'),
    true,
  );
  assert.equal(messages[0].content.includes('未知信息不得编造'), true);
  assert.equal(
    messages[0].content.includes('当前版本一次只使用一个衣橱的上下文'),
    true,
  );
  assert.equal(
    messages[0].content.includes('明显无关的问题可以简短回答'),
    true,
  );
  assert.equal(messages[0].content.includes('我只能回答穿搭相关问题'), false);
});

test('caps wearable context at ten and never manufactures optional facts', () => {
  const normalized = normalizeChatRequest({
    messages: [{ role: 'user', content: '怎么穿？' }],
    wardrobeContext: {
      wardrobe: {
        id: 'wardrobe:mine',
        name: '我的衣橱',
        type: 'personal',
        setting,
      },
      wearableItems: Array.from({ length: 12 }, (_, index) => ({
        id: `item:${index}`,
        name: `衣物 ${index}`,
        relation: 'owned',
        sourceWardrobeName: '我的衣橱',
        unknownFact: 'must be dropped',
      })),
      referenceItems: [],
    },
  });

  assert.equal(normalized.ok, true);
  assert.ok(normalized.ok);
  assert.equal(normalized.value.wardrobeContext.wearableItems.length, 10);
  const first = normalized.value.wardrobeContext.wearableItems[0];
  assert.deepEqual(first, {
    id: 'item:0',
    name: '衣物 0',
    relation: 'owned',
    sourceWardrobeName: '我的衣橱',
  });
  assert.equal('category' in first, false);
  assert.equal('unknownFact' in first, false);
});

test('rejects a chat payload without a current wardrobe context', () => {
  const normalized = normalizeChatRequest({
    messages: [{ role: 'user', content: '怎么穿？' }],
    wardrobeContext: { wearableItems: [], referenceItems: [] },
  });

  assert.deepEqual(normalized, {
    ok: false,
    message: '聊天上下文无法读取，请重新选择衣橱后再试。',
  });
});
