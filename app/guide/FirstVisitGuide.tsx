'use client';

import Link from 'next/link';
import ConceptPreviews from '../about/ConceptPreviews';
import CurrentFeatureDemos from '../about/CurrentFeatureDemos';
import ArchiveCollage from '../components/ArchiveCollage';

function GuideScreen({ children, marker }: { children: React.ReactNode; marker?: string }) {
  return (
    <section data-testid="guide-screen" className="flex min-h-[100svh] snap-start items-center border-b border-neutral-300 px-5 py-24 sm:px-8 sm:py-28 lg:px-12">
      <div data-testid={marker} className="mx-auto w-full max-w-6xl">{children}</div>
    </section>
  );
}

function ScreenLabel({ number, text }: { number: string; text: string }) {
  return <p className="mb-8 font-mono text-[9px] tracking-[0.18em] text-neutral-400">{number} / {text}</p>;
}

export default function FirstVisitGuide({ onClose }: { onClose: () => void }) {
  const goToPersonal = () => {
    document.querySelector('[data-testid="guide-personal"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div data-testid="intro-guide" role="dialog" aria-modal="true" aria-label="Aesthetic Archive 开屏导览" className="guide-scroll fixed inset-0 z-[100] overflow-y-auto bg-[#F8F7F3] text-neutral-900">
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between border-b border-neutral-300 bg-[#F8F7F3]/95 px-4 py-3 backdrop-blur-sm sm:px-7">
        <span className="font-serif text-sm italic text-neutral-500">Aesthetic Archive</span>
        <button data-testid="guide-skip" type="button" onClick={onClose} className="pointer-events-auto text-xs text-neutral-500 transition hover:text-neutral-900">直接进入</button>
      </div>

      <GuideScreen>
        <div className="grid gap-12 lg:grid-cols-[minmax(0,0.78fr)_minmax(32rem,1.22fr)] lg:items-center">
          <div className="max-w-2xl">
            <ScreenLabel number="01" text="先看一下这是做什么的" />
            <h1 className="font-serif text-5xl leading-[0.98] tracking-[-0.04em] text-neutral-950 sm:text-7xl lg:text-8xl">Aesthetic Archive</h1>
            <div className="mt-8 space-y-4 text-base leading-8 text-neutral-600">
              <p>这是一个用来整理真实衣橱、收集审美参考，也可以问 AI 怎么搭的私人穿搭档案。</p>
              <p>我不太想把整理衣服变成填表。东西可以慢慢记，至少先知道自己已经有什么，平时总穿什么。</p>
            </div>
            <div className="mt-9 flex flex-wrap items-center gap-5">
              <button type="button" onClick={goToPersonal} className="border border-neutral-900 px-5 py-3 text-sm text-neutral-900 transition hover:bg-neutral-900 hover:text-white">开始看看</button>
              <button type="button" onClick={onClose} className="border-b border-neutral-300 pb-1 text-sm text-neutral-500">直接进入</button>
            </div>
          </div>
          <ArchiveCollage compact />
        </div>
      </GuideScreen>

      <GuideScreen marker="guide-personal">
        <ScreenLabel number="02" text="先从自己的衣服开始" />
        <div className="mb-12 max-w-3xl">
          <h2 className="font-serif text-4xl tracking-tight text-neutral-950 sm:text-6xl">Personal Gallery</h2>
          <p className="mt-5 text-base leading-8 text-neutral-600">把真的拥有的衣服慢慢收进来。除了照片，也记下材质、季节和厚度，之后问怎么搭时会用到。</p>
        </div>
        <CurrentFeatureDemos only="personal" />
      </GuideScreen>

      <GuideScreen>
        <ScreenLabel number="03" text="先看它这次参考了什么" />
        <div className="mb-12 max-w-3xl">
          <h2 className="font-serif text-4xl tracking-tight text-neutral-950 sm:text-6xl">AI Assistant</h2>
          <p className="mt-5 text-base leading-8 text-neutral-600">AI 会同时收到一小部分相关衣物和审美参考。下面是固定的示例对话，不会调用线上模型。</p>
        </div>
        <CurrentFeatureDemos only="assistant" />
      </GuideScreen>

      <GuideScreen>
        <ScreenLabel number="04" text="再看外面的资料" />
        <div className="mb-12 max-w-3xl">
          <h2 className="font-serif text-4xl tracking-tight text-neutral-950 sm:text-6xl">Public Archive</h2>
          <p className="mt-5 text-base leading-8 text-neutral-600">这里放的是 Met 的真实馆藏。它们可以补充服装、材质和年代上的参考，和私人衣橱分开保存。</p>
        </div>
        <CurrentFeatureDemos only="public" />
      </GuideScreen>

      <GuideScreen>
        <ScreenLabel number="05" text="把图像里的颜色拆出来" />
        <div className="mb-12 max-w-3xl">
          <h2 className="font-serif text-4xl tracking-tight text-neutral-950 sm:text-6xl">Modern Art Archive</h2>
          <p className="mt-5 text-base leading-8 text-neutral-600">点一下作品，页面会用现有的 Canvas 分析算出三个显著色。这里显示的是实际计算结果。</p>
        </div>
        <CurrentFeatureDemos only="modern" />
      </GuideScreen>

      <GuideScreen>
        <ScreenLabel number="06" text="先从一件衣服开始" />
        <ConceptPreviews only="entry" />
      </GuideScreen>

      <GuideScreen>
        <ScreenLabel number="07" text="衣服多了以后会看到什么" />
        <ConceptPreviews only="map" />
      </GuideScreen>

      <GuideScreen>
        <ScreenLabel number="08" text="衣橱也可以属于不同的生活片段" />
        <ConceptPreviews only="multi" />
      </GuideScreen>

      <GuideScreen>
        <ScreenLabel number="09" text="先看到这里" />
        <div className="mx-auto max-w-3xl text-center">
          <h2 className="font-serif text-4xl leading-tight text-neutral-950 sm:text-6xl">现在可以直接进去试试</h2>
          <div className="mx-auto mt-8 max-w-2xl space-y-4 text-base leading-8 text-neutral-600">
            <p>现在的 Aesthetic Archive 可以保存私人衣物、浏览公共参考，也可以用 AI 问搭配。</p>
            <p>接下来我比较想先试清楚一件事：录衣服能不能再省点力，让这份记录慢慢自己补完整。</p>
          </div>
          <div className="mt-10 flex flex-wrap justify-center gap-4">
            <Link href="/wardrobe" onClick={onClose} className="border border-neutral-900 px-5 py-3 text-sm text-neutral-900 transition hover:bg-neutral-900 hover:text-white">去看我的衣橱</Link>
            <Link href="/chat" onClick={onClose} className="border border-neutral-300 px-5 py-3 text-sm text-neutral-600 transition hover:border-neutral-900 hover:text-neutral-900">问问 AI</Link>
          </div>
          <button data-testid="guide-close-final" type="button" onClick={onClose} className="mt-8 border-b border-neutral-300 pb-1 text-xs text-neutral-400">关闭导览</button>
          <p className="mt-5">
            <Link
              data-testid="guide-about-link"
              href="/about"
              onClick={onClose}
              className="border-b border-transparent pb-1 text-[11px] text-neutral-400 transition hover:border-neutral-300 hover:text-neutral-700"
            >
              查看完整设计说明 →
            </Link>
          </p>
        </div>
      </GuideScreen>
    </div>
  );
}
