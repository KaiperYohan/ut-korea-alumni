'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { useLanguage } from './LanguageProvider'

// The signed-in member's own "Next up" list on the home page: events they are
// going to, dues still owed, promotions open to them, events they have not
// answered, and an unfinished profile. Built by /api/me/next-up.

const T = {
  en: {
    heading: 'Next up',
    hi: name => `Hi, ${name}`,
    caughtUp: "You're all caught up. See you at the next event!",
    going: 'You’re going',
    rsvp: 'Will you come?',
    dues: y => `Pay your ${y} dues`,
    duesLapsed: y => `Pay your ${y} dues to restore full membership`,
    duesSub: (amount, deadline) => `₩${amount.toLocaleString('en-US')} · due ${deadline}`,
    duesSubLapsed: amount => `₩${amount.toLocaleString('en-US')}`,
    promo: 'Event',
    promoSub: end => `Enter by ${end}`,
    profile: c => `Finish your profile (${c}%)`,
    profileSub: n => `${n} item${n === 1 ? '' : 's'} left — helps classmates find you`,
    today: 'Today', tomorrow: 'Tomorrow', inDays: n => `In ${n} days`,
    tba: 'Time TBA',
  },
  ko: {
    heading: '다음 일정',
    hi: name => `${name}님, 안녕하세요`,
    caughtUp: '지금은 할 일이 없어요. 다음 행사에서 만나요!',
    going: '참석 예정',
    rsvp: '참석하시나요?',
    dues: y => `${y}년도 회비 납부`,
    duesLapsed: y => `${y}년도 회비를 납부하고 정회원 혜택을 다시 받으세요`,
    duesSub: (amount, deadline) => `${amount.toLocaleString('ko-KR')}원 · ${deadline}까지`,
    duesSubLapsed: amount => `${amount.toLocaleString('ko-KR')}원`,
    promo: '이벤트',
    promoSub: end => `${end}까지 응모`,
    profile: c => `프로필 완성하기 (${c}%)`,
    profileSub: n => `${n}개 항목이 남았어요 — 동문들이 회원님을 찾기 쉬워져요`,
    today: '오늘', tomorrow: '내일', inDays: n => `${n}일 후`,
    tba: '시간 미정',
  },
}

const DAY = 86400000
const kstDay = d => Math.floor((d.getTime() + 9 * 3600000) / DAY)

// event_date is "YYYY-MM-DDTHH:mm" in Korean time.
function eventWhen(event, locale, s) {
  const d = new Date(`${String(event.event_date).slice(0, 16)}:00+09:00`)
  if (Number.isNaN(d.getTime())) return { date: '', countdown: '' }
  const loc = locale === 'ko' ? 'ko-KR' : 'en-US'
  const opts = { timeZone: 'Asia/Seoul' }
  const date = d.toLocaleDateString(loc, { ...opts, month: 'short', day: 'numeric', weekday: 'short' })
  const time = event.time_tba ? s.tba : d.toLocaleTimeString(loc, { ...opts, hour: 'numeric', minute: '2-digit' })
  const days = kstDay(d) - kstDay(new Date())
  const countdown = days <= 0 ? s.today : days === 1 ? s.tomorrow : days <= 14 ? s.inDays(days) : ''
  return { date: `${date} · ${time}`, countdown }
}

function shortDate(ymd, locale) {
  const d = new Date(`${ymd}T12:00:00+09:00`)
  return d.toLocaleDateString(locale === 'ko' ? 'ko-KR' : 'en-US', { timeZone: 'Asia/Seoul', month: 'short', day: 'numeric' })
}

const pick = (o, field, locale) => (locale === 'ko' ? o[`${field}_ko`] || o[field] : o[field] || o[`${field}_ko`]) || ''

const ICONS = {
  going: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',
  rsvp: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
  dues: 'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z',
  promo: 'M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V5.5A2.5 2.5 0 109.5 8H12zm-7 4h14M5 12a2 2 0 110-4h14a2 2 0 110 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7',
  profile: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
}
const TONES = {
  going: 'bg-green-50 text-green-700',
  rsvp: 'bg-sky-50 text-sky-700',
  dues: 'bg-burnt-orange/10 text-burnt-orange',
  promo: 'bg-amber-50 text-amber-700',
  profile: 'bg-charcoal/5 text-charcoal-light',
}

function row(item, locale, s) {
  switch (item.kind) {
    case 'going':
    case 'rsvp': {
      const { date, countdown } = eventWhen(item.event, locale, s)
      const place = item.event.location_tba ? '' : pick(item.event, 'location', locale)
      return {
        href: `/events/${item.event.id}`,
        tag: item.kind === 'going' ? s.going : s.rsvp,
        title: pick(item.event, 'title', locale),
        sub: [date, place].filter(Boolean).join(' · '),
        aside: countdown,
      }
    }
    case 'dues':
      return {
        href: '/dues',
        title: item.lapsed ? s.duesLapsed(item.duesYear) : s.dues(item.duesYear),
        sub: item.lapsed ? s.duesSubLapsed(item.amount) : s.duesSub(item.amount, shortDate(item.deadline, locale)),
      }
    case 'promo':
      return {
        href: `/promo/${item.promo.slug}`,
        tag: s.promo,
        title: pick(item.promo, 'title', locale),
        sub: s.promoSub(shortDate(item.promo.ends_on, locale)),
      }
    case 'profile':
      return { href: '/profile', title: s.profile(item.completion), sub: s.profileSub(item.missing) }
    default:
      return null
  }
}

export default function NextUp() {
  const { data: session, status } = useSession()
  const { locale } = useLanguage()
  const s = T[locale === 'ko' ? 'ko' : 'en']
  const [items, setItems] = useState(null)

  useEffect(() => {
    if (status !== 'authenticated') return
    let cancelled = false
    fetch('/api/me/next-up', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : { items: null }))
      .then(d => { if (!cancelled) setItems(d.items) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [status])

  if (status !== 'authenticated' || !items) return null

  const name = locale === 'ko' ? session.user.nameKo || session.user.name : session.user.name
  const rows = items.map(item => ({ item, r: row(item, locale, s) })).filter(x => x.r)

  return (
    <section className="max-w-5xl mx-auto px-5 mt-10 md:mt-14">
      <div className="bg-white rounded-2xl shadow-sm border border-charcoal/5 overflow-hidden">
        <div className="px-5 md:px-7 pt-5 pb-3 flex items-baseline justify-between gap-3">
          <h2 className="font-display text-xl font-bold text-charcoal">{s.heading}</h2>
          {name && <span className="text-sm text-charcoal-light truncate">{s.hi(name)}</span>}
        </div>
        {rows.length === 0 ? (
          <p className="px-5 md:px-7 pb-6 text-sm text-charcoal-light">{s.caughtUp}</p>
        ) : (
          <ul className="divide-y divide-charcoal/5">
            {rows.map(({ item, r }, i) => (
              <li key={i}>
                <Link href={r.href} className="flex items-center gap-4 px-5 md:px-7 py-3.5 no-underline group hover:bg-cream/60 transition-colors">
                  <span className={`shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${TONES[item.kind]}`}>
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={ICONS[item.kind]} />
                    </svg>
                  </span>
                  <span className="flex-1 min-w-0">
                    {r.tag && <span className="block text-[0.7rem] font-bold uppercase tracking-wide text-charcoal-light">{r.tag}</span>}
                    <span className="block font-semibold text-charcoal group-hover:text-burnt-orange transition-colors line-clamp-2">{r.title}</span>
                    {r.sub && <span className="block text-sm text-charcoal-light line-clamp-2">{r.sub}</span>}
                  </span>
                  {r.aside && <span className="shrink-0 text-xs font-semibold text-burnt-orange bg-burnt-orange/10 px-2 py-1 rounded-full">{r.aside}</span>}
                  <svg className="shrink-0 w-4 h-4 text-charcoal/30 group-hover:text-burnt-orange transition-colors" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
