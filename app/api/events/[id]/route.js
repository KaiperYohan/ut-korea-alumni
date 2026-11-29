import { sql } from '@/lib/db'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { cleanMaxGuests } from '@/lib/eventGuests'

export async function GET(request, { params }) {
  const { id } = await params

  const { rows: events } = await sql`
    SELECT e.*, m.name as creator_name,
      COALESCE(e.attendee_override, (SELECT COALESCE(SUM(1 + guest_count), 0) FROM event_rsvps WHERE event_id = e.id AND status = 'attending')::int) as attendee_count,
      (SELECT COALESCE(SUM(guest_count), 0) FROM event_rsvps WHERE event_id = e.id AND status = 'attending')::int as guest_total
    FROM events e
    LEFT JOIN members m ON e.created_by = m.id
    WHERE e.id = ${parseInt(id)}
  `

  if (events.length === 0) {
    return Response.json({ error: 'Event not found' }, { status: 404 })
  }

  const { rows } = await sql`
    SELECT er.id, er.event_id, er.member_id, er.status, er.guest_count, er.guest_names, er.created_at,
           m.name, m.name_ko
    FROM event_rsvps er
    JOIN members m ON er.member_id = m.id
    WHERE er.event_id = ${parseInt(id)}
    ORDER BY er.created_at DESC
  `

  // Guest names are for the organisers and the member who wrote them; everyone
  // else sees only how many guests each person is bringing.
  const session = await getServerSession(authOptions)
  const canManage = Boolean(session?.user?.isAdmin || (session && String(events[0].created_by) === String(session.user.id)))
  const me = session?.user?.id ? String(session.user.id) : null
  const rsvps = rows.map(r => (canManage || String(r.member_id) === me ? r : { ...r, guest_names: null }))

  return Response.json({ event: events[0], rsvps, canManage })
}

export async function PUT(request, { params }) {
  const session = await getServerSession(authOptions)
  if (!session) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params

  const { rows: existing } = await sql`SELECT created_by FROM events WHERE id = ${parseInt(id)}`
  if (existing.length === 0) {
    return Response.json({ error: 'Event not found' }, { status: 404 })
  }

  const isAdmin = session.user.isAdmin
  const isCreator = String(existing[0].created_by) === String(session.user.id)
  if (!isAdmin && !isCreator) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await request.json()
  const { title, titleKo, description, descriptionKo, eventDate, endDate, location, locationKo, imageUrl, maxAttendees, externalUrl, timeTba, locationTba, attendeeOverride, maxGuests } = body

  const cleanImageUrl = imageUrl && imageUrl !== '[]' ? imageUrl : null

  await sql`
    UPDATE events SET
      title = ${title}, title_ko = ${titleKo || null},
      description = ${description || null}, description_ko = ${descriptionKo || null},
      event_date = ${eventDate}, end_date = ${endDate || null},
      location = ${location || null}, location_ko = ${locationKo || null},
      image_url = ${cleanImageUrl}, max_attendees = ${maxAttendees ? parseInt(maxAttendees) : null},
      external_url = ${externalUrl || null},
      time_tba = ${!!timeTba}, location_tba = ${!!locationTba},
      attendee_override = ${attendeeOverride ? parseInt(attendeeOverride) : null},
      max_guests = ${cleanMaxGuests(maxGuests)}
    WHERE id = ${parseInt(id)}
  `

  return Response.json({ success: true })
}

export async function DELETE(request, { params }) {
  const session = await getServerSession(authOptions)
  if (!session) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { id } = await params

  const { rows: existing } = await sql`SELECT created_by FROM events WHERE id = ${parseInt(id)}`
  if (existing.length === 0) {
    return Response.json({ error: 'Event not found' }, { status: 404 })
  }

  const isAdmin = session.user.isAdmin
  const isCreator = String(existing[0].created_by) === String(session.user.id)
  if (!isAdmin && !isCreator) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  await sql`DELETE FROM events WHERE id = ${parseInt(id)}`
  return Response.json({ success: true })
}
