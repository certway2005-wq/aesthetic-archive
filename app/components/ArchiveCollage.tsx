'use client';

import { useEffect, useRef, useState } from 'react';
import { extractPalette } from '../lib/colorAnalysis';

type ArchiveItem = {
  id: string;
  imageUrl?: string | null;
  basicInfo?: { name?: string; category?: string; artist?: string };
  physicalAttributes?: { material?: string };
};

export default function ArchiveCollage({ compact = false }: { compact?: boolean }) {
  const [archiveItem, setArchiveItem] = useState<ArchiveItem | null>(null);
  const [artItem, setArtItem] = useState<ArchiveItem | null>(null);
  const [wardrobeItem, setWardrobeItem] = useState<ArchiveItem | null>(null);
  const [palette, setPalette] = useState<string[]>([]);
  const artImageRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    Promise.all([
      fetch('/data/archive_data.json').then((response) => response.json()),
      fetch('/data/cma_data.json').then((response) => response.json()),
    ]).then(([archive, art]: [ArchiveItem[], ArchiveItem[]]) => {
      setArchiveItem(archive.find((item) => item.id === 'MET-771891') ?? archive[0] ?? null);
      setArtItem(art[0] ?? null);
    }).catch(() => {});

    try {
      const saved = localStorage.getItem('personal_wardrobe');
      const parsed = saved ? JSON.parse(saved) : null;
      if (Array.isArray(parsed) && parsed.length > 0) setWardrobeItem(parsed[0]);
    } catch {}
  }, []);

  const readPalette = () => {
    if (!artImageRef.current) return;
    const result = extractPalette(artImageRef.current);
    if (result?.length) setPalette(result.slice(0, 3));
  };

  return (
    <div data-testid="archive-collage" className={`relative mx-auto w-full max-w-4xl ${compact ? 'min-h-[390px]' : 'min-h-[470px] sm:min-h-[560px]'}`}>
      <div className="absolute left-0 top-6 w-[57%] border border-neutral-300 bg-white p-2 shadow-[0_18px_60px_rgba(55,45,35,0.08)] sm:w-[54%]">
        <div className={`${compact ? 'h-48 sm:h-64' : 'h-60 sm:h-80'} overflow-hidden bg-neutral-100`}>
          {archiveItem?.imageUrl && <img src={archiveItem.imageUrl} alt={archiveItem.basicInfo?.name ?? 'Met 馆藏'} className="h-full w-full object-cover grayscale-[16%]" />}
        </div>
        <div className="flex items-start justify-between gap-3 p-3">
          <div className="min-w-0"><p className="truncate font-serif text-sm text-neutral-900">{archiveItem?.basicInfo?.name ?? '正在读取馆藏……'}</p><p className="mt-1 font-mono text-[8px] tracking-[0.12em] text-neutral-400">{archiveItem?.id ?? 'MET ARCHIVE'}</p></div>
          <span className="shrink-0 font-mono text-[8px] text-neutral-300">PUBLIC</span>
        </div>
      </div>

      <div className="absolute right-0 top-0 w-[38%] border-y border-neutral-300 bg-[#f3eee8] p-4 sm:p-6">
        <p className="font-mono text-[8px] tracking-[0.14em] text-[#8a745e]">PERSONAL / 01</p>
        {wardrobeItem?.imageUrl ? (
          <div className="mt-3 aspect-[4/5] overflow-hidden bg-neutral-100"><img src={wardrobeItem.imageUrl} alt={wardrobeItem.basicInfo?.name ?? '私人衣物'} className="h-full w-full object-cover" /></div>
        ) : (
          <div className="mt-4 flex aspect-[4/3] items-center justify-center border border-[#c9b9a8] bg-[#7b5d45] text-[9px] tracking-[0.12em] text-white/75">GARMENT SAMPLE</div>
        )}
        <p className="mt-3 font-serif text-sm text-[#59483a]">{wardrobeItem?.basicInfo?.name ?? '棕色直筒裤'}</p>
        <p className="mt-1 text-[9px] text-[#8a745e]">{wardrobeItem ? wardrobeItem.physicalAttributes?.material : '页面示例 · 未写入衣橱'}</p>
      </div>

      <div className="absolute bottom-3 right-[3%] w-[54%] border-l border-neutral-300 bg-[#F9FAFB]/95 p-5 shadow-[0_15px_50px_rgba(55,45,35,0.06)] sm:p-7">
        <p className="font-mono text-[8px] tracking-[0.14em] text-neutral-400">AI Assistant / 示例对话</p>
        <p className="mt-3 font-serif text-sm leading-6 text-neutral-700 sm:text-base sm:leading-7">“先用现有的棕色裤子和米白上衣搭一套。早晚凉的话，再加那件灰色外套。”</p>
        <div className="mt-5 flex items-center gap-3">
          {(palette.length ? palette : ['transparent', 'transparent', 'transparent']).map((color, index) => (
            <span key={`${color}-${index}`} className="h-7 w-7 rounded-full border border-neutral-300 bg-neutral-100 transition-colors duration-500" style={{ backgroundColor: color }} />
          ))}
          <span className="font-mono text-[8px] tracking-[0.12em] text-neutral-400">3 COLOR NOTES</span>
        </div>
      </div>

      {artItem?.imageUrl && (
        <img ref={artImageRef} crossOrigin="anonymous" src={`https://wsrv.nl/?url=${encodeURIComponent(artItem.imageUrl)}`} alt="" aria-hidden className="pointer-events-none absolute h-px w-px opacity-0" onLoad={readPalette} />
      )}
    </div>
  );
}
