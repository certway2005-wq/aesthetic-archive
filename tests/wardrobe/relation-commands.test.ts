import assert from 'node:assert/strict';
import test from 'node:test';

import {
  previewItemAccessAfterMove,
  setItemAccess,
  setWardrobeRelation,
  splitWardrobe,
} from '../../app/lib/wardrobe/commands/relations';
import type {
  CommandContext,
  WardrobeItem,
} from '../../app/lib/wardrobe/types';
import {
  fixedContext,
  fixedNow,
  makeState,
  makeWardrobe,
} from '../helpers/fixtures';

const makeItem = (
  id = 'item:coat',
  homeWardrobeId = 'wardrobe:mine',
): WardrobeItem => ({
  id,
  origin: { kind: 'wardrobe' },
  name: 'Black coat',
  image: { kind: 'none' },
  styleTags: [],
  sceneTags: [],
  rawDescription: '',
  createdInWardrobeId: 'wardrobe:mine',
  createdInWardrobeName: 'My wardrobe',
  homeWardrobeId,
  createdAt: fixedNow,
  updatedAt: fixedNow,
});

const sequentialContext = (): CommandContext => {
  const counts = new Map<string, number>();
  return {
    now: fixedNow,
    newId: (kind) => {
      const next = (counts.get(kind) ?? 0) + 1;
      counts.set(kind, next);
      return `${kind}:generated-${next}`;
    },
  };
};

test('stores B-A as the same normalized relation as A-B', () => {
  const state = makeState();
  state.wardrobes.push(makeWardrobe('wardrobe:irene', 'Irene'));

  const first = setWardrobeRelation(state, {
    wardrobeAId: 'wardrobe:mine',
    wardrobeBId: 'wardrobe:irene',
    mode: 'connected',
  }, fixedContext);
  assert.equal(first.ok, true);
  assert.ok(first.ok);
  assert.equal(
    first.state.wardrobeRelations[0].id,
    'pair:wardrobe:irene:wardrobe:mine',
  );

  const reverse = setWardrobeRelation(first.state, {
    wardrobeAId: 'wardrobe:irene',
    wardrobeBId: 'wardrobe:mine',
    mode: 'isolated',
  }, { ...fixedContext, now: '2026-08-18T10:00:00.000Z' });
  assert.equal(reverse.ok, true);
  assert.ok(reverse.ok);
  assert.equal(reverse.state.wardrobeRelations.length, 1);
  assert.equal(reverse.state.wardrobeRelations[0].mode, 'isolated');
  assert.equal(reverse.state.wardrobeRelations[0].createdAt, fixedNow);
});

test('stores ItemAccess only for its directed target wardrobe', () => {
  const state = makeState();
  state.wardrobes.push(makeWardrobe('wardrobe:irene', 'Irene'));
  state.items.push(makeItem());
  state.wardrobeRelations.push({
    id: 'pair:wardrobe:irene:wardrobe:mine',
    wardrobeAId: 'wardrobe:irene',
    wardrobeBId: 'wardrobe:mine',
    mode: 'connected',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  });

  const result = setItemAccess(state, {
    itemId: 'item:coat',
    wardrobeId: 'wardrobe:irene',
    relation: 'borrowed',
  }, fixedContext);

  assert.equal(result.ok, true);
  assert.ok(result.ok);
  assert.deepEqual(result.state.itemAccess.map((access) => ({
    itemId: access.itemId,
    wardrobeId: access.wardrobeId,
    relation: access.relation,
  })), [{
    itemId: 'item:coat',
    wardrobeId: 'wardrobe:irene',
    relation: 'borrowed',
  }]);
  assert.equal(
    result.state.itemAccess.some(
      (access) => access.wardrobeId === 'wardrobe:mine',
    ),
    false,
  );
});

test('keeps private access blocked while wardrobes are isolated', () => {
  const state = makeState();
  state.wardrobes.push(makeWardrobe('wardrobe:irene', 'Irene'));
  state.items.push(makeItem());

  const result = setItemAccess(state, {
    itemId: 'item:coat',
    wardrobeId: 'wardrobe:irene',
    relation: 'shared',
  }, fixedContext);

  assert.equal(result.ok, false);
  assert.ok(!result.ok);
  assert.equal(result.error.code, 'RELATION_BLOCKED');
  assert.equal(state.itemAccess.length, 0);
});

test('allows a public archive reference without a wardrobe relation', () => {
  const state = makeState();
  state.items.push({
    ...makeItem('item:met'),
    origin: {
      kind: 'public-archive',
      collection: 'met',
      recordId: 'MET-1',
    },
    homeWardrobeId: null,
    createdInWardrobeId: null,
    createdInWardrobeName: null,
  });

  const result = setItemAccess(state, {
    itemId: 'item:met',
    wardrobeId: 'wardrobe:mine',
    relation: 'reference',
  }, fixedContext);

  assert.equal(result.ok, true);
  assert.ok(result.ok);
  assert.equal(result.state.itemAccess[0].relation, 'reference');
});

test('move preview retains every access and reports active and paused outcomes', () => {
  const state = makeState();
  state.wardrobes.push(
    makeWardrobe('wardrobe:travel', 'Travel'),
    makeWardrobe('wardrobe:shared', 'Shared'),
  );
  state.items.push(makeItem());
  state.itemAccess.push({
    id: 'access:travel',
    itemId: 'item:coat',
    wardrobeId: 'wardrobe:travel',
    relation: 'borrowed',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  }, {
    id: 'access:shared',
    itemId: 'item:coat',
    wardrobeId: 'wardrobe:shared',
    relation: 'shared',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  });
  state.wardrobeRelations.push({
    id: 'pair:wardrobe:shared:wardrobe:travel',
    wardrobeAId: 'wardrobe:shared',
    wardrobeBId: 'wardrobe:travel',
    mode: 'connected',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  });

  const result = previewItemAccessAfterMove(state, {
    itemId: 'item:coat',
    destinationWardrobeId: 'wardrobe:travel',
  });

  assert.equal(result.ok, true);
  assert.ok(result.ok);
  assert.equal(result.state, state);
  assert.equal(result.state.wardrobeRelations.length, 1);
  assert.deepEqual(result.value.accesses.map(({ access, status, reason }) => ({
    id: access.id,
    status,
    ...(reason ? { reason } : {}),
  })), [{
    id: 'access:travel',
    status: 'paused',
    reason: 'target-is-current-home',
  }, {
    id: 'access:shared',
    status: 'active',
  }]);
});

test('linked split creates a wardrobe, connected relation, and shared access atomically', () => {
  const state = makeState();
  state.items.push(makeItem('item:coat'), makeItem('item:trousers'));

  const result = splitWardrobe(state, {
    sourceWardrobeId: 'wardrobe:mine',
    wardrobe: {
      name: 'Trip capsule',
      type: 'travel',
      rawSetting: 'A short trip.',
      structuredSetting: {
        useCases: ['travel'],
        stylePreferences: [],
        colorPreferences: [],
        constraints: [],
        avoid: [],
        notes: [],
        tags: [],
      },
    },
    itemIds: ['item:coat', 'item:trousers'],
    mode: 'link',
  }, sequentialContext());

  assert.equal(result.ok, true);
  assert.ok(result.ok);
  assert.equal(result.value.wardrobeId, 'wardrobe:generated-1');
  assert.deepEqual(result.state.items.map((item) => item.homeWardrobeId), [
    'wardrobe:mine',
    'wardrobe:mine',
  ]);
  assert.deepEqual(result.state.itemAccess.map((access) => ({
    id: access.id,
    itemId: access.itemId,
    wardrobeId: access.wardrobeId,
    relation: access.relation,
  })), [{
    id: 'access:generated-1',
    itemId: 'item:coat',
    wardrobeId: 'wardrobe:generated-1',
    relation: 'shared',
  }, {
    id: 'access:generated-2',
    itemId: 'item:trousers',
    wardrobeId: 'wardrobe:generated-1',
    relation: 'shared',
  }]);
  assert.equal(result.state.wardrobeRelations[0].mode, 'connected');
});

test('move split changes home while retaining provenance and existing access', () => {
  const state = makeState();
  state.wardrobes.push(makeWardrobe('wardrobe:shared', 'Shared'));
  state.items.push(makeItem());
  state.itemAccess.push({
    id: 'access:shared',
    itemId: 'item:coat',
    wardrobeId: 'wardrobe:shared',
    relation: 'shared',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  });

  const result = splitWardrobe(state, {
    sourceWardrobeId: 'wardrobe:mine',
    wardrobe: {
      name: 'New home',
      type: 'custom',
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
    },
    itemIds: ['item:coat'],
    mode: 'move',
  }, sequentialContext());

  assert.equal(result.ok, true);
  assert.ok(result.ok);
  assert.equal(result.state.items[0].homeWardrobeId, 'wardrobe:generated-1');
  assert.equal(result.state.items[0].createdInWardrobeId, 'wardrobe:mine');
  assert.deepEqual(result.state.itemAccess, state.itemAccess);
  assert.deepEqual(result.state.wardrobeRelations, state.wardrobeRelations);
});

test('split rejects an item that is only borrowed by the source wardrobe', () => {
  const state = makeState();
  state.wardrobes.push(makeWardrobe('wardrobe:irene', 'Irene'));
  state.items.push(makeItem('item:irene-coat', 'wardrobe:irene'));
  state.itemAccess.push({
    id: 'access:mine',
    itemId: 'item:irene-coat',
    wardrobeId: 'wardrobe:mine',
    relation: 'borrowed',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  });

  const result = splitWardrobe(state, {
    sourceWardrobeId: 'wardrobe:mine',
    wardrobe: {
      name: 'Invalid split',
      type: 'custom',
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
    },
    itemIds: ['item:irene-coat'],
    mode: 'link',
  }, sequentialContext());

  assert.equal(result.ok, false);
  assert.ok(!result.ok);
  assert.equal(result.error.code, 'RELATION_BLOCKED');
  assert.equal(state.wardrobes.length, 2);
});
