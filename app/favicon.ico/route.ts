const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="9" fill="#111111"/>
  <text x="32" y="41" fill="#ffffff" font-family="Arial, Helvetica, sans-serif" font-size="29" font-style="italic" font-weight="700" text-anchor="middle">CF</text>
</svg>`;

export function GET() {
  return new Response(favicon, {
    headers: {
      'Cache-Control': 'public, max-age=86400',
      'Content-Type': 'image/svg+xml; charset=utf-8',
    },
  });
}
