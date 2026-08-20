'use client';

import { useEffect, useRef, useState } from 'react';
import { extractPalette } from '../lib/colorAnalysis';

type ArchiveItem = {
  id: string;
  imageUrl?: string | null;
  basicInfo?: {
    name?: string;
    artist?: string;
    category?: string;
  };
  physicalAttributes?: {
    material?: string;
  };
  aestheticOntology?: {
    colorSeason?: string;
    visualWeight?: string;
  };
  archivalNotes?: string;
};

const fallbackWardrobe: ArchiveItem[] = [
  {
    id: 'DEMO-01',
    basicInfo: { name: '棕色直筒裤', category: '下装' },
    physicalAttributes: { material: '棉质混纺' },
    aestheticOntology: { colorSeason: '春秋', visualWeight: '中等' },
    archivalNotes: '示例衣物',
  },
  {
    id: 'DEMO-02',
    basicInfo: { name: '米白针织上衣', category: '上装' },
    physicalAttributes: { material: '针织' },
    aestheticOntology: { colorSeason: '秋冬', visualWeight: '轻' },
    archivalNotes: '示例衣物',
  },
  {
    id: 'DEMO-03',
    basicInfo: { name: '深棕乐福鞋', category: '鞋履' },
    physicalAttributes: { material: '皮革' },
    aestheticOntology: { colorSeason: '四季', visualWeight: '中等' },
    archivalNotes: '示例衣物',
  },
  {
    id: 'DEMO-04',
    basicInfo: { name: '灰色短风衣', category: '外套' },
    physicalAttributes: { material: '棉质' },
    aestheticOntology: { colorSeason: '春秋', visualWeight: '中等' },
    archivalNotes: '示例衣物',
  },
];

const chatExamples = [
  {
    question: '明天想穿得简单一点，有什么搭配？',
    answer: '可以从棕色直筒裤开始，配米白针织上衣和深棕乐福鞋。颜色关系安静，轮廓也比较清楚；如果早晚偏凉，再加灰色短风衣即可。',
  },
  {
    question: '想把那条棕色裤子穿得更复古一点。',
    answer: '保留棕色直筒裤，用米白针织压低颜色对比，再加入深棕皮鞋。复古感主要来自裤型、棕色层次和材质，不需要额外增加醒目的装饰。',
  },
  {
    question: '今天不想买新衣服，用现有衣服怎么搭？',
    answer: '先用现有的米白上衣和棕色裤子建立基础组合，再根据温度加入灰色短风衣。已有单品已经能形成完整层次，不必为了这次搭配补买新衣服。',
  },
];

function extractArchiveUrl(notes?: string) {
  return notes?.match(/https:\/\/[^\s]+/)?.[0] ?? null;
}

function extractYear(notes?: string) {
  return notes?.match(/(?:真实藏品年份|创作年份):\s*([^。]+)/)?.[1] ?? '馆藏记录';
}

function FeatureHeading({ title, description }: { title: string; description: string }) {
  return (
    <div className="mb-8 max-w-3xl">
      <h3 className="font-serif text-3xl tracking-tight text-neutral-950 sm:text-4xl">{title}</h3>
      <p className="mt-4 text-sm leading-7 text-neutral-500 sm:text-base">{description}</p>
    </div>
  );
}

type CurrentDemo = 'public' | 'modern' | 'personal' | 'assistant';

export default function CurrentFeatureDemos({ only }: { only?: CurrentDemo }) {
  const [archiveItems, setArchiveItems] = useState<ArchiveItem[]>([]);
  const [artItem, setArtItem] = useState<ArchiveItem | null>(null);
  const [wardrobeItems, setWardrobeItems] = useState<ArchiveItem[]>(fallbackWardrobe);
  const [usingWardrobeFallback, setUsingWardrobeFallback] = useState(true);
  const [selectedArchive, setSelectedArchive] = useState<ArchiveItem | null>(null);
  const [selectedWardrobe, setSelectedWardrobe] = useState<ArchiveItem>(fallbackWardrobe[0]);
  const [showWardrobeLinks, setShowWardrobeLinks] = useState(false);
  const [imageReady, setImageReady] = useState(false);
  const [analysisState, setAnalysisState] = useState<'idle' | 'scanning' | 'done'>('idle');
  const [palette, setPalette] = useState<string[]>([]);
  const [visibleColors, setVisibleColors] = useState(0);
  const [selectedQuestion, setSelectedQuestion] = useState<number | null>(null);
  const [chatStage, setChatStage] = useState<'idle' | 'context' | 'answer'>('idle');
  const imageRef = useRef<HTMLImageElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    Promise.all([
      fetch('/data/archive_data.json').then((response) => response.json()),
      fetch('/data/cma_data.json').then((response) => response.json()),
    ])
      .then(([archive, art]: [ArchiveItem[], ArchiveItem[]]) => {
        const featuredIds = ['MET-397286', 'MET-771891', 'MET-418967'];
        const featuredItems = featuredIds
          .map((id) => archive.find((item) => item.id === id))
          .filter((item): item is ArchiveItem => Boolean(item));
        setArchiveItems(featuredItems.length === featuredIds.length ? featuredItems : archive.slice(0, 3));
        setArtItem(art[0] ?? null);
      })
      .catch(() => {
        setArchiveItems([]);
        setArtItem(null);
      });

    try {
      const saved = localStorage.getItem('personal_wardrobe');
      const parsed = saved ? JSON.parse(saved) : null;
      if (Array.isArray(parsed) && parsed.length > 0) {
        const items = parsed.slice(0, 4) as ArchiveItem[];
        setWardrobeItems(items);
        setSelectedWardrobe(items[0]);
        setUsingWardrobeFallback(false);
      }
    } catch {
      setUsingWardrobeFallback(true);
    }

    return () => timers.current.forEach(clearTimeout);
  }, []);

  const analyzeArtwork = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setAnalysisState('scanning');
    setPalette([]);
    setVisibleColors(0);

    timers.current.push(
      setTimeout(() => {
        const result = imageRef.current ? extractPalette(imageRef.current) : null;
        const colors = result?.slice(0, 3) ?? ['hsl(0, 0%, 90%)', 'hsl(0, 0%, 80%)', 'hsl(0, 0%, 70%)'];
        setPalette(colors);
        setAnalysisState('done');
        colors.forEach((_, index) => {
          timers.current.push(setTimeout(() => setVisibleColors(index + 1), index * 240));
        });
      }, 700),
    );
  };

  const chooseQuestion = (index: number) => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setSelectedQuestion(index);
    setChatStage('context');
    timers.current.push(setTimeout(() => setChatStage('answer'), 1100));
  };

  const selectedQuestionData = selectedQuestion === null ? null : chatExamples[selectedQuestion];
  const contextWardrobe = wardrobeItems.slice(0, 3).map((item) => item.basicInfo?.name ?? '未命名单品');
  const contextArchive = archiveItems.slice(0, 2).map((item) => item.basicInfo?.name ?? item.id);
  const shouldShow = (demo: CurrentDemo) => !only || only === demo;

  return (
    <div className="space-y-24 sm:space-y-32">
      {shouldShow('public') && <section>
        <FeatureHeading title="Public Archive" description="浏览 Met 公共服饰馆藏，把材质、服装和视觉细节当作外部参考。喜欢的记录可以保存进衣橱，但会标成参考，不会被当作自己真正拥有的衣服。" />
        <div className="grid gap-px overflow-hidden border-y border-neutral-300 bg-neutral-300 sm:grid-cols-3">
          {archiveItems.length === 0 ? (
            <p className="bg-[#F9FAFB] p-6 text-sm text-neutral-400 sm:col-span-3">正在读取馆藏资料……</p>
          ) : (
            archiveItems.map((item, index) => (
              <button
                key={item.id}
                data-testid={`public-archive-item-${index}`}
                type="button"
                onClick={() => setSelectedArchive(item)}
                className="group bg-[#F9FAFB] text-left transition-colors hover:bg-white focus:outline-none focus-visible:ring-1 focus-visible:ring-neutral-900"
              >
                <div className="aspect-[4/3] overflow-hidden bg-neutral-100">
                  {item.imageUrl && <img src={item.imageUrl} alt={item.basicInfo?.name ?? item.id} className="h-full w-full object-cover grayscale-[20%] transition duration-500 group-hover:grayscale-0" />}
                </div>
                <div className="p-5">
                  <p className="font-serif text-lg leading-6 text-neutral-900">{item.basicInfo?.name}</p>
                  <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-neutral-400">{item.id}</p>
                </div>
              </button>
            ))
          )}
        </div>

        {selectedArchive && (
          <div data-testid="public-archive-detail" className="grid gap-8 border-b border-neutral-300 bg-white px-6 py-8 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-8">
            <div>
              <p className="font-serif text-2xl text-neutral-950">{selectedArchive.basicInfo?.name}</p>
              <dl className="mt-5 grid gap-3 text-sm text-neutral-500 sm:grid-cols-2">
                <div><dt className="font-mono text-[9px] uppercase tracking-widest text-neutral-400">年代</dt><dd className="mt-1">{extractYear(selectedArchive.archivalNotes)}</dd></div>
                <div><dt className="font-mono text-[9px] uppercase tracking-widest text-neutral-400">材质</dt><dd className="mt-1">{selectedArchive.physicalAttributes?.material ?? '未记录'}</dd></div>
              </dl>
              <p className="mt-6 max-w-2xl text-sm leading-7 text-neutral-500">这条馆藏提供材质、轮廓和年代上的参考。保存以后也仍是 reference，不会混进真正拥有的衣物里。</p>
            </div>
            {extractArchiveUrl(selectedArchive.archivalNotes) && (
              <a href={extractArchiveUrl(selectedArchive.archivalNotes) ?? '#'} target="_blank" rel="noreferrer" className="self-end border-b border-neutral-900 pb-1 text-xs text-neutral-800">查看原始馆藏 ↗</a>
            )}
          </div>
        )}
      </section>}

      {shouldShow('modern') && <section>
        <FeatureHeading title="Modern Art Archive" description="从真实馆藏图像中提取视觉上更显著的色彩，作为后续风格和配色参考。" />
        <div className="grid overflow-hidden border-y border-neutral-300 bg-white md:grid-cols-[minmax(0,1.15fr)_minmax(18rem,0.85fr)]">
          <div className={`relative min-h-72 overflow-hidden bg-neutral-100 ${analysisState === 'scanning' ? 'after:absolute after:inset-x-0 after:h-px after:animate-pulse after:bg-white/90 after:shadow-[0_0_24px_rgba(255,255,255,0.95)]' : ''}`}>
            {artItem?.imageUrl && (
              <img
                ref={imageRef}
                crossOrigin="anonymous"
                src={`https://wsrv.nl/?url=${encodeURIComponent(artItem.imageUrl)}`}
                alt={artItem.basicInfo?.name ?? '馆藏作品'}
                onLoad={() => setImageReady(true)}
                onError={() => setImageReady(true)}
                className={`h-full min-h-72 w-full object-cover transition duration-700 ${analysisState === 'scanning' ? 'scale-[1.015] grayscale-[35%]' : ''}`}
              />
            )}
          </div>
          <div className="flex flex-col justify-between border-t border-neutral-300 p-7 md:border-l md:border-t-0 sm:p-9">
            <div>
              <p className="font-serif text-2xl text-neutral-950">{artItem?.basicInfo?.name ?? '正在读取作品……'}</p>
              <p className="mt-2 text-sm text-neutral-400">{artItem?.basicInfo?.artist}</p>
              <p className="mt-5 font-mono text-[9px] uppercase tracking-[0.16em] text-neutral-400">{artItem?.physicalAttributes?.material}</p>
            </div>

            <div className="mt-10">
              {analysisState === 'done' && (
                <div data-testid="palette-result" className="mb-7 space-y-3">
                  {palette.map((color, index) => (
                    <div key={color} data-testid="palette-color" className={`flex items-center gap-4 transition duration-500 ${index < visibleColors ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'}`}>
                      <span className="h-8 w-8 rounded-full border border-white shadow-sm" style={{ backgroundColor: color }} />
                      <span className="font-mono text-[10px] text-neutral-500">{color}</span>
                    </div>
                  ))}
                </div>
              )}
              <button type="button" onClick={analyzeArtwork} disabled={!artItem || !imageReady || analysisState === 'scanning'} className="border-b border-neutral-900 pb-1 text-sm text-neutral-900 disabled:border-neutral-300 disabled:text-neutral-300">
                {analysisState === 'scanning' ? '正在分析这张作品……' : '分析这张作品'}
              </button>
            </div>
          </div>
        </div>
      </section>}

      {shouldShow('personal') && <section>
        <FeatureHeading title="Personal Gallery" description="先用自然语言描述一件衣服，AI 会整理类别、颜色、材质、季节、风格和场景；用户确认后，它才会保存进衣橱。" />
        <div className="mb-9 grid gap-6 border-y border-neutral-300 py-6 text-sm leading-7 text-neutral-600 sm:grid-cols-2 sm:gap-10">
          <div>
            <p className="font-serif text-lg text-neutral-900">“棕色宽松直筒裤，春秋穿，偏休闲复古。”</p>
            <p className="mt-3">系统先整理成可以修改的普通表单。名字或标签不对，可以全部改掉，再确认保存。</p>
          </div>
          <div>
            <p>一个人也可以有多衣橱：日常、旅行、共同使用的空间、角色设定或灵感参考，不必都塞进同一张清单。</p>
            <p className="mt-3">衣物仍保留自己的来源和归属。不同衣橱之间可以设置一起用、可借或参考。</p>
          </div>
        </div>
        <div className="grid gap-10 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <div>
            <p className="mb-4 font-mono text-[9px] uppercase tracking-[0.16em] text-neutral-400">{usingWardrobeFallback ? '当前使用页面示例衣物' : '读取当前浏览器中的私人衣橱'}</p>
            <div className="divide-y divide-neutral-200 border-y border-neutral-300">
              {wardrobeItems.map((item, index) => (
                <button key={item.id} data-testid={`wardrobe-item-${index}`} type="button" onClick={() => { setSelectedWardrobe(item); setShowWardrobeLinks(false); }} className={`flex w-full items-center justify-between gap-4 py-4 text-left text-sm transition ${selectedWardrobe.id === item.id ? 'text-neutral-950' : 'text-neutral-400 hover:text-neutral-700'}`}>
                  <span className="flex min-w-0 items-center gap-3">
                    {item.imageUrl && <span className="h-12 w-10 shrink-0 overflow-hidden bg-neutral-100"><img src={item.imageUrl} alt="" className={`h-full w-full object-cover transition duration-500 ${selectedWardrobe.id === item.id ? 'scale-105' : 'grayscale-[35%]'}`} /></span>}
                    <span className="truncate">{item.basicInfo?.name ?? '未命名单品'}</span>
                  </span>
                  <span className={`h-1.5 w-1.5 rounded-full ${selectedWardrobe.id === item.id ? 'bg-[#765f4b]' : 'bg-neutral-200'}`} />
                </button>
              ))}
            </div>
          </div>

          <div data-testid="wardrobe-detail" className="border-l border-neutral-300 pl-6 sm:pl-10">
            {selectedWardrobe.imageUrl && <div className="mb-7 h-48 overflow-hidden bg-neutral-100"><img src={selectedWardrobe.imageUrl} alt={selectedWardrobe.basicInfo?.name ?? '私人衣物'} className="h-full w-full object-cover transition duration-500 hover:scale-[1.03]" /></div>}
            <p className="font-serif text-2xl text-neutral-950">{selectedWardrobe.basicInfo?.name}</p>
            <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-5 text-sm">
              {[
                ['类别', selectedWardrobe.basicInfo?.category],
                ['材质', selectedWardrobe.physicalAttributes?.material],
                ['季节', selectedWardrobe.aestheticOntology?.colorSeason],
                ['厚度', selectedWardrobe.aestheticOntology?.visualWeight],
              ].map(([label, value]) => (
                <div key={label} className="border-t border-neutral-200 pt-3"><dt className="font-mono text-[9px] uppercase tracking-widest text-neutral-400">{label}</dt><dd className="mt-1 text-neutral-700">{value || '未记录'}</dd></div>
              ))}
            </dl>
            <p className="mt-7 text-sm leading-7 text-neutral-500">这些信息会成为 AI 理解私人衣橱时的一部分上下文。</p>
            <button type="button" onClick={() => setShowWardrobeLinks(true)} className="mt-6 border-b border-neutral-900 pb-1 text-sm text-neutral-900">看看它能和哪些衣服一起出现</button>

            {showWardrobeLinks && (
              <div data-testid="wardrobe-links" className="mt-8 border-t border-neutral-300 pt-6">
                <div className="flex flex-wrap gap-2">
                  {wardrobeItems.filter((item) => item.id !== selectedWardrobe.id).slice(0, 3).map((item) => (
                    <span key={item.id} className="border border-[#b8a793] bg-[#f3eee8] px-3 py-2 text-xs text-[#624f3f]">{item.basicInfo?.name}</span>
                  ))}
                </div>
                <p className="mt-5 text-xs leading-6 text-neutral-400">Victor 的白衬衫可以让 Irene 借用，但原始记录仍属于 Victor。两个衣橱隔离时，关系会保留，衣服不会继续出现在 Irene 的列表里。</p>
              </div>
            )}
          </div>
        </div>
      </section>}

      {shouldShow('assistant') && <section>
        <FeatureHeading title="AI Assistant" description="王小丽是同一个衣橱助手。切换衣橱时，她会跟着换到对应的衣橱上下文，再从这次允许使用的衣物和参考里挑选信息。" />
        <p className="mb-8 max-w-3xl text-sm leading-7 text-neutral-500">例如在 Irene 的衣橱里，她可以看到 Irene 自己的衣服，以及 Victor 允许她一起用或借用的白衬衫。被隔离的其他衣橱不会直接进入这次回答。</p>
        <div className="grid gap-10 border-y border-neutral-300 py-8 md:grid-cols-[minmax(0,0.72fr)_minmax(0,1.28fr)] md:py-10">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-neutral-400">选择一个示例问题</p>
            <div className="mt-5 space-y-3">
              {chatExamples.map((example, index) => (
                <button key={example.question} data-testid={`chat-question-${index}`} type="button" onClick={() => chooseQuestion(index)} className={`w-full border-l px-4 py-2 text-left text-sm leading-6 transition ${selectedQuestion === index ? 'border-neutral-900 text-neutral-900' : 'border-neutral-200 text-neutral-400 hover:border-neutral-500 hover:text-neutral-700'}`}>
                  {example.question}
                </button>
              ))}
            </div>
          </div>

          <div className="min-h-64 border-l border-neutral-300 pl-6 sm:pl-10">
            {selectedQuestionData ? (
              <div>
                <p className="text-sm text-neutral-900">“{selectedQuestionData.question}”</p>
                <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.16em] text-neutral-400">王小丽正在查看 · 当前衣橱</p>
                <div data-testid="chat-context" className="mt-7 grid gap-6 sm:grid-cols-2">
                  <div>
                    <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-neutral-400">这次参考了什么 · 私人衣物</p>
                    <ul className="mt-3 space-y-2 text-xs text-neutral-600">{contextWardrobe.map((item) => <li key={item}>— {item}</li>)}</ul>
                  </div>
                  <div>
                    <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-neutral-400">这次参考了什么 · 馆藏</p>
                    <ul className="mt-3 space-y-2 text-xs text-neutral-600">{contextArchive.map((item) => <li key={item}>— {item}</li>)}</ul>
                  </div>
                </div>
                {chatStage === 'context' && <p className="mt-8 animate-pulse font-mono text-[10px] tracking-[0.15em] text-neutral-400">正在挑这次用得上的衣物和馆藏……</p>}
                {chatStage === 'answer' && (
                  <div data-testid="chat-answer" className="mt-8 border-t border-neutral-300 pt-6">
                    <p className="mb-3 font-mono text-[9px] uppercase tracking-[0.16em] text-neutral-400">示例对话</p>
                    <p className="font-serif text-lg leading-8 text-neutral-700">{selectedQuestionData.answer}</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex min-h-64 items-center"><p className="max-w-md font-serif text-xl leading-8 text-neutral-400">先选一个问题。页面会把这次用到的衣服和馆藏列出来，再给出示例回答。</p></div>
            )}
          </div>
        </div>
        <p className="mt-5 text-xs leading-6 text-neutral-400">真实对话里的 Context Manifest 会列出这次实际用到的衣物和参考。介绍页只播放固定示例，不调用真实 LLM。</p>
      </section>}
    </div>
  );
}
