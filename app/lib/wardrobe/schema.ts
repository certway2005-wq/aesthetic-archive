import type {
  AestheticArchiveV2,
  AestheticArchiveV3,
  WardrobeId,
  WardrobeSetting,
} from './types';

export type ValidationResult =
  | { ok: true; value: AestheticArchiveV3 }
  | { ok: false; issues: string[] };

export type V2ValidationResult =
  | { ok: true; value: AestheticArchiveV2 }
  | { ok: false; issues: string[] };

export interface NormalizedWardrobePair {
  wardrobeAId: WardrobeId;
  wardrobeBId: WardrobeId;
  id: string;
}

const wardrobeTypes = new Set([
  'personal',
  'shared',
  'travel',
  'character',
  'inspiration',
  'custom',
]);
const accessRelations = new Set(['borrowed', 'shared', 'reference']);
const relationModes = new Set(['isolated', 'connected']);
const wearableRelations = new Set(['owned', 'borrowed', 'shared']);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isString = (value: unknown): value is string => typeof value === 'string';
const isNullableString = (value: unknown): value is string | null =>
  value === null || isString(value);
const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(isString);

const hasUniqueStringIds = (values: unknown[]): boolean => {
  const ids = values
    .filter(isRecord)
    .map((value) => value.id)
    .filter(isString);
  return ids.length === values.length && new Set(ids).size === ids.length;
};

const validateSetting = (
  value: unknown,
  path: string,
  issues: string[],
): value is WardrobeSetting => {
  if (!isRecord(value)) {
    issues.push(`${path} must be an object`);
    return false;
  }

  const arrayFields = [
    'useCases',
    'stylePreferences',
    'colorPreferences',
    'constraints',
    'avoid',
    'notes',
    'tags',
  ];
  for (const field of arrayFields) {
    if (!isStringArray(value[field])) {
      issues.push(`${path}.${field} must be a string array`);
    }
  }

  const optionalStrings = [
    'summary',
    'owner',
    'subject',
    'timeContext',
    'locationContext',
  ];
  for (const field of optionalStrings) {
    if (value[field] !== undefined && !isString(value[field])) {
      issues.push(`${path}.${field} must be a string when present`);
    }
  }

  if (value.character !== undefined && !isRecord(value.character)) {
    issues.push(`${path}.character must be an object when present`);
  }
  return true;
};

const validateImage = (value: unknown, path: string, issues: string[]) => {
  if (!isRecord(value) || !isString(value.kind)) {
    issues.push(`${path} must be a valid image descriptor`);
    return;
  }
  if (value.kind === 'none') return;
  if (value.kind === 'asset' && isString(value.assetId)) return;
  if (value.kind === 'remote' && isString(value.url)) return;
  if (
    value.kind === 'legacy'
    && value.storageKey === 'personal_wardrobe'
    && Number.isInteger(value.legacyIndex)
    && (value.legacyId === undefined || isString(value.legacyId))
  ) return;
  issues.push(`${path} must be a valid image descriptor`);
};

export const createEmptySetting = (): WardrobeSetting => ({
  useCases: [],
  stylePreferences: [],
  colorPreferences: [],
  constraints: [],
  avoid: [],
  notes: [],
  tags: [],
});

export const normalizeWardrobePair = (
  first: WardrobeId,
  second: WardrobeId,
): NormalizedWardrobePair => {
  const [wardrobeAId, wardrobeBId] = [first, second].sort();
  return {
    wardrobeAId,
    wardrobeBId,
    id: `pair:${wardrobeAId}:${wardrobeBId}`,
  };
};

const validateArchiveStateVersion = (
  value: unknown,
  expectedVersion: 2 | 3,
): { ok: true; value: AestheticArchiveV2 | AestheticArchiveV3 }
  | { ok: false; issues: string[] } => {
  const issues: string[] = [];
  if (!isRecord(value)) {
    return { ok: false, issues: ['state must be an object'] };
  }

  if (value.schemaVersion !== expectedVersion) {
    issues.push(`schemaVersion must be ${expectedVersion}`);
  }
  if (!Number.isInteger(value.revision) || Number(value.revision) < 0) {
    issues.push('revision must be a non-negative integer');
  }
  if (!isString(value.createdAt)) issues.push('createdAt must be a string');
  if (!isString(value.updatedAt)) issues.push('updatedAt must be a string');

  const wardrobes = Array.isArray(value.wardrobes) ? value.wardrobes : [];
  const items = Array.isArray(value.items) ? value.items : [];
  const itemAccess = Array.isArray(value.itemAccess) ? value.itemAccess : [];
  const wardrobeRelations = Array.isArray(value.wardrobeRelations)
    ? value.wardrobeRelations
    : [];
  const outfits = Array.isArray(value.outfits) ? value.outfits : [];

  if (!Array.isArray(value.wardrobes)) issues.push('wardrobes must be an array');
  if (!Array.isArray(value.items)) issues.push('items must be an array');
  if (!Array.isArray(value.itemAccess)) issues.push('itemAccess must be an array');
  if (!Array.isArray(value.wardrobeRelations)) {
    issues.push('wardrobeRelations must be an array');
  }
  if (!Array.isArray(value.outfits)) issues.push('outfits must be an array');
  if (wardrobes.length === 0) issues.push('wardrobes must not be empty');

  for (const [index, wardrobe] of wardrobes.entries()) {
    const path = `wardrobes[${index}]`;
    if (!isRecord(wardrobe)) {
      issues.push(`${path} must be an object`);
      continue;
    }
    if (!isString(wardrobe.id)) issues.push(`${path}.id must be a string`);
    if (!isString(wardrobe.name)) issues.push(`${path}.name must be a string`);
    if (!isString(wardrobe.type) || !wardrobeTypes.has(wardrobe.type)) {
      issues.push(`${path}.type is invalid`);
    }
    if (!isString(wardrobe.rawSetting)) {
      issues.push(`${path}.rawSetting must be a string`);
    }
    validateSetting(wardrobe.structuredSetting, `${path}.structuredSetting`, issues);
    if (!isString(wardrobe.createdAt)) issues.push(`${path}.createdAt must be a string`);
    if (!isString(wardrobe.updatedAt)) issues.push(`${path}.updatedAt must be a string`);
  }

  if (!hasUniqueStringIds(wardrobes)) issues.push('wardrobes ids must be unique');
  const wardrobeIds = new Set(
    wardrobes.filter(isRecord).map((wardrobe) => wardrobe.id).filter(isString),
  );

  for (const [index, item] of items.entries()) {
    const path = `items[${index}]`;
    if (!isRecord(item)) {
      issues.push(`${path} must be an object`);
      continue;
    }
    if (!isString(item.id)) issues.push(`${path}.id must be a string`);
    if (!isString(item.name)) issues.push(`${path}.name must be a string`);
    if (!isRecord(item.origin) || !isString(item.origin.kind)) {
      issues.push(`${path}.origin is invalid`);
    } else if (item.origin.kind === 'public-archive') {
      if (!['met', 'cma'].includes(String(item.origin.collection))) {
        issues.push(`${path}.origin.collection is invalid`);
      }
      if (!isString(item.origin.recordId)) {
        issues.push(`${path}.origin.recordId must be a string`);
      }
      if (item.homeWardrobeId !== null) {
        issues.push(`${path}.homeWardrobeId must be null for a public archive item`);
      }
    } else if (item.origin.kind === 'wardrobe') {
      if (!isString(item.homeWardrobeId) || !wardrobeIds.has(item.homeWardrobeId)) {
        issues.push(`${path}.homeWardrobeId must reference a current wardrobe`);
      }
    } else {
      issues.push(`${path}.origin.kind is invalid`);
    }
    validateImage(item.image, `${path}.image`, issues);
    for (const field of [
      'category',
      'material',
      'color',
      'silhouette',
      'fit',
      'season',
      'thickness',
      'colorSeason',
      'visualWeight',
      'itemNotes',
    ]) {
      if (item[field] !== undefined && !isString(item[field])) {
        issues.push(`${path}.${field} must be a string when present`);
      }
    }
    if (!isStringArray(item.styleTags)) issues.push(`${path}.styleTags must be a string array`);
    if (!isStringArray(item.sceneTags)) issues.push(`${path}.sceneTags must be a string array`);
    if (!isString(item.rawDescription)) issues.push(`${path}.rawDescription must be a string`);
    if (!isNullableString(item.createdInWardrobeId)) {
      issues.push(`${path}.createdInWardrobeId must be a string or null`);
    }
    if (!isNullableString(item.createdInWardrobeName)) {
      issues.push(`${path}.createdInWardrobeName must be a string or null`);
    }
    if (!isString(item.createdAt)) issues.push(`${path}.createdAt must be a string`);
    if (!isString(item.updatedAt)) issues.push(`${path}.updatedAt must be a string`);
  }

  if (!hasUniqueStringIds(items)) issues.push('items ids must be unique');
  const itemIds = new Set(
    items.filter(isRecord).map((item) => item.id).filter(isString),
  );

  const accessPairs = new Set<string>();
  for (const [index, access] of itemAccess.entries()) {
    const path = `itemAccess[${index}]`;
    if (!isRecord(access)) {
      issues.push(`${path} must be an object`);
      continue;
    }
    if (!isString(access.id)) issues.push(`${path}.id must be a string`);
    if (!isString(access.itemId) || !itemIds.has(access.itemId)) {
      issues.push(`${path}.itemId must reference a current item`);
    }
    if (!isString(access.wardrobeId) || !wardrobeIds.has(access.wardrobeId)) {
      issues.push(`${path}.wardrobeId must reference a current wardrobe`);
    }
    if (!isString(access.relation) || !accessRelations.has(access.relation)) {
      issues.push(`${path}.relation is invalid`);
    }
    if (isString(access.itemId) && isString(access.wardrobeId)) {
      const pair = `${access.itemId}\u0000${access.wardrobeId}`;
      if (accessPairs.has(pair)) {
        issues.push('itemAccess must be unique by itemId and wardrobeId');
      }
      accessPairs.add(pair);
    }
  }
  if (!hasUniqueStringIds(itemAccess)) issues.push('itemAccess ids must be unique');

  for (const [index, relation] of wardrobeRelations.entries()) {
    const path = `wardrobeRelations[${index}]`;
    if (!isRecord(relation)) {
      issues.push(`${path} must be an object`);
      continue;
    }
    if (!isString(relation.id)) issues.push(`${path}.id must be a string`);
    if (!isString(relation.wardrobeAId) || !wardrobeIds.has(relation.wardrobeAId)) {
      issues.push(`${path}.wardrobeAId must reference a current wardrobe`);
    }
    if (!isString(relation.wardrobeBId) || !wardrobeIds.has(relation.wardrobeBId)) {
      issues.push(`${path}.wardrobeBId must reference a current wardrobe`);
    }
    if (!isString(relation.mode) || !relationModes.has(relation.mode)) {
      issues.push(`${path}.mode is invalid`);
    }
    if (isString(relation.wardrobeAId) && isString(relation.wardrobeBId)) {
      const normalized = normalizeWardrobePair(
        relation.wardrobeAId,
        relation.wardrobeBId,
      );
      if (
        relation.wardrobeAId !== normalized.wardrobeAId
        || relation.wardrobeBId !== normalized.wardrobeBId
        || relation.id !== normalized.id
      ) {
        issues.push(`${path} must use its normalized pair`);
      }
    }
  }
  if (!hasUniqueStringIds(wardrobeRelations)) {
    issues.push('wardrobeRelations ids must be unique');
  }

  for (const [outfitIndex, outfit] of outfits.entries()) {
    const path = `outfits[${outfitIndex}]`;
    if (!isRecord(outfit)) {
      issues.push(`${path} must be an object`);
      continue;
    }
    if (!isString(outfit.id)) issues.push(`${path}.id must be a string`);
    if (!isString(outfit.wardrobeId) || !wardrobeIds.has(outfit.wardrobeId)) {
      issues.push(`${path}.wardrobeId must reference a current wardrobe`);
    }
    if (!Array.isArray(outfit.itemUses)) {
      issues.push(`${path}.itemUses must be an array`);
      continue;
    }
    for (const [useIndex, use] of outfit.itemUses.entries()) {
      const usePath = `${path}.itemUses[${useIndex}]`;
      if (!isRecord(use)) {
        issues.push(`${usePath} must be an object`);
        continue;
      }
      if (!isString(use.itemId)) issues.push(`${usePath}.itemId must be a string`);
      if (!isString(use.itemName)) issues.push(`${usePath}.itemName must be a string`);
      if (!isNullableString(use.sourceWardrobeId)) {
        issues.push(`${usePath}.sourceWardrobeId must be a string or null`);
      }
      if (!isString(use.sourceWardrobeName)) {
        issues.push(`${usePath}.sourceWardrobeName must be a string`);
      }
      if (!isString(use.relation) || !wearableRelations.has(use.relation)) {
        issues.push(`${usePath}.relation must be wearable`);
      }
    }
  }
  if (!hasUniqueStringIds(outfits)) issues.push('outfits ids must be unique');

  return issues.length === 0
    ? {
        ok: true,
        value: value as unknown as AestheticArchiveV2 | AestheticArchiveV3,
      }
    : { ok: false, issues };
};

export const validateArchiveState = (value: unknown): ValidationResult => {
  const result = validateArchiveStateVersion(value, 3);
  return result.ok
    ? { ok: true, value: result.value as AestheticArchiveV3 }
    : result;
};

export const validateArchiveV2State = (value: unknown): V2ValidationResult => {
  const result = validateArchiveStateVersion(value, 2);
  return result.ok
    ? { ok: true, value: result.value as AestheticArchiveV2 }
    : result;
};
