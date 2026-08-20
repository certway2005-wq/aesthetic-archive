import assert from 'node:assert/strict';
import test from 'node:test';

import {
  categoryLabel,
  collectWardrobeFilterOptions,
  deriveCategoryBucket,
  filterWardrobeItems,
  normalizeCategory,
} from '../../app/lib/wardrobe/categories';
import type { WardrobeItem } from '../../app/lib/wardrobe/types';
import { fixedNow } from '../helpers/fixtures';

const item = (
  id: string,
  category: string | undefined,
  fields: Partial<WardrobeItem> = {},
): WardrobeItem => ({
  id,
  origin: { kind: 'wardrobe' },
  name: id,
  image: { kind: 'none' },
  ...(category ? { category } : {}),
  styleTags: [],
  sceneTags: [],
  rawDescription: '',
  createdInWardrobeId: 'wardrobe:mine',
  createdInWardrobeName: '我的衣橱',
  homeWardrobeId: 'wardrobe:mine',
  createdAt: fixedNow,
  updatedAt: fixedNow,
  ...fields,
});

test('derives stable browse buckets from real legacy and current categories', () => {
  assert.equal(deriveCategoryBucket('Top'), 'top');
  assert.equal(deriveCategoryBucket('下装'), 'bottom');
  assert.equal(deriveCategoryBucket('Outerwear'), 'outerwear');
  assert.equal(deriveCategoryBucket('连衣裙'), 'dress');
  assert.equal(deriveCategoryBucket('Shoes'), 'shoes');
  assert.equal(deriveCategoryBucket('Accessory'), 'accessory');
  assert.equal(deriveCategoryBucket('实验性披挂'), 'other');
  assert.equal(deriveCategoryBucket(undefined), 'other');
});

test('normalizes model and historical category aliases to canonical codes', () => {
  const cases = [
    ['Top', 'top'], ['上衣', 'top'], ['上装', 'top'],
    ['Bottom', 'bottom'], ['Pants', 'bottom'], ['Trousers', 'bottom'], ['裤子', 'bottom'], ['下装', 'bottom'],
    ['Outerwear', 'outerwear'], ['Jacket', 'outerwear'], ['Coat', 'outerwear'], ['外套', 'outerwear'],
    ['Dress', 'dress'], ['Skirt', 'dress'], ['连衣裙', 'dress'], ['裙装', 'dress'],
    ['Shoes', 'shoes'], ['Footwear', 'shoes'], ['鞋', 'shoes'],
    ['Accessory', 'accessory'], ['Accessories', 'accessory'], ['配饰', 'accessory'],
    ['实验性披挂', 'other'], [undefined, 'other'],
  ] as const;

  for (const [input, expected] of cases) {
    assert.equal(normalizeCategory(input), expected);
  }
  assert.equal(categoryLabel('bottom'), '下装');
  assert.equal(categoryLabel('Pants'), '下装');
});

test('filters category and secondary fields without inventing missing values', () => {
  const items = [
    item('gym-top', 'Top', {
      season: '夏季',
      colorSeason: '冬季色',
      sceneTags: ['健身', '日常'],
    }),
    item('daily-top', '上装', { sceneTags: ['日常'] }),
    item('trousers', 'Bottom', { season: '春秋' }),
  ];

  assert.deepEqual(
    filterWardrobeItems(items, {
      category: 'top',
      season: '夏季',
      colorSeason: '冬季色',
      sceneTag: '健身',
    }).map((candidate) => candidate.id),
    ['gym-top'],
  );
  assert.deepEqual(
    filterWardrobeItems(items, { category: 'top' })
      .map((candidate) => candidate.id),
    ['gym-top', 'daily-top'],
  );
});

test('exposes second-level options only when those values really exist', () => {
  const items = [
    item('known', 'Top', {
      season: '夏季',
      colorSeason: '冬季色',
      sceneTags: ['健身', '日常'],
    }),
    item('unknown', 'Bottom'),
    item('repeat', 'Shoes', {
      season: '夏季',
      sceneTags: ['日常'],
    }),
  ];

  assert.deepEqual(collectWardrobeFilterOptions(items), {
    seasons: ['夏季'],
    colorSeasons: ['冬季色'],
    sceneTags: ['健身', '日常'],
  });
  assert.deepEqual(collectWardrobeFilterOptions([
    item('unknown', 'Bottom'),
  ]), {
    seasons: [],
    colorSeasons: [],
    sceneTags: [],
  });
});
