import type { WardrobeItem } from './types';

export type CategoryBucket =
  | 'all'
  | 'top'
  | 'bottom'
  | 'outerwear'
  | 'dress'
  | 'shoes'
  | 'accessory'
  | 'other';

export type CanonicalCategory = Exclude<CategoryBucket, 'all'>;

export const CATEGORY_FILTERS: Array<{
  value: CategoryBucket;
  label: string;
}> = [
  { value: 'all', label: '全部' },
  { value: 'top', label: '上装' },
  { value: 'bottom', label: '下装' },
  { value: 'outerwear', label: '外套' },
  { value: 'dress', label: '裙装' },
  { value: 'shoes', label: '鞋履' },
  { value: 'accessory', label: '配饰' },
  { value: 'other', label: '其他' },
];

const aliases: Record<Exclude<CanonicalCategory, 'other'>, Set<string>> = {
  top: new Set(['top', 'tops', '上装', '上衣']),
  bottom: new Set(['bottom', 'bottoms', 'pants', 'trousers', '下装', '裤装', '裤子']),
  outerwear: new Set(['outerwear', 'jacket', 'jackets', 'coat', 'coats', '外套']),
  // Skirt stays under the current product-level dress bucket. The original
  // name and raw description remain untouched for a future finer taxonomy.
  dress: new Set(['dress', 'dresses', 'skirt', 'skirts', '裙装', '连衣裙', '半身裙']),
  shoes: new Set(['shoe', 'shoes', 'footwear', '鞋', '鞋履']),
  accessory: new Set(['accessory', 'accessories', '配饰']),
};

const categoryLabels: Record<CanonicalCategory, string> = {
  top: '上装',
  bottom: '下装',
  outerwear: '外套',
  dress: '裙装',
  shoes: '鞋履',
  accessory: '配饰',
  other: '其他',
};

export const normalizeCategory = (
  category: string | undefined,
): CanonicalCategory => {
  const normalized = category?.trim().toLocaleLowerCase();
  if (!normalized) return 'other';
  for (const [canonical, values] of Object.entries(aliases)) {
    if (values.has(normalized)) return canonical as Exclude<CanonicalCategory, 'other'>;
  }
  return 'other';
};

export const categoryLabel = (
  category: string | undefined,
): string => categoryLabels[normalizeCategory(category)];

export const deriveCategoryBucket = (
  category: string | undefined,
): CanonicalCategory => normalizeCategory(category);

export interface ItemBrowseFilters {
  category: CategoryBucket;
  season?: string;
  colorSeason?: string;
  sceneTag?: string;
}

export const filterWardrobeItems = (
  items: WardrobeItem[],
  filters: ItemBrowseFilters,
): WardrobeItem[] => items.filter((item) => (
  (filters.category === 'all'
    || deriveCategoryBucket(item.category) === filters.category)
  && (!filters.season || item.season === filters.season)
  && (!filters.colorSeason || item.colorSeason === filters.colorSeason)
  && (!filters.sceneTag || item.sceneTags.includes(filters.sceneTag))
));

const uniqueValues = (values: Array<string | undefined>): string[] => [
  ...new Set(values.map((value) => value?.trim()).filter(
    (value): value is string => Boolean(value),
  )),
];

export const collectWardrobeFilterOptions = (
  items: WardrobeItem[],
): {
  seasons: string[];
  colorSeasons: string[];
  sceneTags: string[];
} => ({
  seasons: uniqueValues(items.map((item) => item.season)),
  colorSeasons: uniqueValues(items.map((item) => item.colorSeason)),
  sceneTags: uniqueValues(items.flatMap((item) => item.sceneTags)),
});
