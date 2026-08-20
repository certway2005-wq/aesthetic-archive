import { normalizeWardrobePair } from '../schema';
import type {
  AestheticArchiveV3,
  CommandContext,
  DomainErrorCode,
  DomainResult,
  ItemAccess,
  ItemAccessRelation,
  WardrobeRelationMode,
} from '../types';
import {
  evaluateItemAccessStatus,
  type EvaluatedItemAccess,
  type MoveItemInput,
} from './items';
import {
  createWardrobe,
  type ConfirmedWardrobeInput,
} from './wardrobes';

export interface SetWardrobeRelationInput {
  wardrobeAId: string;
  wardrobeBId: string;
  mode: WardrobeRelationMode;
}

export interface SetItemAccessInput {
  itemId: string;
  wardrobeId: string;
  relation: ItemAccessRelation | null;
}

export interface SplitWardrobeInput {
  sourceWardrobeId: string;
  wardrobe: ConfirmedWardrobeInput;
  itemIds: string[];
  mode: 'link' | 'move';
}

export interface EvaluatedAccessEntry extends EvaluatedItemAccess {
  access: ItemAccess;
}

const fail = <T>(
  code: DomainErrorCode,
  message: string,
): DomainResult<T> => ({ ok: false, error: { code, message } });

const wardrobesAreConnected = (
  state: AestheticArchiveV3,
  firstId: string,
  secondId: string,
): boolean => {
  const pair = normalizeWardrobePair(firstId, secondId);
  return state.wardrobeRelations.some(
    (relation) => relation.id === pair.id && relation.mode === 'connected',
  );
};

export const setWardrobeRelation = (
  state: AestheticArchiveV3,
  input: SetWardrobeRelationInput,
  context: CommandContext,
): DomainResult<{ relationId: string }> => {
  if (input.wardrobeAId === input.wardrobeBId) {
    return fail('VALIDATION_ERROR', 'An archive cannot relate to itself.');
  }
  if (
    !state.wardrobes.some((wardrobe) => wardrobe.id === input.wardrobeAId)
    || !state.wardrobes.some((wardrobe) => wardrobe.id === input.wardrobeBId)
  ) {
    return fail('NOT_FOUND', 'One of the wardrobes no longer exists.');
  }

  const pair = normalizeWardrobePair(input.wardrobeAId, input.wardrobeBId);
  const existing = state.wardrobeRelations.find(
    (relation) => relation.id === pair.id,
  );
  const relation = {
    ...pair,
    mode: input.mode,
    createdAt: existing?.createdAt ?? context.now,
    updatedAt: context.now,
  };

  return {
    ok: true,
    state: {
      ...state,
      updatedAt: context.now,
      wardrobeRelations: existing
        ? state.wardrobeRelations.map((candidate) =>
            candidate.id === pair.id ? relation : candidate)
        : [...state.wardrobeRelations, relation],
    },
    value: { relationId: pair.id },
  };
};

export const setItemAccess = (
  state: AestheticArchiveV3,
  input: SetItemAccessInput,
  context: CommandContext,
): DomainResult<{ accessId?: string; removed: boolean }> => {
  const item = state.items.find((candidate) => candidate.id === input.itemId);
  if (!item) return fail('NOT_FOUND', 'The item no longer exists.');
  if (!state.wardrobes.some(
    (wardrobe) => wardrobe.id === input.wardrobeId,
  )) {
    return fail('NOT_FOUND', 'The target wardrobe no longer exists.');
  }

  const existing = state.itemAccess.find(
    (access) =>
      access.itemId === input.itemId
      && access.wardrobeId === input.wardrobeId,
  );
  if (input.relation === null) {
    return {
      ok: true,
      state: {
        ...state,
        updatedAt: context.now,
        itemAccess: state.itemAccess.filter(
          (access) => access !== existing,
        ),
      },
      value: { removed: existing !== undefined },
    };
  }

  if (item.homeWardrobeId === input.wardrobeId) {
    return fail(
      'VALIDATION_ERROR',
      'Owned access is derived from the current home wardrobe.',
    );
  }
  if (
    item.origin.kind === 'public-archive'
    && input.relation !== 'reference'
  ) {
    return fail(
      'VALIDATION_ERROR',
      'A public archive item can only be saved as a reference.',
    );
  }
  if (
    item.origin.kind === 'wardrobe'
    && (
      item.homeWardrobeId === null
      || !wardrobesAreConnected(
        state,
        item.homeWardrobeId,
        input.wardrobeId,
      )
    )
  ) {
    return fail(
      'RELATION_BLOCKED',
      'Connect the two wardrobes before adding item access.',
    );
  }

  const accessId = existing?.id ?? context.newId('access');
  if (
    !existing
    && state.itemAccess.some((access) => access.id === accessId)
  ) {
    return fail('DUPLICATE_ACCESS', 'The generated access ID already exists.');
  }
  const access: ItemAccess = {
    id: accessId,
    itemId: input.itemId,
    wardrobeId: input.wardrobeId,
    relation: input.relation,
    createdAt: existing?.createdAt ?? context.now,
    updatedAt: context.now,
  };

  return {
    ok: true,
    state: {
      ...state,
      updatedAt: context.now,
      itemAccess: existing
        ? state.itemAccess.map((candidate) =>
            candidate === existing ? access : candidate)
        : [...state.itemAccess, access],
    },
    value: { accessId, removed: false },
  };
};

export const previewItemAccessAfterMove = (
  state: AestheticArchiveV3,
  input: MoveItemInput,
): DomainResult<{ accesses: EvaluatedAccessEntry[] }> => {
  const item = state.items.find((candidate) => candidate.id === input.itemId);
  if (!item) return fail('NOT_FOUND', 'The item no longer exists.');
  if (item.origin.kind !== 'wardrobe') {
    return fail('VALIDATION_ERROR', 'A public archive reference cannot move.');
  }
  if (!state.wardrobes.some(
    (wardrobe) => wardrobe.id === input.destinationWardrobeId,
  )) {
    return fail('NOT_FOUND', 'The destination wardrobe no longer exists.');
  }

  const previewState: AestheticArchiveV3 = {
    ...state,
    items: state.items.map((candidate) =>
      candidate.id === item.id
        ? { ...candidate, homeWardrobeId: input.destinationWardrobeId }
        : candidate),
  };
  const accesses = state.itemAccess
    .filter((access) => access.itemId === item.id)
    .map((access) => ({
      access,
      ...evaluateItemAccessStatus(previewState, access),
    }));

  return { ok: true, state, value: { accesses } };
};

export const splitWardrobe = (
  state: AestheticArchiveV3,
  input: SplitWardrobeInput,
  context: CommandContext,
): DomainResult<{ wardrobeId: string }> => {
  if (!state.wardrobes.some(
    (wardrobe) => wardrobe.id === input.sourceWardrobeId,
  )) {
    return fail('NOT_FOUND', 'The source wardrobe no longer exists.');
  }
  if (
    input.itemIds.length === 0
    || new Set(input.itemIds).size !== input.itemIds.length
  ) {
    return fail(
      'VALIDATION_ERROR',
      'Select at least one owned item, without duplicates.',
    );
  }
  const selectedItems = input.itemIds.map((itemId) =>
    state.items.find((item) => item.id === itemId));
  if (selectedItems.some((item) => !item)) {
    return fail('NOT_FOUND', 'One of the selected items no longer exists.');
  }
  if (selectedItems.some(
    (item) => item?.homeWardrobeId !== input.sourceWardrobeId,
  )) {
    return fail(
      'RELATION_BLOCKED',
      'Only items owned by the source wardrobe can be split.',
    );
  }

  const created = createWardrobe(state, input.wardrobe, context);
  if (!created.ok) return created;
  const wardrobeId = created.value.wardrobeId;

  if (input.mode === 'move') {
    const selectedIds = new Set(input.itemIds);
    return {
      ok: true,
      state: {
        ...created.state,
        updatedAt: context.now,
        items: created.state.items.map((item) =>
          selectedIds.has(item.id)
            ? {
                ...item,
                homeWardrobeId: wardrobeId,
                updatedAt: context.now,
              }
            : item),
        itemAccess: state.itemAccess,
        wardrobeRelations: state.wardrobeRelations,
      },
      value: { wardrobeId },
    };
  }

  const connected = setWardrobeRelation(created.state, {
    wardrobeAId: input.sourceWardrobeId,
    wardrobeBId: wardrobeId,
    mode: 'connected',
  }, context);
  if (!connected.ok) return connected;

  let nextState = connected.state;
  for (const itemId of input.itemIds) {
    const access = setItemAccess(nextState, {
      itemId,
      wardrobeId,
      relation: 'shared',
    }, context);
    if (!access.ok) return access;
    nextState = access.state;
  }

  return { ok: true, state: nextState, value: { wardrobeId } };
};
