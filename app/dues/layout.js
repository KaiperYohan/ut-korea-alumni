import { bilingual, pageMetadata } from '@/lib/pageMeta'

// The page itself is a client component, so its title and address are set here.
export const metadata = pageMetadata({
  title: bilingual('회비', 'Dues'),
  description: 'UT Austin 한국 동문회 연회비 안내. Annual dues for the UT Austin Korea Alumni Association.',
  path: '/dues',
})

export default function Layout({ children }) {
  return children
}
