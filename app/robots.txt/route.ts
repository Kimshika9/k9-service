export function GET() {
  return new Response('User-agent: *\nAllow: /\nDisallow: /owner\nDisallow: /api/\nSitemap: https://k9digital.shop/sitemap.xml\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
