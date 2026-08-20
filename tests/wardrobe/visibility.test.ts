import assert from 'node:assert/strict';
import test from 'node:test';

import { collectVisibleWardrobeItems } from '../../app/lib/wardrobe/visibility';
import type { AestheticArchiveV3, WardrobeItem } from '../../app/lib/wardrobe/types';
import { fixedNow, makeState, makeWardrobe } from '../helpers/fixtures';

const makeItem = (
  id: string,
  homeWardrobeId: string | null,
  origin: WardrobeItem['origin'] = { kind: 'wardrobe' },
): WardrobeItem => ({
  id,
  origin,
  name: id,
  image: { kind: 'remote', url: `https://example.test/${id}.jpg` },
  styleTags: [],
  sceneTags: [],
  rawDescription: '',
  createdInWardrobeId: homeWardrobeId,
  createdInWardrobeName: homeWardrobeId,
  homeWardrobeId,
  createdAt: fixedNow,
  updatedAt: fixedNow,
});

const makePreviewState = (): AestheticArchiveV3 => {
  const state = makeState();
  state.wardrobes.push(makeWardrobe('wardrobe:irene', 'Irene'));
  state.items = [
    makeItem('irene-owned', 'wardrobe:irene'),
    makeItem('victor-shared', 'wardrobe:mine'),
    makeItem('victor-borrowed', 'wardrobe:mine'),
    makeItem(
      'met-reference',
      null,
      { kind: 'public-archive', collection: 'met', recordId: 'met:1' },
    ),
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
    id: 'access:shared',
    itemId: 'victor-shared',
    wardrobeId: 'wardrobe:irene',
    relation: 'shared',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  }, {
    id: 'access:borrowed',
    itemId: 'victor-borrowed',
    wardrobeId: 'wardrobe:irene',
    relation: 'borrowed',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  }, {
    id: 'access:reference',
    itemId: 'met-reference',
    wardrobeId: 'wardrobe:irene',
    relation: 'reference',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  }];
  return state;
};

test('visible wardrobe items include owned and active wearable access but not references', () => {
  const state = makePreviewState();

  const visible = collectVisibleWardrobeItems(state, 'wardrobe:irene');

  assert.equal(visible.length, 3, 'the visible count is the real wearable count');
  assert.deepEqual(visible.map(({ item, relation }) => ({
    id: item.id,
    relation,
  })), [{
    id: 'irene-owned',
    relation: 'owned',
  }, {
    id: 'victor-shared',
    relation: 'shared',
  }, {
    id: 'victor-borrowed',
    relation: 'borrowed',
  }]);
});

test('visible wardrobe items keep access records but hide them when wardrobes are isolated', () => {
  const state = makePreviewState();
  state.wardrobeRelations[0] = {
    ...state.wardrobeRelations[0],
    mode: 'isolated',
  };

  const visible = collectVisibleWardrobeItems(state, 'wardrobe:irene');

  assert.deepEqual(visible.map(({ item }) => item.id), ['irene-owned']);
  assert.equal(state.itemAccess.length, 3, 'visibility does not mutate retained access');
});
