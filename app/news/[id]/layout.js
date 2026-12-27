import { publicArticle, articleImage } from '@/lib/newsMeta'
import { imageVersion } from '@/lib/eventMeta'
import { bilingual, pageMetadata, snippet, SITE_IMAGE } from '@/lib/pageMeta'

// The article page itself is a client component, so its title, address and link
// preview are set here: the article's own headline, opening text and photo instead
// of the site-wide card. Only published, approved articles get them.
export async function generateMetadata({ params }) {
  const { id } = await params
  let article
  try {
    article = await publicArticle(id)
  } catch (error) {
    console.error('Article metadata query failed:', error.message)
    return {}
  }
  if (!article) return { robots: { index: false } }

  const title = bilingual(article.title_ko, article.title) || 'News'
  const image = articleImage(article)
  return pageMetadata({
    title,
    description: snippet(article.content_ko || article.content),
    path: `/news/${article.id}`,
    image: image
      ? { url: `/api/news/${article.id}/og?v=${imageVersion(image)}`, width: 1200, height: 630, alt: title }
      : SITE_IMAGE,
  })
}

export default function ArticleLayout({ children }) {
  return children
}
