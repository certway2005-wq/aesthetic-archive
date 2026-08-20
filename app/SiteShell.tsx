'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import FirstVisitGuide from './guide/FirstVisitGuide';
import WardrobeProvider, {
  useWardrobe,
} from './lib/wardrobe/WardrobeProvider';

const guideStorageKey = 'aesthetic_archive_intro_seen_v1';

export default function SiteShell({ children }: { children: React.ReactNode }) {
  return (
    <WardrobeProvider>
      <SiteShellContent>{children}</SiteShellContent>
    </WardrobeProvider>
  );
}

function SiteShellContent({ children }: { children: React.ReactNode }) {
  const [guideOpen, setGuideOpen] = useState(false);
  const {
    currentWardrobeId,
    setCurrentWardrobeId,
    state,
    status,
  } = useWardrobe();

  useEffect(() => {
    try {
      if (localStorage.getItem(guideStorageKey) !== 'seen') setGuideOpen(true);
    } catch {
      setGuideOpen(true);
    }
  }, []);

  useEffect(() => {
    if (!guideOpen) return;
    const previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = previousOverflow;
    };
  }, [guideOpen]);

  const closeGuide = () => {
    try {
      localStorage.setItem(guideStorageKey, 'seen');
    } catch {}
    setGuideOpen(false);
  };

  return (
    <>
      <nav className="sticky top-0 z-50 border-b border-neutral-200 bg-white shadow-sm">
        <div className="mx-auto flex min-h-16 max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:h-16 lg:flex-row lg:items-center lg:justify-between lg:py-0">
          <Link href="/" className="flex items-center gap-2 text-xl font-bold italic tracking-tighter">
            <span className="rounded bg-black px-2 py-0.5 text-sm text-white">CF</span>
            CHICKENFUR <span className="font-normal text-neutral-400">ARCHIVE</span>
          </Link>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-[11px] font-bold text-neutral-400 sm:text-sm lg:gap-8">
            <Link href="/" className="transition-colors hover:text-black">服饰馆 (The Met)</Link>
            <Link href="/aesthetic" className="transition-colors hover:text-black">现代艺术 (CMA)</Link>
            <Link href="/wardrobe" className="transition-colors hover:text-black">私人衣橱</Link>
            <Link href="/chat" className="text-indigo-400 transition-colors hover:text-indigo-600">✨ 风格解构室</Link>
            <button data-testid="guide-nav-button" type="button" onClick={() => setGuideOpen(true)} className="tracking-[0.08em] transition-colors hover:text-black">设计手记</button>
            {status === 'ready' && state && currentWardrobeId && (
              <label className="flex items-center gap-2 font-normal text-neutral-500">
                <span className="sr-only">当前衣橱</span>
                <select
                  data-testid="wardrobe-switcher"
                  aria-label="当前衣橱"
                  value={currentWardrobeId}
                  onChange={(event) => setCurrentWardrobeId(event.target.value)}
                  className="max-w-32 border-b border-neutral-300 bg-transparent py-0.5 text-[11px] text-neutral-700 outline-none"
                >
                  {state.wardrobes.map((wardrobe) => (
                    <option key={wardrobe.id} value={wardrobe.id}>
                      {wardrobe.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </div>
      </nav>
      <main className="flex-1">{children}</main>
      {guideOpen && <FirstVisitGuide onClose={closeGuide} />}
    </>
  );
}
