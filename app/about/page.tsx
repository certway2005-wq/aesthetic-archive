import Link from 'next/link';
import ConceptPreviews from './ConceptPreviews';
import CurrentFeatureDemos from './CurrentFeatureDemos';

export const metadata = {
  title: 'Aesthetic Archive — 设计手记',
  description: '我为什么做 Aesthetic Archive，以及现在这个版本已经做到哪里。',
};

function SectionLabel({ number, name }: { number: string; name: string }) {
  return (
    <div className="flex items-baseline gap-3 font-mono text-[10px] font-bold tracking-[0.18em] text-neutral-400 md:block">
      <span className="text-neutral-900">{number}</span>
      <span className="md:mt-2 md:block">/ {name}</span>
    </div>
  );
}

export default function AboutPage() {
  return (
    <article className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 sm:py-24 lg:px-12 lg:py-28">
      <header className="border-b border-neutral-300 pb-16 sm:pb-24">
        <div className="mb-12 flex items-center justify-between gap-6 font-mono text-[10px] font-bold tracking-[0.2em] text-neutral-400">
          <span>设计手记</span>
          <span>个人项目 · 持续迭代</span>
        </div>

        <div className="max-w-4xl">
          <p className="font-serif text-xl italic text-neutral-400">Aesthetic Archive</p>
          <h1 className="mt-6 font-serif text-5xl leading-[1.02] tracking-[-0.04em] text-neutral-950 sm:text-7xl lg:text-8xl">
            我为什么做<br className="hidden sm:block" />这个衣橱
          </h1>
          <div className="mt-10 max-w-3xl space-y-5 text-base leading-8 text-neutral-600 sm:text-lg sm:leading-9">
            <p>我一开始其实只是很烦自己老忘记买过什么。衣服明明还在柜子里，隔一阵子就像没见过一样。</p>
            <p>所以先做了一个能记衣服、看馆藏、问搭配的小原型。现在录衣服还要手动填几项，离我最初想的“说一句就记下来”还有一段距离。</p>
            <p className="text-sm leading-7 text-neutral-500 sm:text-base sm:leading-8">这一页把已经做出来的部分和还没做出来的想法放在一起。可以直接点，不需要只看说明。</p>
          </div>
        </div>
      </header>

      <section className="grid gap-10 border-b border-neutral-300 py-16 sm:py-24 md:grid-cols-[8rem_minmax(0,1fr)] md:gap-12">
        <SectionLabel number="01" name="为什么开始" />
        <div className="max-w-3xl">
          <h2 className="font-serif text-3xl tracking-tight text-neutral-950 sm:text-4xl">整理衣服不该这么费劲</h2>
          <div className="mt-8 space-y-6 text-base leading-8 text-neutral-600">
            <p>衣服会在日常生活里慢慢被忘记。传统数字衣橱又需要逐件拍照、分类和填写属性，开始很费力，也很难一直维护。</p>
            <p>我希望以后只要把衣服描述清楚，系统就先把颜色、材质和季节整理出来，再让人确认。这样不太会整理的人，也能慢慢留下一份比较清楚的穿搭记录。</p>
            <p className="border-l border-[#8c7761] pl-6 font-serif text-xl leading-8 text-neutral-900 sm:text-2xl sm:leading-9">AI 至少先知道衣柜里真的有什么，再回答这次可以怎么搭。</p>
          </div>
        </div>
      </section>

      <section className="grid gap-10 border-b border-neutral-300 py-16 sm:py-24 md:grid-cols-[8rem_minmax(0,1fr)] md:gap-12">
        <SectionLabel number="02" name="现在能体验什么" />
        <div className="min-w-0">
          <div className="mb-16 max-w-3xl">
            <h2 className="font-serif text-3xl tracking-tight text-neutral-950 sm:text-4xl">现在这个版本做到了这些</h2>
            <p className="mt-6 text-base leading-8 text-neutral-600">馆藏和色彩来自项目现有数据。私人衣橱只在浏览器里读取。下面的迷你聊天用固定示例，不会调用真实 API。</p>
          </div>
          <CurrentFeatureDemos />
        </div>
      </section>

      <section className="grid gap-10 border-b border-neutral-300 py-16 sm:py-24 md:grid-cols-[8rem_minmax(0,1fr)] md:gap-12">
        <SectionLabel number="03" name="接下来想验证什么" />
        <div className="min-w-0">
          <div className="mb-16 max-w-3xl">
            <h2 className="font-serif text-3xl tracking-tight text-neutral-950 sm:text-4xl">还有三件事，我想继续试</h2>
            <p className="mt-6 text-base leading-8 text-neutral-600">这里都还没接上真实计算。点出来的变化只留在当前页面里，刷新就会恢复，也不会改动真实衣橱。</p>
          </div>
          <ConceptPreviews />
        </div>
      </section>

      <section className="grid gap-10 border-b border-neutral-300 py-16 sm:py-24 md:grid-cols-[8rem_minmax(0,1fr)] md:gap-12">
        <SectionLabel number="04" name="真实开发过程" />
        <div>
          <h2 className="font-serif text-3xl tracking-tight text-neutral-950 sm:text-4xl">它现在是怎么做出来的</h2>
          <div className="mt-10 grid border-t border-neutral-300 sm:grid-cols-2">
            {['Next.js', 'TypeScript', 'React', 'Canvas', 'localStorage', 'Museum Open Data', 'LLM API', 'SSE', 'Vercel', 'AI-assisted Coding'].map((item, index) => (
              <div key={item} className={`border-b border-neutral-300 py-4 text-sm text-neutral-600 ${index % 2 === 0 ? 'sm:pr-8' : 'sm:border-l sm:pl-8'}`}>
                <span className="mr-4 font-mono text-[9px] text-neutral-300">{String(index + 1).padStart(2, '0')}</span>{item}
              </div>
            ))}
          </div>
          <p className="mt-8 max-w-3xl text-sm leading-7 text-neutral-500">产品概念、交互设计、数据整理与原型搭建由我独立完成，代码实现过程中使用 AI Coding 工具辅助。</p>

          <div className="mt-14">
            <p className="mb-5 font-mono text-[9px] tracking-[0.16em] text-neutral-400">一次真实故障的处理过程</p>
            <div className="divide-y divide-neutral-200 border-y border-neutral-300">
              {[
                ['01', '模型版本失效', '上游代理不再提供原模型版本。'],
                ['02', 'AI 无响应', '上游返回 503，前端又把错误响应静默吞掉。'],
                ['03', '找到错误链路', '确认空白气泡来自后端状态码与前端流解析共同造成的问题。'],
                ['04', '拆出模型配置', '模型名称移入部署环境配置，不再写死在产品逻辑里。'],
                ['05', '补上失败状态', '增加非 2xx 错误、可理解提示和重新生成入口。'],
              ].map(([number, title, body]) => (
                <details key={number} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center gap-5 text-sm text-neutral-800">
                    <span className="font-mono text-[9px] text-neutral-400">{number}</span>
                    <span>{title}</span>
                    <span className="ml-auto text-neutral-300 transition group-open:rotate-45">＋</span>
                  </summary>
                  <p className="mt-4 pl-10 text-sm leading-7 text-neutral-500">{body}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>

      <footer className="py-16 sm:py-24">
        <div className="max-w-3xl space-y-5 text-base leading-8 text-neutral-600">
          <p>Aesthetic Archive 现在还是一个持续迭代的个人项目。</p>
          <p>现在可以保存私人衣物、浏览公共参考，也可以问 AI 怎么搭。接下来我想先把录入这件事做轻一点，再看看衣服多了以后，风格图和多衣橱到底有没有用。</p>
        </div>
        <p className="mt-12 font-serif text-2xl text-neutral-950">继续体验 Aesthetic Archive</p>
        <div className="mt-6 flex flex-wrap gap-4">
          <Link href="/wardrobe" className="border border-neutral-900 px-5 py-3 text-sm text-neutral-900 transition hover:bg-neutral-900 hover:text-white">Personal Gallery</Link>
          <Link href="/chat" className="border border-neutral-300 px-5 py-3 text-sm text-neutral-600 transition hover:border-neutral-900 hover:text-neutral-900">AI Assistant</Link>
        </div>
      </footer>
    </article>
  );
}
