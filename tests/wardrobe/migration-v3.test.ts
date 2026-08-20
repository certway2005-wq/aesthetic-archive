import assert from 'node:assert/strict';
import test from 'node:test';

import {
  loadArchiveSnapshot,
  migrateLegacyWardrobe,
  type MigrationContext,
  type StorageReader,
} from '../../app/lib/wardrobe/migration';

const now = '2026-08-17T12:00:00.000Z';
const context: MigrationContext = {
  now,
  defaultWardrobeId: 'wardrobe:legacy',
  itemIdForLegacyRow: (index) => `item:legacy:${index}`,
};

const legacyRows = [{
  id: 'LEGACY-WINTER',
  imageUrl: 'data:image/png;base64,LEGACY_BYTES',
  basicInfo: { name: '冬季黑色针织', category: 'Top' },
  physicalAttributes: { material: 'Wool' },
  aestheticOntology: {
    colorSeason: '冬季色',
    visualWeight: '中量级',
  },
  archivalNotes: '旧衣橱里的原始备注',
}];
const legacyRaw = JSON.stringify(legacyRows);

const setting = {
  useCases: [],
  stylePreferences: [],
  colorPreferences: [],
  constraints: [],
  avoid: [],
  notes: [],
  tags: [],
};

const v2State = {
  schemaVersion: 2,
  revision: 4,
  createdAt: now,
  updatedAt: now,
  migration: {
    sourceKey: 'personal_wardrobe',
    sourceSchema: 'legacy-personal-array',
    sourceFingerprint: 'literal-fixture',
    sourceItemCount: 1,
    migratedItemCount: 1,
    migratedAt: now,
    itemMap: [{
      legacyIndex: 0,
      legacyId: 'LEGACY-WINTER',
      v2ItemId: 'item:legacy:0',
    }],
  },
  wardrobes: [{
    id: 'wardrobe:legacy',
    name: '我的衣橱',
    type: 'personal',
    rawSetting: '',
    structuredSetting: setting,
    createdAt: now,
    updatedAt: now,
  }],
  items: [{
    id: 'item:legacy:0',
    origin: { kind: 'wardrobe' },
    name: '冬季黑色针织',
    image: {
      kind: 'legacy',
      storageKey: 'personal_wardrobe',
      legacyIndex: 0,
      legacyId: 'LEGACY-WINTER',
    },
    category: 'Top',
    material: 'Wool',
    styleTags: [],
    sceneTags: [],
    rawDescription: '',
    createdInWardrobeId: 'wardrobe:legacy',
    createdInWardrobeName: '我的衣橱',
    homeWardrobeId: 'wardrobe:legacy',
    legacyRef: {
      storageKey: 'personal_wardrobe',
      legacyIndex: 0,
      legacyId: 'LEGACY-WINTER',
    },
    createdAt: now,
    updatedAt: now,
  }],
  itemAccess: [],
  wardrobeRelations: [],
  outfits: [],
};

class LiteralStorage implements StorageReader {
  constructor(private readonly values: Record<string, string | null>) {}

  getItem(key: string): string | null {
    return this.values[key] ?? null;
  }
}

const readCandidate = (result: unknown): Record<string, unknown> => {
  assert.equal(typeof result, 'object');
  assert.notEqual(result, null);
  assert.equal('candidate' in (result as object), true);
  return (result as { candidate: Record<string, unknown> }).candidate;
};

test('legacy migration restores color season, visual weight, and notes into v3', () => {
  const result = migrateLegacyWardrobe(legacyRaw, context);
  const item = result.state.items[0] as unknown as Record<string, unknown>;

  assert.equal(result.state.schemaVersion, 3);
  assert.equal(item.colorSeason, '冬季色');
  assert.equal(item.visualWeight, '中量级');
  assert.equal(item.itemNotes, '旧衣橱里的原始备注');
  assert.equal(item.season, undefined);
  assert.equal(item.thickness, undefined);
  assert.equal(JSON.stringify(result.state).includes('LEGACY_BYTES'), false);
});

test('v2 migration backfills semantic legacy fields by legacy index into a v3 candidate', () => {
  const storage = new LiteralStorage({
    aesthetic_archive_v3: null,
    aesthetic_archive_v2: JSON.stringify(v2State),
    personal_wardrobe: legacyRaw,
  });

  const result = loadArchiveSnapshot(storage, context);
  const candidate = readCandidate(result);
  const item = (candidate.items as Array<Record<string, unknown>>)[0];

  assert.equal((result as { kind: string }).kind, 'migrate-v2');
  assert.equal(candidate.schemaVersion, 3);
  assert.equal(candidate.revision, 4);
  assert.equal(item.colorSeason, '冬季色');
  assert.equal(item.visualWeight, '中量级');
  assert.equal(item.itemNotes, '旧衣橱里的原始备注');
  assert.equal(item.season, undefined);
  assert.equal(item.thickness, undefined);
});

test('a valid v3 snapshot wins over v2 and legacy without remigration', () => {
  const v3 = {
    ...v2State,
    schemaVersion: 3,
    revision: 9,
    items: [{
      ...v2State.items[0],
      colorSeason: '手动修订后的冬季色',
      visualWeight: '轻量级',
      itemNotes: 'v3 用户备注',
    }],
  };
  const storage = new LiteralStorage({
    aesthetic_archive_v3: JSON.stringify(v3),
    aesthetic_archive_v2: JSON.stringify(v2State),
    personal_wardrobe: legacyRaw,
  });

  const result = loadArchiveSnapshot(storage, context) as unknown as {
    kind: string;
    state: typeof v3;
  };

  assert.equal(result.kind, 'v3');
  assert.equal(result.state.revision, 9);
  assert.equal(result.state.items[0].colorSeason, '手动修订后的冬季色');
  assert.equal(result.state.items[0].itemNotes, 'v3 用户备注');
});

test('loading migration candidates never overwrites the source v2 or legacy strings', () => {
  const values = {
    aesthetic_archive_v3: null,
    aesthetic_archive_v2: JSON.stringify(v2State),
    personal_wardrobe: legacyRaw,
  };
  const storage = new LiteralStorage(values);

  const result = loadArchiveSnapshot(storage, context);

  assert.equal((result as { kind: string }).kind, 'migrate-v2');
  assert.equal(values.aesthetic_archive_v2, JSON.stringify(v2State));
  assert.equal(values.personal_wardrobe, legacyRaw);
  assert.equal(values.aesthetic_archive_v3, null);
});
