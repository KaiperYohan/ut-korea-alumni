import { bilingual, pageMetadata } from '@/lib/pageMeta'

// The page itself is a client component, so its title and address are set here.
export const metadata = pageMetadata({
  title: bilingual('이메일 인증', 'Verify Email'),
  path: '/verify-email',
  noindex: true,
})

export default function Layout({ children }) {
  return children
}
