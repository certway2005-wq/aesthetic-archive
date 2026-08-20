import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveWardrobeContext } from '../../app/lib/wardrobe/context';
import type {
  AestheticArchiveV3,
  WardrobeItem,
} from '../../app/lib/wardrobe/types';
import {
  fixedNow,
  makeState,
  makeWardrobe,
} from '../helpers/fixtures';

const makeItem = (
  id: string,
  homeWardrobeId: string,
  fields: Partial<WardrobeItem> = {},
): WardrobeItem => ({
  id,
  origin: { kind: 'wardrobe' },
  name: id,
  image: { kind: 'none' },
  styleTags: [],
  sceneTags: [],
  rawDescription: '',
  createdInWardrobeId: homeWardrobeId,
  createdInWardrobeName: homeWardrobeId,
  homeWardrobeId,
  createdAt: fixedNow,
  updatedAt: fixedNow,
  ...fields,
});

const twoWardrobes = (): AestheticArchiveV3 => {
  const state = makeState();
  state.wardrobes.push(makeWardrobe('wardrobe:irene', 'Irene'));
  return state;
};

test('excludes isolated wardrobe items before building the chat payload', () => {
  const state = twoWardrobes();
  state.items = [
    makeItem('mine-gym-top', 'wardrobe:mine', { sceneTags: ['健身'] }),
    makeItem('irene-private-dress', 'wardrobe:irene', { category: 'Dress' }),
  ];

  const resolved = resolveWardrobeContext(
    state,
    'wardrobe:mine',
    '今天去健身',
    [],
  );

  assert.deepEqual(
    resolved.context.wearableItems.map((item) => item.id),
    ['mine-gym-top'],
  );
  assert.equal(
    JSON.stringify(resolved).includes('irene-private-dress'),
    false,
  );
});

test('includes only active directional access from a connected wardrobe', () => {
  const state = twoWardrobes();
  state.items = [
    makeItem('mine-top', 'wardrobe:mine'),
    makeItem('irene-shirt', 'wardrobe:irene', { name: '白衬衫' }),
    makeItem('irene-secret', 'wardrobe:irene'),
  ];
  state.wardrobeRelations = [{
    id: 'pair:wardrobe:irene:wardrobe:mine',
    wardrobeAId: 'wardrobe:irene',
    wardrobeBId: 'wardrobe:mine',
    mode: 'connected',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  }];
  state.itemAccess = [{
    id: 'access:irene-shirt:mine',
    itemId: 'irene-shirt',
    wardrobeId: 'wardrobe:mine',
    relation: 'borrowed',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  }];

  const resolved = resolveWardrobeContext(
    state,
    'wardrobe:mine',
    '白衬衫',
    [],
  );

  assert.deepEqual(
    resolved.context.wearableItems.map((item) => ({
      id: item.id,
      relation: item.relation,
      sourceWardrobeName: item.sourceWardrobeName,
    })),
    [{
      id: 'irene-shirt',
      relation: 'borrowed',
      sourceWardrobeName: 'Irene',
    }, {
      id: 'mine-top',
      relation: 'owned',
      sourceWardrobeName: '我的衣橱',
    }],
  );
  assert.equal(
    resolved.context.wearableItems.some((item) => item.id === 'irene-secret'),
    false,
  );
});

test('ranks a real hot-weather gym item ahead of the first ten ordinary items', () => {
  const state = makeState();
  state.items = Array.from({ length: 10 }, (_, index) => makeItem(
    `ordinary-trousers-${index}`,
    'wardrobe:mine',
    {
      category: 'Bottom',
      name: `普通休闲裤 ${index}`,
    },
  ));
  state.items.push(makeItem('summer-gym-top', 'wardrobe:mine', {
    name: '轻薄运动上衣',
    category: 'Top',
    season: '夏季',
    thickness: '轻薄',
    sceneTags: ['健身', '运动'],
    styleTags: ['运动'],
    itemNotes: '高温训练时穿过',
  }));

  const resolved = resolveWardrobeContext(
    state,
    'wardrobe:mine',
    '今天好热，我想去健身穿什么',
    [],
  );

  assert.equal(resolved.context.wearableItems.length, 10);
  assert.equal(resolved.context.wearableItems[0].id, 'summer-gym-top');
  assert.equal(
    resolved.context.wearableItems.some((item) => item.id === 'ordinary-trousers-9'),
    false,
  );
  assert.equal(resolved.manifest.selection.accessibleWearableTotal, 11);
  assert.equal(resolved.manifest.selection.selectedWearableCount, 10);
});

test('keeps real wearable semantics and omits unknown scalar fields', () => {
  const state = makeState();
  state.items = [makeItem('known-top', 'wardrobe:mine', {
    name: '冬季黑色针织',
    category: 'Top',
    color: '黑色',
    material: '羊毛',
    silhouette: '直筒',
    fit: '宽松',
    season: '冬季',
    thickness: '偏厚',
    colorSeason: '冬季色',
    visualWeight: '中量级',
    sceneTags: ['通勤'],
    styleTags: ['简洁'],
    itemNotes: '室内可能偏热',
  }), makeItem('unknown-top', 'wardrobe:mine')];

  const resolved = resolveWardrobeContext(
    state,
    'wardrobe:mine',
    '冬季黑色通勤',
    [],
  );
  const known = resolved.context.wearableItems[0];
  const unknown = resolved.context.wearableItems.find(
    (candidate) => candidate.id === 'unknown-top',
  );

  assert.deepEqual(known, {
    id: 'known-top',
    name: '冬季黑色针织',
    category: 'Top',
    color: '黑色',
    material: '羊毛',
    silhouette: '直筒',
    fit: '宽松',
    season: '冬季',
    thickness: '偏厚',
    colorSeason: '冬季色',
    visualWeight: '中量级',
    sceneTags: ['通勤'],
    styleTags: ['简洁'],
    itemNotes: '室内可能偏热',
    relation: 'owned',
    sourceWardrobeName: '我的衣橱',
  });
  assert.ok(unknown);
  assert.equal('category' in unknown, false);
  assert.equal('season' in unknown, false);
  assert.equal('itemNotes' in unknown, false);
});

test('keeps saved and retrieved archive references distinct without persisting retrieval', () => {
  const state = makeState();
  state.items = [{
    id: 'saved-met-dress',
    origin: { kind: 'public-archive', collection: 'met', recordId: 'met:1' },
    name: 'Saved Black Dress',
    image: { kind: 'none' },
    color: 'Black',
    styleTags: [],
    sceneTags: [],
    rawDescription: '',
    createdInWardrobeId: null,
    createdInWardrobeName: null,
    homeWardrobeId: null,
    createdAt: fixedNow,
    updatedAt: fixedNow,
  }];
  state.itemAccess = [{
    id: 'access:saved-met-dress:mine',
    itemId: 'saved-met-dress',
    wardrobeId: 'wardrobe:mine',
    relation: 'reference',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  }];

  const resolved = resolveWardrobeContext(state, 'wardrobe:mine', 'Black Dress', [{
    id: 'met:1',
    source: 'MET',
    basicInfo: { name: 'Saved Black Dress' },
  }, {
    id: 'cma:2',
    source: 'CMA',
    basicInfo: { name: 'Black Dress Study' },
  }]);

  assert.deepEqual(resolved.context.referenceItems, [{
    id: 'saved-met-dress',
    name: 'Saved Black Dress',
    color: 'Black',
    relation: 'reference',
    sourceName: 'MET',
    referenceSource: 'saved',
  }, {
    id: 'cma:2',
    name: 'Black Dress Study',
    relation: 'reference',
    sourceName: 'CMA',
    referenceSource: 'retrieved',
  }]);
  assert.equal(resolved.manifest.selection.savedReferenceTotal, 1);
  assert.equal(resolved.manifest.selection.retrievedReferenceCount, 1);
  assert.equal(state.items.length, 1, 'retrieval stays outside archive state');
});

test('never follows an access transitively through another wardrobe', () => {
  const state = twoWardrobes();
  state.wardrobes.push(makeWardrobe('wardrobe:victor', 'Victor'));
  state.items = [makeItem('victor-shirt', 'wardrobe:victor')];
  state.wardrobeRelations = [{
    id: 'pair:wardrobe:irene:wardrobe:victor',
    wardrobeAId: 'wardrobe:irene',
    wardrobeBId: 'wardrobe:victor',
    mode: 'connected',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  }];
  state.itemAccess = [{
    id: 'access:victor-shirt:irene',
    itemId: 'victor-shirt',
    wardrobeId: 'wardrobe:irene',
    relation: 'borrowed',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  }];

  const mine = resolveWardrobeContext(state, 'wardrobe:mine', 'shirt', []);
  const irene = resolveWardrobeContext(state, 'wardrobe:irene', 'shirt', []);
  assert.equal(mine.context.wearableItems.some((item) => item.id === 'victor-shirt'), false);
  assert.equal(irene.context.wearableItems.some((item) => item.id === 'victor-shirt'), true);
});
