'use client';

import { useEffect, useRef, useState } from 'react';

type ConceptDemo = 'entry' | 'map' | 'multi';

const styleNodes = [
  { name: '极简', left: '18%', top: '24%' },
  { name: '自然', left: '52%', top: '14%' },
  { name: '复古', left: '68%', top: '57%' },
  { name: '浪漫', left: '24%', top: '67%' },
];

const styleReasons: Record<string, string[]> = {
  极简: ['灰色短风衣', '米白针织上衣', '黑色直筒裙'],
  自然: ['棕色直筒裤', '亚麻衬衫', '米白针织上衣'],
  复古: ['棕色直筒裤', '波点吊带', '深棕乐福鞋'],
  浪漫: ['波点吊带', '柔软针织', '细带平底鞋'],
};

const wardrobeTypes = [
  { id: 'self', title: '另一个自己的衣橱', description: '旅行、季节或某个特别场景。', defaultName: '旅行衣橱' },
  { id: 'shared', title: '共享衣橱', description: '和伴侣、朋友或室友一起使用。', defaultName: '共同衣橱' },
  { id: 'role', title: '角色设定', description: '给故事角色或创作对象保存服装参考。', defaultName: 'Irene' },
  { id: 'inspiration', title: '灵感收藏', description: '先收下还没有拥有的衣服和方向。', defaultName: '灵感收藏' },
];

function ConceptHeading({ title, description, note = '概念演示，暂未接入真实计算' }: { title: string; description: string; note?: string }) {
  return (
    <div className="mb-9 max-w-3xl">
      <h3 className="font-serif text-3xl tracking-tight text-neutral-950 sm:text-4xl">{title}</h3>
      <p className="mt-4 text-sm leading-7 text-neutral-500 sm:text-base">{description}</p>
      <p className="mt-5 font-mono text-[9px] tracking-[0.16em] text-neutral-400">{note}</p>
    </div>
  );
}

export default function ConceptPreviews({ only }: { only?: ConceptDemo }) {
  const [entryText, setEntryText] = useState('去年买了一条棕色宽松直筒裤，春秋穿得比较多，有一点复古。');
  const [entryStage, setEntryStage] = useState<'idle' | 'processing' | 'review' | 'confirmed'>('idle');
  const [visibleTags, setVisibleTags] = useState(0);
  const [selectedStyle, setSelectedStyle] = useState('自然');
  const [selectedGarment, setSelectedGarment] = useState<string | null>(null);
  const [showWardrobeTypes, setShowWardrobeTypes] = useState(false);
  const [selectedWardrobeType, setSelectedWardrobeType] = useState<string | null>(null);
  const [newWardrobeName, setNewWardrobeName] = useState('');
  const [createdWardrobe, setCreatedWardrobe] = useState<string | null>(null);
  const [showComparison, setShowComparison] = useState(false);
  const [selectedLongTermQuestion, setSelectedLongTermQuestion] = useState<string | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const entryTags = ['棕色', '下装', '直筒', '宽松', '春秋', '复古'];
  const shouldShow = (demo: ConceptDemo) => only ? only === demo : demo === 'map';

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const parseEntry = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setEntryStage('processing');
    setVisibleTags(0);

    entryTags.forEach((_, index) => {
      timers.current.push(setTimeout(() => setVisibleTags(index + 1), 500 + index * 180));
    });
    timers.current.push(setTimeout(() => setEntryStage('review'), 500 + entryTags.length * 180 + 180));
  };

  const chooseWardrobeType = (typeId: string) => {
    const selected = wardrobeTypes.find((type) => type.id === typeId);
    if (!selected) return;
    setSelectedWardrobeType(typeId);
    setNewWardrobeName(selected.defaultName);
    setCreatedWardrobe(null);
  };

  return (
    <div className="space-y-24 sm:space-y-32">
      {shouldShow('entry') && <section>
        <ConceptHeading title="说一句，先让系统整理" description="用户可以照平时的说法描述衣服。AI 把类别、颜色、材质、季节、风格和场景整理到确认表单，人检查过以后再保存。" note="功能说明演示，不会改动真实衣橱" />
        <div className="grid gap-8 border-y border-neutral-300 py-8 md:grid-cols-[minmax(0,1.1fr)_minmax(16rem,0.9fr)] md:gap-12">
          <div>
            <label htmlFor={`concept-entry-${only ?? 'all'}`} className="font-mono text-[9px] tracking-[0.16em] text-neutral-400">描述这件衣服</label>
            <textarea id={`concept-entry-${only ?? 'all'}`} value={entryText} onChange={(event) => setEntryText(event.target.value)} className="mt-4 min-h-32 w-full resize-none border-0 border-l border-neutral-400 bg-transparent py-2 pl-5 text-base leading-8 text-neutral-700 outline-none focus:border-neutral-900" />
            <button type="button" onClick={parseEntry} disabled={entryStage === 'processing' || !entryText.trim()} className="mt-5 border-b border-neutral-900 pb-1 text-sm text-neutral-900 disabled:border-neutral-300 disabled:text-neutral-300">帮我记下来</button>
          </div>

          <div className="min-h-48 border-l border-neutral-300 pl-6 sm:pl-9">
            {entryStage === 'idle' && <p className="font-serif text-xl leading-8 text-neutral-400">这里先把一句话拆成几个标签。标签不对的话，还可以再改。</p>}
            {entryStage === 'processing' && <p className="animate-pulse text-sm text-neutral-500">正在理解这件衣服……</p>}
            {visibleTags > 0 && (
              <div className="mt-6 flex flex-wrap gap-2">
                {entryTags.slice(0, visibleTags).map((tag) => <span key={tag} data-testid="entry-tag" className="border border-[#b7a691] bg-[#f3eee8] px-3 py-2 text-xs text-[#624f3f]">{tag}</span>)}
              </div>
            )}
            {entryStage === 'review' && (
              <div className="mt-8">
                <p className="font-serif text-lg text-neutral-900">这样理解对吗？</p>
                <div className="mt-4 flex flex-wrap gap-4">
                  <button type="button" onClick={() => setEntryStage('confirmed')} className="border-b border-neutral-900 pb-1 text-sm">对，先这样记</button>
                  <button type="button" onClick={() => { setEntryStage('idle'); setVisibleTags(0); }} className="border-b border-neutral-300 pb-1 text-sm text-neutral-500">我想改一下</button>
                </div>
              </div>
            )}
            {entryStage === 'confirmed' && <p className="mt-8 text-sm leading-7 text-neutral-500">演示到这里就结束了。这件衣服没有被写进真实衣橱。</p>}
          </div>
        </div>
        <p className="mt-5 text-xs leading-6 text-neutral-400">真实录入会在确认后保存；这里仅演示整理过程，不会写入浏览器数据。</p>
      </section>}

      {shouldShow('map') && <section>
        <ConceptHeading title="衣橱里的关系会不会慢慢显现" description="衣服积累得更多以后，我想看看颜色、版型、材质和风格之间会不会形成一些稳定关系：是不是总在买相近的颜色，或者几件看起来不同的衣服其实共享某种特征。" />
        <div className="grid gap-10 border-y border-neutral-300 py-8 md:grid-cols-[minmax(0,1.15fr)_minmax(17rem,0.85fr)] md:gap-12">
          <div className="relative min-h-[340px] overflow-hidden bg-[#f7f5f1]">
            <svg aria-hidden viewBox="0 0 600 340" className="absolute inset-0 h-full w-full text-[#b8aa98]">
              <path d="M115 94 C220 96 240 64 330 60" fill="none" stroke="currentColor" strokeWidth="1" />
              <path d="M330 60 C410 110 455 150 445 215" fill="none" stroke="currentColor" strokeWidth="1" />
              <path d="M445 215 C330 270 240 250 150 250" fill="none" stroke="currentColor" strokeWidth="1" />
              <path d="M150 250 C135 180 120 145 115 94" fill="none" stroke="currentColor" strokeWidth="1" />
              <path d="M115 94 C250 160 340 190 445 215" fill="none" stroke="currentColor" strokeWidth="0.7" strokeDasharray="4 8" />
            </svg>
            {styleNodes.map((node) => (
              <button key={node.name} type="button" aria-label={node.name} onClick={() => { setSelectedStyle(node.name); setSelectedGarment(null); }} style={{ left: node.left, top: node.top }} className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border bg-[#F9FAFB] px-4 py-3 text-center transition duration-300 ${selectedStyle === node.name ? 'scale-110 border-[#765f4b] text-[#5f4d3e] shadow-[0_0_0_8px_rgba(118,95,75,0.08)]' : 'border-neutral-300 text-neutral-500 hover:border-neutral-600'}`}>
                <span className="block font-serif text-base">{node.name}</span>
                <span className="mt-1 block font-mono text-[9px]">示意</span>
              </button>
            ))}
          </div>

          <div>
            <p className="font-serif text-xl text-neutral-900">为什么这里会亮起来？</p>
            <p className="mt-2 text-sm text-neutral-500">这几件示例衣物都带有一些“{selectedStyle}”的特征：</p>
            <div className="mt-6 space-y-3">
              {styleReasons[selectedStyle].map((garment) => (
                <button key={garment} type="button" onClick={() => setSelectedGarment(garment)} className={`flex w-full items-center justify-between border-b py-3 text-left text-sm transition ${selectedGarment === garment ? 'border-[#765f4b] text-[#5f4d3e]' : 'border-neutral-200 text-neutral-600'}`}>
                  <span>{garment}</span><span className="text-xs">{selectedGarment === garment ? '已展开' : '看看它还连到哪里'}</span>
                </button>
              ))}
            </div>
            {selectedGarment && <p className="mt-6 border-l border-[#9c8872] pl-4 text-sm leading-7 text-neutral-500">{selectedGarment}也会出现在相邻的风格区域里。一件衣服通常不只落在一个分类中。</p>}
          </div>
        </div>
        <p className="mt-5 text-xs leading-6 text-neutral-400">概念演示，当前版本尚未建立真实风格图谱。</p>
      </section>}

      {shouldShow('multi') && <section>
        <ConceptHeading title="不一定只有“我的衣橱”" description="衣橱可以留给一段旅行、一个共同生活的空间，或者创作中的角色。衣物仍保留来源，也可以设置一起用、可借或参考。" note="功能说明演示，不会改动真实衣橱" />
        <div className="border-y border-neutral-300 py-8">
          <div className="flex flex-wrap items-stretch gap-4">
            <div className="flex min-h-40 w-44 flex-col justify-between border border-neutral-300 bg-white p-5">
              <span className="font-mono text-[9px] tracking-[0.14em] text-neutral-400">01 / 当前</span>
              <p className="font-serif text-xl text-neutral-900">我的衣橱</p>
              <span className="text-xs text-neutral-400">Personal Gallery</span>
            </div>
            {createdWardrobe && (
              <div data-testid="multi-cover" className="flex min-h-40 w-44 flex-col justify-between border border-[#9c8872] bg-[#f3eee8] p-5">
                <span className="font-mono text-[9px] tracking-[0.14em] text-[#8a745e]">02 / 概念</span>
                <p className="font-serif text-xl text-[#59483a]">{createdWardrobe}</p>
                <span className="text-xs text-[#8a745e]">空衣橱</span>
              </div>
            )}
            <button data-testid="multi-add" type="button" onClick={() => setShowWardrobeTypes(true)} className="flex min-h-40 w-20 items-center justify-center border border-dashed border-neutral-300 text-2xl font-light text-neutral-400 transition hover:border-neutral-600 hover:text-neutral-700" aria-label="新建一个衣橱">＋</button>
          </div>

          {showWardrobeTypes && (
            <div className="mt-10 grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(15rem,0.75fr)]">
              <div>
                <p className="font-serif text-xl text-neutral-900">新建一个衣橱</p>
                <div className="mt-5 divide-y divide-neutral-200 border-y border-neutral-300">
                  {wardrobeTypes.map((type) => (
                    <button key={type.id} data-testid={`multi-option-${type.id}`} type="button" onClick={() => chooseWardrobeType(type.id)} className={`w-full py-4 text-left transition ${selectedWardrobeType === type.id ? 'text-neutral-950' : 'text-neutral-500 hover:text-neutral-800'}`}>
                      <span className="block text-sm">{type.title}</span>
                      <span className="mt-1 block text-xs leading-5 text-neutral-400">{type.description}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="border-l border-neutral-300 pl-6 sm:pl-8">
                {selectedWardrobeType ? (
                  <>
                    <label className="text-xs text-neutral-400">衣橱名称<input value={newWardrobeName} onChange={(event) => setNewWardrobeName(event.target.value)} className="mt-3 block w-full border-0 border-b border-neutral-300 bg-transparent py-2 font-serif text-xl text-neutral-900 outline-none focus:border-neutral-800" /></label>
                    <button data-testid="multi-create" type="button" onClick={() => setCreatedWardrobe(newWardrobeName.trim() || '未命名衣橱')} className="mt-6 border-b border-neutral-900 pb-1 text-sm text-neutral-900">生成一个空封面</button>
                  </>
                ) : <p className="text-sm leading-7 text-neutral-400">选一种用途，再给它起个名字。这里只生成一个空封面。</p>}
              </div>
            </div>
          )}
        </div>
        <p className="mt-5 text-xs leading-6 text-neutral-400">真实衣橱可以建立或暂停关系；这里只生成页面里的空封面，不会改动 Personal Gallery。</p>
      </section>}

      {!only && <section>
        <ConceptHeading title="不同衣橱之间能不能被拿来比较" description="王小丽一次只在一个衣橱的上下文里工作。我还想试试由用户主动发起一次跨衣橱比较，同时明确允许她查看哪两个衣橱。" />
        <div className="border-y border-neutral-300 py-8">
          <div className="grid gap-px bg-neutral-300 sm:grid-cols-2">
            {[
              ['我的日常衣橱', '真实日常记录'],
              ['Irene', '角色衣橱'],
            ].map(([name, description]) => (
              <div key={name} className="bg-[#F9FAFB] p-6">
                <p className="font-serif text-xl text-neutral-900">{name}</p>
                <p className="mt-2 text-xs text-neutral-400">{description}</p>
              </div>
            ))}
          </div>
          <button type="button" onClick={() => setShowComparison((value) => !value)} className="mt-6 border-b border-neutral-900 pb-1 text-sm text-neutral-900">试着发起一次跨衣橱比较</button>
          {showComparison && <p className="mt-6 max-w-2xl border-l border-[#9c8872] pl-4 text-sm leading-7 text-neutral-500">例如可以问：“我的日常衣橱和 Irene 的风格有什么区别？”这需要一次明确授权，不会改变平时按衣橱隔离的读取方式。</p>}
        </div>
      </section>}

      {!only && <section>
        <ConceptHeading title="长期变化能留下什么线索" description="衣橱有了足够长的真实记录以后，才有可能看见购买和使用习惯。这里没有现成的数据看板，也不会拿示例冒充结论。" />
        <div className="grid gap-8 border-y border-neutral-300 py-8 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div className="divide-y divide-neutral-200 border-y border-neutral-300">
            {[
              '哪些衣服很少被使用？',
              '哪些颜色和版型反复购买？',
              '新衣服是在补足衣橱，还是和已有衣服高度重复？',
            ].map((question) => (
              <button key={question} type="button" onClick={() => setSelectedLongTermQuestion(question)} className={`w-full py-4 text-left text-sm leading-6 transition ${selectedLongTermQuestion === question ? 'text-neutral-950' : 'text-neutral-500 hover:text-neutral-800'}`}>{question}</button>
            ))}
          </div>
          <div className="border-l border-neutral-300 pl-6 sm:pl-8">
            <p className="font-serif text-xl leading-8 text-neutral-700">{selectedLongTermQuestion ?? '也可以观察哪些一起用或可借的衣物，经常出现在真实搭配里。'}</p>
            <p className="mt-5 text-sm leading-7 text-neutral-400">要回答这些问题，需要持续记录衣物和使用情况。页面暂时只把问题摆出来。</p>
          </div>
        </div>
      </section>}
    </div>
  );
}
