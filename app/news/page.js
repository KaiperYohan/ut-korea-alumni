import NewsClient from './NewsClient'
import { DEFAULT_NEWS_CATEGORY } from '@/lib/newsDefaults'
import { loadNews, withoutMemberPhotos, forList, orNull } from '@/lib/publicContent'

// Rendered on the server and cached for a minute, so the first HTML (what search
// engines and link previews read) has the default tab's articles in it.
export const revalidate = 60

export default async function NewsPage() {
  const articles = await orNull(loadNews(DEFAULT_NEWS_CATEGORY, ''))
  return <NewsClient initialArticles={articles && forList(withoutMemberPhotos(articles))} />
}
