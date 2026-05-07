'use client';
import { useState, useEffect } from 'react';

// 💡 视觉基因 4.0：人类视觉显著性聚类算法 (Visual Saliency Quantization)
const extractPalette = (img: HTMLImageElement) => {
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    
    canvas.width = 50; 
    canvas.height = 50;
    ctx.drawImage(img, 0, 0, 50, 50);
    
    const data = ctx.getImageData(0, 0, 50, 50).data;
    const colorMap = new Map();
    const step = 20; // 稍微调高精度，捕捉衣服上的细微高光
    
    // 1. 统计颜色词频 (量化归类)
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue; 
      const r = Math.round(data[i] / step) * step;
      const g = Math.round(data[i + 1] / step) * step;
      const b = Math.round(data[i + 2] / step) * step;
      const key = `${r},${g},${b}`;
      
      if (colorMap.has(key)) {
        colorMap.get(key).count++;
      } else {
        colorMap.set(key, { r, g, b, count: 1 });
      }
    }
    
    // 🚀 2. 核心大升级：为每个颜色计算“视觉显著性得分” (Saliency Score)
    const scoredColors = Array.from(colorMap.values()).map(c => {
      // Colorfulness (色彩丰度)：RGB 通道最大值与最小值的差值。差值越大，颜色越鲜艳纯粹。
      const colorfulness = Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);
      // Brightness (亮度)：判断是处于暗部还是高光。
      const brightness = (c.r + c.g + c.b) / 3;
      
      // 制定人类视觉偏好规则：
      // 人眼对鲜艳的颜色敏感，给予最高达 5 倍的得分加成！
      let saliencyMultiplier = 1 + (colorfulness / 25); 
      
      // 严厉惩罚大面积的死黑/深褐色背景 (古典油画常见)
      if (brightness < 45) saliencyMultiplier *= 0.1; 
      // 稍微惩罚纯白色高光 (避免选出画作上的反光点)
      if (brightness > 230) saliencyMultiplier *= 0.5; 
      
      return {
        ...c,
        // 最终得分 = 像素面积 × 人类视觉权重
        score: c.count * saliencyMultiplier
      };
    });
    
    // 3. 不再按面积排，按“视觉冲击力得分”从高到低排序！
    scoredColors.sort((a, b) => b.score - a.score);
    
    const palette = [];
    
    // 4. 挑选 3 个差异度足够大的颜色
    for (const c of scoredColors) {
      if (palette.length === 3) break; 
      
      let isDistinct = true;
      for (const p of palette) {
        // 色彩空间欧几里得距离，确保选出的颜色不会“撞衫”
        const dist = Math.sqrt(Math.pow(c.r - p.r, 2) + Math.pow(c.g - p.g, 2) + Math.pow(c.b - p.b, 2));
        if (dist < 60) { 
          isDistinct = false;
          break;
        }
      }
      if (isDistinct) palette.push(c);
    }
    
    // 兜底补齐
    if (palette.length < 3) {
      for (const c of scoredColors) {
        if (palette.length === 3) break;
        if (!palette.includes(c)) palette.push(c);
      }
    }
    
    // RGB 优雅转 HSL 辅助函数
    const rgbToHsl = (r: number, g: number, b: number) => {
      let r1 = r / 255, g1 = g / 255, b1 = b / 255;
      let max = Math.max(r1, g1, b1), min = Math.min(r1, g1, b1);
      let h = 0, s = 0, l = (max + min) / 2;
      if (max !== min) {
        let d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
          case r1: h = (g1 - b1) / d + (g1 < b1 ? 6 : 0); break;
          case g1: h = (b1 - r1) / d + 2; break;
          case b1: h = (r1 - g1) / d + 4; break;
        }
        h /= 6;
      }
      return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
    };
    
    return palette.map(p => rgbToHsl(p.r, p.g, p.b));
  } catch (e) {
    return ['hsl(0, 0%, 90%)', 'hsl(0, 0%, 80%)', 'hsl(0, 0%, 70%)'];
  }
};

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