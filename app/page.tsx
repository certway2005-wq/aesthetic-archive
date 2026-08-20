'use client';
import { useState, useEffect } from 'react';
import HomeHero from './components/HomeHero';
import { useWardrobe } from './lib/wardrobe/WardrobeProvider';

export default function ArchiveGallery() {
  const [archiveData, setArchiveData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [referenceMessage, setReferenceMessage] = useState<string | null>(null);
  const { currentWardrobeId, execute, state, status } = useWardrobe();

  useEffect(() => {
    fetch('/data/archive_data.json')
      .then(res => res.json())
      .then(data => { setArchiveData(data); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const saveReference = async (record: any) => {
    if (!state || !currentWardrobeId || status !== 'ready') return;
    setReferenceMessage(null);
    const collection = record.source === 'cma' ? 'cma' : 'met';
    let reference = state.items.find((candidate) => (
      candidate.origin.kind === 'public-archive'
      && candidate.origin.collection === collection
      && candidate.origin.recordId === record.id
    ));
    if (!reference) {
      const created = await execute({
        type: 'create-item',
        input: {
          origin: { kind: 'public-archive', collection, recordId: record.id },
          name: record.basicInfo?.name || record.id,
          image: typeof record.imageUrl === 'string' ? { kind: 'remote', url: record.imageUrl } : { kind: 'none' },
          category: record.basicInfo?.category,
          material: record.physicalAttributes?.material,
          color: record.aestheticOntology?.dominantColor,
          styleTags: [],
          sceneTags: [],
          rawDescription: record.archivalNotes || '',
          homeWardrobeId: null,
        },
      });
      if (!created.ok) {
        setReferenceMessage('这条参考没有保存下来，请再试一次。');
        return;
      }
      reference = created.state.items.find((candidate) => (
        candidate.origin.kind === 'public-archive'
        && candidate.origin.collection === collection
        && candidate.origin.recordId === record.id
      ));
    }
    if (!reference) {
      setReferenceMessage('这条参考没有正常写入，请再试一次。');
      return;
    }
    const access = await execute({
      type: 'set-item-access',
      input: { itemId: reference.id, wardrobeId: currentWardrobeId, relation: 'reference' },
    });
    setReferenceMessage(access.ok ? '已加入当前衣橱的参考。' : '这条参考没有保存下来，请再试一次。');
  };

  return (
    <>
    <HomeHero />
    <div id="public-archive" className="max-w-7xl mx-auto px-6 py-16 sm:py-24">
      <div className="mb-16 border-b border-neutral-200 pb-10">
        <h1 className="text-5xl font-extrabold mb-4 tracking-tighter text-black">Public Archive</h1>
        <p className="text-xl text-neutral-500 font-light leading-relaxed">来自大都会艺术博物馆的跨时代馆藏参考。</p>
      </div>
      {referenceMessage && <p className="mb-6 text-sm text-neutral-500" data-testid="reference-save-message">{referenceMessage}</p>}
      <div className="columns-1 sm:columns-2 lg:columns-3 gap-8 space-y-8">
        {loading ? <div className="text-neutral-400 italic">加载档案中...</div> :
          archiveData.map((item: any) => (
            <div key={item.id} className="group mb-8 break-inside-avoid overflow-hidden border border-neutral-200 bg-white shadow-[0_10px_35px_rgba(55,45,35,0.05)] transition-all duration-500 hover:-translate-y-1 hover:shadow-[0_18px_50px_rgba(55,45,35,0.1)]">
              <div className="w-full h-64 bg-neutral-100 overflow-hidden">
                <img src={item.imageUrl} alt={item.basicInfo.name} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.04]" />
              </div>
              <div className="p-7">
                <h3 className="font-serif text-xl mb-2 text-black">{item.basicInfo.name}</h3>
                <p className="text-xs text-neutral-400 font-mono mb-4">{item.id}</p>
                <div className="flex gap-2 text-xs mb-4">
                  <span className="border-y border-[#cbbdac] bg-[#f4f0ea] px-2 py-1 text-[#6f5a46]">材质: {item.physicalAttributes.material}</span>
                </div>
                <button type="button" onClick={() => void saveReference(item)} disabled={status !== 'ready' || !currentWardrobeId} className="mb-4 border-b border-neutral-300 pb-1 text-xs text-neutral-600 transition-colors hover:border-neutral-800 hover:text-neutral-900 disabled:text-neutral-300">加入衣橱作参考</button>
                {item.archivalNotes?.match(/https:\/\/[^\s]+/) && (
                  <a href={item.archivalNotes.match(/https:\/\/[^\s]+/)?.[0]} target="_blank" rel="noreferrer" className="block border-t border-neutral-200 pt-3 text-center text-xs text-neutral-500 transition-colors hover:text-black">查看原档</a>
                )}
              </div>
            </div>
          ))
        }
      </div>
    </div>
    </>
  );
}
