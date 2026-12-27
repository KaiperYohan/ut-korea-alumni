import { bilingual, pageMetadata } from '@/lib/pageMeta'

// The page itself is a client component, so its title and address are set here.
export const metadata = pageMetadata({
  title: bilingual('글 작성', 'Submit Post'),
  path: '/submit',
  noindex: true,
})

export default function Layout({ children }) {
  return children
}
