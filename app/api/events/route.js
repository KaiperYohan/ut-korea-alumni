import { sql } from '@/lib/db'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { canCreateEvent } from '@/lib/permissions'
import { cleanMaxGuests } from '@/lib/eventGuests'

export async function GET(request) {
  // ?upcoming=N returns only the next N upcoming events, soonest first — what the
  // homepage shows. Without it, every event is returned, as the events page and
  // admin expect.
  //
  // event_date is TEXT holding the admin form's datetime-local value
  // ("2026-10-25T19:00"), Korean wall-clock time with no zone. So it is compared
  // as text against the current time in Seoul rendered in the same fixed-width
  // format, which orders correctly and cannot fail on a cast the way comparing it
  // to NOW() directly would.
  const upcoming = parseInt(new URL(request.url).searchParams.get('upcoming') || '', 10)
  if (Number.isInteger(upcoming) && upcoming > 0) {
    const { rows: events } = await sql`
      SELECT e.*, m.name as creator_name,
        COALESCE(e.attendee_override, (SELECT COALESCE(SUM(1 + guest_count), 0) FROM event_rsvps WHERE event_id = e.id AND status = 'attending')::int) as attendee_count,
      (SELECT COALESCE(SUM(guest_count), 0) FROM event_rsvps WHERE event_id = e.id AND status = 'attending')::int as guest_total
      FROM events e
      LEFT JOIN members m ON e.created_by = m.id
      WHERE e.event_date >= to_char(NOW() AT TIME ZONE 'Asia/Seoul', 'YYYY-MM-DD"T"HH24:MI')
      ORDER BY e.event_date ASC
      LIMIT ${Math.min(upcoming, 20)}
    `
    return Response.json({ events })
  }

  const { rows: events } = await sql`
    SELECT e.*, m.name as creator_name,
      COALESCE(e.attendee_override, (SELECT COALESCE(SUM(1 + guest_count), 0) FROM event_rsvps WHERE event_id = e.id AND status = 'attending')::int) as attendee_count,
      (SELECT COALESCE(SUM(guest_count), 0) FROM event_rsvps WHERE event_id = e.id AND status = 'attending')::int as guest_total
    FROM events e
    LEFT JOIN members m ON e.created_by = m.id
    ORDER BY e.event_date DESC
  `
  return Response.json({ events })
}

export async function POST(request) {
  const session = await getServerSession(authOptions)
  if (!session) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Role-based, so the session value is enough — dues never gate event creation.
  if (!canCreateEvent({ membershipLevel: session.user.membershipLevel }, session.user.isAdmin)) {
    return Response.json({ error: 'Event creation requires Executive membership or Admin' }, { status: 403 })
  }

  const body = await request.json()
  const { title, titleKo, description, descriptionKo, eventDate, endDate, location, locationKo, imageUrl, maxAttendees, externalUrl, timeTba, locationTba, attendeeOverride, maxGuests } = body

  if (!title || !eventDate) {
    return Response.json({ error: 'Title and date are required' }, { status: 400 })
  }

  // Treat empty JSON arrays as null
  const cleanImageUrl = imageUrl && imageUrl !== '[]' ? imageUrl : null

  const { rows } = await sql`
    INSERT INTO events (title, title_ko, description, description_ko, event_date, end_date, location, location_ko, image_url, max_attendees, external_url, time_tba, location_tba, attendee_override, max_guests, created_by)
    VALUES (${title}, ${titleKo || null}, ${description || null}, ${descriptionKo || null}, ${eventDate}, ${endDate || null}, ${location || null}, ${locationKo || null}, ${cleanImageUrl}, ${maxAttendees ? parseInt(maxAttendees) : null}, ${externalUrl || null}, ${!!timeTba}, ${!!locationTba}, ${attendeeOverride ? parseInt(attendeeOverride) : null}, ${cleanMaxGuests(maxGuests)}, ${parseInt(session.user.id)})
    RETURNING *
  `

  return Response.json({ event: rows[0] })
}
