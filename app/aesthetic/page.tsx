'use client';
import { useState, useEffect } from 'react';
import { extractPalette } from '../lib/colorAnalysis';

const ArtCard = ({ item }: { item: any }) => {
  const [colorPalette, setColorPalette] = useState<string[]>(['hsl(0, 0%, 95%)', 'hsl(0, 0%, 90%)', 'hsl(0, 0%, 85%)']);
  const [isCalculating, setIsCalculating] = useState(true);

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const palette = extractPalette(e.currentTarget);
    if (palette && palette.length > 0) {
      setColorPalette(palette);
    }
    setIsCalculating(false);
  };

  return (
    <div className="group break-inside-avoid bg-white border border-neutral-100 rounded-3xl shadow-sm hover:shadow-2xl transition-all duration-500 overflow-hidden mb-8">
      <div className="w-full h-80 bg-neutral-100 overflow-hidden relative">
        <img 
          crossOrigin="anonymous" 
          src={`https://wsrv.nl/?url=${encodeURIComponent(item.imageUrl)}`} 
          onLoad={handleImageLoad}
          alt={item.basicInfo.name} 
          className="w-full h-full object-cover transition-transform duration-1000 group-hover:scale-110 z-10 relative" 
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
        />
        <div className="absolute inset-0 bg-neutral-900 flex flex-col items-center justify-center text-white z-0">
          <span className="text-xs font-bold uppercase tracking-widest text-neutral-500">Image Rendering Failed</span>
        </div>
      </div>

      <div className="p-8">
        <h3 className="font-bold text-xl mb-1 text-black leading-tight">{item.basicInfo.name}</h3>
        <p className="text-sm text-neutral-400 font-medium mb-6">{item.basicInfo.artist}</p>
        
        <div className="mb-6 p-5 bg-neutral-50 rounded-xl border border-neutral-100">
          <div className="text-[10px] text-neutral-400 font-bold tracking-widest uppercase mb-4 flex items-center gap-2">
            {isCalculating ? '🔴 Saliency Scoring...' : '🟢 视觉显著性提取'}
          </div>
          
          <div className="flex gap-4 items-center">
            <div className="flex -space-x-3">
              {colorPalette.map((color, index) => (
                <div 
                  key={index}
                  className={`w-10 h-10 rounded-full shadow-md border-2 border-white transition-colors duration-1000 ${isCalculating ? 'animate-pulse bg-neutral-200' : ''}`}
                  style={{ backgroundColor: color, zIndex: 3 - index }}
                  title={`Saliency Color ${index + 1}: ${color}`}
                ></div>
              ))}
            </div>
            
            <div className="flex flex-col gap-1">
              {colorPalette.map((color, index) => (
                <div key={index} className="text-[10px] font-mono text-neutral-500 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: color }}></span>
                  {isCalculating ? 'computing...' : color}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="text-[10px] text-neutral-300 font-mono italic">{item.id} // {item.physicalAttributes.material}</div>
      </div>
    </div>
  );
};

export default function ModernArtGallery() {
  const [artData, setArtData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/data/cma_data.json')
      .then(res => res.json())
      .then(data => { setArtData(data); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-6 py-16">
      <div className="mb-16 border-b border-neutral-200 pb-10">
        <h1 className="text-5xl font-extrabold mb-4 tracking-tighter text-black">Modern Art Archive</h1>
        <p className="text-xl text-neutral-500 font-light leading-relaxed">
          克利夫兰艺术博物馆 (CMA) 馆藏切片。搭载视觉显著性算法 (Saliency Score)，提取符合人类审美的色彩基因调色盘。
        </p>
      </div>
      
      <div className="columns-1 sm:columns-2 lg:columns-3 gap-8 space-y-8">
        {loading ? (
          <div className="text-neutral-400 italic animate-pulse font-mono tracking-widest uppercase">
            Loading Archive Data...
          </div>
        ) : (
          artData.map((item: any) => <ArtCard key={item.id} item={item} />)
        )}
      </div>
    </div>
  );
}
