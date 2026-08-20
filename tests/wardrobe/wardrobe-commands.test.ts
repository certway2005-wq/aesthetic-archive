import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createWardrobe,
  deleteWardrobe,
  updateWardrobeSetting,
} from '../../app/lib/wardrobe/commands/wardrobes';
import { applyDomainCommand } from '../../app/lib/wardrobe/commands';
import type { WardrobeItem } from '../../app/lib/wardrobe/types';
import {
  fixedContext,
  fixedNow,
  makeState,
  makeWardrobe,
} from '../helpers/fixtures';

const makeItem = (
  id: string,
  homeWardrobeId = 'wardrobe:tokyo',
): WardrobeItem => ({
  id,
  origin: { kind: 'wardrobe' },
  name: '黑色外套',
  image: { kind: 'none' },
  styleTags: [],
  sceneTags: [],
  rawDescription: '',
  createdInWardrobeId: 'wardrobe:tokyo',
  createdInWardrobeName: '东京五日',
  homeWardrobeId,
  createdAt: fixedNow,
  updatedAt: fixedNow,
});

test('creates a wardrobe with injected id and time without incrementing revision', () => {
  const state = makeState();

  const result = createWardrobe(state, {
    name: '东京五日',
    type: 'travel',
    rawSetting: '十月去东京五天，步行很多。',
    structuredSetting: {
      summary: '少带衣服的五日旅行',
      useCases: ['旅行'],
      stylePreferences: ['简单'],
      colorPreferences: [],
      constraints: ['步行多'],
      avoid: [],
      notes: [],
      tags: ['东京'],
    },
  }, fixedContext);

  assert.equal(result.ok, true);
  assert.ok(result.ok);
  assert.equal(result.value.wardrobeId, 'wardrobe:new-1');
  assert.equal(result.state.wardrobes[1].createdAt, fixedNow);
  assert.equal(result.state.revision, 0);
  assert.equal(state.wardrobes.length, 1);
});

test('dispatches a wardrobe command through the same deterministic path', () => {
  const result = applyDomainCommand(makeState(), {
    type: 'create-wardrobe',
    input: {
      name: '角色设定',
      type: 'character',
      rawSetting: 'Irene 长期生活在伦敦。',
      structuredSetting: {
        useCases: [],
        stylePreferences: ['克制'],
        colorPreferences: ['深色'],
        constraints: [],
        avoid: [],
        notes: [],
        tags: ['Irene'],
      },
    },
  }, fixedContext);

  assert.equal(result.ok, true);
  assert.ok(result.ok);
  assert.deepEqual(result.value, { wardrobeId: 'wardrobe:new-1' });
});

test('updates a wardrobe setting while preserving its identity and creation time', () => {
  const state = makeState();
  const originalCreatedAt = state.wardrobes[0].createdAt;

  const result = updateWardrobeSetting(state, {
    wardrobeId: 'wardrobe:mine',
    name: '日常衣橱',
    rawSetting: '平时上班和周末都穿。',
    structuredSetting: {
      summary: '日常穿着',
      useCases: ['通勤', '周末'],
      stylePreferences: [],
      colorPreferences: [],
      constraints: [],
      avoid: [],
      notes: [],
      tags: [],
    },
  }, {
    ...fixedContext,
    now: '2026-08-18T09:00:00.000Z',
  });

  assert.equal(result.ok, true);
  assert.ok(result.ok);
  assert.equal(result.state.wardrobes[0].id, 'wardrobe:mine');
  assert.equal(result.state.wardrobes[0].createdAt, originalCreatedAt);
  assert.equal(result.state.wardrobes[0].updatedAt, '2026-08-18T09:00:00.000Z');
  assert.equal(result.state.wardrobes[0].name, '日常衣橱');
});

test('rejects deleting the final wardrobe', () => {
  const result = deleteWardrobe(makeState(), {
    wardrobeId: 'wardrobe:mine',
  }, fixedContext);

  assert.deepEqual(result, {
    ok: false,
    error: {
      code: 'LAST_WARDROBE',
      message: '至少需要保留一个衣橱。',
    },
  });
});

test('requires a destination before deleting a non-empty wardrobe', () => {
  const state = makeState();
  state.wardrobes.push(makeWardrobe('wardrobe:tokyo', '东京五日'));
  state.items.push(makeItem('item:coat'));

  const result = deleteWardrobe(state, {
    wardrobeId: 'wardrobe:tokyo',
  }, fixedContext);

  assert.equal(result.ok, false);
  assert.ok(!result.ok);
  assert.equal(result.error.code, 'DESTINATION_REQUIRED');
});

test('moves owned data and removes only links that target the deleted wardrobe', () => {
  const state = makeState();
  state.wardrobes.push(makeWardrobe('wardrobe:tokyo', '东京五日'));
  state.items.push(makeItem('item:coat'));
  state.itemAccess = [{
    id: 'access:to-mine',
    itemId: 'item:coat',
    wardrobeId: 'wardrobe:mine',
    relation: 'shared',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  }, {
    id: 'access:to-deleted',
    itemId: 'item:coat',
    wardrobeId: 'wardrobe:tokyo',
    relation: 'borrowed',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  }];
  state.wardrobeRelations = [{
    id: 'pair:wardrobe:mine:wardrobe:tokyo',
    wardrobeAId: 'wardrobe:mine',
    wardrobeBId: 'wardrobe:tokyo',
    mode: 'connected',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  }];
  state.outfits = [{
    id: 'outfit:tokyo',
    wardrobeId: 'wardrobe:tokyo',
    itemUses: [{
      itemId: 'item:coat',
      itemName: '黑色外套',
      sourceWardrobeId: 'wardrobe:tokyo',
      sourceWardrobeName: '东京五日',
      relation: 'owned',
    }],
    createdAt: fixedNow,
    createdInWardrobe: {
      id: 'wardrobe:tokyo',
      name: '东京五日',
    },
  }];

  const result = deleteWardrobe(state, {
    wardrobeId: 'wardrobe:tokyo',
    destinationWardrobeId: 'wardrobe:mine',
  }, fixedContext);

  assert.equal(result.ok, true);
  assert.ok(result.ok);
  assert.equal(result.state.items[0].homeWardrobeId, 'wardrobe:mine');
  assert.equal(result.state.items[0].createdInWardrobeId, 'wardrobe:tokyo');
  assert.deepEqual(result.state.itemAccess.map((access) => access.id), [
    'access:to-mine',
  ]);
  assert.equal(result.state.wardrobeRelations.length, 0);
  assert.equal(result.state.outfits[0].wardrobeId, 'wardrobe:mine');
  assert.deepEqual(result.state.outfits[0].createdInWardrobe, {
    id: 'wardrobe:tokyo',
    name: '东京五日',
  });
});
