import { sql } from '@/lib/db'
import { resolveImageUrl } from '@/lib/resolveUrl'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { canWritePost } from '@/lib/permissions'
import { memberEntitlement } from '@/lib/duesRecord'
import { loadHomepageNews, loadNews, withoutMemberPhotos } from '@/lib/publicContent'

export async function GET(request) {
  const { searchParams } = new URL(request.url)
  const category = searchParams.get('category') || 'utaka_news'
  const subcategory = searchParams.get('subcategory') || ''

  // The queries live in lib/publicContent.js, shared with the pages that render
  // these lists on the server. ?homepage=1 returns the homepage's three cards.
  const rows = searchParams.get('homepage') === '1'
    ? await loadHomepageNews()
    : await loadNews(category, subcategory)

  // Birthday posts are illustrated with the author's profile photo, which was
  // shared in the members-only directory; this endpoint is public, so the photo
  // only goes to signed-in viewers.
  const session = await getServerSession(authOptions)
  const articles = session ? rows : withoutMemberPhotos(rows)

  return Response.json({ articles })
}

export async function POST(request) {
  const session = await getServerSession(authOptions)
  if (!session) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json()
  let { title, titleKo, content, contentKo, imageUrl, published, category, subcategory, externalUrl } = body

  // Auto-scrape OG image from external URL if no image provided
  if (externalUrl && !imageUrl) {
    try {
      const res = await fetch(externalUrl, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(5000) })
      const html = await res.text()
      const ogMatch = html.match(/<meta[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["']/i)
        || html.match(/<meta[^>]*content=["']([^"']+)["'][^>]*property=["']og:image["']/i)
      // Resolved against the page it came from: a relative og:image would
      // otherwise point at our own domain.
      if (ogMatch) imageUrl = resolveImageUrl(ogMatch[1], res.url || externalUrl) || imageUrl
    } catch {}
  }

  if (!title || !content) {
    return Response.json({ error: 'Title and content are required' }, { status: 400 })
  }

  const isAdmin = session.user.isAdmin

  // Admin creating SXSK or UTAKA News articles
  if (category === 'sxsk' || category === 'utaka_news' || !category) {
    if (!isAdmin) {
      return Response.json({ error: 'Only admins can create SXSK/UTAKA News articles' }, { status: 403 })
    }
    const cat = category || 'sxsk'
    const { rows } = await sql`
      INSERT INTO news (title, title_ko, content, content_ko, author_id, image_url, published, category, external_url, approval_status)
      VALUES (${title}, ${titleKo || null}, ${content}, ${contentKo || null}, ${parseInt(session.user.id)}, ${imageUrl || null}, ${published || false}, ${cat}, ${externalUrl || null}, 'approved')
      RETURNING *
    `
    return Response.json({ article: rows[0] })
  }

  // Member submitting members_news or pr
  if (category === 'members_news' || category === 'pr') {
    if (!isAdmin && !canWritePost(await memberEntitlement(session.user.id))) {
      return Response.json({ error: 'Current membership dues required to submit posts' }, { status: 403 })
    }

    if (category === 'members_news' && !subcategory) {
      return Response.json({ error: 'Subcategory is required for Members News' }, { status: 400 })
    }

    const validSubcategories = ['marriage', 'birth', 'death', 'promotion', 'job_change', 'seeking_employment', 'hiring', 'interview', 'other']
    if (category === 'members_news' && !validSubcategories.includes(subcategory)) {
      return Response.json({ error: 'Invalid subcategory' }, { status: 400 })
    }

    // Admin posts are auto-approved, member posts need approval
    const approvalStatus = isAdmin ? 'approved' : 'pending'
    const isPublished = isAdmin ? true : false

    const { rows } = await sql`
      INSERT INTO news (title, title_ko, content, content_ko, author_id, image_url, published, category, subcategory, external_url, approval_status)
      VALUES (${title}, ${titleKo || null}, ${content}, ${contentKo || null}, ${parseInt(session.user.id)}, ${imageUrl || null}, ${isPublished}, ${category}, ${subcategory || null}, ${externalUrl || null}, ${approvalStatus})
      RETURNING *
    `
    return Response.json({ article: rows[0] })
  }

  return Response.json({ error: 'Invalid category' }, { status: 400 })
}
