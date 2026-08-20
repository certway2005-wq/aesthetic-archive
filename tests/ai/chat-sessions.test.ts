import assert from 'node:assert/strict';
import test from 'node:test';

import {
  appendChatMessage,
  appendWardrobeSwitch,
  createEmptyChatSession,
  getWardrobeHistory,
  parseChatSession,
  serializeChatSession,
} from '../../app/lib/ai/chatSessions';

test('stores one visual timeline while keeping model history by wardrobe', () => {
  let session = createEmptyChatSession();
  session = appendChatMessage(session, {
    wardrobeId: 'wardrobe:mine',
    wardrobeName: '我的衣橱',
    message: { role: 'user', content: '我今天要去健身。' },
  });
  session = appendChatMessage(session, {
    wardrobeId: 'wardrobe:mine',
    wardrobeName: '我的衣橱',
    message: { role: 'assistant', content: '可以先看轻薄运动上衣。' },
  });
  session = appendWardrobeSwitch(session, {
    wardrobeId: 'wardrobe:irene',
    wardrobeName: 'Irene',
  });
  session = appendChatMessage(session, {
    wardrobeId: 'wardrobe:irene',
    wardrobeName: 'Irene',
    message: { role: 'user', content: '她今天参加晚宴呢？' },
  });

  assert.deepEqual(getWardrobeHistory(session, 'wardrobe:mine'), [
    { role: 'user', content: '我今天要去健身。' },
    { role: 'assistant', content: '可以先看轻薄运动上衣。' },
  ]);
  assert.deepEqual(getWardrobeHistory(session, 'wardrobe:irene'), [
    { role: 'user', content: '她今天参加晚宴呢？' },
  ]);
  assert.deepEqual(session.timeline[2], {
    type: 'wardrobe-switch',
    wardrobeId: 'wardrobe:irene',
    wardrobeName: 'Irene',
  });
});

test('timeline events never become model messages', () => {
  const session = appendWardrobeSwitch(createEmptyChatSession(), {
    wardrobeId: 'wardrobe:irene',
    wardrobeName: 'Irene',
  });

  assert.deepEqual(getWardrobeHistory(session, 'wardrobe:irene'), []);
  assert.equal('role' in session.timeline[0], false);
});

test('restores the continuous timeline across route visits in one browser session', () => {
  let session = createEmptyChatSession();
  session = appendChatMessage(session, {
    wardrobeId: 'wardrobe:mine',
    wardrobeName: '我的衣橱',
    message: { role: 'user', content: '第一段' },
  });
  session = appendWardrobeSwitch(session, {
    wardrobeId: 'wardrobe:irene',
    wardrobeName: 'Irene',
  });
  session = appendChatMessage(session, {
    wardrobeId: 'wardrobe:irene',
    wardrobeName: 'Irene',
    message: { role: 'assistant', content: '第二段' },
  });

  assert.deepEqual(
    parseChatSession(serializeChatSession(session)),
    session,
  );
});

test('migrates old wardrobe buckets without accepting UI chrome as history', () => {
  const legacy = JSON.stringify({
    'wardrobe:mine': [
      { role: 'assistant', content: '双重优化系统已上线', uiOnly: true },
      { role: 'user', content: '我今天要去健身。' },
      { role: 'assistant', content: '可以看运动上衣。' },
      { role: 'system', content: 'must be dropped' },
    ],
  });
  const restored = parseChatSession(null, legacy, {
    'wardrobe:mine': '我的衣橱',
  });

  assert.deepEqual(getWardrobeHistory(restored, 'wardrobe:mine'), [
    { role: 'user', content: '我今天要去健身。' },
    { role: 'assistant', content: '可以看运动上衣。' },
  ]);
  assert.equal(JSON.stringify(restored).includes('双重优化系统已上线'), false);
  assert.equal(restored.timeline.every((event) => event.type === 'message'), true);
});

test('treats malformed session storage as an empty conversation', () => {
  assert.deepEqual(parseChatSession('{bad json'), createEmptyChatSession());
  assert.deepEqual(parseChatSession(null), createEmptyChatSession());
});
