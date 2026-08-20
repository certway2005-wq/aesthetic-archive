'use client';

import { useState, type FormEvent } from 'react';
import type { WardrobeSuggestion } from '../../lib/ai/suggestions';
import { useWardrobe } from '../../lib/wardrobe/WardrobeProvider';
import { createEmptySetting } from '../../lib/wardrobe/schema';
import type {
  WardrobeSetting,
  WardrobeSpace,
  WardrobeType,
} from '../../lib/wardrobe/types';

type EditorMode = 'create' | 'edit';

interface WardrobeFormState {
  name: string;
  type: WardrobeType;
  rawSetting: string;
  summary: string;
  owner: string;
  subject: string;
  timeContext: string;
  locationContext: string;
  useCases: string;
  stylePreferences: string;
  colorPreferences: string;
  constraints: string;
  avoid: string;
  notes: string;
  tags: string;
}

const joinList = (values: string[]): string => values.join(', ');
const splitList = (value: string): string[] => [...new Set(
  value.split(/[,，\n]/).map((part) => part.trim()).filter(Boolean),
)];

const emptyForm = (): WardrobeFormState => ({
  name: '',
  type: 'personal',
  rawSetting: '',
  summary: '',
  owner: '',
  subject: '',
  timeContext: '',
  locationContext: '',
  useCases: '',
  stylePreferences: '',
  colorPreferences: '',
  constraints: '',
  avoid: '',
  notes: '',
  tags: '',
});

const formFromWardrobe = (wardrobe: WardrobeSpace): WardrobeFormState => ({
  name: wardrobe.name,
  type: wardrobe.type,
  rawSetting: wardrobe.rawSetting,
  summary: wardrobe.structuredSetting.summary ?? '',
  owner: wardrobe.structuredSetting.owner ?? '',
  subject: wardrobe.structuredSetting.subject ?? '',
  timeContext: wardrobe.structuredSetting.timeContext ?? '',
  locationContext: wardrobe.structuredSetting.locationContext ?? '',
  useCases: joinList(wardrobe.structuredSetting.useCases),
  stylePreferences: joinList(wardrobe.structuredSetting.stylePreferences),
  colorPreferences: joinList(wardrobe.structuredSetting.colorPreferences),
  constraints: joinList(wardrobe.structuredSetting.constraints),
  avoid: joinList(wardrobe.structuredSetting.avoid),
  notes: joinList(wardrobe.structuredSetting.notes),
  tags: joinList(wardrobe.structuredSetting.tags),
});

const applySuggestion = (
  current: WardrobeFormState,
  suggestion: WardrobeSuggestion,
): WardrobeFormState => ({
  ...current,
  name: suggestion.suggestedName ?? current.name,
  type: suggestion.suggestedType ?? current.type,
  summary: suggestion.summary ?? '',
  owner: suggestion.owner ?? '',
  subject: suggestion.subject ?? '',
  timeContext: suggestion.timeContext ?? '',
  locationContext: suggestion.locationContext ?? '',
  useCases: joinList(suggestion.useCases),
  stylePreferences: joinList(suggestion.stylePreferences),
  colorPreferences: joinList(suggestion.colorPreferences),
  constraints: joinList(suggestion.constraints),
  avoid: joinList(suggestion.avoid),
  notes: joinList(suggestion.notes),
  tags: joinList(suggestion.tags),
});

const toSetting = (form: WardrobeFormState): WardrobeSetting => ({
  ...createEmptySetting(),
  ...(form.summary.trim() ? { summary: form.summary.trim() } : {}),
  ...(form.owner.trim() ? { owner: form.owner.trim() } : {}),
  ...(form.subject.trim() ? { subject: form.subject.trim() } : {}),
  ...(form.timeContext.trim() ? { timeContext: form.timeContext.trim() } : {}),
  ...(form.locationContext.trim()
    ? { locationContext: form.locationContext.trim() }
    : {}),
  useCases: splitList(form.useCases),
  stylePreferences: splitList(form.stylePreferences),
  colorPreferences: splitList(form.colorPreferences),
  constraints: splitList(form.constraints),
  avoid: splitList(form.avoid),
  notes: splitList(form.notes),
  tags: splitList(form.tags),
});

const fields: Array<{
  key: keyof Pick<
    WardrobeFormState,
    | 'summary'
    | 'owner'
    | 'subject'
    | 'timeContext'
    | 'locationContext'
    | 'useCases'
    | 'stylePreferences'
    | 'colorPreferences'
    | 'constraints'
    | 'avoid'
    | 'notes'
    | 'tags'
  >;
  label: string;
}> = [
  { key: 'summary', label: '简短说明' },
  { key: 'owner', label: '谁的衣橱' },
  { key: 'subject', label: '主要对象' },
  { key: 'timeContext', label: '时间背景' },
  { key: 'locationContext', label: '地点背景' },
  { key: 'useCases', label: '使用场景' },
  { key: 'stylePreferences', label: '风格偏好' },
  { key: 'colorPreferences', label: '颜色偏好' },
  { key: 'constraints', label: '现实限制' },
  { key: 'avoid', label: '不想要的' },
  { key: 'notes', label: '备注' },
  { key: 'tags', label: '标签' },
];

export default function WardrobeEditor({
  mode,
  onClose,
  wardrobe,
}: {
  mode: EditorMode;
  onClose: () => void;
  wardrobe?: WardrobeSpace;
}) {
  const { execute, setCurrentWardrobeId } = useWardrobe();
  const [form, setForm] = useState<WardrobeFormState>(() =>
    wardrobe ? formFromWardrobe(wardrobe) : emptyForm());
  const [aiLoading, setAiLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setField = <K extends keyof WardrobeFormState>(
    key: K,
    value: WardrobeFormState[K],
  ) => setForm((current) => ({ ...current, [key]: value }));

  const requestSuggestion = async () => {
    setAiLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/parse/wardrobe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: form.rawSetting }),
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
          payload.suggestion as WardrobeSuggestion,
        ));
      }
    } catch {
      setError('AI 暂时没有整理成功，可以重试，也可以直接手动填写。');
    } finally {
      setAiLoading(false);
    }
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    const structuredSetting = toSetting(form);
    const result = await execute(mode === 'create'
      ? {
          type: 'create-wardrobe',
          input: {
            name: form.name,
            type: form.type,
            rawSetting: form.rawSetting,
            structuredSetting,
          },
        }
      : {
          type: 'update-wardrobe',
          input: {
            wardrobeId: wardrobe?.id ?? '',
            name: form.name,
            rawSetting: form.rawSetting,
            structuredSetting,
          },
        });
    setSaving(false);
    if (!result.ok) {
      setError(result.layer === 'domain'
        ? result.error.message
        : '衣橱没有保存成功，刚才填写的内容还在。');
      return;
    }
    if (mode === 'create') {
      const value = result.value;
      if (
        typeof value === 'object'
        && value !== null
        && 'wardrobeId' in value
        && typeof value.wardrobeId === 'string'
      ) setCurrentWardrobeId(value.wardrobeId);
    }
    onClose();
  };

  return (
    <section className="border-y border-neutral-300 bg-[#f7f5ef] px-5 py-7 sm:px-8">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] tracking-[0.18em] text-neutral-400">
            {mode === 'create' ? 'NEW WARDROBE' : 'EDIT WARDROBE'}
          </p>
          <h2 className="mt-2 font-serif text-2xl text-neutral-900">
            {mode === 'create' ? '新建一个衣橱' : '改一下这份衣橱设定'}
          </h2>
        </div>
        <button type="button" onClick={onClose} className="text-sm text-neutral-500">
          关闭
        </button>
      </div>
      <form onSubmit={save} className="space-y-6">
        <label className="block text-sm text-neutral-700">
          <span className="mb-2 block">先说说这个衣橱</span>
          <textarea
            aria-label="先说说这个衣橱"
            value={form.rawSetting}
            onChange={(event) => setField('rawSetting', event.target.value)}
            rows={4}
            className="w-full border border-neutral-300 bg-white px-4 py-3 leading-7 outline-none focus:border-neutral-700"
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={requestSuggestion}
            disabled={aiLoading}
            className="border border-neutral-900 bg-neutral-900 px-4 py-2 text-xs tracking-[0.12em] text-white disabled:opacity-50"
          >
            {aiLoading ? '正在整理…' : '让 AI 先整理'}
          </button>
          <span className="text-xs text-neutral-500">整理后还可以逐项修改，再决定是否保存。</span>
        </div>
        {error && <p className="text-sm text-rose-700">{error}</p>}
        <div className="grid gap-5 md:grid-cols-2">
          <label className="text-sm text-neutral-700">
            <span className="mb-2 block">衣橱名称</span>
            <input aria-label="衣橱名称" required value={form.name} onChange={(event) => setField('name', event.target.value)} className="w-full border-b border-neutral-300 bg-transparent py-2 outline-none focus:border-neutral-800" />
          </label>
          <label className="text-sm text-neutral-700">
            <span className="mb-2 block">衣橱类型</span>
            <select aria-label="衣橱类型" value={form.type} disabled={mode === 'edit'} onChange={(event) => setField('type', event.target.value as WardrobeType)} className="w-full border-b border-neutral-300 bg-transparent py-2 outline-none disabled:text-neutral-400">
              <option value="personal">日常私人衣橱</option>
              <option value="shared">共用衣橱</option>
              <option value="travel">旅行衣橱</option>
              <option value="character">角色衣橱</option>
              <option value="inspiration">灵感衣橱</option>
              <option value="custom">其他</option>
            </select>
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
            {saving ? '正在保存…' : mode === 'create' ? '保存衣橱' : '保存修改'}
          </button>
        </div>
      </form>
    </section>
  );
}
