import { bilingual, pageMetadata } from '@/lib/pageMeta'

// The page itself is a client component, so its title and address are set here.
export const metadata = pageMetadata({
  title: bilingual('가입하기', 'Join Us'),
  description: 'UT Austin 한국 동문회에 가입하세요. Join the UT Austin Korea Alumni Association.',
  path: '/signup',
})

export default function Layout({ children }) {
  return children
}
