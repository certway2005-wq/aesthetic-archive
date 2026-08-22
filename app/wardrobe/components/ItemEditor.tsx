'use client';

import { useState, type FormEvent } from 'react';
import {
  normalizeUserVisibleTags,
  type ItemSuggestion,
} from '../../lib/ai/suggestions';
import {
  CATEGORY_FILTERS,
  normalizeCategory,
} from '../../lib/wardrobe/categories';
import { prepareVisionImage } from '../../lib/image/prepareVisionImage';
import { useWardrobe } from '../../lib/wardrobe/WardrobeProvider';
import type { WardrobeItem } from '../../lib/wardrobe/types';

interface ItemFormState {
  description: string;
  name: string;
  category: string;
  material: string;
  color: string;
  silhouette: string;
  fit: string;
  season: string;
  thickness: string;
  colorSeason: string;
  visualWeight: string;
  styleTags: string;
  sceneTags: string;
  itemNotes: string;
}

const formForItem = (item?: WardrobeItem): ItemFormState => item
  ? {
      description: item.rawDescription,
      name: item.name,
      category: normalizeCategory(item.category),
      material: item.material ?? '',
      color: item.color ?? '',
      silhouette: item.silhouette ?? '',
      fit: item.fit ?? '',
      season: item.season ?? '',
      thickness: item.thickness ?? '',
      colorSeason: item.colorSeason ?? '',
      visualWeight: item.visualWeight ?? '',
      styleTags: item.styleTags.join(', '),
      sceneTags: item.sceneTags.join(', '),
      itemNotes: item.itemNotes ?? '',
    }
  : {
      description: '',
      name: '',
      category: 'other',
      material: '',
      color: '',
      silhouette: '',
      fit: '',
      season: '',
      thickness: '',
      colorSeason: '',
      visualWeight: '',
      styleTags: '',
      sceneTags: '',
      itemNotes: '',
    };

const splitList = (value: string): string[] => [...new Set(
  value.split(/[,，\n]/).map((part) => part.trim()).filter(Boolean),
)];

const applySuggestion = (
  current: ItemFormState,
  suggestion: ItemSuggestion,
): ItemFormState => ({
  ...current,
  name: suggestion.suggestedName ?? current.name,
  category: suggestion.category ?? '',
  material: suggestion.material ?? '',
  color: suggestion.color ?? '',
  silhouette: suggestion.silhouette ?? '',
  fit: suggestion.fit ?? '',
  season: suggestion.season ?? '',
  thickness: suggestion.thickness ?? '',
  colorSeason: suggestion.colorSeason ?? '',
  visualWeight: suggestion.visualWeight ?? '',
  styleTags: suggestion.styleTags.join(', '),
  sceneTags: suggestion.sceneTags.join(', '),
  itemNotes: suggestion.itemNotes ?? '',
});

const fields: Array<{
  key: Exclude<keyof ItemFormState, 'description' | 'name' | 'category'>;
  label: string;
}> = [
  { key: 'material', label: '材质' },
  { key: 'color', label: '颜色' },
  { key: 'silhouette', label: '版型' },
  { key: 'fit', label: '合身程度' },
  { key: 'season', label: '穿着季节' },
  { key: 'thickness', label: '厚度' },
  { key: 'colorSeason', label: '四季色彩' },
  { key: 'visualWeight', label: '视觉量感' },
  { key: 'styleTags', label: '风格标签' },
  { key: 'sceneTags', label: '场景标签' },
  { key: 'itemNotes', label: '衣物备注' },
];

export default function ItemEditor({
  currentWardrobeId,
  item,
  onClose,
}: {
  currentWardrobeId: string;
  item?: WardrobeItem;
  onClose: () => void;
}) {
  const { saveConfirmedItem, updateConfirmedItem } = useWardrobe();
  const [form, setForm] = useState<ItemFormState>(() => formForItem(item));
  const [imageFile, setImageFile] = useState<File | undefined>();
  const [aiLoading, setAiLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setField = <K extends keyof ItemFormState>(
    key: K,
    value: ItemFormState[K],
  ) => setForm((current) => ({ ...current, [key]: value }));

  const requestSuggestion = async () => {
    setAiLoading(true);
    setError(null);
    try {
      const imageDataUrl = imageFile
        ? await prepareVisionImage(imageFile)
        : undefined;
      const response = await fetch('/api/parse/item', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(imageDataUrl
          ? { description: form.description, imageDataUrl }
          : { description: form.description }),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const message = typeof payload === 'object'
          && payload !== null
          && 'message' in payload
          && typeof payload.message === 'string'
          ? payload.message
          : 'AI 暂时没有整理成功，可以重试，也可以直接手动填写。';
        setError(message);
        return;
      }
      if (
        typeof payload === 'object'
        && payload !== null
        && 'suggestion' in payload
      ) {
        setForm((current) => applySuggestion(
          current,
          payload.suggestion as ItemSuggestion,
        ));
      }
    } catch (caught) {
      setError(caught instanceof Error
        ? caught.message
        : 'AI 暂时没有整理成功，可以重试，也可以直接手动填写。');
    } finally {
      setAiLoading(false);
    }
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const scalarValues = {
      name: form.name,
      category: normalizeCategory(form.category),
      material: form.material.trim(),
      color: form.color.trim(),
      silhouette: form.silhouette.trim(),
      fit: form.fit.trim(),
      season: form.season.trim(),
      thickness: form.thickness.trim(),
      colorSeason: form.colorSeason.trim(),
      visualWeight: form.visualWeight.trim(),
      styleTags: normalizeUserVisibleTags(splitList(form.styleTags)),
      sceneTags: normalizeUserVisibleTags(splitList(form.sceneTags)),
      itemNotes: form.itemNotes.trim(),
      rawDescription: form.description,
    };
    const result = item
      ? await updateConfirmedItem(item.id, scalarValues, imageFile)
      : await saveConfirmedItem({
          origin: { kind: 'wardrobe' },
          ...scalarValues,
          homeWardrobeId: currentWardrobeId,
        }, imageFile);
    setSaving(false);
    if (!result.ok) {
      setError(result.layer === 'domain'
        ? result.error.message
        : '衣物没有保存成功，刚才的描述和图片还在。');
      return;
    }
    onClose();
  };

  return (
    <section data-testid="item-editor" className="border-y border-neutral-300 bg-[#f7f5ef] px-5 py-7 sm:px-8">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] tracking-[0.18em] text-neutral-400">{item ? 'EDIT ITEM' : 'NEW ITEM'}</p>
          <h2 className="mt-2 font-serif text-2xl text-neutral-900">{item ? '编辑衣物' : '记下一件衣服'}</h2>
        </div>
        <button type="button" onClick={onClose} className="text-sm text-neutral-500">关闭</button>
      </div>
      <form onSubmit={save} className="space-y-6">
        <label className="block text-sm text-neutral-700">
          <span className="mb-2 block">{item ? '原始描述' : '先描述这件衣服'}</span>
          <textarea aria-label={item ? '原始描述' : '先描述这件衣服'} value={form.description} onChange={(event) => setField('description', event.target.value)} rows={4} className="w-full border border-neutral-300 bg-white px-4 py-3 leading-7 outline-none focus:border-neutral-700" />
        </label>
        <label className="block text-sm text-neutral-700">
          <span className="mb-2 block">品类</span>
          <select aria-label="品类" value={form.category} onChange={(event) => setField('category', event.target.value)} className="w-full border-b border-neutral-300 bg-white px-1 py-2 outline-none focus:border-neutral-700">
            {CATEGORY_FILTERS.filter((option) => option.value !== 'all').map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm text-neutral-700">
          <span className="mb-2 block">衣物图片</span>
          <input aria-label="衣物图片" type="file" accept="image/*" onChange={(event) => setImageFile(event.target.files?.[0])} className="block w-full text-sm text-neutral-500 file:mr-4 file:border file:border-neutral-300 file:bg-white file:px-4 file:py-2" />
          {imageFile && <span className="mt-2 block text-xs text-neutral-500">已选择：{imageFile.name}</span>}
          {item && !imageFile && <span className="mt-2 block text-xs text-neutral-500">不选择新图片时保留原图。</span>}
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={requestSuggestion} disabled={aiLoading || (!form.description.trim() && !imageFile)} className="border border-neutral-900 bg-neutral-900 px-4 py-2 text-xs tracking-[0.12em] text-white disabled:opacity-50">
            {aiLoading ? (imageFile ? '正在识别并整理…' : '正在整理…') : (imageFile ? '让 AI 识图并整理' : '让 AI 先整理')}
          </button>
          <span className="text-xs text-neutral-500">可以只上传图片，也可以补一句材质、季节等图片里不容易看出来的信息。AI 只会先填表，保存前仍可修改。</span>
        </div>
        {error && <p className="text-sm text-rose-700">{error}</p>}
        <div className="grid gap-5 md:grid-cols-2">
          <label className="text-sm text-neutral-700 md:col-span-2">
            <span className="mb-2 block">衣物名称</span>
            <input aria-label="衣物名称" required value={form.name} onChange={(event) => setField('name', event.target.value)} className="w-full border-b border-neutral-300 bg-transparent py-2 outline-none focus:border-neutral-800" />
          </label>
          {fields.map(({ key, label }) => (
            <label key={key} className="text-sm text-neutral-700">
              <span className="mb-2 block">{label}</span>
              <input aria-label={label} value={form[key]} onChange={(event) => setField(key, event.target.value)} className="w-full border-b border-neutral-300 bg-transparent py-2 outline-none focus:border-neutral-800" />
            </label>
          ))}
        </div>
        <div className="flex justify-end gap-3 border-t border-neutral-200 pt-5">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm text-neutral-500">取消</button>
          <button type="submit" disabled={saving} className="border border-neutral-900 px-5 py-2 text-sm text-neutral-900 disabled:opacity-50">
            {saving ? '正在保存…' : item ? '保存修改' : '保存衣物'}
          </button>
        </div>
      </form>
    </section>
  );
}
