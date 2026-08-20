import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createItem,
  deleteItem,
  evaluateItemAccessStatus,
  moveItem,
  updateItem,
} from '../../app/lib/wardrobe/commands/items';
import type { WardrobeItem } from '../../app/lib/wardrobe/types';
import {
  fixedContext,
  fixedNow,
  makeState,
  makeWardrobe,
} from '../helpers/fixtures';

const makeItem = (): WardrobeItem => ({
  id: 'item:coat',
  origin: { kind: 'wardrobe' },
  name: '黑色外套',
  image: { kind: 'asset', assetId: 'asset:coat' },
  category: 'Outerwear',
  material: 'Wool',
  styleTags: ['克制'],
  sceneTags: ['通勤'],
  rawDescription: '一件黑色外套',
  createdInWardrobeId: 'wardrobe:mine',
  createdInWardrobeName: '我的衣橱',
  homeWardrobeId: 'wardrobe:mine',
  createdAt: fixedNow,
  updatedAt: fixedNow,
});

test('creates an item only from confirmed form data and injected context', () => {
  const state = makeState();

  const result = createItem(state, {
    origin: { kind: 'wardrobe' },
    name: '棕色直筒裤',
    image: { kind: 'none' },
    category: 'Bottom',
    color: '棕色',
    fit: '宽松',
    styleTags: ['复古'],
    sceneTags: [],
    rawDescription: '去年买的棕色宽松直筒裤',
    homeWardrobeId: 'wardrobe:mine',
  }, fixedContext);

  assert.equal(result.ok, true);
  assert.ok(result.ok);
  assert.equal(result.value.itemId, 'item:new-1');
  assert.equal(result.state.items[0].createdInWardrobeId, 'wardrobe:mine');
  assert.equal(result.state.items[0].createdInWardrobeName, '我的衣橱');
  assert.equal(result.state.items[0].createdAt, fixedNow);
  assert.equal(result.state.items[0].category, 'bottom');
  assert.equal(result.state.revision, 0);
});

test('normalizes an edited historical category when it is next saved', () => {
  const state = makeState();
  state.items.push(makeItem());

  const result = updateItem(state, {
    itemId: 'item:coat',
    category: 'Jacket',
  }, fixedContext);

  assert.equal(result.ok, true);
  assert.ok(result.ok);
  assert.equal(result.state.items[0].category, 'outerwear');
});

test('creates independent color-season, visual-weight, and note fields', () => {
  const input = {
    origin: { kind: 'wardrobe' as const },
    name: '冬季黑色针织',
    image: { kind: 'none' as const },
    season: '秋冬可穿',
    thickness: '偏厚',
    colorSeason: '冬季色',
    visualWeight: '中量级',
    itemNotes: '领口有一点紧',
    styleTags: [],
    sceneTags: ['通勤'],
    rawDescription: '冬季色，中量级，秋冬穿。',
    homeWardrobeId: 'wardrobe:mine',
  };

  const result = createItem(makeState(), input, fixedContext);

  assert.equal(result.ok, true);
  assert.ok(result.ok);
  const item = result.state.items[0];
  assert.equal(item.season, '秋冬可穿');
  assert.equal(item.thickness, '偏厚');
  assert.equal(item.colorSeason, '冬季色');
  assert.equal(item.visualWeight, '中量级');
  assert.equal(item.itemNotes, '领口有一点紧');
});

test('rejects a public archive item that is assigned to a home wardrobe', () => {
  const result = createItem(makeState(), {
    origin: {
      kind: 'public-archive',
      collection: 'met',
      recordId: 'MET-1',
    },
    name: 'Evening dress',
    image: { kind: 'remote', url: 'https://example.com/dress.jpg' },
    styleTags: [],
    sceneTags: [],
    rawDescription: '',
    homeWardrobeId: 'wardrobe:mine',
  }, fixedContext);

  assert.equal(result.ok, false);
  assert.ok(!result.ok);
  assert.equal(result.error.code, 'VALIDATION_ERROR');
});

test('updates editable fields without changing immutable provenance', () => {
  const state = makeState();
  state.items.push(makeItem());

  const result = updateItem(state, {
    itemId: 'item:coat',
    name: '长款黑色外套',
    material: '羊毛',
    styleTags: ['正式'],
  }, {
    ...fixedContext,
    now: '2026-08-18T09:00:00.000Z',
  });

  assert.equal(result.ok, true);
  assert.ok(result.ok);
  const item = result.state.items[0];
  assert.equal(item.name, '长款黑色外套');
  assert.equal(item.material, '羊毛');
  assert.equal(item.createdInWardrobeId, 'wardrobe:mine');
  assert.equal(item.createdInWardrobeName, '我的衣橱');
  assert.equal(item.createdAt, fixedNow);
  assert.equal(item.updatedAt, '2026-08-18T09:00:00.000Z');
});

test('updates semantic item fields without changing home or access', () => {
  const state = makeState();
  state.items.push(makeItem());
  state.itemAccess = [{
    id: 'access:irene',
    itemId: 'item:coat',
    wardrobeId: 'wardrobe:mine',
    relation: 'shared',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  }];
  const accessBefore = structuredClone(state.itemAccess);
  const input = {
    itemId: 'item:coat',
    colorSeason: '冬季色',
    visualWeight: '中量级',
    itemNotes: '只适合干冷天气',
    season: '冬季',
    thickness: '厚',
    sceneTags: ['通勤', '正式'],
    rawDescription: '一件偏正式的冬季外套',
  };

  const result = updateItem(state, input, fixedContext);

  assert.equal(result.ok, true);
  assert.ok(result.ok);
  const item = result.state.items[0];
  assert.equal(item.colorSeason, '冬季色');
  assert.equal(item.visualWeight, '中量级');
  assert.equal(item.itemNotes, '只适合干冷天气');
  assert.equal(item.season, '冬季');
  assert.equal(item.thickness, '厚');
  assert.deepEqual(item.sceneTags, ['通勤', '正式']);
  assert.equal(item.homeWardrobeId, 'wardrobe:mine');
  assert.deepEqual(result.state.itemAccess, accessBefore);
});

test('deletes current item metadata and access while retaining outfit history', () => {
  const state = makeState();
  state.items.push(makeItem());
  state.itemAccess = [{
    id: 'access:coat',
    itemId: 'item:coat',
    wardrobeId: 'wardrobe:mine',
    relation: 'shared',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  }];
  state.outfits = [{
    id: 'outfit:1',
    wardrobeId: 'wardrobe:mine',
    itemUses: [{
      itemId: 'item:coat',
      itemName: '黑色外套',
      sourceWardrobeId: 'wardrobe:mine',
      sourceWardrobeName: '我的衣橱',
      relation: 'owned',
    }],
    createdAt: fixedNow,
    createdInWardrobe: {
      id: 'wardrobe:mine',
      name: '我的衣橱',
    },
  }];

  const result = deleteItem(state, { itemId: 'item:coat' }, fixedContext);

  assert.equal(result.ok, true);
  assert.ok(result.ok);
  assert.equal(result.state.items.length, 0);
  assert.equal(result.state.itemAccess.length, 0);
  assert.equal(result.state.outfits.length, 1);
  assert.equal(result.state.outfits[0].itemUses[0].itemName, '黑色外套');
});

test('move keeps every existing access and pauses isolated targets', () => {
  const state = makeState();
  state.wardrobes.push(
    makeWardrobe('wardrobe:tokyo', '东京五日'),
    makeWardrobe('wardrobe:shared', '共同衣橱'),
  );
  state.items.push(makeItem());
  state.itemAccess = [{
    id: 'access:mine',
    itemId: 'item:coat',
    wardrobeId: 'wardrobe:mine',
    relation: 'borrowed',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  }, {
    id: 'access:tokyo',
    itemId: 'item:coat',
    wardrobeId: 'wardrobe:tokyo',
    relation: 'shared',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  }, {
    id: 'access:shared',
    itemId: 'item:coat',
    wardrobeId: 'wardrobe:shared',
    relation: 'shared',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  }];
  const beforeAccess = structuredClone(state.itemAccess);

  const result = moveItem(state, {
    itemId: 'item:coat',
    destinationWardrobeId: 'wardrobe:tokyo',
  }, fixedContext);

  assert.equal(result.ok, true);
  assert.ok(result.ok);
  assert.deepEqual(result.state.itemAccess, beforeAccess);
  assert.equal(result.state.wardrobeRelations.length, 0);
  assert.deepEqual(
    evaluateItemAccessStatus(result.state, beforeAccess[0]),
    { status: 'paused', reason: 'wardrobes-isolated' },
  );
  assert.deepEqual(
    evaluateItemAccessStatus(result.state, beforeAccess[1]),
    { status: 'paused', reason: 'target-is-current-home' },
  );
  assert.deepEqual(
    evaluateItemAccessStatus(result.state, beforeAccess[2]),
    { status: 'paused', reason: 'wardrobes-isolated' },
  );
});

test('move does not change original provenance', () => {
  const state = makeState();
  state.wardrobes.push(makeWardrobe('wardrobe:tokyo', '东京五日'));
  state.items.push(makeItem());

  const result = moveItem(state, {
    itemId: 'item:coat',
    destinationWardrobeId: 'wardrobe:tokyo',
  }, fixedContext);

  assert.equal(result.ok, true);
  assert.ok(result.ok);
  assert.equal(result.state.items[0].homeWardrobeId, 'wardrobe:tokyo');
  assert.equal(result.state.items[0].createdInWardrobeId, 'wardrobe:mine');
  assert.equal(result.state.items[0].createdInWardrobeName, '我的衣橱');
});

test('evaluates a connected directional access as active', () => {
  const state = makeState();
  state.wardrobes.push(makeWardrobe('wardrobe:irene', 'Irene'));
  state.items.push(makeItem());
  state.itemAccess = [{
    id: 'access:irene',
    itemId: 'item:coat',
    wardrobeId: 'wardrobe:irene',
    relation: 'borrowed',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  }];
  state.wardrobeRelations = [{
    id: 'pair:wardrobe:irene:wardrobe:mine',
    wardrobeAId: 'wardrobe:irene',
    wardrobeBId: 'wardrobe:mine',
    mode: 'connected',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  }];

  assert.deepEqual(evaluateItemAccessStatus(state, state.itemAccess[0]), {
    status: 'active',
  });
});
