import { bilingual, pageMetadata } from '@/lib/pageMeta'

// The page itself is a client component, so its title and address are set here.
export const metadata = pageMetadata({
  title: bilingual('로그인', 'Sign In'),
  path: '/login',
})

export default function Layout({ children }) {
  return children
}
