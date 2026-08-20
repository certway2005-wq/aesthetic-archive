import type {
  AestheticArchiveV3,
  CommandContext,
  WardrobeSpace,
} from '../../app/lib/wardrobe/types';

export const fixedNow = '2026-08-17T10:00:00.000Z';

export const fixedContext: CommandContext = {
  now: fixedNow,
  newId: (kind) => `${kind}:new-1`,
};

export const makeWardrobe = (
  id = 'wardrobe:mine',
  name = '我的衣橱',
): WardrobeSpace => ({
  id,
  name,
  type: 'personal',
  rawSetting: '',
  structuredSetting: {
    useCases: [],
    stylePreferences: [],
    colorPreferences: [],
    constraints: [],
    avoid: [],
    notes: [],
    tags: [],
  },
  createdAt: fixedNow,
  updatedAt: fixedNow,
});

export const makeState = (): AestheticArchiveV3 => ({
  schemaVersion: 3,
  revision: 0,
  createdAt: fixedNow,
  updatedAt: fixedNow,
  wardrobes: [makeWardrobe()],
  items: [],
  itemAccess: [],
  wardrobeRelations: [],
  outfits: [],
});

export const legacyRows = [{
  id: 'PVT-1234',
  source: 'personal',
  imageUrl: 'data:image/png;base64,LEGACY_IMAGE_BYTES',
  basicInfo: {
    name: '棕色直筒裤',
    category: 'Bottom',
  },
  physicalAttributes: {
    material: 'Cotton',
  },
  aestheticOntology: {
    colorSeason: 'Autumn',
    visualWeight: 'Medium',
  },
  archivalNotes: '旧记录一',
}, {
  id: 'PVT-1234',
  source: 'personal',
  imageUrl: 'https://example.com/coat.jpg',
  basicInfo: {
    name: '黑色外套',
    category: 'Outerwear',
  },
  physicalAttributes: {
    material: 'Wool',
  },
  archivalNotes: '旧记录二',
}];
