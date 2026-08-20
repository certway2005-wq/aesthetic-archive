import ArchiveCollage from './ArchiveCollage';

export default function HomeHero() {
  return (
    <section data-testid="home-hero" className="border-b border-neutral-300 px-5 py-16 sm:px-8 sm:py-24 lg:py-28">
      <div className="mx-auto grid max-w-7xl gap-14 lg:grid-cols-[minmax(0,0.78fr)_minmax(32rem,1.22fr)] lg:items-center">
        <div className="max-w-2xl">
          <p className="font-mono text-[9px] tracking-[0.18em] text-neutral-400">私人衣橱 / 公共参考 / AI 搭配</p>
          <h1 className="mt-7 font-serif text-5xl leading-[0.98] tracking-[-0.04em] text-neutral-950 sm:text-7xl">Aesthetic Archive</h1>
          <div className="mt-8 space-y-4 text-base leading-8 text-neutral-600">
            <p>这里可以记下自己真的有些什么衣服，也可以顺手收集博物馆里的材质、颜色和服装参考。</p>
            <p>问 AI 怎么搭时，它会先拿到一部分现有衣物和相关参考，再回答这次可以怎么穿。</p>
          </div>
          <div className="mt-9 flex flex-wrap gap-5 text-sm">
            <a href="#public-archive" className="border-b border-neutral-900 pb-1 text-neutral-900">看看馆藏</a>
            <a href="/wardrobe" className="border-b border-neutral-300 pb-1 text-neutral-500">打开 Personal Gallery</a>
          </div>
        </div>
        <ArchiveCollage />
      </div>
    </section>
  );
}
