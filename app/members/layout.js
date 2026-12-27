import { bilingual, pageMetadata } from '@/lib/pageMeta'

// The page itself is a client component, so its title and address are set here.
export const metadata = pageMetadata({
  title: bilingual('회원', 'Members'),
  description: 'UT Austin 한국 동문회 회원 명부. 정회원은 로그인 후 볼 수 있습니다. The member directory of the UT Austin Korea Alumni Association, open to members after signing in.',
  path: '/members',
})

export default function Layout({ children }) {
  return children
}
