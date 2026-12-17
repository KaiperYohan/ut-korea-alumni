import HomeClient from './HomeClient'
import { loadUpcomingEvents, loadHomepageNews, withoutMemberPhotos, forList, orNull } from '@/lib/publicContent'

// Rendered on the server and cached for a minute, so the first HTML (what search
// engines and link previews read) has the upcoming events and latest news in it.
export const revalidate = 60

export default async function Home() {
  const [events, news] = await Promise.all([
    orNull(loadUpcomingEvents(3)),
    orNull(loadHomepageNews()),
  ])
  return (
    <HomeClient
      initialEvents={events}
      initialNews={news && forList(withoutMemberPhotos(news))}
    />
  )
}
