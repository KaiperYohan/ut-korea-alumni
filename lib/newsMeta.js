import { sql } from '@/lib/db'
import { readableArticle } from '@/lib/htmlText'

// An article as link previews, the sitemap and search engines may see it: only
// when it is published and approved. A draft, pending or rejected article gives
// null, so its headline, text and photo never leave the site.
export async function publicArticle(id) {
  const articleId = parseInt(id, 10)
  if (!Number.isInteger(articleId) || articleId <= 0) return null
  const { rows: [article] } = await sql`
    SELECT id, title, title_ko, content, content_ko, image_url
    FROM news
    WHERE id = ${articleId} AND published = true AND approval_status = 'approved'`
  return article ? readableArticle(article) : null
}

export function articleImage(article) {
  const url = String(article?.image_url || '').trim()
  return /^https?:\/\//i.test(url) ? url : null
}
