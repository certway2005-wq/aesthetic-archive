import {
  createEmptySetting,
  validateArchiveState,
  validateArchiveV2State,
} from './schema';
import type {
  AestheticArchiveV2,
  AestheticArchiveV3,
  ItemImage,
  LegacyFallbackItem,
  LegacyFallbackView,
  WardrobeItem,
} from './types';
import { normalizeCategory } from './categories';

export const V3_STORAGE_KEY = 'aesthetic_archive_v3';
export const V2_STORAGE_KEY = 'aesthetic_archive_v2';
export const LEGACY_STORAGE_KEY = 'personal_wardrobe';

export interface StorageReader {
  getItem(key: string): string | null;
}

export interface MigrationContext {
  now: string;
  defaultWardrobeId: string;
  itemIdForLegacyRow: (index: number, legacyId?: string) => string;
}

export interface MigrationResult {
  state: AestheticArchiveV3;
}

export type ArchiveLoadResult =
  | { kind: 'v3'; state: AestheticArchiveV3 }
  | { kind: 'migrate-v2'; candidate: AestheticArchiveV3 }
  | { kind: 'migrate-legacy'; candidate: AestheticArchiveV3 }
  | { kind: 'legacy-fallback'; view: LegacyFallbackView }
  | { kind: 'empty'; candidate: AestheticArchiveV3 };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const readString = (
  record: Record<string, unknown>,
  ...path: string[]
): string | undefined => {
  let current: unknown = record;
  for (const segment of path) {
    if (!isRecord(current)) return undefined;
    current = current[segment];
  }
  return typeof current === 'string' ? current : undefined;
};

const parseLegacyRows = (raw: string): Record<string, unknown>[] => {
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || !parsed.every(isRecord)) {
    throw new TypeError('Legacy wardrobe must be an array of records');
  }
  return parsed;
};

const fingerprint = (raw: string): string => {
  let hash = 0x811c9dc5;
  for (let index = 0; index < raw.length; index += 1) {
    hash ^= raw.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fnv1a:${(hash >>> 0).toString(16).padStart(8, '0')}`;
};

const mapLegacyImage = (
  row: Record<string, unknown>,
  legacyIndex: number,
  legacyId?: string,
): ItemImage => {
  const imageUrl = readString(row, 'imageUrl');
  if (!imageUrl) return { kind: 'none' };
  if (imageUrl.startsWith('data:')) {
    return {
      kind: 'legacy',
      storageKey: 'personal_wardrobe',
      legacyIndex,
      ...(legacyId ? { legacyId } : {}),
    };
  }
  return { kind: 'remote', url: imageUrl };
};

const createBaseState = (
  context: MigrationContext,
  items: WardrobeItem[] = [],
): AestheticArchiveV3 => ({
  schemaVersion: 3,
  revision: 0,
  createdAt: context.now,
  updatedAt: context.now,
  wardrobes: [{
    id: context.defaultWardrobeId,
    name: '我的衣橱',
    type: 'personal',
    rawSetting: '',
    structuredSetting: createEmptySetting(),
    createdAt: context.now,
    updatedAt: context.now,
  }],
  items,
  itemAccess: [],
  wardrobeRelations: [],
  outfits: [],
});

export const migrateLegacyWardrobe = (
  raw: string,
  context: MigrationContext,
): MigrationResult => {
  const rows = parseLegacyRows(raw);
  const items = rows.map((row, legacyIndex): WardrobeItem => {
    const legacyId = readString(row, 'id');
    const legacyCategory = readString(row, 'basicInfo', 'category');
    return {
      id: context.itemIdForLegacyRow(legacyIndex, legacyId),
      origin: { kind: 'wardrobe' },
      name: readString(row, 'basicInfo', 'name')
        ?? readString(row, 'name')
        ?? '未命名衣物',
      image: mapLegacyImage(row, legacyIndex, legacyId),
      ...(legacyCategory
        ? { category: normalizeCategory(legacyCategory) }
        : {}),
      material: readString(row, 'physicalAttributes', 'material'),
      color: readString(row, 'aestheticOntology', 'dominantColor'),
      colorSeason: readString(row, 'aestheticOntology', 'colorSeason'),
      visualWeight: readString(row, 'aestheticOntology', 'visualWeight'),
      styleTags: [],
      sceneTags: [],
      itemNotes: readString(row, 'archivalNotes'),
      rawDescription: '',
      createdInWardrobeId: context.defaultWardrobeId,
      createdInWardrobeName: '我的衣橱',
      homeWardrobeId: context.defaultWardrobeId,
      legacyRef: {
        storageKey: 'personal_wardrobe',
        legacyIndex,
        ...(legacyId ? { legacyId } : {}),
      },
      createdAt: context.now,
      updatedAt: context.now,
    };
  });
  const state = createBaseState(context, items);
  state.migration = {
    sourceKey: 'personal_wardrobe',
    sourceSchema: 'legacy-personal-array',
    sourceFingerprint: fingerprint(raw),
    sourceItemCount: rows.length,
    migratedItemCount: items.length,
    migratedAt: context.now,
    itemMap: rows.map((row, legacyIndex) => {
      const legacyId = readString(row, 'id');
      return {
        legacyIndex,
        ...(legacyId ? { legacyId } : {}),
        v2ItemId: items[legacyIndex].id,
      };
    }),
  };

  const validation = validateArchiveState(state);
  if (!validation.ok) {
    throw new TypeError(`Migrated wardrobe is invalid: ${validation.issues.join('; ')}`);
  }
  return { state };
};

export const migrateV2Archive = (
  v2: AestheticArchiveV2,
  legacyRaw: string | null,
  context: Pick<MigrationContext, 'now'>,
): MigrationResult => {
  let legacyRows: Record<string, unknown>[] = [];
  if (legacyRaw !== null) {
    try {
      legacyRows = parseLegacyRows(legacyRaw);
    } catch {
      legacyRows = [];
    }
  }

  let legacyBackfillCount = 0;
  const items = v2.items.map((item): WardrobeItem => {
    const legacyIndex = item.legacyRef?.legacyIndex;
    const legacyRow = legacyIndex === undefined
      ? undefined
      : legacyRows[legacyIndex];
    if (!legacyRow) return { ...item };

    const colorSeason = readString(
      legacyRow,
      'aestheticOntology',
      'colorSeason',
    );
    const visualWeight = readString(
      legacyRow,
      'aestheticOntology',
      'visualWeight',
    );
    const itemNotes = readString(legacyRow, 'archivalNotes');
    if (colorSeason || visualWeight || itemNotes) legacyBackfillCount += 1;
    return {
      ...item,
      ...(colorSeason ? { colorSeason } : {}),
      ...(visualWeight ? { visualWeight } : {}),
      ...(itemNotes ? { itemNotes } : {}),
    };
  });

  const state: AestheticArchiveV3 = {
    ...v2,
    schemaVersion: 3,
    updatedAt: context.now,
    items,
    upgrade: {
      sourceKey: 'aesthetic_archive_v2',
      sourceRevision: v2.revision,
      upgradedAt: context.now,
      legacyBackfillCount,
    },
  };
  const validation = validateArchiveState(state);
  if (!validation.ok) {
    throw new TypeError(`Migrated v3 archive is invalid: ${validation.issues.join('; ')}`);
  }
  return { state };
};

export const createLegacyFallbackView = (
  raw: string | null,
  message: string,
): LegacyFallbackView => {
  let rows: unknown[] = [];
  if (raw !== null) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) rows = parsed;
    } catch {
      rows = [];
    }
  }

  const items: LegacyFallbackItem[] = rows.map((row, legacyIndex) => {
    const rawRecord = isRecord(row) ? row : { value: row };
    const legacyId = readString(rawRecord, 'id');
    return {
      legacyIndex,
      ...(legacyId ? { legacyId } : {}),
      raw: rawRecord,
    };
  });

  return {
    kind: 'legacy-fallback',
    sourceKey: 'personal_wardrobe',
    sourceItemCount: rows.length,
    items,
    message,
  };
};

export const loadArchiveSnapshot = (
  storage: StorageReader,
  context: MigrationContext,
): ArchiveLoadResult => {
  const existingV3 = storage.getItem(V3_STORAGE_KEY);
  const existingV2 = storage.getItem(V2_STORAGE_KEY);
  const legacyRaw = storage.getItem(LEGACY_STORAGE_KEY);

  if (existingV3 !== null) {
    try {
      const parsed: unknown = JSON.parse(existingV3);
      const validation = validateArchiveState(parsed);
      if (validation.ok) return { kind: 'v3', state: validation.value };
    } catch {
      // The independent fallback below preserves every source key.
    }
    return {
      kind: 'legacy-fallback',
      view: createLegacyFallbackView(
        legacyRaw,
        '新版衣橱数据暂时无法读取，现有数据没有被覆盖。',
      ),
    };
  }

  if (existingV2 !== null) {
    try {
      const parsed: unknown = JSON.parse(existingV2);
      const validation = validateArchiveV2State(parsed);
      if (validation.ok) {
        return {
          kind: 'migrate-v2',
          candidate: migrateV2Archive(
            validation.value,
            legacyRaw,
            context,
          ).state,
        };
      }
    } catch {
      // The independent fallback below preserves the legacy view.
    }
    return {
      kind: 'legacy-fallback',
      view: createLegacyFallbackView(
        legacyRaw,
        '新版衣橱数据暂时无法读取，当前只显示原来的衣物。',
      ),
    };
  }

  if (legacyRaw === null) {
    return { kind: 'empty', candidate: createBaseState(context) };
  }

  try {
    return {
      kind: 'migrate-legacy',
      candidate: migrateLegacyWardrobe(legacyRaw, context).state,
    };
  } catch {
    return {
      kind: 'legacy-fallback',
      view: createLegacyFallbackView(
        legacyRaw,
        '旧衣橱没有迁移成功，当前仍按原记录显示。',
      ),
    };
  }
};
