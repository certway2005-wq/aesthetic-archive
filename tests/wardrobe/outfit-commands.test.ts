import assert from 'node:assert/strict';
import test from 'node:test';

import { saveOutfit } from '../../app/lib/wardrobe/commands/outfits';
import type { WardrobeItem } from '../../app/lib/wardrobe/types';
import {
  fixedContext,
  fixedNow,
  makeState,
  makeWardrobe,
} from '../helpers/fixtures';

const makeItem = (
  id: string,
  name: string,
  homeWardrobeId: string | null,
): WardrobeItem => ({
  id,
  origin: homeWardrobeId === null
    ? { kind: 'public-archive', collection: 'met', recordId: id }
    : { kind: 'wardrobe' },
  name,
  image: { kind: 'none' },
  styleTags: [],
  sceneTags: [],
  rawDescription: '',
  createdInWardrobeId: homeWardrobeId,
  createdInWardrobeName: homeWardrobeId === null ? null : 'Source wardrobe',
  homeWardrobeId,
  createdAt: fixedNow,
  updatedAt: fixedNow,
});

test('saves owned and actively borrowed items as immutable snapshots', () => {
  const state = makeState();
  state.wardrobes.push(makeWardrobe('wardrobe:irene', 'Irene'));
  state.items.push(
    makeItem('item:owned', 'White shirt', 'wardrobe:mine'),
    makeItem('item:borrowed', 'Black coat', 'wardrobe:irene'),
  );
  state.wardrobeRelations.push({
    id: 'pair:wardrobe:irene:wardrobe:mine',
    wardrobeAId: 'wardrobe:irene',
    wardrobeBId: 'wardrobe:mine',
    mode: 'connected',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  });
  state.itemAccess.push({
    id: 'access:borrowed',
    itemId: 'item:borrowed',
    wardrobeId: 'wardrobe:mine',
    relation: 'borrowed',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  });

  const result = saveOutfit(state, {
    wardrobeId: 'wardrobe:mine',
    title: 'Monday',
    itemIds: ['item:owned', 'item:borrowed'],
  }, fixedContext);

  assert.equal(result.ok, true);
  assert.ok(result.ok);
  assert.deepEqual(result.state.outfits[0].itemUses, [{
    itemId: 'item:owned',
    itemName: 'White shirt',
    sourceWardrobeId: 'wardrobe:mine',
    sourceWardrobeName: state.wardrobes[0].name,
    relation: 'owned',
  }, {
    itemId: 'item:borrowed',
    itemName: 'Black coat',
    sourceWardrobeId: 'wardrobe:irene',
    sourceWardrobeName: 'Irene',
    relation: 'borrowed',
  }]);
  assert.equal('itemIds' in result.state.outfits[0], false);

  state.items[0].name = 'Renamed later';
  state.wardrobes[1].name = 'Renamed source later';
  assert.equal(result.state.outfits[0].itemUses[0].itemName, 'White shirt');
  assert.equal(result.state.outfits[0].itemUses[1].sourceWardrobeName, 'Irene');
});

test('rejects a reference item as a wearable Outfit item', () => {
  const state = makeState();
  state.items.push(makeItem('item:met', 'Museum coat', null));
  state.itemAccess.push({
    id: 'access:met',
    itemId: 'item:met',
    wardrobeId: 'wardrobe:mine',
    relation: 'reference',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  });

  const result = saveOutfit(state, {
    wardrobeId: 'wardrobe:mine',
    itemIds: ['item:met'],
  }, fixedContext);

  assert.equal(result.ok, false);
  assert.ok(!result.ok);
  assert.equal(result.error.code, 'REFERENCE_NOT_WEARABLE');
  assert.equal(state.outfits.length, 0);
});

test('rejects a paused cross-wardrobe item', () => {
  const state = makeState();
  state.wardrobes.push(makeWardrobe('wardrobe:irene', 'Irene'));
  state.items.push(makeItem('item:borrowed', 'Black coat', 'wardrobe:irene'));
  state.itemAccess.push({
    id: 'access:borrowed',
    itemId: 'item:borrowed',
    wardrobeId: 'wardrobe:mine',
    relation: 'borrowed',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  });

  const result = saveOutfit(state, {
    wardrobeId: 'wardrobe:mine',
    itemIds: ['item:borrowed'],
  }, fixedContext);

  assert.equal(result.ok, false);
  assert.ok(!result.ok);
  assert.equal(result.error.code, 'RELATION_BLOCKED');
});
