import { bilingual, pageMetadata } from '@/lib/pageMeta'

// The page itself is a client component, so its title and address are set here.
export const metadata = pageMetadata({
  title: bilingual('소개', 'About'),
  description: 'UT Austin 한국 동문회의 인사말, 조직, 팀 활동, 역대 회장과 연락처. Greetings, organization, teams, past presidents and contact for the UT Austin Korea Alumni Association.',
  path: '/about',
})

export default function Layout({ children }) {
  return children
}
