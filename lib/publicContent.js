import { sql } from '@/lib/db'
import { readableArticle } from '@/lib/htmlText'

// Public event and news lists, shared by the API routes and the pages that render
// them on the server. Rendering them on the server puts real items in the first
// HTML, which is what search engines and link previews read; before, the pages
// only had a "loading" placeholder until the browser fetched the lists.

// Round-trip through JSON so pages get the same shapes the API returns (dates as
// ISO strings), whichever path the rows came by.
const plain = (rows) => JSON.parse(JSON.stringify(rows))

// event_date is TEXT holding the admin form's datetime-local value
// ("2026-10-25T19:00"), Korean wall-clock time with no zone. Upcoming events are
// compared as text against the current time in Seoul in the same fixed-width
// format, which orders correctly and cannot fail on a cast.
export async function loadUpcomingEvents(limit) {
  const { rows } = await sql`
    SELECT e.*, m.name as creator_name,
      COALESCE(e.attendee_override, (SELECT COALESCE(SUM(1 + guest_count), 0) FROM event_rsvps WHERE event_id = e.id AND status = 'attending')::int) as attendee_count,
      (SELECT COALESCE(SUM(guest_count), 0) FROM event_rsvps WHERE event_id = e.id AND status = 'attending')::int as guest_total
    FROM events e
    LEFT JOIN members m ON e.created_by = m.id
    WHERE e.event_date >= to_char(NOW() AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD"T"HH24:MI')
    ORDER BY e.event_date ASC
    LIMIT ${Math.min(limit, 20)}
  `
  return plain(rows)
}

export async function loadAllEvents() {
  const { rows } = await sql`
    SELECT e.*, m.name as creator_name,
      COALESCE(e.attendee_override, (SELECT COALESCE(SUM(1 + guest_count), 0) FROM event_rsvps WHERE event_id = e.id AND status = 'attending')::int) as attendee_count,
      (SELECT COALESCE(SUM(guest_count), 0) FROM event_rsvps WHERE event_id = e.id AND status = 'attending')::int as guest_total
    FROM events e
    LEFT JOIN members m ON e.created_by = m.id
    ORDER BY e.event_date DESC
  `
  return plain(rows)
}

// The homepage shows three cards with at most one birthday post among them. The
// newest birthday plus the newest three other posts always contain the answer,
// so two small LIMIT queries suffice.
export async function loadHomepageNews() {
  const { rows } = await sql`
    (SELECT n.*, m.name as author_name, m.name_ko as author_name_ko,
            m.graduation_year as author_graduation_year, m.profile_image_url as author_profile_image_url
     FROM news n LEFT JOIN members m ON n.author_id = m.id
     WHERE n.published = true AND n.approval_status = 'approved' AND n.subcategory = 'birthday'
     ORDER BY n.created_at DESC, n.id DESC LIMIT 1)
    UNION ALL
    (SELECT n.*, m.name as author_name, m.name_ko as author_name_ko,
            m.graduation_year as author_graduation_year, m.profile_image_url as author_profile_image_url
     FROM news n LEFT JOIN members m ON n.author_id = m.id
     WHERE n.published = true AND n.approval_status = 'approved' AND n.subcategory IS DISTINCT FROM 'birthday'
     ORDER BY n.created_at DESC, n.id DESC LIMIT 3)
    ORDER BY created_at DESC, id DESC
    LIMIT 3
  `
  return plain(rows).map(readableArticle)
}

export async function loadNews(category, subcategory) {
  let result
  if (subcategory) {
    result = await sql`
      SELECT n.*, m.name as author_name, m.name_ko as author_name_ko,
             m.graduation_year as author_graduation_year, m.profile_image_url as author_profile_image_url
      FROM news n
      LEFT JOIN members m ON n.author_id = m.id
      WHERE n.published = true AND n.approval_status = 'approved'
        AND n.category = ${category} AND n.subcategory = ${subcategory}
      ORDER BY n.created_at DESC, n.id DESC
    `
  } else if (category === 'all') {
    result = await sql`
      SELECT n.*, m.name as author_name, m.name_ko as author_name_ko,
             m.graduation_year as author_graduation_year, m.profile_image_url as author_profile_image_url
      FROM news n
      LEFT JOIN members m ON n.author_id = m.id
      WHERE n.published = true AND n.approval_status = 'approved'
      ORDER BY n.created_at DESC, n.id DESC
    `
  } else {
    result = await sql`
      SELECT n.*, m.name as author_name, m.name_ko as author_name_ko,
             m.graduation_year as author_graduation_year, m.profile_image_url as author_profile_image_url
      FROM news n
      LEFT JOIN members m ON n.author_id = m.id
      WHERE n.published = true AND n.approval_status = 'approved'
        AND n.category = ${category}
      ORDER BY n.created_at DESC, n.id DESC
    `
  }
  return plain(result.rows).map(readableArticle)
}

// The author's profile photo illustrates birthday posts, where the author is the
// birthday member. Those photos were shared in the members-only directory, so
// they only go to signed-in viewers. Server-rendered pages are cached and served
// to everyone, so they always use this public form.
export function withoutMemberPhotos(articles) {
  return articles.map(({ author_profile_image_url, ...rest }) => rest)
}

// Lists show at most the first 200 characters of an article; sending the whole
// text in the page would make it much heavier for nothing.
export function forList(articles) {
  return articles.map(a => ({
    ...a,
    content: a.content ? a.content.slice(0, 220) : a.content,
    content_ko: a.content_ko ? a.content_ko.slice(0, 220) : a.content_ko,
  }))
}

// For pages: a failed query (database asleep, or no database in a preview build)
// must not break the page. null tells the page to fetch in the browser instead,
// as it did before.
export async function orNull(promise) {
  try {
    return await promise
  } catch (err) {
    console.warn('publicContent: falling back to browser fetch:', err.message)
    return null
  }
}
