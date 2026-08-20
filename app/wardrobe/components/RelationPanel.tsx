'use client';

import { useMemo, useState } from 'react';

import { evaluateItemAccessStatus } from '../../lib/wardrobe/commands/items';
import { useWardrobe } from '../../lib/wardrobe/WardrobeProvider';
import type { WardrobeItem, WardrobeSpace } from '../../lib/wardrobe/types';

const readableStatus = (status: 'active' | 'paused') => (
  status === 'active' ? '可用' : '已暂停'
);

export function ItemRelationPanel({
  item,
  currentWardrobe,
}: {
  item: WardrobeItem;
  currentWardrobe: WardrobeSpace;
}) {
  const { execute, state } = useWardrobe();
  const [targetId, setTargetId] = useState('');
  const [relation, setRelation] = useState<'borrowed' | 'shared'>('borrowed');
  const [error, setError] = useState<string | null>(null);
  if (!state || item.origin.kind !== 'wardrobe') return null;
  const targets = state.wardrobes.filter((wardrobe) => wardrobe.id !== item.homeWardrobeId);
  const accesses = state.itemAccess.filter((access) => access.itemId === item.id);

  const saveAccess = async () => {
    if (!targetId) return;
    setError(null);
    const result = await execute({
      type: 'set-item-access',
      input: { itemId: item.id, wardrobeId: targetId, relation },
    });
    if (!result.ok) {
      setError(result.layer === 'domain'
        ? result.error.message
        : '这项使用关系没有保存下来，请再试一次。');
      return;
    }
    setTargetId('');
  };

  return (
    <section className="mt-8 border-t border-neutral-200 pt-5" data-testid="item-relation-panel">
      <p className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">USE IN OTHER WARDROBES</p>
      <p className="mt-3 text-xs leading-6 text-neutral-500">
        当前属于 {currentWardrobe.name}；最初建立于 {item.createdInWardrobeName ?? '公共档案'}。
      </p>
      {accesses.length > 0 && (
        <ul className="mt-3 space-y-2 text-xs text-neutral-600">
          {accesses.map((access) => {
            const target = state.wardrobes.find((wardrobe) => wardrobe.id === access.wardrobeId);
            const evaluated = evaluateItemAccessStatus(state, access);
            return (
              <li key={access.id} className="flex items-center justify-between gap-3">
                <span>{target?.name ?? '已删除的衣橱'} · {access.relation === 'borrowed' ? '借用' : '一起用'}</span>
                <span className={evaluated.status === 'active' ? 'text-neutral-500' : 'text-amber-700'}>
                  {readableStatus(evaluated.status)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {targets.length > 0 && (
        <div className="mt-4 flex flex-wrap items-end gap-3 text-xs">
          <label className="flex flex-col gap-1 text-neutral-500">
            <span>允许哪个衣橱使用</span>
            <select aria-label="允许哪个衣橱使用" value={targetId} onChange={(event) => setTargetId(event.target.value)} className="border-b border-neutral-300 bg-transparent py-1 text-neutral-800">
              <option value="">选择衣橱</option>
              {targets.map((wardrobe) => <option key={wardrobe.id} value={wardrobe.id}>{wardrobe.name}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-neutral-500">
            <span>关系</span>
            <select aria-label="衣物使用关系" value={relation} onChange={(event) => setRelation(event.target.value as 'borrowed' | 'shared')} className="border-b border-neutral-300 bg-transparent py-1 text-neutral-800">
              <option value="borrowed">借用</option>
              <option value="shared">一起用</option>
            </select>
          </label>
          <button type="button" disabled={!targetId} onClick={saveAccess} className="border border-neutral-300 px-3 py-2 text-xs text-neutral-700 disabled:text-neutral-300">保存使用关系</button>
        </div>
      )}
      {error && <p className="mt-3 text-xs text-rose-700">{error}</p>}
    </section>
  );
}

export default function RelationPanel({
  currentWardrobe,
}: {
  currentWardrobe: WardrobeSpace;
}) {
  const { execute, state } = useWardrobe();
  const [targetId, setTargetId] = useState('');
  const [mode, setMode] = useState<'connected' | 'isolated'>('isolated');
  const [error, setError] = useState<string | null>(null);
  const otherWardrobes = useMemo(() => state?.wardrobes.filter(
    (wardrobe) => wardrobe.id !== currentWardrobe.id,
  ) ?? [], [currentWardrobe.id, state]);
  if (!state || otherWardrobes.length === 0) return null;

  const selectedRelation = state.wardrobeRelations.find((relation) => (
    relation.wardrobeAId === currentWardrobe.id && relation.wardrobeBId === targetId
  ) || (
    relation.wardrobeBId === currentWardrobe.id && relation.wardrobeAId === targetId
  ));

  const updateRelation = async () => {
    if (!targetId) return;
    setError(null);
    const result = await execute({
      type: 'set-wardrobe-relation',
      input: { wardrobeAId: currentWardrobe.id, wardrobeBId: targetId, mode },
    });
    if (!result.ok) setError(result.layer === 'domain'
      ? result.error.message
      : '衣橱关系没有保存下来，请再试一次。');
  };

  return (
    <section data-testid="relation-panel" className="border-y border-neutral-200 py-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">WARDROBE CONNECTION</p>
          <p className="mt-2 text-xs leading-6 text-neutral-500">连接只决定能不能建立通道；具体哪件衣服可以跨过去，仍要单独设置。</p>
        </div>
        <div className="flex flex-wrap items-end gap-3 text-xs">
          <label className="flex flex-col gap-1 text-neutral-500">
            <span>另一个衣橱</span>
            <select aria-label="关联衣橱" value={targetId} onChange={(event) => {
              const nextId = event.target.value;
              setTargetId(nextId);
              const existing = state.wardrobeRelations.find((relation) => (
                relation.wardrobeAId === currentWardrobe.id && relation.wardrobeBId === nextId
              ) || (relation.wardrobeBId === currentWardrobe.id && relation.wardrobeAId === nextId));
              setMode(existing?.mode ?? 'isolated');
            }} className="border-b border-neutral-300 bg-transparent py-1 text-neutral-800">
              <option value="">选择衣橱</option>
              {otherWardrobes.map((wardrobe) => <option key={wardrobe.id} value={wardrobe.id}>{wardrobe.name}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-neutral-500">
            <span>通道状态</span>
            <select aria-label="衣橱通道状态" value={mode} onChange={(event) => setMode(event.target.value as 'connected' | 'isolated')} className="border-b border-neutral-300 bg-transparent py-1 text-neutral-800">
              <option value="isolated">隔离</option>
              <option value="connected">已连接</option>
            </select>
          </label>
          <button type="button" disabled={!targetId} onClick={updateRelation} className="border border-neutral-300 px-3 py-2 text-xs text-neutral-700 disabled:text-neutral-300">保存通道</button>
        </div>
      </div>
      {targetId && <p className="mt-3 text-xs text-neutral-500">当前状态：{selectedRelation?.mode === 'connected' ? '已连接' : '隔离'}。改为隔离会暂停已有使用关系，但不会删除它们。</p>}
      {error && <p className="mt-3 text-xs text-rose-700">{error}</p>}
    </section>
  );
}
