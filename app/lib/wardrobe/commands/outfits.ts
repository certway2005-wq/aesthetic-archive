import type {
  AestheticArchiveV3,
  CommandContext,
  DomainErrorCode,
  DomainResult,
  OutfitItemUse,
} from '../types';
import { evaluateItemAccessStatus } from './items';

export interface SaveOutfitInput {
  wardrobeId: string;
  title?: string;
  note?: string;
  itemIds: string[];
}

const fail = <T>(
  code: DomainErrorCode,
  message: string,
): DomainResult<T> => ({ ok: false, error: { code, message } });

export const saveOutfit = (
  state: AestheticArchiveV3,
  input: SaveOutfitInput,
  context: CommandContext,
): DomainResult<{ outfitId: string }> => {
  const wardrobe = state.wardrobes.find(
    (candidate) => candidate.id === input.wardrobeId,
  );
  if (!wardrobe) return fail('NOT_FOUND', 'The wardrobe no longer exists.');
  if (
    input.itemIds.length === 0
    || new Set(input.itemIds).size !== input.itemIds.length
  ) {
    return fail(
      'VALIDATION_ERROR',
      'Choose at least one wearable item, without duplicates.',
    );
  }

  const itemUses: OutfitItemUse[] = [];
  for (const itemId of input.itemIds) {
    const item = state.items.find((candidate) => candidate.id === itemId);
    if (!item) return fail('NOT_FOUND', 'One of the items no longer exists.');

    const sourceWardrobe = item.homeWardrobeId === null
      ? undefined
      : state.wardrobes.find(
          (candidate) => candidate.id === item.homeWardrobeId,
        );
    if (item.homeWardrobeId === input.wardrobeId) {
      itemUses.push({
        itemId: item.id,
        itemName: item.name,
        sourceWardrobeId: item.homeWardrobeId,
        sourceWardrobeName: sourceWardrobe?.name ?? wardrobe.name,
        relation: 'owned',
      });
      continue;
    }

    const access = state.itemAccess.find(
      (candidate) =>
        candidate.itemId === item.id
        && candidate.wardrobeId === input.wardrobeId,
    );
    if (access?.relation === 'reference' || item.origin.kind === 'public-archive') {
      return fail(
        'REFERENCE_NOT_WEARABLE',
        'Reference items cannot be saved as wearable outfit items.',
      );
    }
    if (!access || evaluateItemAccessStatus(state, access).status !== 'active') {
      return fail(
        'RELATION_BLOCKED',
        'One of the selected items is not available to this wardrobe.',
      );
    }

    itemUses.push({
      itemId: item.id,
      itemName: item.name,
      sourceWardrobeId: item.homeWardrobeId,
      sourceWardrobeName:
        sourceWardrobe?.name
        ?? item.createdInWardrobeName
        ?? 'Unknown wardrobe',
      relation: access.relation,
    });
  }

  const outfitId = context.newId('outfit');
  if (state.outfits.some((outfit) => outfit.id === outfitId)) {
    return fail('VALIDATION_ERROR', 'The generated outfit ID already exists.');
  }
  const title = input.title?.trim();
  const note = input.note?.trim();

  return {
    ok: true,
    state: {
      ...state,
      updatedAt: context.now,
      outfits: [...state.outfits, {
        id: outfitId,
        wardrobeId: wardrobe.id,
        ...(title ? { title } : {}),
        ...(note ? { note } : {}),
        itemUses,
        createdAt: context.now,
        createdInWardrobe: {
          id: wardrobe.id,
          name: wardrobe.name,
        },
      }],
    },
    value: { outfitId },
  };
};
