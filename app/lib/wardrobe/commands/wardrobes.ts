import type {
  AestheticArchiveV3,
  CommandContext,
  DomainResult,
  WardrobeSetting,
  WardrobeType,
} from '../types';

export interface ConfirmedWardrobeInput {
  name: string;
  type: WardrobeType;
  rawSetting: string;
  structuredSetting: WardrobeSetting;
}

export interface UpdateWardrobeInput {
  wardrobeId: string;
  name: string;
  rawSetting: string;
  structuredSetting: WardrobeSetting;
}

export interface DeleteWardrobeInput {
  wardrobeId: string;
  destinationWardrobeId?: string;
}

const fail = <T>(
  code: 'VALIDATION_ERROR' | 'NOT_FOUND' | 'LAST_WARDROBE' | 'DESTINATION_REQUIRED',
  message: string,
): DomainResult<T> => ({ ok: false, error: { code, message } });

const cloneSetting = (setting: WardrobeSetting): WardrobeSetting => ({
  ...setting,
  useCases: [...setting.useCases],
  stylePreferences: [...setting.stylePreferences],
  colorPreferences: [...setting.colorPreferences],
  constraints: [...setting.constraints],
  avoid: [...setting.avoid],
  notes: [...setting.notes],
  tags: [...setting.tags],
  ...(setting.character ? { character: { ...setting.character } } : {}),
});

export const createWardrobe = (
  state: AestheticArchiveV3,
  input: ConfirmedWardrobeInput,
  context: CommandContext,
): DomainResult<{ wardrobeId: string }> => {
  const name = input.name.trim();
  if (!name) return fail('VALIDATION_ERROR', '请先给衣橱起一个名字。');

  const wardrobeId = context.newId('wardrobe');
  if (state.wardrobes.some((wardrobe) => wardrobe.id === wardrobeId)) {
    return fail('VALIDATION_ERROR', '新衣橱 ID 已存在，请重试。');
  }

  return {
    ok: true,
    state: {
      ...state,
      updatedAt: context.now,
      wardrobes: [...state.wardrobes, {
        id: wardrobeId,
        name,
        type: input.type,
        rawSetting: input.rawSetting,
        structuredSetting: cloneSetting(input.structuredSetting),
        createdAt: context.now,
        updatedAt: context.now,
      }],
    },
    value: { wardrobeId },
  };
};

export const updateWardrobeSetting = (
  state: AestheticArchiveV3,
  input: UpdateWardrobeInput,
  context: CommandContext,
): DomainResult<{ wardrobeId: string }> => {
  const existing = state.wardrobes.find(
    (wardrobe) => wardrobe.id === input.wardrobeId,
  );
  if (!existing) return fail('NOT_FOUND', '没有找到这个衣橱。');

  const name = input.name.trim();
  if (!name) return fail('VALIDATION_ERROR', '衣橱名称不能为空。');

  return {
    ok: true,
    state: {
      ...state,
      updatedAt: context.now,
      wardrobes: state.wardrobes.map((wardrobe) =>
        wardrobe.id === input.wardrobeId
          ? {
              ...wardrobe,
              name,
              rawSetting: input.rawSetting,
              structuredSetting: cloneSetting(input.structuredSetting),
              updatedAt: context.now,
            }
          : wardrobe),
    },
    value: { wardrobeId: input.wardrobeId },
  };
};

export const deleteWardrobe = (
  state: AestheticArchiveV3,
  input: DeleteWardrobeInput,
  context: CommandContext,
): DomainResult<{ deletedWardrobeId: string; destinationWardrobeId?: string }> => {
  if (!state.wardrobes.some((wardrobe) => wardrobe.id === input.wardrobeId)) {
    return fail('NOT_FOUND', '没有找到这个衣橱。');
  }
  if (state.wardrobes.length === 1) {
    return fail('LAST_WARDROBE', '至少需要保留一个衣橱。');
  }

  const ownsItems = state.items.some(
    (item) => item.homeWardrobeId === input.wardrobeId,
  );
  const ownsOutfits = state.outfits.some(
    (outfit) => outfit.wardrobeId === input.wardrobeId,
  );
  const needsDestination = ownsItems || ownsOutfits;
  const destination = input.destinationWardrobeId;

  if (needsDestination && !destination) {
    return fail(
      'DESTINATION_REQUIRED',
      '这个衣橱还有内容，请先选择它们要移到哪里。',
    );
  }
  if (
    destination
    && (
      destination === input.wardrobeId
      || !state.wardrobes.some((wardrobe) => wardrobe.id === destination)
    )
  ) {
    return fail('VALIDATION_ERROR', '请选择另一个仍然存在的衣橱。');
  }

  return {
    ok: true,
    state: {
      ...state,
      updatedAt: context.now,
      wardrobes: state.wardrobes.filter(
        (wardrobe) => wardrobe.id !== input.wardrobeId,
      ),
      items: state.items.map((item) =>
        item.homeWardrobeId === input.wardrobeId && destination
          ? {
              ...item,
              homeWardrobeId: destination,
              updatedAt: context.now,
            }
          : item),
      itemAccess: state.itemAccess.filter(
        (access) => access.wardrobeId !== input.wardrobeId,
      ),
      wardrobeRelations: state.wardrobeRelations.filter(
        (relation) =>
          relation.wardrobeAId !== input.wardrobeId
          && relation.wardrobeBId !== input.wardrobeId,
      ),
      outfits: state.outfits.map((outfit) =>
        outfit.wardrobeId === input.wardrobeId && destination
          ? { ...outfit, wardrobeId: destination }
          : outfit),
    },
    value: {
      deletedWardrobeId: input.wardrobeId,
      ...(destination ? { destinationWardrobeId: destination } : {}),
    },
  };
};
