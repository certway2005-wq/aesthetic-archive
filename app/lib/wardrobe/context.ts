import { deriveCategoryBucket } from './categories';
import { evaluateItemAccessStatus } from './commands/items';
import {
  collectVisibleWardrobeItems,
  type VisibleWardrobeItem,
} from './visibility';
import type {
  AestheticArchiveV3,
  WardrobeItem,
  WardrobeSetting,
  WardrobeType,
} from './types';

export type WearableContextRelation = 'owned' | 'borrowed' | 'shared';
export type ContextReferenceSource = 'saved' | 'retrieved';

export interface ChatWearableItem {
  id: string;
  name: string;
  category?: string;
  color?: string;
  material?: string;
  silhouette?: string;
  fit?: string;
  season?: string;
  thickness?: string;
  colorSeason?: string;
  visualWeight?: string;
  sceneTags?: string[];
  styleTags?: string[];
  itemNotes?: string;
  relation: WearableContextRelation;
  sourceWardrobeName: string;
}

export interface ChatReferenceItem {
  id: string;
  name: string;
  material?: string;
  color?: string;
  relation: 'reference';
  sourceName: string;
  referenceSource: ContextReferenceSource;
}

export interface ChatWardrobeContext {
  wardrobe: {
    id: string;
    name: string;
    type: WardrobeType;
    setting: WardrobeSetting;
  };
  wearableItems: ChatWearableItem[];
  referenceItems: ChatReferenceItem[];
}

export interface ContextManifest {
  wardrobe: { id: string; name: string };
  selection: {
    accessibleWearableTotal: number;
    selectedWearableCount: number;
    savedReferenceTotal: number;
    selectedSavedReferenceCount: number;
    retrievedReferenceCount: number;
  };
}

export interface PublicArchiveRecord {
  id: string;
  source?: string;
  basicInfo?: {
    name?: string;
    category?: string;
  };
  physicalAttributes?: {
    material?: string;
  };
  aestheticOntology?: {
    dominantColor?: string;
  };
}

export interface ResolvedWardrobeContext {
  context: ChatWardrobeContext;
  manifest: ContextManifest;
}

const clean = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed || undefined;
};

const includesAny = (value: string | undefined, terms: string[]): boolean => {
  const normalized = value?.toLocaleLowerCase() ?? '';
  return terms.some((term) => normalized.includes(term));
};

const actualFieldValues = (item: WardrobeItem): string[] => [
  item.name,
  item.category,
  item.color,
  item.material,
  item.silhouette,
  item.fit,
  item.season,
  item.thickness,
  item.colorSeason,
  item.visualWeight,
  item.itemNotes,
  ...item.sceneTags,
  ...item.styleTags,
].map((value) => value?.trim().toLocaleLowerCase()).filter(
  (value): value is string => Boolean(value),
);

export const scoreItemRelevance = (
  item: WardrobeItem,
  question: string,
): number => {
  const query = question.trim().toLocaleLowerCase();
  let score = 0;

  for (const value of actualFieldValues(item)) {
    if (query.includes(value)) score += value === item.name.toLocaleLowerCase() ? 12 : 6;
  }

  const hotQuestion = includesAny(query, ['热', '炎热', '高温', 'hot', 'summer heat']);
  const coldQuestion = includesAny(query, ['冷', '寒冷', '低温', 'cold', 'freezing']);
  const gymQuestion = includesAny(query, ['健身', '运动', '训练', 'gym', 'workout', 'training']);

  if (hotQuestion) {
    if (includesAny(item.season, ['夏', '热', 'summer'])) score += 9;
    if (includesAny(item.thickness, ['轻', '薄', 'light', 'breathable'])) score += 9;
    if (includesAny(item.season, ['冬', 'winter'])
      || includesAny(item.thickness, ['厚', 'heavy'])) score -= 5;
  }
  if (coldQuestion) {
    if (includesAny(item.season, ['冬', '冷', 'winter'])) score += 9;
    if (includesAny(item.thickness, ['厚', 'heavy', '保暖'])) score += 9;
    if (includesAny(item.thickness, ['轻薄', '超薄'])) score -= 4;
  }
  if (gymQuestion) {
    const activityValues = [
      item.name,
      item.itemNotes,
      ...item.sceneTags,
      ...item.styleTags,
    ];
    if (activityValues.some((value) => includesAny(
      value,
      ['健身', '运动', '训练', 'gym', 'workout', 'training', 'sport'],
    ))) score += 14;
  }

  const category = deriveCategoryBucket(item.category);
  const categoryQueries: Record<typeof category, string[]> = {
    top: ['上装', '上衣', '衬衫', 't恤', 'top', 'shirt', 'tee'],
    bottom: ['下装', '裤', 'bottom', 'trousers', 'pants'],
    outerwear: ['外套', '大衣', '夹克', 'outerwear', 'coat', 'jacket'],
    dress: ['裙', 'dress'],
    shoes: ['鞋', 'shoes', 'footwear'],
    accessory: ['配饰', '包', '帽', 'accessory'],
    other: [],
  };
  if (includesAny(query, categoryQueries[category])) score += 7;
  if (item.color && query.includes(item.color.toLocaleLowerCase())) score += 9;

  return score;
};

const toWearableContext = (
  candidate: VisibleWardrobeItem,
): ChatWearableItem => {
  const { item } = candidate;
  return {
    id: item.id,
    name: item.name,
    ...(clean(item.category) ? { category: clean(item.category) } : {}),
    ...(clean(item.color) ? { color: clean(item.color) } : {}),
    ...(clean(item.material) ? { material: clean(item.material) } : {}),
    ...(clean(item.silhouette) ? { silhouette: clean(item.silhouette) } : {}),
    ...(clean(item.fit) ? { fit: clean(item.fit) } : {}),
    ...(clean(item.season) ? { season: clean(item.season) } : {}),
    ...(clean(item.thickness) ? { thickness: clean(item.thickness) } : {}),
    ...(clean(item.colorSeason)
      ? { colorSeason: clean(item.colorSeason) }
      : {}),
    ...(clean(item.visualWeight)
      ? { visualWeight: clean(item.visualWeight) }
      : {}),
    ...(item.sceneTags.length > 0 ? { sceneTags: [...item.sceneTags] } : {}),
    ...(item.styleTags.length > 0 ? { styleTags: [...item.styleTags] } : {}),
    ...(clean(item.itemNotes) ? { itemNotes: clean(item.itemNotes) } : {}),
    relation: candidate.relation,
    sourceWardrobeName: candidate.sourceWardrobeName,
  };
};

const savedReferences = (
  state: AestheticArchiveV3,
  wardrobeId: string,
): ChatReferenceItem[] => state.itemAccess.flatMap((access) => {
  if (
    access.wardrobeId !== wardrobeId
    || access.relation !== 'reference'
    || evaluateItemAccessStatus(state, access).status !== 'active'
  ) return [];
  const item = state.items.find((candidate) => candidate.id === access.itemId);
  if (!item) return [];
  const sourceName = item.origin.kind === 'public-archive'
    ? item.origin.collection.toUpperCase()
    : state.wardrobes.find(
      (wardrobe) => wardrobe.id === item.homeWardrobeId,
    )?.name ?? item.createdInWardrobeName ?? '已删除的衣橱';
  return [{
    id: item.id,
    name: item.name,
    ...(clean(item.material) ? { material: clean(item.material) } : {}),
    ...(clean(item.color) ? { color: clean(item.color) } : {}),
    relation: 'reference' as const,
    sourceName,
    referenceSource: 'saved' as const,
  }];
});

const retrievedReferences = (
  records: PublicArchiveRecord[],
  question: string,
  excludedIds: Set<string>,
): ChatReferenceItem[] => {
  const query = question.toLocaleLowerCase();
  return records.map((record, index) => {
    const name = clean(record.basicInfo?.name) ?? record.id;
    const material = clean(record.physicalAttributes?.material);
    const color = clean(record.aestheticOntology?.dominantColor);
    const score = [name, material, color]
      .filter((value): value is string => Boolean(value))
      .reduce((total, value) => (
        (query.includes(value.toLocaleLowerCase())
          || value.toLocaleLowerCase().includes(query))
          ? total + 1
          : total
      ), 0);
    return { record, index, name, material, color, score };
  }).filter(({ record, score }) => score > 0 && !excludedIds.has(record.id))
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .map(({ record, name, material, color }) => ({
      id: record.id,
      name,
      ...(material ? { material } : {}),
      ...(color ? { color } : {}),
      relation: 'reference' as const,
      sourceName: record.source ?? 'PUBLIC ARCHIVE',
      referenceSource: 'retrieved' as const,
    }));
};

export const resolveWardrobeContext = (
  state: AestheticArchiveV3,
  wardrobeId: string,
  question: string,
  publicArchive: PublicArchiveRecord[],
): ResolvedWardrobeContext => {
  const wardrobe = state.wardrobes.find((candidate) => candidate.id === wardrobeId);
  if (!wardrobe) throw new TypeError('Current wardrobe does not exist.');

  const accessible = collectVisibleWardrobeItems(state, wardrobeId);
  const selectedWearables = accessible.map((candidate) => ({
    candidate,
    score: scoreItemRelevance(candidate.item, question),
  })).sort((left, right) => (
    right.score - left.score
    || left.candidate.originalIndex - right.candidate.originalIndex
  )).slice(0, 10).map(({ candidate }) => toWearableContext(candidate));

  const saved = savedReferences(state, wardrobeId);
  const selectedSaved = saved.slice(0, 10);
  const excludedPublicIds = new Set(saved.flatMap((reference) => {
    const item = state.items.find((candidate) => candidate.id === reference.id);
    return item?.origin.kind === 'public-archive'
      ? [item.origin.recordId, item.id]
      : [item?.id ?? reference.id];
  }));
  const retrieved = retrievedReferences(
    publicArchive,
    question,
    excludedPublicIds,
  ).slice(0, Math.max(0, 10 - selectedSaved.length));

  return {
    context: {
      wardrobe: {
        id: wardrobe.id,
        name: wardrobe.name,
        type: wardrobe.type,
        setting: wardrobe.structuredSetting,
      },
      wearableItems: selectedWearables,
      referenceItems: [...selectedSaved, ...retrieved],
    },
    manifest: {
      wardrobe: { id: wardrobe.id, name: wardrobe.name },
      selection: {
        accessibleWearableTotal: accessible.length,
        selectedWearableCount: selectedWearables.length,
        savedReferenceTotal: saved.length,
        selectedSavedReferenceCount: selectedSaved.length,
        retrievedReferenceCount: retrieved.length,
      },
    },
  };
};
