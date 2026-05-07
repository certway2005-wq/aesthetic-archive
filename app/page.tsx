'use client';
import { useState, useEffect } from 'react';

export default function ArchiveGallery() {
  const [archiveData, setArchiveData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/data/archive_data.json')
      .then(res => res.json())
      .then(data => { setArchiveData(data); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-6 py-16">
      <div className="mb-16 border-b border-neutral-200 pb-10">
        <h1 className="text-5xl font-extrabold mb-4 tracking-tighter text-black">Public Archive</h1>
        <p className="text-xl text-neutral-500 font-light leading-relaxed">来自大都会艺术博物馆的跨时代馆藏参考。</p>
      </div>
      <div className="columns-1 sm:columns-2 lg:columns-3 gap-8 space-y-8">
        {loading ? <div className="text-neutral-400 italic">加载档案中...</div> : 
          archiveData.map((item: any) => (
            <div key={item.id} className="group break-inside-avoid bg-white border border-neutral-100 rounded-2xl shadow-sm hover:shadow-2xl transition-all duration-500 overflow-hidden mb-8">
              <div className="w-full h-64 bg-neutral-100 overflow-hidden">
                <img src={item.imageUrl} alt={item.basicInfo.name} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" />
              </div>
              <div className="p-7">
                <h3 className="font-bold text-xl mb-2 text-black">{item.basicInfo.name}</h3>
                <p className="text-xs text-neutral-400 font-mono mb-4">{item.id}</p>
                <div className="flex gap-2 text-xs mb-4">
                  <span className="bg-indigo-50 text-indigo-700 px-2 py-1 rounded font-bold">材质: {item.physicalAttributes.material}</span>
                </div>
                {item.archivalNotes?.match(/https:\/\/[^\s]+/) && (
                  <a href={item.archivalNotes.match(/https:\/\/[^\s]+/)?.[0]} target="_blank" rel="noreferrer" className="block text-center text-xs font-bold py-3 bg-neutral-50 hover:bg-black hover:text-white rounded-xl transition-all">查看原档</a>
                )}
              </div>
            </div>
          ))
        }
      </div>
    </div>
  );
}