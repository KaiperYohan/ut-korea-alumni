import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { sql } from '@/lib/db'
import { memberDuesProfile } from '@/lib/duesRecord'
import { isVisitor } from '@/lib/permissions'
import { currentDuesYear, duesDeadline, inGracePeriod } from '@/lib/dues'
import { livePromotions, viewerOf } from '@/lib/promotionsDb'
import { audienceMatches } from '@/lib/promotions'
import { getProfileCompletion, getMissingFields } from '@/lib/profileCompletion'

// "Next up": the signed-in member's own short to-do list for the home page.
// Events they are going to, dues still owed, promotions they can still enter,
// events they have not answered, and an unfinished profile, in that order.
// Read live, so an RSVP or a payment shows up on the next page load.

const EVENT_FIELDS = (e) => ({
  id: e.id, title: e.title, title_ko: e.title_ko, event_date: e.event_date,
  time_tba: e.time_tba, location: e.location, location_ko: e.location_ko,
  location_tba: e.location_tba,
})

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session) return Response.json({ error: 'Unauthorized' }, { status: 401 })
  const memberId = parseInt(session.user.id, 10)

  try {
    const [{ rows: events }, { rows: [member] }, profile, promos, { rows: entries }] = await Promise.all([
      sql`
        SELECT e.id, e.title, e.title_ko, e.event_date, e.time_tba, e.location, e.location_ko,
               e.location_tba, r.status AS my_status
        FROM events e
        LEFT JOIN event_rsvps r ON r.event_id = e.id AND r.member_id = ${memberId}
        WHERE e.event_date >= to_char(NOW() AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD"T"HH24:MI')
        ORDER BY e.event_date ASC
        LIMIT 10`,
      sql`SELECT * FROM members WHERE id = ${memberId}`,
      memberDuesProfile(memberId),
      livePromotions(),
      sql`SELECT promotion_id FROM promotion_entries WHERE member_id = ${memberId}`,
    ])
    if (!member) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const items = []

    for (const e of events.filter(e => e.my_status === 'attending').slice(0, 3)) {
      items.push({ kind: 'going', event: EVENT_FIELDS(e) })
    }

    const visitor = isVisitor(profile)
    const duesYear = currentDuesYear()
    if (!visitor && !(profile.duesYearPaid >= duesYear)) {
      items.push({
        kind: 'dues',
        duesYear,
        amount: profile.expectedAmount,
        deadline: duesDeadline(duesYear),
        // Jan–Sep: the deadline has passed and benefits have lapsed.
        lapsed: !inGracePeriod(),
      })
    }

    const entered = new Set(entries.map(e => e.promotion_id))
    const viewer = viewerOf(session)
    for (const p of promos) {
      if (!p.entry_form || visitor || entered.has(p.id) || !audienceMatches(p.audience, viewer)) continue
      items.push({ kind: 'promo', promo: { slug: p.slug, title: p.title, title_ko: p.title_ko, ends_on: p.ends_on } })
    }

    for (const e of events.filter(e => !e.my_status).slice(0, 2)) {
      items.push({ kind: 'rsvp', event: EVENT_FIELDS(e) })
    }

    const completion = getProfileCompletion(member)
    // Visitors are not in the directory, so their profile is not worth nagging about.
    if (!visitor && completion < 70) {
      items.push({ kind: 'profile', completion, missing: getMissingFields(member).length })
    }

    return Response.json({ items: items.slice(0, 6) }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('Next up error:', error)
    return Response.json({ error: 'Could not load' }, { status: 500 })
  }
}
