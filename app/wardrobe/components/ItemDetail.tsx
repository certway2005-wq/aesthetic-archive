'use client';

import { useState } from 'react';
import { previewItemAccessAfterMove } from '../../lib/wardrobe/commands/relations';
import { categoryLabel } from '../../lib/wardrobe/categories';
import { useWardrobe } from '../../lib/wardrobe/WardrobeProvider';
import type { WardrobeItem } from '../../lib/wardrobe/types';
import { ItemRelationPanel } from './RelationPanel';
import { useItemImageUrl } from './useItemImageUrl';

export default function ItemDetail({
  item,
  relation = 'owned',
  sourceWardrobeName,
  onClose,
  onEdit,
}: {
  item: WardrobeItem;
  relation?: 'owned' | 'shared' | 'borrowed';
  sourceWardrobeName?: string;
  onClose: () => void;
  onEdit: () => void;
}) {
  const { assetStore, execute, state } = useWardrobe();
  const { imageUrl } = useItemImageUrl(item, assetStore);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [moveTargetId, setMoveTargetId] = useState('');
  const [movePreview, setMovePreview] = useState<Array<{
    targetName: string;
    relation: string;
    status: 'active' | 'paused';
  }> | null>(null);
  const [readOnlyMessage, setReadOnlyMessage] = useState<string | null>(null);
  const isReadOnlyAccess = relation === 'shared' || relation === 'borrowed';

  const remove = async () => {
    if (!window.confirm(`确定删除“${item.name}”吗？历史搭配记录会保留名称快照。`)) return;
    setDeleting(true);
    setError(null);
    const result = await execute({
      type: 'delete-item',
      input: { itemId: item.id },
    });
    setDeleting(false);
    if (!result.ok) {
      setError(result.layer === 'domain'
        ? result.error.message
        : '这件衣物暂时没有删掉，请再试一次。');
      return;
    }
    onClose();
  };

  const previewMove = () => {
    if (!state || !moveTargetId) return;
    const result = previewItemAccessAfterMove(state, {
      itemId: item.id,
      destinationWardrobeId: moveTargetId,
    });
    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    setMovePreview(result.value.accesses.map((entry) => ({
      targetName: state.wardrobes.find((wardrobe) => wardrobe.id === entry.access.wardrobeId)?.name ?? '已删除的衣橱',
      relation: entry.access.relation,
      status: entry.status,
    })));
  };

  const move = async () => {
    if (!moveTargetId) return;
    setError(null);
    const result = await execute({
      type: 'move-item',
      input: { itemId: item.id, destinationWardrobeId: moveTargetId },
    });
    if (!result.ok) {
      setError(result.layer === 'domain' ? result.error.message : '衣物没有移动成功，请再试一次。');
      return;
    }
    onClose();
  };

  const currentWardrobe = state?.wardrobes.find((wardrobe) => wardrobe.id === item.homeWardrobeId);
  const moveTargets = state?.wardrobes.filter((wardrobe) => wardrobe.id !== item.homeWardrobeId) ?? [];

  return (
    <div data-testid="item-detail" className="fixed inset-0 z-[80] flex items-end justify-center bg-black/30 p-0 sm:items-center sm:p-6">
      <section className="max-h-[92vh] w-full max-w-2xl overflow-y-auto bg-[#faf9f5] p-6 shadow-2xl sm:p-10">
        <div className="flex items-start justify-between gap-4 border-b border-neutral-200 pb-5">
          <div>
            <p className="font-mono text-[11px] tracking-[0.18em] text-neutral-400">ITEM RECORD</p>
            <h2 className="mt-2 font-serif text-3xl text-neutral-900">{item.name}</h2>
            {isReadOnlyAccess && (
              <p className="mt-2 text-xs text-neutral-500">
                {relation === 'borrowed' ? '可借' : '一起用'} · 来自 {sourceWardrobeName ?? item.createdInWardrobeName ?? '来源衣橱'}
              </p>
            )}
          </div>
          <button type="button" onClick={onClose} className="text-sm text-neutral-500">关闭</button>
        </div>
        {imageUrl && <img src={imageUrl} alt={item.name} className="mt-6 max-h-96 w-full bg-neutral-100 object-contain" />}
        <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-5 text-sm">
          {[
            ['品类', item.category ? categoryLabel(item.category) : undefined],
            ['材质', item.material],
            ['颜色', item.color],
            ['版型', item.silhouette],
            ['合身程度', item.fit],
            ['穿着季节', item.season],
            ['厚度', item.thickness],
            ['四季色彩', item.colorSeason],
            ['视觉量感', item.visualWeight],
            ['场景', item.sceneTags.join('、')],
            ['风格', item.styleTags.join('、')],
          ].filter((entry) => entry[1]).map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-neutral-400">{label}</dt>
              <dd className="mt-1 text-neutral-800">{value}</dd>
            </div>
          ))}
        </dl>
        {item.itemNotes && <p className="mt-7 border-t border-neutral-200 pt-5 text-sm leading-7 text-neutral-600">备注：{item.itemNotes}</p>}
        {item.rawDescription && <p className="mt-4 text-sm leading-7 text-neutral-500">原始描述：{item.rawDescription}</p>}
        {!isReadOnlyAccess && currentWardrobe && <ItemRelationPanel item={item} currentWardrobe={currentWardrobe} />}
        {!isReadOnlyAccess && item.origin.kind === 'wardrobe' && moveTargets.length > 0 && (
          <section className="mt-8 border-t border-neutral-200 pt-5" data-testid="item-move-panel">
            <p className="font-mono text-[10px] tracking-[0.16em] text-neutral-400">MOVE HOME WARDROBE</p>
            <div className="mt-3 flex flex-wrap items-end gap-3 text-xs">
              <label className="flex flex-col gap-1 text-neutral-500"><span>移动到</span>
                <select aria-label="移动到衣橱" value={moveTargetId} onChange={(event) => { setMoveTargetId(event.target.value); setMovePreview(null); }} className="border-b border-neutral-300 bg-transparent py-1 text-neutral-800">
                  <option value="">选择衣橱</option>
                  {moveTargets.map((wardrobe) => <option key={wardrobe.id} value={wardrobe.id}>{wardrobe.name}</option>)}
                </select>
              </label>
              <button type="button" disabled={!moveTargetId} onClick={previewMove} className="border border-neutral-300 px-3 py-2 text-xs text-neutral-700 disabled:text-neutral-300">查看影响</button>
            </div>
            {movePreview && (
              <div className="mt-4 border-l border-neutral-300 pl-3 text-xs leading-6 text-neutral-600">
                <p>已有使用关系会保留；以下是移动后的状态：</p>
                {movePreview.length === 0 ? <p>没有已有使用关系。</p> : movePreview.map((entry, index) => <p key={`${entry.targetName}:${index}`}>{entry.targetName} · {entry.relation === 'borrowed' ? '借用' : '一起用'}：{entry.status === 'active' ? '可用' : '将暂停'}</p>)}
                <button type="button" onClick={move} className="mt-2 border-b border-neutral-800 pb-1 text-neutral-800">确认移动</button>
              </div>
            )}
          </section>
        )}
        {(error || readOnlyMessage) && <p className="mt-5 text-sm text-rose-700">{error ?? readOnlyMessage}</p>}
        {isReadOnlyAccess ? (
          <div className="mt-8 border-t border-neutral-200 pt-5">
            <button type="button" onClick={() => setReadOnlyMessage(`请前往 ${sourceWardrobeName ?? item.createdInWardrobeName ?? '来源衣橱'} 修改原始记录。`)} className="border-b border-neutral-800 pb-1 text-sm text-neutral-800">
              编辑原始记录
            </button>
          </div>
        ) : (
          <div className="mt-8 flex items-center justify-between border-t border-neutral-200 pt-5">
            <button type="button" onClick={onEdit} className="border-b border-neutral-800 pb-1 text-sm text-neutral-800">
              编辑衣物
            </button>
            <button type="button" onClick={remove} disabled={deleting} className="text-sm text-rose-700 disabled:opacity-50">
              {deleting ? '正在删除…' : '删除这件衣物'}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
