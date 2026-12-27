import HomeClient from './HomeClient'
import { SITE_IMAGE, SITE_NAME } from '@/lib/pageMeta'
import { loadUpcomingEvents, loadHomepageNews, withoutMemberPhotos, forList, orNull } from '@/lib/publicContent'

// Rendered on the server and cached for a minute, so the first HTML (what search
// engines and link previews read) has the upcoming events and latest news in it.
export const revalidate = 60

// The root layout's title and description stand; only the address is added.
export const metadata = {
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    locale: 'ko_KR',
    alternateLocale: 'en_US',
    siteName: SITE_NAME,
    url: '/',
    title: 'UT Austin Korea Alumni Association | 텍사스 대학교 오스틴 한국 동문회',
    description: 'Connecting University of Texas at Austin Longhorns in Korea. Join events, network, and stay connected with fellow alumni.',
    images: [SITE_IMAGE],
  },
}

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
