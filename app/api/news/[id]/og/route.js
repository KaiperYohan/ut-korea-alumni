import { publicArticle, articleImage } from '@/lib/newsMeta'
import { ogCardResponse } from '@/lib/ogCard'

// The link-preview image for an article, made from its photo. Unpublished or
// unapproved articles get none.
export async function GET(request, { params }) {
  const { id } = await params
  const article = await publicArticle(id).catch(() => null)
  const image = articleImage(article)
  if (!image) return new Response('Not found', { status: 404 })
  return ogCardResponse(image, `Article ${article.id}`)
}
