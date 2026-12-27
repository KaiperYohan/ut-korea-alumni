// Link-preview images (the photo KakaoTalk, Slack and others show when a page is
// shared) are served from /api/.../og. Readers that follow robots.txt would skip
// them under the /api/ block, so those image addresses alone are allowed. The
// more specific rule wins, so the rest of /api/ stays blocked. Each image is
// allowed with and without its ?v= version query; nothing else under /api/ ends
// in /og.
const PREVIEW_IMAGES = ['/api/news/*/og', '/api/events/*/og', '/api/promotions/*/og']
  .flatMap(path => [`${path}$`, `${path}?`])

export default function robots() {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', ...PREVIEW_IMAGES],
        disallow: ['/api/', '/admin/', '/profile/'],
      },
    ],
    sitemap: 'https://www.utkorea.org/sitemap.xml',
  }
}
