import { sql } from '@/lib/db'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { canCreateEvent } from '@/lib/permissions'
import { cleanMaxGuests } from '@/lib/eventGuests'
import { loadUpcomingEvents, loadAllEvents } from '@/lib/publicContent'

export async function GET(request) {
  // ?upcoming=N returns only the next N upcoming events, soonest first — what the
  // homepage shows. Without it, every event is returned, as the events page and
  // admin expect. The queries live in lib/publicContent.js, shared with the
  // pages that render these lists on the server.
  const upcoming = parseInt(new URL(request.url).searchParams.get('upcoming') || '', 10)
  if (Number.isInteger(upcoming) && upcoming > 0) {
    return Response.json({ events: await loadUpcomingEvents(upcoming) })
  }
  return Response.json({ events: await loadAllEvents() })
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
