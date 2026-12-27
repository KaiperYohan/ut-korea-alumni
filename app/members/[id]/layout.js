import { bilingual, pageMetadata } from '@/lib/pageMeta'

// A member's profile is open to signed-in members only, so its title names no one
// and search engines are asked to leave it out. Without this layout the page would
// take /members as its address from the directory's layout.
export async function generateMetadata({ params }) {
  const { id } = await params
  return pageMetadata({
    title: bilingual('회원 프로필', 'Member Profile'),
    path: `/members/${encodeURIComponent(id)}`,
    noindex: true,
  })
}

export default function MemberLayout({ children }) {
  return children
}
