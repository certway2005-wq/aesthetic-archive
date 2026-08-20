import assert from 'node:assert/strict';
import test from 'node:test';

import { normalizeWardrobePair, validateArchiveState } from '../../app/lib/wardrobe/schema';
import type { AestheticArchiveV3, Outfit } from '../../app/lib/wardrobe/types';

const makeState = (): AestheticArchiveV3 => ({
  schemaVersion: 3,
  revision: 0,
  createdAt: '2026-08-17T10:00:00.000Z',
  updatedAt: '2026-08-17T10:00:00.000Z',
  wardrobes: [{
    id: 'wardrobe:mine',
    name: '我的衣橱',
    type: 'personal',
    rawSetting: '',
    structuredSetting: {
      useCases: [],
      stylePreferences: [],
      colorPreferences: [],
      constraints: [],
      avoid: [],
      notes: [],
      tags: [],
    },
    createdAt: '2026-08-17T10:00:00.000Z',
    updatedAt: '2026-08-17T10:00:00.000Z',
  }],
  items: [{
    id: 'item:coat',
    origin: { kind: 'wardrobe' },
    name: '黑色外套',
    image: { kind: 'none' },
    styleTags: [],
    sceneTags: [],
    rawDescription: '',
    createdInWardrobeId: 'wardrobe:deleted-history',
    createdInWardrobeName: '旧衣橱',
    homeWardrobeId: 'wardrobe:mine',
    createdAt: '2026-08-17T10:00:00.000Z',
    updatedAt: '2026-08-17T10:00:00.000Z',
  }],
  itemAccess: [],
  wardrobeRelations: [],
  outfits: [],
});

test('normalizes A-B and B-A to the same symmetric pair', () => {
  assert.deepEqual(normalizeWardrobePair('wardrobe:victor', 'wardrobe:irene'), {
    wardrobeAId: 'wardrobe:irene',
    wardrobeBId: 'wardrobe:victor',
    id: 'pair:wardrobe:irene:wardrobe:victor',
  });
  assert.deepEqual(
    normalizeWardrobePair('wardrobe:irene', 'wardrobe:victor'),
    normalizeWardrobePair('wardrobe:victor', 'wardrobe:irene'),
  );
});

test('accepts historical provenance that points to a deleted wardrobe', () => {
  assert.deepEqual(validateArchiveState(makeState()), {
    ok: true,
    value: makeState(),
  });
});

test('rejects an item whose current home wardrobe is missing', () => {
  const state = makeState();
  state.items[0].homeWardrobeId = 'wardrobe:missing';

  const result = validateArchiveState(state);

  assert.equal(result.ok, false);
  assert.ok(!result.ok && result.issues.includes(
    'items[0].homeWardrobeId must reference a current wardrobe',
  ));
});

test('rejects duplicate ids within an entity collection', () => {
  const state = makeState();
  state.items.push({ ...state.items[0] });

  const result = validateArchiveState(state);

  assert.equal(result.ok, false);
  assert.ok(!result.ok && result.issues.includes('items ids must be unique'));
});

test('rejects duplicate item access for the same target wardrobe', () => {
  const state = makeState();
  state.itemAccess = [{
    id: 'access:1',
    itemId: 'item:coat',
    wardrobeId: 'wardrobe:mine',
    relation: 'borrowed',
    createdAt: state.createdAt,
    updatedAt: state.updatedAt,
  }, {
    id: 'access:2',
    itemId: 'item:coat',
    wardrobeId: 'wardrobe:mine',
    relation: 'shared',
    createdAt: state.createdAt,
    updatedAt: state.updatedAt,
  }];

  const result = validateArchiveState(state);

  assert.equal(result.ok, false);
  assert.ok(!result.ok && result.issues.includes(
    'itemAccess must be unique by itemId and wardrobeId',
  ));
});

test('rejects a non-normalized symmetric wardrobe relation', () => {
  const state = makeState();
  state.wardrobes.push({
    ...state.wardrobes[0],
    id: 'wardrobe:another',
    name: '另一个衣橱',
  });
  state.wardrobeRelations = [{
    id: 'pair:wrong',
    wardrobeAId: 'wardrobe:mine',
    wardrobeBId: 'wardrobe:another',
    mode: 'connected',
    createdAt: state.createdAt,
    updatedAt: state.updatedAt,
  }];

  const result = validateArchiveState(state);

  assert.equal(result.ok, false);
  assert.ok(!result.ok && result.issues.includes(
    'wardrobeRelations[0] must use its normalized pair',
  ));
});

test('rejects a state without a wardrobe', () => {
  const state = makeState();
  state.wardrobes = [];
  state.items = [];

  const result = validateArchiveState(state);

  assert.equal(result.ok, false);
  assert.ok(!result.ok && result.issues.includes('wardrobes must not be empty'));
});

test('rejects a public archive item with a home wardrobe', () => {
  const state = makeState();
  state.items[0] = {
    ...state.items[0],
    origin: {
      kind: 'public-archive',
      collection: 'met',
      recordId: 'MET-1',
    },
  };

  const result = validateArchiveState(state);

  assert.equal(result.ok, false);
  assert.ok(!result.ok && result.issues.includes(
    'items[0].homeWardrobeId must be null for a public archive item',
  ));
});

test('rejects an outfit containing a reference item use', () => {
  const state = makeState();
  state.outfits = [{
    id: 'outfit:1',
    wardrobeId: 'wardrobe:mine',
    itemUses: [{
      itemId: 'item:coat',
      itemName: '黑色外套',
      sourceWardrobeId: 'wardrobe:mine',
      sourceWardrobeName: '我的衣橱',
      relation: 'reference',
    }],
    createdAt: state.createdAt,
    createdInWardrobe: {
      id: 'wardrobe:mine',
      name: '我的衣橱',
    },
  } as unknown as Outfit];

  const result = validateArchiveState(state);

  assert.equal(result.ok, false);
  assert.ok(!result.ok && result.issues.includes(
    'outfits[0].itemUses[0].relation must be wearable',
  ));
});
