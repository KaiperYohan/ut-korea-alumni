// Metadata for one page: its own title, description, canonical address and link
// preview. Next replaces the root layout's openGraph and twitter objects rather
// than merging them, so the shared fields are repeated here.
export const SITE_NAME = 'UT Austin Korea Alumni Association'
export const SITE_IMAGE = { url: '/og-image.jpg', width: 1200, height: 630, alt: SITE_NAME }

// Korean first, English after, as the site's own pages are; one label if they match.
export function bilingual(ko, en) {
  if (ko && en && ko !== en) return `${ko} · ${en}`
  return ko || en || ''
}

export function snippet(text, max = 160) {
  const flat = String(text || '').replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat
}

// path is the page's own address ('/news'). noindex is for account and admin
// pages, which search engines should leave out.
export function pageMetadata({ title, description, path, image = SITE_IMAGE, noindex = false }) {
  const meta = {
    title,
    alternates: { canonical: path },
    openGraph: {
      type: 'website',
      locale: 'ko_KR',
      alternateLocale: 'en_US',
      siteName: SITE_NAME,
      url: path,
      title,
      images: [image],
    },
    twitter: { card: 'summary_large_image', title, images: [image.url] },
  }
  if (description) {
    meta.description = description
    meta.openGraph.description = description
    meta.twitter.description = description
  }
  if (noindex) meta.robots = { index: false, follow: true }
  return meta
}
