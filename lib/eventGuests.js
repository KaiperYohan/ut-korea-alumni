// Guests on an event RSVP. A member who is attending may bring up to the event's
// max_guests (0 = members only); headcount is attending RSVPs plus their guests,
// and max_attendees caps that headcount, not just the number of RSVPs.

export const DEFAULT_MAX_GUESTS = 5
export const MAX_GUESTS_LIMIT = 20

// The admin form's "max guests per member" value. Blank means the default.
export function cleanMaxGuests(value) {
  if (value === '' || value === null || value === undefined) return DEFAULT_MAX_GUESTS
  const n = parseInt(value, 10)
  if (!Number.isFinite(n) || n < 0) return DEFAULT_MAX_GUESTS
  return Math.min(n, MAX_GUESTS_LIMIT)
}

// A member's requested guest count, kept within what the event allows.
export function clampGuests(value, maxGuests) {
  const n = parseInt(value, 10)
  if (!Number.isFinite(n) || n < 0) return 0
  return Math.min(n, Math.max(0, maxGuests ?? DEFAULT_MAX_GUESTS))
}

export function cleanGuestNames(value) {
  const s = String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 300)
  return s || null
}
