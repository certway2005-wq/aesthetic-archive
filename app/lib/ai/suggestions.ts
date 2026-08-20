import type { WardrobeType } from '../wardrobe/types';
import { normalizeCategory } from '../wardrobe/categories';

const MAX_LIST_VALUES = 12;
const MAX_TEXT_LENGTH = 240;

export interface WardrobeSuggestion {
  suggestedName?: string;
  suggestedType?: WardrobeType;
  summary?: string;
  owner?: string;
  subject?: string;
  timeContext?: string;
  locationContext?: string;
  useCases: string[];
  stylePreferences: string[];
  colorPreferences: string[];
  constraints: string[];
  avoid: string[];
  notes: string[];
  tags: string[];
  character?: {
    era?: string;
    identity?: string;
    narrativeStage?: string;
  };
}

export interface ItemSuggestion {
  suggestedName?: string;
  category?: string;
  material?: string;
  color?: string;
  silhouette?: string;
  fit?: string;
  season?: string;
  thickness?: string;
  colorSeason?: string;
  visualWeight?: string;
  itemNotes?: string;
  styleTags: string[];
  sceneTags: string[];
}

const wardrobeTypes = new Set<WardrobeType>([
  'personal',
  'shared',
  'travel',
  'character',
  'inspiration',
  'custom',
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const cleanString = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const cleaned = value.trim().slice(0, MAX_TEXT_LENGTH);
  return cleaned || undefined;
};

const cleanList = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  const unique = new Set<string>();
  for (const entry of value) {
    const cleaned = cleanString(entry);
    if (cleaned) unique.add(cleaned);
    if (unique.size === MAX_LIST_VALUES) break;
  }
  return [...unique];
};

const visibleTagAliases: Record<string, string> = {
  casual: '休闲',
  sport: '运动',
  sports: '运动',
  gym: '健身',
  fitness: '健身',
  formal: '正式',
  work: '通勤',
  office: '通勤',
  vintage: '复古',
  minimal: '极简',
  minimalist: '极简',
};

export const normalizeUserVisibleTags = (value: unknown): string[] => {
  const normalized = new Set<string>();
  for (const tag of cleanList(value)) {
    const mapped = visibleTagAliases[tag.toLocaleLowerCase()];
    if (mapped) normalized.add(mapped);
    else if (!/[a-z]/i.test(tag)) normalized.add(tag);
    if (normalized.size === MAX_LIST_VALUES) break;
  }
  return [...normalized];
};

const optionalStrings = <T extends readonly string[]>(
  source: Record<string, unknown>,
  fields: T,
): Partial<Record<T[number], string>> => {
  const result: Record<string, string> = {};
  for (const field of fields) {
    const value = cleanString(source[field]);
    if (value) result[field] = value;
  }
  return result as Partial<Record<T[number], string>>;
};

export const normalizeWardrobeSuggestion = (
  value: unknown,
): WardrobeSuggestion => {
  const source = isRecord(value) ? value : {};
  const suggestedType = typeof source.suggestedType === 'string'
    && wardrobeTypes.has(source.suggestedType as WardrobeType)
    ? source.suggestedType as WardrobeType
    : undefined;
  const characterSource = isRecord(source.character)
    ? source.character
    : undefined;
  const character = characterSource
    ? optionalStrings(characterSource, [
        'era',
        'identity',
        'narrativeStage',
      ] as const)
    : undefined;

  return {
    ...optionalStrings(source, [
      'suggestedName',
      'summary',
      'owner',
      'subject',
      'timeContext',
      'locationContext',
    ] as const),
    ...(suggestedType ? { suggestedType } : {}),
    useCases: cleanList(source.useCases),
    stylePreferences: cleanList(source.stylePreferences),
    colorPreferences: cleanList(source.colorPreferences),
    constraints: cleanList(source.constraints),
    avoid: cleanList(source.avoid),
    notes: cleanList(source.notes),
    tags: cleanList(source.tags),
    ...(character && Object.keys(character).length > 0 ? { character } : {}),
  };
};

export const normalizeItemSuggestion = (value: unknown): ItemSuggestion => {
  const source = isRecord(value) ? value : {};
  const category = cleanString(source.category);
  return {
    ...optionalStrings(source, [
      'suggestedName',
      'material',
      'color',
      'silhouette',
      'fit',
      'season',
      'thickness',
      'colorSeason',
      'visualWeight',
      'itemNotes',
    ] as const),
    ...(category ? { category: normalizeCategory(category) } : {}),
    styleTags: normalizeUserVisibleTags(source.styleTags),
    sceneTags: normalizeUserVisibleTags(source.sceneTags),
  };
};
