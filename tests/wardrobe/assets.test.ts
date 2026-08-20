import assert from 'node:assert/strict';
import test from 'node:test';

import {
  collectReferencedAssetIds,
  commitAsset,
  deleteAsset,
  finalizeAssetMetadataSuccess,
  garbageCollectAssets,
  onAssetMetadataFailure,
  readAsset,
  stageAsset,
  stageReplacement,
  type AssetStore,
  type LocalAssetRecord,
} from '../../app/lib/wardrobe/assets';
import { fixedNow, makeState } from '../helpers/fixtures';

class MemoryAssetStore implements AssetStore {
  readonly values = new Map<string, LocalAssetRecord>();

  constructor(initial: LocalAssetRecord[] = []) {
    for (const asset of initial) this.values.set(asset.assetId, asset);
  }

  async put(asset: LocalAssetRecord): Promise<void> {
    this.values.set(asset.assetId, asset);
  }

  async get(assetId: string): Promise<LocalAssetRecord | undefined> {
    return this.values.get(assetId);
  }

  async delete(assetId: string): Promise<void> {
    this.values.delete(assetId);
  }

  async list(): Promise<LocalAssetRecord[]> {
    return [...this.values.values()];
  }

  has(assetId: string): boolean {
    return this.values.has(assetId);
  }
}

const imageBlob = (content = 'image'): Blob =>
  new Blob([content], { type: 'image/png' });

const asset = (
  assetId: string,
  status: 'staged' | 'committed',
): LocalAssetRecord => ({
  assetId,
  blob: imageBlob(assetId),
  status,
  createdAt: fixedNow,
  updatedAt: fixedNow,
});

test('stages, reads, commits, and deletes an asset through the lifecycle API', async () => {
  const store = new MemoryAssetStore();
  const staged = await stageAsset(store, imageBlob(), {
    now: fixedNow,
    newAssetId: () => 'asset:new',
  });

  assert.equal(staged.assetId, 'asset:new');
  assert.equal(staged.status, 'staged');
  assert.equal((await readAsset(store, 'asset:new'))?.blob.type, 'image/png');

  const committed = await commitAsset(
    store,
    'asset:new',
    '2026-08-18T10:00:00.000Z',
  );
  assert.equal(committed?.status, 'committed');
  assert.equal(committed?.createdAt, fixedNow);
  assert.equal(committed?.updatedAt, '2026-08-18T10:00:00.000Z');

  await deleteAsset(store, 'asset:new');
  assert.equal(await readAsset(store, 'asset:new'), undefined);
});

test('does not delete the old asset before replacement metadata succeeds', async () => {
  const store = new MemoryAssetStore([asset('asset:old', 'committed')]);
  const staged = await stageReplacement(store, imageBlob('replacement'), {
    now: fixedNow,
    newAssetId: () => 'asset:new',
  });

  assert.equal(store.has('asset:old'), true);
  assert.equal(store.has(staged.assetId), true);

  await onAssetMetadataFailure(store, staged.assetId);
  assert.equal(store.has('asset:old'), true);
  assert.equal(store.has(staged.assetId), false);
});

test('commits the new asset and removes the old asset only after metadata succeeds', async () => {
  const store = new MemoryAssetStore([asset('asset:old', 'committed')]);
  const staged = await stageReplacement(store, imageBlob('replacement'), {
    now: fixedNow,
    newAssetId: () => 'asset:new',
  });
  const nextState = makeState();
  nextState.items.push({
    id: 'item:coat',
    origin: { kind: 'wardrobe' },
    name: 'Coat',
    image: { kind: 'asset', assetId: staged.assetId },
    styleTags: [],
    sceneTags: [],
    rawDescription: '',
    createdInWardrobeId: 'wardrobe:mine',
    createdInWardrobeName: 'My wardrobe',
    homeWardrobeId: 'wardrobe:mine',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  });

  const removed = await finalizeAssetMetadataSuccess(
    store,
    staged.assetId,
    nextState,
    '2026-08-18T10:00:00.000Z',
  );

  assert.deepEqual(removed, ['asset:old']);
  assert.equal(store.has('asset:old'), false);
  assert.equal((await store.get('asset:new'))?.status, 'committed');
});

test('collects only local asset references from item metadata', () => {
  const state = makeState();
  state.items.push({
    id: 'item:asset',
    origin: { kind: 'wardrobe' },
    name: 'Local',
    image: { kind: 'asset', assetId: 'asset:kept' },
    styleTags: [],
    sceneTags: [],
    rawDescription: '',
    createdInWardrobeId: 'wardrobe:mine',
    createdInWardrobeName: 'My wardrobe',
    homeWardrobeId: 'wardrobe:mine',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  }, {
    id: 'item:legacy',
    origin: { kind: 'wardrobe' },
    name: 'Legacy',
    image: {
      kind: 'legacy',
      storageKey: 'personal_wardrobe',
      legacyIndex: 0,
    },
    styleTags: [],
    sceneTags: [],
    rawDescription: '',
    createdInWardrobeId: 'wardrobe:mine',
    createdInWardrobeName: 'My wardrobe',
    homeWardrobeId: 'wardrobe:mine',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  });

  assert.deepEqual(
    [...collectReferencedAssetIds(state)],
    ['asset:kept'],
  );
});

test('gc removes unreferenced staged and committed assets', async () => {
  const store = new MemoryAssetStore([
    asset('asset:kept', 'staged'),
    asset('asset:orphan-staged', 'staged'),
    asset('asset:orphan-committed', 'committed'),
  ]);
  const state = makeState();
  state.items.push({
    id: 'item:kept',
    origin: { kind: 'wardrobe' },
    name: 'Kept image',
    image: { kind: 'asset', assetId: 'asset:kept' },
    styleTags: [],
    sceneTags: [],
    rawDescription: '',
    createdInWardrobeId: 'wardrobe:mine',
    createdInWardrobeName: 'My wardrobe',
    homeWardrobeId: 'wardrobe:mine',
    createdAt: fixedNow,
    updatedAt: fixedNow,
  });

  const removed = await garbageCollectAssets(state, store);

  assert.deepEqual(removed.sort(), [
    'asset:orphan-committed',
    'asset:orphan-staged',
  ]);
  assert.equal(store.has('asset:kept'), true);
});
