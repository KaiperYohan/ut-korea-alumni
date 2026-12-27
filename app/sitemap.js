import { sql } from '@/lib/db'

const siteUrl = 'https://www.utkorea.org'

// Rebuilt at most once an hour, so new events and articles reach search engines
// without a query on every crawl.
export const revalidate = 3600

const FIXED = [
  { path: '', changeFrequency: 'weekly', priority: 1 },
  { path: '/about', changeFrequency: 'monthly', priority: 0.8 },
  { path: '/events', changeFrequency: 'weekly', priority: 0.9 },
  { path: '/news', changeFrequency: 'weekly', priority: 0.9 },
  { path: '/members', changeFrequency: 'monthly', priority: 0.7 },
  { path: '/signup', changeFrequency: 'monthly', priority: 0.6 },
]

const when = (value) => {
  const d = value ? new Date(value) : null
  return d && !Number.isNaN(d.getTime()) ? d : undefined
}

export default async function sitemap() {
  const now = new Date()
  const pages = FIXED.map(({ path, ...rest }) => ({ url: `${siteUrl}${path}`, lastModified: now, ...rest }))

  // If the database can't be reached, the fixed pages are still listed.
  let events = []
  let articles = []
  try {
    ;[{ rows: events }, { rows: articles }] = await Promise.all([
      sql`SELECT id, created_at FROM events ORDER BY event_date DESC`,
      // Same rule as the public news list: published and approved only.
      sql`SELECT id, updated_at, created_at FROM news
          WHERE published = true AND approval_status = 'approved'
          ORDER BY created_at DESC`,
    ])
  } catch (error) {
    console.error('Sitemap query failed:', error.message)
  }

  return [
    ...pages,
    ...events.map(e => ({
      url: `${siteUrl}/events/${e.id}`,
      lastModified: when(e.created_at),
      changeFrequency: 'monthly',
      priority: 0.6,
    })),
    ...articles.map(a => ({
      url: `${siteUrl}/news/${a.id}`,
      lastModified: when(a.updated_at || a.created_at),
      changeFrequency: 'yearly',
      priority: 0.5,
    })),
  ]
}
