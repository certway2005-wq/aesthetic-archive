import type {
  AestheticArchiveV3,
  CommandContext,
  DomainResult,
} from '../types';
import {
  createItem,
  deleteItem,
  moveItem,
  updateItem,
} from './items';
import type {
  ConfirmedItemInput,
  MoveItemInput,
  UpdateItemInput,
} from './items';
import {
  createWardrobe,
  deleteWardrobe,
  updateWardrobeSetting,
} from './wardrobes';
import type {
  ConfirmedWardrobeInput,
  DeleteWardrobeInput,
  UpdateWardrobeInput,
} from './wardrobes';
import {
  setItemAccess,
  setWardrobeRelation,
  splitWardrobe,
} from './relations';
import type {
  SetItemAccessInput,
  SetWardrobeRelationInput,
  SplitWardrobeInput,
} from './relations';
import { saveOutfit } from './outfits';
import type { SaveOutfitInput } from './outfits';

export type DomainCommand =
  | { type: 'create-wardrobe'; input: ConfirmedWardrobeInput }
  | { type: 'update-wardrobe'; input: UpdateWardrobeInput }
  | { type: 'delete-wardrobe'; input: DeleteWardrobeInput }
  | { type: 'create-item'; input: ConfirmedItemInput }
  | { type: 'update-item'; input: UpdateItemInput }
  | { type: 'delete-item'; input: { itemId: string } }
  | { type: 'move-item'; input: MoveItemInput }
  | { type: 'set-wardrobe-relation'; input: SetWardrobeRelationInput }
  | { type: 'set-item-access'; input: SetItemAccessInput }
  | { type: 'split-wardrobe'; input: SplitWardrobeInput }
  | { type: 'save-outfit'; input: SaveOutfitInput };

export const applyDomainCommand = (
  state: AestheticArchiveV3,
  command: DomainCommand,
  context: CommandContext,
): DomainResult<unknown> => {
  switch (command.type) {
    case 'create-wardrobe':
      return createWardrobe(state, command.input, context);
    case 'update-wardrobe':
      return updateWardrobeSetting(state, command.input, context);
    case 'delete-wardrobe':
      return deleteWardrobe(state, command.input, context);
    case 'create-item':
      return createItem(state, command.input, context);
    case 'update-item':
      return updateItem(state, command.input, context);
    case 'delete-item':
      return deleteItem(state, command.input, context);
    case 'move-item':
      return moveItem(state, command.input, context);
    case 'set-wardrobe-relation':
      return setWardrobeRelation(state, command.input, context);
    case 'set-item-access':
      return setItemAccess(state, command.input, context);
    case 'split-wardrobe':
      return splitWardrobe(state, command.input, context);
    case 'save-outfit':
      return saveOutfit(state, command.input, context);
  }
};
