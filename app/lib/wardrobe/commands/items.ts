import { normalizeWardrobePair } from '../schema';
import { normalizeCategory } from '../categories';
import type {
  AestheticArchiveV3,
  CommandContext,
  DomainResult,
  ItemAccess,
  ItemImage,
  ItemOrigin,
  WardrobeItem,
} from '../types';

export interface ConfirmedItemInput {
  origin: ItemOrigin;
  name: string;
  image: ItemImage;
  category?: string;
  material?: string;
  color?: string;
  silhouette?: string;
  fit?: string;
  season?: string;
  thickness?: string;
  colorSeason?: string;
  visualWeight?: string;
  styleTags: string[];
  sceneTags: string[];
  itemNotes?: string;
  rawDescription: string;
  homeWardrobeId: string | null;
}

export interface UpdateItemInput {
  itemId: string;
  name?: string;
  image?: ItemImage;
  category?: string;
  material?: string;
  color?: string;
  silhouette?: string;
  fit?: string;
  season?: string;
  thickness?: string;
  colorSeason?: string;
  visualWeight?: string;
  styleTags?: string[];
  sceneTags?: string[];
  itemNotes?: string;
  rawDescription?: string;
}

export interface MoveItemInput {
  itemId: string;
  destinationWardrobeId: string;
}

export interface EvaluatedItemAccess {
  status: 'active' | 'paused';
  reason?:
    | 'wardrobes-isolated'
    | 'target-is-current-home'
    | 'item-missing'
    | 'target-missing'
    | 'invalid-public-access';
}

const fail = <T>(
  code: 'VALIDATION_ERROR' | 'NOT_FOUND',
  message: string,
): DomainResult<T> => ({ ok: false, error: { code, message } });

export const createItem = (
  state: AestheticArchiveV3,
  input: ConfirmedItemInput,
  context: CommandContext,
): DomainResult<{ itemId: string }> => {
  const name = input.name.trim();
  if (!name) return fail('VALIDATION_ERROR', '请先写下这件衣服的名称。');

  const isPublic = input.origin.kind === 'public-archive';
  if (isPublic && input.homeWardrobeId !== null) {
    return fail('VALIDATION_ERROR', '公共馆藏只能作为参考，不能归属到私人衣橱。');
  }
  if (
    !isPublic
    && (
      input.homeWardrobeId === null
      || !state.wardrobes.some(
        (wardrobe) => wardrobe.id === input.homeWardrobeId,
      )
    )
  ) {
    return fail('VALIDATION_ERROR', '请选择一个仍然存在的归属衣橱。');
  }

  const itemId = context.newId('item');
  if (state.items.some((item) => item.id === itemId)) {
    return fail('VALIDATION_ERROR', '新衣物 ID 已存在，请重试。');
  }
  const homeWardrobe = input.homeWardrobeId === null
    ? undefined
    : state.wardrobes.find(
        (wardrobe) => wardrobe.id === input.homeWardrobeId,
      );

  const item: WardrobeItem = {
    id: itemId,
    origin: input.origin,
    name,
    image: input.image,
    ...(input.category !== undefined
      ? { category: normalizeCategory(input.category) }
      : {}),
    ...(input.material !== undefined ? { material: input.material } : {}),
    ...(input.color !== undefined ? { color: input.color } : {}),
    ...(input.silhouette !== undefined ? { silhouette: input.silhouette } : {}),
    ...(input.fit !== undefined ? { fit: input.fit } : {}),
    ...(input.season !== undefined ? { season: input.season } : {}),
    ...(input.thickness !== undefined ? { thickness: input.thickness } : {}),
    ...(input.colorSeason !== undefined
      ? { colorSeason: input.colorSeason }
      : {}),
    ...(input.visualWeight !== undefined
      ? { visualWeight: input.visualWeight }
      : {}),
    styleTags: [...input.styleTags],
    sceneTags: [...input.sceneTags],
    ...(input.itemNotes !== undefined ? { itemNotes: input.itemNotes } : {}),
    rawDescription: input.rawDescription,
    createdInWardrobeId: homeWardrobe?.id ?? null,
    createdInWardrobeName: homeWardrobe?.name ?? null,
    homeWardrobeId: homeWardrobe?.id ?? null,
    createdAt: context.now,
    updatedAt: context.now,
  };

  return {
    ok: true,
    state: {
      ...state,
      updatedAt: context.now,
      items: [...state.items, item],
    },
    value: { itemId },
  };
};

export const updateItem = (
  state: AestheticArchiveV3,
  input: UpdateItemInput,
  context: CommandContext,
): DomainResult<{ itemId: string }> => {
  const existing = state.items.find((item) => item.id === input.itemId);
  if (!existing) return fail('NOT_FOUND', '没有找到这件衣物。');
  if (input.name !== undefined && !input.name.trim()) {
    return fail('VALIDATION_ERROR', '衣物名称不能为空。');
  }

  const changes: Partial<WardrobeItem> = {
    ...(input.name !== undefined ? { name: input.name.trim() } : {}),
    ...(input.image !== undefined ? { image: input.image } : {}),
    ...(input.category !== undefined
      ? { category: normalizeCategory(input.category) }
      : {}),
    ...(input.material !== undefined ? { material: input.material } : {}),
    ...(input.color !== undefined ? { color: input.color } : {}),
    ...(input.silhouette !== undefined ? { silhouette: input.silhouette } : {}),
    ...(input.fit !== undefined ? { fit: input.fit } : {}),
    ...(input.season !== undefined ? { season: input.season } : {}),
    ...(input.thickness !== undefined ? { thickness: input.thickness } : {}),
    ...(input.colorSeason !== undefined
      ? { colorSeason: input.colorSeason }
      : {}),
    ...(input.visualWeight !== undefined
      ? { visualWeight: input.visualWeight }
      : {}),
    ...(input.styleTags !== undefined ? { styleTags: [...input.styleTags] } : {}),
    ...(input.sceneTags !== undefined ? { sceneTags: [...input.sceneTags] } : {}),
    ...(input.itemNotes !== undefined ? { itemNotes: input.itemNotes } : {}),
    ...(input.rawDescription !== undefined
      ? { rawDescription: input.rawDescription }
      : {}),
    updatedAt: context.now,
  };

  return {
    ok: true,
    state: {
      ...state,
      updatedAt: context.now,
      items: state.items.map((item) =>
        item.id === input.itemId ? { ...item, ...changes } : item),
    },
    value: { itemId: input.itemId },
  };
};

export const deleteItem = (
  state: AestheticArchiveV3,
  input: { itemId: string },
  context: CommandContext,
): DomainResult<{ itemId: string }> => {
  if (!state.items.some((item) => item.id === input.itemId)) {
    return fail('NOT_FOUND', '没有找到这件衣物。');
  }

  return {
    ok: true,
    state: {
      ...state,
      updatedAt: context.now,
      items: state.items.filter((item) => item.id !== input.itemId),
      itemAccess: state.itemAccess.filter(
        (access) => access.itemId !== input.itemId,
      ),
    },
    value: { itemId: input.itemId },
  };
};

export const moveItem = (
  state: AestheticArchiveV3,
  input: MoveItemInput,
  context: CommandContext,
): DomainResult<{ itemId: string; destinationWardrobeId: string }> => {
  const item = state.items.find((candidate) => candidate.id === input.itemId);
  if (!item) return fail('NOT_FOUND', '没有找到这件衣物。');
  if (item.origin.kind !== 'wardrobe') {
    return fail('VALIDATION_ERROR', '公共馆藏参考不能移动归属。');
  }
  if (!state.wardrobes.some(
    (wardrobe) => wardrobe.id === input.destinationWardrobeId,
  )) {
    return fail('NOT_FOUND', '没有找到目标衣橱。');
  }

  return {
    ok: true,
    state: {
      ...state,
      updatedAt: context.now,
      items: state.items.map((candidate) =>
        candidate.id === input.itemId
          ? {
              ...candidate,
              homeWardrobeId: input.destinationWardrobeId,
              updatedAt: context.now,
            }
          : candidate),
      itemAccess: state.itemAccess,
      wardrobeRelations: state.wardrobeRelations,
    },
    value: {
      itemId: input.itemId,
      destinationWardrobeId: input.destinationWardrobeId,
    },
  };
};

export const evaluateItemAccessStatus = (
  state: AestheticArchiveV3,
  access: ItemAccess,
): EvaluatedItemAccess => {
  const item = state.items.find((candidate) => candidate.id === access.itemId);
  if (!item) return { status: 'paused', reason: 'item-missing' };
  if (!state.wardrobes.some(
    (wardrobe) => wardrobe.id === access.wardrobeId,
  )) {
    return { status: 'paused', reason: 'target-missing' };
  }
  if (item.homeWardrobeId === access.wardrobeId) {
    return { status: 'paused', reason: 'target-is-current-home' };
  }
  if (item.origin.kind === 'public-archive') {
    return access.relation === 'reference'
      ? { status: 'active' }
      : { status: 'paused', reason: 'invalid-public-access' };
  }
  if (item.homeWardrobeId === null) {
    return { status: 'paused', reason: 'wardrobes-isolated' };
  }

  const pair = normalizeWardrobePair(
    item.homeWardrobeId,
    access.wardrobeId,
  );
  const relation = state.wardrobeRelations.find(
    (candidate) => candidate.id === pair.id,
  );
  return relation?.mode === 'connected'
    ? { status: 'active' }
    : { status: 'paused', reason: 'wardrobes-isolated' };
};
