'use client';

import { useMemo, useState } from 'react';
import {
  CATEGORY_FILTERS,
  categoryLabel,
  collectWardrobeFilterOptions,
  filterWardrobeItems,
  type CategoryBucket,
} from '../lib/wardrobe/categories';
import { useWardrobe } from '../lib/wardrobe/WardrobeProvider';
import { collectVisibleWardrobeItems } from '../lib/wardrobe/visibility';
import type {
  LegacyFallbackItem,
} from '../lib/wardrobe/types';
import ItemDetail from './components/ItemDetail';
import ItemCardImage from './components/ItemCardImage';
import ItemEditor from './components/ItemEditor';
import RelationPanel from './components/RelationPanel';
import SelectionToolbar from './components/SelectionToolbar';
import WardrobeEditor from './components/WardrobeEditor';
import WardrobeSwitcher from './components/WardrobeSwitcher';

const legacyField = (
  item: LegacyFallbackItem,
  section: 'basicInfo' | 'physicalAttributes',
  field: string,
): string => {
  const nested = item.raw[section];
  if (typeof nested !== 'object' || nested === null) return '';
  const value = (nested as Record<string, unknown>)[field];
  return typeof value === 'string' ? value : '';
};

export default function WardrobeWorkspace() {
  const {
    currentWardrobeId,
    execute,
    legacyFallback,
    message,
    setCurrentWardrobeId,
    state,
    status,
  } = useWardrobe();
  const [wardrobeEditor, setWardrobeEditor] =
    useState<'create' | 'edit' | null>(null);
  const [itemEditorOpen, setItemEditorOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<CategoryBucket>('all');
  const [seasonFilter, setSeasonFilter] = useState('');
  const [colorSeasonFilter, setColorSeasonFilter] = useState('');
  const [sceneFilter, setSceneFilter] = useState('');
  const [deleteDestinationId, setDeleteDestinationId] = useState('');
  const [selectedItemIds, setSelectedItemIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const currentWardrobe = state?.wardrobes.find(
    (wardrobe) => wardrobe.id === currentWardrobeId,
  );
  const currentItems = useMemo(() => state?.items.filter(
    (item) => item.homeWardrobeId === currentWardrobeId,
  ) ?? [], [currentWardrobeId, state]);
  const availableEntries = useMemo(() => {
    if (!state || !currentWardrobeId) return [];
    return collectVisibleWardrobeItems(state, currentWardrobeId);
  }, [currentWardrobeId, state]);
  const availableItems = useMemo(
    () => availableEntries.map((entry) => entry.item),
    [availableEntries],
  );
  const selectedItem = state?.items.find((item) => item.id === selectedItemId);
  const selectedEntry = availableEntries.find(
    (entry) => entry.item.id === selectedItemId,
  );
  const editingItem = state?.items.find((item) => item.id === editingItemId);
  const filterOptions = useMemo(
    () => collectWardrobeFilterOptions(availableItems),
    [availableItems],
  );
  const visibleEntries = useMemo(() => {
    const visibleIds = new Set(filterWardrobeItems(availableItems, {
      category: categoryFilter,
      ...(seasonFilter ? { season: seasonFilter } : {}),
      ...(colorSeasonFilter ? { colorSeason: colorSeasonFilter } : {}),
      ...(sceneFilter ? { sceneTag: sceneFilter } : {}),
    }).map((item) => item.id));
    return availableEntries.filter((entry) => visibleIds.has(entry.item.id));
  }, [
    availableEntries,
    availableItems,
    categoryFilter,
    colorSeasonFilter,
    sceneFilter,
    seasonFilter,
  ]);

  if (status === 'loading') {
    return <div className="mx-auto max-w-7xl px-6 py-24 text-sm text-neutral-400">正在读取本地衣橱…</div>;
  }

  if (status === 'legacy-fallback' && legacyFallback) {
    return (
      <div data-testid="legacy-fallback" className="mx-auto max-w-7xl px-6 py-16">
        <header className="mb-12 border-b border-neutral-200 pb-8">
          <p className="mb-3 font-mono text-xs tracking-[0.18em] text-neutral-400">READ-ONLY LEGACY VIEW</p>
          <h1 className="font-serif text-4xl text-neutral-900">Personal Gallery</h1>
          <p className="mt-4 max-w-2xl text-sm leading-7 text-neutral-500">
            {legacyFallback.message} 这时不能新增、编辑或删除，原来的记录没有被改动。
          </p>
        </header>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {legacyFallback.items.map((item) => (
            <article key={`${item.legacyIndex}:${item.legacyId ?? ''}`} className="border border-neutral-200 bg-white p-6">
              <h2 className="font-serif text-xl text-neutral-900">
                {legacyField(item, 'basicInfo', 'name') || '未命名衣物'}
              </h2>
              <p className="mt-4 text-xs uppercase tracking-[0.12em] text-neutral-400">
                {[
                  legacyField(item, 'basicInfo', 'category'),
                  legacyField(item, 'physicalAttributes', 'material'),
                ].filter(Boolean).join(' · ')}
              </p>
            </article>
          ))}
        </div>
      </div>
    );
  }

  if (status !== 'ready' || !state || !currentWardrobeId || !currentWardrobe) {
    return <div className="mx-auto max-w-7xl px-6 py-24 text-sm text-neutral-500">{message ?? '本地衣橱暂时无法读取。'}</div>;
  }

  const otherWardrobes = state.wardrobes.filter(
    (wardrobe) => wardrobe.id !== currentWardrobe.id,
  );
  const hasOwnedContent = currentItems.length > 0 || state.outfits.some(
    (outfit) => outfit.wardrobeId === currentWardrobe.id,
  );
  const effectiveDestination = deleteDestinationId || otherWardrobes[0]?.id;

  const removeWardrobe = async () => {
    if (state.wardrobes.length === 1) return;
    if (hasOwnedContent && !effectiveDestination) {
      setError('这个衣橱里还有内容，请先选择要移到哪个衣橱。');
      return;
    }
    if (!window.confirm(`确定删除“${currentWardrobe.name}”吗？`)) return;
    setError(null);
    const result = await execute({
      type: 'delete-wardrobe',
      input: {
        wardrobeId: currentWardrobe.id,
        ...(hasOwnedContent && effectiveDestination
          ? { destinationWardrobeId: effectiveDestination }
          : {}),
      },
    });
    if (!result.ok) {
      setError(result.layer === 'domain'
        ? result.error.message
        : '衣橱没有删除成功，请再试一次。');
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-16">
      <WardrobeSwitcher
        wardrobes={state.wardrobes}
        currentWardrobeId={currentWardrobeId}
        onChange={(wardrobeId) => {
          setCurrentWardrobeId(wardrobeId);
          setWardrobeEditor(null);
          setItemEditorOpen(false);
          setEditingItemId(null);
          setSelectedItemId(null);
          setCategoryFilter('all');
          setSeasonFilter('');
          setColorSeasonFilter('');
          setSceneFilter('');
          setSelectedItemIds([]);
        }}
      />

      <header className="flex flex-col gap-7 border-b border-neutral-200 py-10 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <p className="font-mono text-xs tracking-[0.18em] text-neutral-400">PERSONAL GALLERY / {currentWardrobe.type.toUpperCase()}</p>
          <h1 className="mt-3 font-serif text-4xl text-neutral-900 sm:text-5xl">{currentWardrobe.name}</h1>
          <p className="mt-4 text-sm leading-7 text-neutral-500">
            {currentWardrobe.structuredSetting.summary
              || currentWardrobe.rawSetting
              || '先把衣服记下来。录得多一些以后，再看颜色、版型和搭配关系。'}
          </p>
          <p className="mt-3 text-xs leading-6 text-neutral-400">
            衣橱数据仅保存在当前浏览器，不会自动同步到其他设备。
          </p>
        </div>
        <span className="font-mono text-xs tracking-[0.12em] text-neutral-400">{availableEntries.length} ITEMS</span>
      </header>

      <div data-testid="wardrobe-write-controls" className="flex flex-wrap items-center gap-3 py-6">
        <button data-testid="new-wardrobe-button" type="button" onClick={() => { setWardrobeEditor('create'); setItemEditorOpen(false); }} className="border border-neutral-900 bg-neutral-900 px-4 py-2 text-xs tracking-[0.12em] text-white">新建衣橱</button>
        <button data-testid="edit-wardrobe-button" type="button" onClick={() => { setWardrobeEditor('edit'); setItemEditorOpen(false); }} className="border border-neutral-300 px-4 py-2 text-xs tracking-[0.12em] text-neutral-700">编辑设定</button>
        <button data-testid="new-item-button" type="button" onClick={() => { setItemEditorOpen(true); setEditingItemId(null); setWardrobeEditor(null); }} className="border border-neutral-300 px-4 py-2 text-xs tracking-[0.12em] text-neutral-700">记一件衣服</button>
        {hasOwnedContent && otherWardrobes.length > 0 && (
          <label className="ml-auto flex items-center gap-2 text-xs text-neutral-500">
            <span>删除后移到</span>
            <select aria-label="删除后移到" value={effectiveDestination} onChange={(event) => setDeleteDestinationId(event.target.value)} className="border-b border-neutral-300 bg-transparent py-1 text-neutral-700">
              {otherWardrobes.map((wardrobe) => <option key={wardrobe.id} value={wardrobe.id}>{wardrobe.name}</option>)}
            </select>
          </label>
        )}
        <button data-testid="delete-wardrobe-button" type="button" disabled={state.wardrobes.length === 1} onClick={removeWardrobe} className="px-2 py-2 text-xs text-rose-700 disabled:text-neutral-300">删除衣橱</button>
      </div>

      {(error || message) && <p className="mb-5 text-sm text-rose-700">{error ?? message}</p>}
      <RelationPanel currentWardrobe={currentWardrobe} />
      {wardrobeEditor && (
        <WardrobeEditor
          key={`${wardrobeEditor}:${currentWardrobe.id}`}
          mode={wardrobeEditor}
          wardrobe={wardrobeEditor === 'edit' ? currentWardrobe : undefined}
          onClose={() => setWardrobeEditor(null)}
        />
      )}
      {itemEditorOpen && (
        <ItemEditor
          key={editingItem ? `edit:${editingItem.id}` : 'create'}
          currentWardrobeId={currentWardrobe.id}
          item={editingItem}
          onClose={() => {
            setItemEditorOpen(false);
            setEditingItemId(null);
          }}
        />
      )}

      <section className="py-10">
        {availableEntries.length > 0 && (
          <div className="mb-8 space-y-5 border-b border-neutral-200 pb-6">
            <div data-testid="category-filters" className="flex flex-wrap gap-x-5 gap-y-2">
              {CATEGORY_FILTERS.map((filter) => (
                <button
                  key={filter.value}
                  data-testid={`category-filter-${filter.value}`}
                  type="button"
                  aria-pressed={categoryFilter === filter.value}
                  onClick={() => setCategoryFilter(filter.value)}
                  className={categoryFilter === filter.value
                    ? 'border-b border-neutral-900 pb-1 text-xs text-neutral-900'
                    : 'pb-1 text-xs text-neutral-400 hover:text-neutral-900'}
                >
                  {filter.label}
                </button>
              ))}
            </div>
            {(filterOptions.seasons.length > 0
              || filterOptions.colorSeasons.length > 0
              || filterOptions.sceneTags.length > 0) && (
              <div className="flex flex-wrap gap-4 text-xs text-neutral-500">
                {filterOptions.seasons.length > 0 && (
                  <label className="flex items-center gap-2">
                    <span>穿着季节</span>
                    <select aria-label="筛选穿着季节" value={seasonFilter} onChange={(event) => setSeasonFilter(event.target.value)} className="border-b border-neutral-300 bg-transparent py-1 text-neutral-700">
                      <option value="">全部</option>
                      {filterOptions.seasons.map((value) => <option key={value} value={value}>{value}</option>)}
                    </select>
                  </label>
                )}
                {filterOptions.colorSeasons.length > 0 && (
                  <label className="flex items-center gap-2">
                    <span>四季色彩</span>
                    <select aria-label="筛选四季色彩" value={colorSeasonFilter} onChange={(event) => setColorSeasonFilter(event.target.value)} className="border-b border-neutral-300 bg-transparent py-1 text-neutral-700">
                      <option value="">全部</option>
                      {filterOptions.colorSeasons.map((value) => <option key={value} value={value}>{value}</option>)}
                    </select>
                  </label>
                )}
                {filterOptions.sceneTags.length > 0 && (
                  <label className="flex items-center gap-2">
                    <span>场景</span>
                    <select aria-label="筛选场景" value={sceneFilter} onChange={(event) => setSceneFilter(event.target.value)} className="border-b border-neutral-300 bg-transparent py-1 text-neutral-700">
                      <option value="">全部</option>
                      {filterOptions.sceneTags.map((value) => <option key={value} value={value}>{value}</option>)}
                    </select>
                  </label>
                )}
              </div>
            )}
          </div>
        )}
        <SelectionToolbar
          wardrobeId={currentWardrobe.id}
          itemIds={selectedItemIds}
          onDone={() => setSelectedItemIds([])}
        />
        {availableEntries.length === 0 ? (
          <div className="border-y border-dashed border-neutral-300 py-24 text-center">
            <p className="font-serif text-2xl text-neutral-400">这里还没有衣服。</p>
            <p className="mt-3 text-sm text-neutral-400">可以先用一句话记下最常穿的那件。</p>
          </div>
        ) : visibleEntries.length === 0 ? (
          <div className="border-y border-dashed border-neutral-300 py-16 text-center text-sm text-neutral-400">
            这个筛选条件下暂时没有衣物。
          </div>
        ) : (
          <div className="grid gap-px border border-neutral-200 bg-neutral-200 sm:grid-cols-2 lg:grid-cols-3">
            {visibleEntries.map(({ item, relation, sourceWardrobeName }) => (
              <article
                key={item.id}
                data-testid={`item-card-${relation}`}
                data-relation={relation}
                className={relation === 'borrowed'
                  ? 'relative h-full overflow-hidden border border-[#d8d0c4] bg-[#f4f1ea] transition-colors hover:bg-[#eee9df]'
                  : 'relative h-full overflow-hidden bg-white transition-colors hover:bg-[#f7f5ef]'}
              >
                <label className="absolute right-4 top-4 z-10 flex items-center gap-1 bg-white/85 px-1.5 py-1 text-[10px] text-neutral-500">
                  <input
                    aria-label={`选择 ${item.name}`}
                    type="checkbox"
                    checked={selectedItemIds.includes(item.id)}
                    onChange={(event) => setSelectedItemIds((current) => (
                      event.target.checked
                        ? [...current, item.id]
                        : current.filter((candidate) => candidate !== item.id)
                    ))}
                  />
                  选中
                </label>
                <button type="button" onClick={() => setSelectedItemId(item.id)} className="block h-full w-full text-left">
                  <ItemCardImage item={item} />
                  <div className="p-6">
                    <p className="font-mono text-[10px] tracking-[0.14em] text-neutral-400">{categoryLabel(item.category)}</p>
                    <h2 className="mt-4 break-words font-serif text-2xl leading-tight text-neutral-900">{item.name}</h2>
                    {relation !== 'owned' && (
                      <p className={relation === 'borrowed'
                        ? 'mt-2 inline-block border border-[#c8baa7] bg-white/60 px-2 py-1 text-[11px] text-[#735f48]'
                        : 'mt-2 text-[11px] text-neutral-500'}>
                        {relation === 'borrowed' ? '可借' : '一起用'} · 来自 {sourceWardrobeName}
                      </p>
                    )}
                    <p className="mt-5 text-xs leading-6 text-neutral-500">{[item.color, item.material, item.silhouette].filter(Boolean).join(' · ')}</p>
                    {(item.season || item.thickness || item.colorSeason || item.visualWeight) && (
                      <p className="mt-2 text-[11px] leading-5 text-neutral-400">{[item.season, item.thickness, item.colorSeason, item.visualWeight].filter(Boolean).join(' · ')}</p>
                    )}
                  </div>
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      {state.outfits.filter((outfit) => outfit.wardrobeId === currentWardrobe.id).length > 0 && (
        <section className="border-t border-neutral-200 py-10" data-testid="outfit-records">
          <p className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">SAVED OUTFITS</p>
          {state.outfits.filter((outfit) => outfit.wardrobeId === currentWardrobe.id).map((outfit) => (
            <article key={outfit.id} className="mt-5 border-l border-neutral-300 pl-4">
              <h2 className="font-serif text-xl text-neutral-900">{outfit.title || '未命名搭配'}</h2>
              <p className="mt-2 text-xs leading-6 text-neutral-500">
                {outfit.itemUses.map((use) => (
                  <span key={`${outfit.id}:${use.itemId}`} className="mr-3">
                    {use.itemName}{state.items.some((item) => item.id === use.itemId) ? '' : '（原单品已删除）'}
                  </span>
                ))}
              </p>
            </article>
          ))}
        </section>
      )}

      {selectedItem && (
        <ItemDetail
          item={selectedItem}
          relation={selectedEntry?.relation ?? 'owned'}
          sourceWardrobeName={selectedEntry?.sourceWardrobeName}
          onClose={() => setSelectedItemId(null)}
          onEdit={() => {
            setEditingItemId(selectedItem.id);
            setItemEditorOpen(true);
            setWardrobeEditor(null);
            setSelectedItemId(null);
          }}
        />
      )}
    </div>
  );
}
