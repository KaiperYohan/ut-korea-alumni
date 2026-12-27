import { bilingual, pageMetadata } from '@/lib/pageMeta'

// The page itself is a client component, so its title and address are set here.
export const metadata = pageMetadata({
  title: bilingual('비밀번호 재설정', 'Reset Password'),
  path: '/reset-password',
  noindex: true,
})

export default function Layout({ children }) {
  return children
}
