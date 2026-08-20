import { evaluateItemAccessStatus } from './commands/items';
import type {
  AestheticArchiveV3,
  WardrobeItem,
} from './types';

export type VisibleWardrobeItemRelation = 'owned' | 'shared' | 'borrowed';

export interface VisibleWardrobeItem {
  item: WardrobeItem;
  relation: VisibleWardrobeItemRelation;
  sourceWardrobeName: string;
  originalIndex: number;
}

const sourceWardrobeName = (
  state: AestheticArchiveV3,
  item: WardrobeItem,
): string => state.wardrobes.find(
  (wardrobe) => wardrobe.id === item.homeWardrobeId,
)?.name ?? item.createdInWardrobeName ?? '已删除的衣橱';

export const collectVisibleWardrobeItems = (
  state: AestheticArchiveV3,
  wardrobeId: string,
): VisibleWardrobeItem[] => {
  const owned: VisibleWardrobeItem[] = state.items.flatMap((item, index) => (
    item.origin.kind === 'wardrobe' && item.homeWardrobeId === wardrobeId
      ? [{
          item,
          relation: 'owned' as const,
          sourceWardrobeName: sourceWardrobeName(state, item),
          originalIndex: index,
        }]
      : []
  ));
  const accessed = state.itemAccess.flatMap((access): VisibleWardrobeItem[] => {
    if (
      access.wardrobeId !== wardrobeId
      || (access.relation !== 'shared' && access.relation !== 'borrowed')
      || evaluateItemAccessStatus(state, access).status !== 'active'
    ) return [];
    const originalIndex = state.items.findIndex(
      (item) => item.id === access.itemId,
    );
    const item = state.items[originalIndex];
    if (!item || item.origin.kind !== 'wardrobe') return [];
    return [{
      item,
      relation: access.relation,
      sourceWardrobeName: sourceWardrobeName(state, item),
      originalIndex,
    }];
  });

  const unique = new Map<string, VisibleWardrobeItem>();
  for (const entry of [...owned, ...accessed]) {
    if (!unique.has(entry.item.id)) unique.set(entry.item.id, entry);
  }
  return [...unique.values()];
};
