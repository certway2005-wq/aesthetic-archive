'use client';

import { useState } from 'react';

import { useWardrobe } from '../../lib/wardrobe/WardrobeProvider';

export default function SelectionToolbar({
  wardrobeId,
  itemIds,
  onDone,
}: {
  wardrobeId: string;
  itemIds: string[];
  onDone: () => void;
}) {
  const { execute } = useWardrobe();
  const [outfitTitle, setOutfitTitle] = useState('');
  const [splitName, setSplitName] = useState('');
  const [splitMode, setSplitMode] = useState<'link' | 'move'>('link');
  const [error, setError] = useState<string | null>(null);

  if (itemIds.length === 0) return null;
  const saveOutfit = async () => {
    setError(null);
    const result = await execute({
      type: 'save-outfit',
      input: { wardrobeId, itemIds, ...(outfitTitle.trim() ? { title: outfitTitle } : {}) },
    });
    if (!result.ok) {
      setError(result.layer === 'domain' ? result.error.message : '这套搭配没有保存下来，请再试一次。');
      return;
    }
    setOutfitTitle('');
    onDone();
  };
  const split = async () => {
    const name = splitName.trim();
    if (!name) {
      setError('先给新衣橱写一个名称。');
      return;
    }
    setError(null);
    const result = await execute({
      type: 'split-wardrobe',
      input: {
        sourceWardrobeId: wardrobeId,
        itemIds,
        mode: splitMode,
        wardrobe: { name, type: splitMode === 'link' ? 'travel' : 'custom', rawSetting: '', structuredSetting: { useCases: [], stylePreferences: [], colorPreferences: [], constraints: [], avoid: [], notes: [], tags: [] } },
      },
    });
    if (!result.ok) {
      setError(result.layer === 'domain' ? result.error.message : '新衣橱没有建立成功，请再试一次。');
      return;
    }
    setSplitName('');
    onDone();
  };

  return (
    <aside data-testid="selection-toolbar" className="mb-7 border border-neutral-300 bg-[#faf9f5] p-4">
      <p className="text-xs text-neutral-600">已选 {itemIds.length} 件，只能选择当前衣橱真正拥有的衣物。</p>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-xs text-neutral-500"><span>搭配名称（可选）</span><input aria-label="搭配名称" value={outfitTitle} onChange={(event) => setOutfitTitle(event.target.value)} className="border-b border-neutral-300 bg-transparent py-1 text-neutral-800" /></label>
          <button type="button" onClick={saveOutfit} className="border border-neutral-300 px-3 py-2 text-xs text-neutral-700">保存为一套</button>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-xs text-neutral-500"><span>拆分到新衣橱</span><input aria-label="新衣橱名称" value={splitName} onChange={(event) => setSplitName(event.target.value)} className="border-b border-neutral-300 bg-transparent py-1 text-neutral-800" /></label>
          <select aria-label="拆分方式" value={splitMode} onChange={(event) => setSplitMode(event.target.value as 'link' | 'move')} className="border-b border-neutral-300 bg-transparent py-2 text-xs text-neutral-800"><option value="link">保留原处，一起用</option><option value="move">移动归属</option></select>
          <button type="button" onClick={split} className="border border-neutral-300 px-3 py-2 text-xs text-neutral-700">建立新衣橱</button>
        </div>
      </div>
      {error && <p className="mt-3 text-xs text-rose-700">{error}</p>}
    </aside>
  );
}
