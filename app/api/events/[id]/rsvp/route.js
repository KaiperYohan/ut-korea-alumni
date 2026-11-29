import { sql, withTransaction } from '@/lib/db'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { clampGuests, cleanGuestNames } from '@/lib/eventGuests'

const STATUSES = ['attending', 'maybe']

// RSVP, with the guests the member is bringing. Guests count only on an
// "attending" answer, and max_attendees caps members plus guests. The event row
// is locked while the headcount is checked, so two people taking the last spots
// at the same moment cannot both get in.
export async function POST(request, { params }) {
  const session = await getServerSession(authOptions)
  if (!session) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params
  const eventId = parseInt(id, 10)
  const memberId = parseInt(session.user.id, 10)
  const body = await request.json().catch(() => ({}))
  const status = body.status || 'attending'
  if (!STATUSES.includes(status)) {
    return Response.json({ error: 'Unknown RSVP status' }, { status: 400 })
  }

  const result = await withTransaction(async (tx) => {
    const { rows: [event] } = await tx`
      SELECT id, max_attendees, max_guests,
             event_date < to_char(NOW() AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD"T"HH24:MI') AS is_past
      FROM events WHERE id = ${eventId} FOR UPDATE`
    if (!event) return { status: 404, body: { error: 'Event not found' } }
    if (event.is_past) return { status: 400, body: { error: 'This event has already taken place.', code: 'past' } }

    const attending = status === 'attending'
    const guests = attending ? clampGuests(body.guests, event.max_guests) : 0
    const guestNames = guests > 0 ? cleanGuestNames(body.guestNames) : null

    if (attending && event.max_attendees) {
      const { rows: [{ taken, mine }] } = await tx`
        SELECT COALESCE(SUM(1 + guest_count) FILTER (WHERE member_id <> ${memberId}), 0)::int AS taken,
               COALESCE(SUM(1 + guest_count) FILTER (WHERE member_id = ${memberId}), 0)::int AS mine
        FROM event_rsvps
        WHERE event_id = ${eventId} AND status = 'attending'`
      const remaining = Math.max(0, event.max_attendees - taken)
      // Never refuse a change that does not add people (an admin may have lowered
      // the cap below the current headcount after people signed up).
      if (1 + guests > remaining && 1 + guests > mine) {
        return {
          status: 409,
          body: {
            error: remaining === 0 ? 'This event is full.' : `Only ${remaining} spot${remaining === 1 ? '' : 's'} left.`,
            code: 'full',
            remaining,
          },
        }
      }
    }

    const { rows: [rsvp] } = await tx`
      INSERT INTO event_rsvps (event_id, member_id, status, guest_count, guest_names)
      VALUES (${eventId}, ${memberId}, ${status}, ${guests}, ${guestNames})
      ON CONFLICT (event_id, member_id)
      DO UPDATE SET status = EXCLUDED.status, guest_count = EXCLUDED.guest_count, guest_names = EXCLUDED.guest_names
      RETURNING status, guest_count, guest_names`
    return { status: 200, body: { success: true, rsvp } }
  })

  return Response.json(result.body, { status: result.status })
}

export async function DELETE(request, { params }) {
  const session = await getServerSession(authOptions)
  if (!session) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params

  await sql`
    DELETE FROM event_rsvps
    WHERE event_id = ${parseInt(id)} AND member_id = ${parseInt(session.user.id)}
  `

  return Response.json({ success: true })
}
