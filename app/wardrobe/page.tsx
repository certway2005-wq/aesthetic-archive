'use client';
import { useState, useEffect } from 'react';

export default function MyWardrobe() {
  const [myItems, setMyItems] = useState<any[]>([]);

  useEffect(() => {
    const saved = localStorage.getItem('personal_wardrobe');
    if (saved) setMyItems(JSON.parse(saved));
  }, []);

  // 💡 执行删除逻辑
  const removeItem = (id: string) => {
    if (confirm('确定要将这件单品从您的私人衣橱中永久移除吗？')) {
      const updated = myItems.filter(item => item.id !== id);
      setMyItems(updated);
      localStorage.setItem('personal_wardrobe', JSON.stringify(updated));
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-6 py-16">
      <div className="mb-16 border-b border-neutral-200 pb-10 flex justify-between items-end">
        <div>
          <h1 className="text-5xl font-extrabold mb-4 tracking-tighter text-black italic">Personal Gallery</h1>
          <p className="text-xl text-neutral-500 font-light leading-relaxed">您的私人视觉资产库。所有数据仅存储于本地。</p>
        </div>
        <div className="font-mono text-sm text-neutral-300 italic">{myItems.length} ITEMS</div>
      </div>
      
      {myItems.length === 0 ? (
        <div className="py-32 text-center border-2 border-dashed border-neutral-200 rounded-3xl">
          <p className="text-neutral-400 italic">衣橱目前没有藏品。</p>
        </div>
      ) : (
        <div className="columns-1 sm:columns-2 lg:columns-3 gap-8 space-y-8">
          {myItems.map((item: any) => (
            <div key={item.id} className="break-inside-avoid bg-white border border-neutral-100 rounded-3xl shadow-sm hover:shadow-2xl transition-all duration-500 overflow-hidden mb-8 group relative">
              {/* 💡 删除按钮 */}
              <button 
                onClick={() => removeItem(item.id)}
                className="absolute top-4 right-4 z-10 p-2 bg-white/90 backdrop-blur rounded-full opacity-0 group-hover:opacity-100 transition-all hover:bg-red-500 hover:text-white shadow-md text-xs font-bold"
              >
                移除
              </button>

              {item.imageUrl && (
                <div className="w-full bg-neutral-50 overflow-hidden">
                  <img src={item.imageUrl} alt={item.basicInfo.name} className="w-full object-cover transition-transform duration-700 group-hover:scale-110" />
                </div>
              )}
              <div className="p-8">
                <h3 className="font-bold text-2xl mb-4 text-black">{item.basicInfo.name}</h3>
                <div className="flex flex-wrap gap-2 mb-6">
                  <span className="bg-neutral-900 text-white text-[10px] px-3 py-1 rounded-full font-bold uppercase tracking-widest">{item.physicalAttributes.material}</span>
                  <span className="bg-indigo-50 text-indigo-600 text-[10px] px-3 py-1 rounded-full font-bold uppercase tracking-widest">{item.basicInfo.category}</span>
                </div>
                <div className="text-[10px] text-neutral-300 font-mono italic">{item.id} // {item.archivalNotes}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}