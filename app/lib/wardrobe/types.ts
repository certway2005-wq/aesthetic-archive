export type ISODateString = string;
export type WardrobeId = string;
export type ItemId = string;

export type WardrobeType =
  | 'personal'
  | 'shared'
  | 'travel'
  | 'character'
  | 'inspiration'
  | 'custom';

export interface CharacterSetting {
  era?: string;
  identity?: string;
  narrativeStage?: string;
}

export interface WardrobeSetting {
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
  character?: CharacterSetting;
}

export interface WardrobeSpace {
  id: WardrobeId;
  name: string;
  type: WardrobeType;
  rawSetting: string;
  structuredSetting: WardrobeSetting;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export type ItemImage =
  | { kind: 'asset'; assetId: string }
  | { kind: 'remote'; url: string }
  | {
      kind: 'legacy';
      storageKey: 'personal_wardrobe';
      legacyIndex: number;
      legacyId?: string;
    }
  | { kind: 'none' };

export type ItemOrigin =
  | { kind: 'wardrobe' }
  | {
      kind: 'public-archive';
      collection: 'met' | 'cma';
      recordId: string;
      sourceUrl?: string;
    };

export interface WardrobeItem {
  id: ItemId;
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
  readonly createdInWardrobeId: WardrobeId | null;
  readonly createdInWardrobeName: string | null;
  homeWardrobeId: WardrobeId | null;
  legacyRef?: {
    storageKey: 'personal_wardrobe';
    legacyIndex: number;
    legacyId?: string;
  };
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export type ItemAccessRelation = 'borrowed' | 'shared' | 'reference';

export interface ItemAccess {
  id: string;
  itemId: ItemId;
  wardrobeId: WardrobeId;
  relation: ItemAccessRelation;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export type WardrobeRelationMode = 'isolated' | 'connected';

export interface WardrobeRelation {
  id: string;
  wardrobeAId: WardrobeId;
  wardrobeBId: WardrobeId;
  mode: WardrobeRelationMode;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export type OutfitWearableRelation = 'owned' | 'borrowed' | 'shared';

export interface OutfitItemUse {
  itemId: ItemId;
  itemName: string;
  sourceWardrobeId: WardrobeId | null;
  sourceWardrobeName: string;
  relation: OutfitWearableRelation;
}

export interface Outfit {
  id: string;
  wardrobeId: WardrobeId;
  title?: string;
  note?: string;
  itemUses: OutfitItemUse[];
  createdAt: ISODateString;
  createdInWardrobe: {
    id: WardrobeId;
    name: string;
  };
}

export interface LegacyMigrationRecord {
  sourceKey: 'personal_wardrobe';
  sourceSchema: 'legacy-personal-array';
  sourceFingerprint: string;
  sourceItemCount: number;
  migratedItemCount: number;
  migratedAt: ISODateString;
  itemMap: Array<{
    legacyIndex: number;
    legacyId?: string;
    v2ItemId: ItemId;
  }>;
}

export interface V2UpgradeRecord {
  sourceKey: 'aesthetic_archive_v2';
  sourceRevision: number;
  upgradedAt: ISODateString;
  legacyBackfillCount: number;
}

interface AestheticArchiveBase<TItem> {
  revision: number;
  createdAt: ISODateString;
  updatedAt: ISODateString;
  migration?: LegacyMigrationRecord;
  wardrobes: WardrobeSpace[];
  items: TItem[];
  itemAccess: ItemAccess[];
  wardrobeRelations: WardrobeRelation[];
  outfits: Outfit[];
}

export type WardrobeItemV2 = Omit<
  WardrobeItem,
  'colorSeason' | 'visualWeight' | 'itemNotes'
>;

export interface AestheticArchiveV2
  extends AestheticArchiveBase<WardrobeItemV2> {
  schemaVersion: 2;
}

export interface AestheticArchiveV3
  extends AestheticArchiveBase<WardrobeItem> {
  schemaVersion: 3;
  upgrade?: V2UpgradeRecord;
}

export interface LegacyFallbackItem {
  legacyIndex: number;
  legacyId?: string;
  raw: Record<string, unknown>;
}

export interface LegacyFallbackView {
  kind: 'legacy-fallback';
  sourceKey: 'personal_wardrobe';
  sourceItemCount: number;
  items: LegacyFallbackItem[];
  message: string;
}

export interface AestheticArchiveUIState {
  version: 1;
  currentWardrobeId: WardrobeId | null;
}

export interface CommandContext {
  now: ISODateString;
  newId: (kind: 'wardrobe' | 'item' | 'access' | 'outfit') => string;
}

export type DomainErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'LAST_WARDROBE'
  | 'DESTINATION_REQUIRED'
  | 'RELATION_BLOCKED'
  | 'REFERENCE_NOT_WEARABLE'
  | 'DUPLICATE_ACCESS';

export interface DomainError {
  code: DomainErrorCode;
  message: string;
}

export type DomainResult<T> =
  | { ok: true; state: AestheticArchiveV3; value: T }
  | { ok: false; error: DomainError };
