import Link from 'next/link';

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="zh">
      <head>
        <script src="https://cdn.tailwindcss.com"></script>
        <style>{`
          @keyframes itemFadeIn {
            0% { opacity: 0; transform: translateY(20px) scale(0.95); }
            100% { opacity: 1; transform: translateY(0) scale(1); }
          }
          .animate-itemFadeIn {
            animation: itemFadeIn 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          }
          ::-webkit-scrollbar { width: 5px; height: 5px; }
          ::-webkit-scrollbar-track { background: transparent; }
          ::-webkit-scrollbar-thumb { background: #e5e5e5; border-radius: 10px; }
          ::-webkit-scrollbar-thumb:hover { background: #ccc; }
        `}</style>
      </head>
      <body className="bg-[#F9FAFB] text-neutral-900 font-sans min-h-screen flex flex-col">
        <nav className="bg-white border-b border-neutral-200 sticky top-0 z-50 shadow-sm">
          <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
            <div className="font-bold text-xl tracking-tighter italic flex items-center gap-2">
              <span className="bg-black text-white px-2 py-0.5 rounded text-sm">CF</span>
              CHICKENFUR <span className="text-neutral-400 font-normal">ARCHIVE</span>
            </div>
            {/* 💡 这里增加了新的色彩展厅入口 */}
            <div className="flex gap-8 text-sm font-bold text-neutral-400">
              <Link href="/" className="hover:text-black transition-colors">服饰馆 (The Met)</Link>
              <Link href="/aesthetic" className="hover:text-black transition-colors">现代艺术 (CMA)</Link>
              <Link href="/wardrobe" className="hover:text-black transition-colors">私人衣橱</Link>
              <Link href="/chat" className="hover:text-indigo-600 text-indigo-400 transition-colors">✨ 风格解构室</Link>
            </div>
          </div>
        </nav>
        <main className="flex-1">
          {children}
        </main>
      </body>
    </html>
  )
}