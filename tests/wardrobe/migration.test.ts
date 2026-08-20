import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createLegacyFallbackView,
  loadArchiveSnapshot,
  migrateLegacyWardrobe,
} from '../../app/lib/wardrobe/migration';
import type { MigrationContext, StorageReader } from '../../app/lib/wardrobe/migration';
import { legacyRows, makeState } from '../helpers/fixtures';

const legacyJson = JSON.stringify(legacyRows);
const migrationContext: MigrationContext = {
  now: '2026-08-17T10:00:00.000Z',
  defaultWardrobeId: 'wardrobe:legacy-default',
  itemIdForLegacyRow: (index, legacyId) =>
    `item:legacy:${index}:${legacyId ?? 'missing'}`,
};

class ReadonlyStorage implements StorageReader {
  constructor(private readonly values: Record<string, string | null>) {}

  getItem(key: string): string | null {
    return this.values[key] ?? null;
  }
}

test('does not deduplicate legacy rows that share the same legacy id', () => {
  const result = migrateLegacyWardrobe(legacyJson, migrationContext);

  assert.equal(result.state.items.length, 2);
  assert.deepEqual(result.state.items.map((item) => item.id), [
    'item:legacy:0:PVT-1234',
    'item:legacy:1:PVT-1234',
  ]);
  assert.equal(result.state.migration?.sourceItemCount, 2);
  assert.equal(result.state.migration?.migratedItemCount, 2);
});

test('does not copy a legacy base64 image into serialized v3 metadata', () => {
  const result = migrateLegacyWardrobe(legacyJson, migrationContext);
  const serialized = JSON.stringify(result.state);

  assert.equal(serialized.includes('LEGACY_IMAGE_BYTES'), false);
  assert.deepEqual(result.state.items[0].image, {
    kind: 'legacy',
    storageKey: 'personal_wardrobe',
    legacyIndex: 0,
    legacyId: 'PVT-1234',
  });
});

test('returns an existing valid v3 snapshot without remigrating legacy rows', () => {
  const existing = makeState();
  existing.revision = 7;
  const storage = new ReadonlyStorage({
    aesthetic_archive_v3: JSON.stringify(existing),
    personal_wardrobe: legacyJson,
  });

  const result = loadArchiveSnapshot(storage, migrationContext);

  assert.equal(result.kind, 'v3');
  assert.ok(result.kind === 'v3');
  assert.equal(result.state.revision, 7);
  assert.equal(result.state.items.length, 0);
});

test('keeps migrated item count exactly equal to the legacy array length', () => {
  const rows = [...legacyRows, {
    id: 'PVT-9999',
    basicInfo: { name: '没有图片的围巾', category: 'Accessory' },
    physicalAttributes: { material: 'Unknown' },
  }];

  const result = migrateLegacyWardrobe(JSON.stringify(rows), migrationContext);

  assert.equal(result.state.items.length, rows.length);
  assert.equal(result.state.migration?.itemMap.length, rows.length);
});

test('produces stable ids and fingerprints when the same legacy input repeats', () => {
  const first = migrateLegacyWardrobe(legacyJson, migrationContext);
  const second = migrateLegacyWardrobe(legacyJson, migrationContext);

  assert.deepEqual(
    first.state.items.map((item) => item.id),
    second.state.items.map((item) => item.id),
  );
  assert.equal(
    first.state.migration?.sourceFingerprint,
    second.state.migration?.sourceFingerprint,
  );
});

test('maps a remote legacy image without converting it to an asset', () => {
  const result = migrateLegacyWardrobe(legacyJson, migrationContext);

  assert.deepEqual(result.state.items[1].image, {
    kind: 'remote',
    url: 'https://example.com/coat.jpg',
  });
});

test('keeps the current home valid while preserving migration provenance', () => {
  const result = migrateLegacyWardrobe(legacyJson, migrationContext);

  assert.equal(result.state.wardrobes[0].id, 'wardrobe:legacy-default');
  assert.equal(result.state.items[0].homeWardrobeId, 'wardrobe:legacy-default');
  assert.equal(
    result.state.items[0].createdInWardrobeId,
    'wardrobe:legacy-default',
  );
  assert.equal(result.state.items[0].season, undefined);
  assert.equal(result.state.items[0].thickness, undefined);
});

test('returns an independent read-only fallback view for malformed v2', () => {
  const storage = new ReadonlyStorage({
    aesthetic_archive_v2: '{not-json',
    personal_wardrobe: legacyJson,
  });

  const result = loadArchiveSnapshot(storage, migrationContext);

  assert.equal(result.kind, 'legacy-fallback');
  assert.ok(result.kind === 'legacy-fallback');
  assert.equal(result.view.kind, 'legacy-fallback');
  assert.equal(result.view.sourceItemCount, 2);
  assert.equal('schemaVersion' in result.view, false);
  assert.equal('wardrobes' in result.view, false);
});

test('creates a fallback view without manufacturing v3 entities', () => {
  const view = createLegacyFallbackView(legacyJson, '迁移失败');

  assert.deepEqual(view.items.map((item) => item.legacyIndex), [0, 1]);
  assert.equal(view.items[0].legacyId, 'PVT-1234');
  assert.equal(view.message, '迁移失败');
  assert.equal('items' in view && Array.isArray(view.items), true);
  assert.equal('revision' in view, false);
});

test('does not mutate the legacy source string while loading a migration candidate', () => {
  const before = legacyJson;
  const storage = new ReadonlyStorage({
    aesthetic_archive_v2: null,
    personal_wardrobe: legacyJson,
  });

  const result = loadArchiveSnapshot(storage, migrationContext);

  assert.equal(result.kind, 'migrate-legacy');
  assert.equal(legacyJson, before);
});
