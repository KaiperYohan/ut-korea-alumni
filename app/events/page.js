import EventsClient from './EventsClient'
import { loadAllEvents, orNull } from '@/lib/publicContent'

// Rendered on the server and cached for a minute, so the first HTML (what search
// engines and link previews read) has the events in it.
export const revalidate = 60

export default async function EventsPage() {
  const events = await orNull(loadAllEvents())
  // The list shows no descriptions; leave them out of the page.
  const initialEvents = events && events.map(({ description, description_ko, ...rest }) => rest)
  return <EventsClient initialEvents={initialEvents} />
}
