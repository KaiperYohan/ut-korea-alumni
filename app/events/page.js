import EventsClient from './EventsClient'
import { bilingual, pageMetadata } from '@/lib/pageMeta'
import { loadAllEvents, orNull } from '@/lib/publicContent'

// Rendered on the server and cached for a minute, so the first HTML (what search
// engines and link previews read) has the events in it.
export const revalidate = 60

export const metadata = pageMetadata({
  title: bilingual('행사', 'Events'),
  description: 'UT Austin 한국 동문회의 다가오는 행사와 지난 행사. Upcoming and past events of the UT Austin Korea Alumni Association.',
  path: '/events',
})

export default async function EventsPage() {
  const events = await orNull(loadAllEvents())
  // The list shows no descriptions; leave them out of the page.
  const initialEvents = events && events.map(({ description, description_ko, ...rest }) => rest)
  return <EventsClient initialEvents={initialEvents} />
}
