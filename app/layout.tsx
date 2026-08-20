import SiteShell from './SiteShell';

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
          body::before {
            content: '';
            position: fixed;
            inset: 0;
            pointer-events: none;
            background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180' viewBox='0 0 180 180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.22'/%3E%3C/svg%3E");
            opacity: .035;
            mix-blend-mode: multiply;
          }
          .guide-scroll { scroll-snap-type: y proximity; }
        `}</style>
      </head>
      <body className="bg-[#F9FAFB] text-neutral-900 font-sans min-h-screen flex flex-col">
        <SiteShell>{children}</SiteShell>
      </body>
    </html>
  )
}
