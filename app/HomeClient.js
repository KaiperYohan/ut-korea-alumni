'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { useT, useLanguage } from './components/LanguageProvider'
import BirthdayArt from './components/BirthdayArt'
import NewsThumb from './components/NewsThumb'
import NextUp from './components/NextUp'

// Hero slides. Each has WebP copies in /public/hero at several widths so a phone
// downloads a ~100 KB file instead of the 2560px JPEG (~900 KB); `src` stays the
// JPEG as a fallback. Regenerate the WebP set whenever a slide image changes.
const HERO_IMAGES = [
  { src: '/grand-reunion.jpg', slug: 'grand-reunion', widths: [640, 1080, 1600, 2560] },
  { src: '/home2.jpg', slug: 'golf', widths: [640, 1080, 1600, 2560] },
  { src: '/home3.jpeg', slug: 'running', widths: [640, 1080, 1600, 2560] },
  { src: '/home4.jpg', slug: 'holdem', widths: [640, 1080, 1600, 2560] },
  { src: '/home5.jpg', slug: 'home5', widths: [640, 1080, 1280] },
]
// The hero fills the viewport width; the browser multiplies by pixel density.
const HERO_SIZES = '100vw'
const heroSrcSet = (slide) => slide.widths.map(w => `/hero/${slide.slug}-${w}.webp ${w}w`).join(', ')

// event_date is Korean wall-clock time with no zone ("2026-10-25T19:00"). Read
// it as Seoul time, so the date is the same on the server and in every browser.
// Parsed bare, it was read in the viewer's own zone, which put evening events a
// day late for anyone outside Korea.
const toKSTDate = (dateStr) => new Date((dateStr || '').slice(0, 16) + ':00+09:00')

// initialEvents and initialNews come from the server render (app/page.js), so
// they are in the first HTML. Each is null when the server could not load it;
// then the browser fetches it, as before. The news is the public version, with
// no member photos, so a signed-in viewer's browser fetches it again.
export default function HomeClient({ initialEvents = null, initialNews = null }) {
  const t = useT()
  const { locale } = useLanguage()
  const { data: session, status } = useSession()
  const [stats, setStats] = useState({ stat_members: '150+', stat_events: '50+', stat_years: '15+' })
  const [upcomingEvents, setUpcomingEvents] = useState(initialEvents || [])
  const [latestNews, setLatestNews] = useState(initialNews || [])
  const heroImages = HERO_IMAGES
  const [heroIdx, setHeroIdx] = useState(0)
  const [prevIdx, setPrevIdx] = useState(0)
  const goTo = (i) => { setPrevIdx(heroIdx); setHeroIdx((i + heroImages.length) % heroImages.length) }
  const goPrev = () => goTo(heroIdx - 1)
  const goNext = () => goTo(heroIdx + 1)

  // Warm only the slide after the one on screen, so it is ready when the
  // slideshow advances. Preloading all five on mount (~3 MB) made the first slide
  // compete with four images nobody was looking at yet, which on a phone pushed
  // the hero past five seconds. srcset/sizes let the browser pick the same
  // width it will use for the real <img>, so this warms the right file.
  useEffect(() => {
    const next = heroImages[(heroIdx + 1) % heroImages.length]
    const img = new Image()
    img.sizes = HERO_SIZES
    img.srcset = heroSrcSet(next)
    img.src = next.src
  }, [heroIdx])

  useEffect(() => {
    const timer = setInterval(() => {
      setHeroIdx(prev => {
        setPrevIdx(prev)
        return (prev + 1) % heroImages.length
      })
    }, 6000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    fetch('/api/settings').then(r => r.json()).then(d => {
      if (d.settings) {
        setStats(prev => ({
          stat_members: d.settings.stat_members || prev.stat_members,
          stat_events: d.settings.stat_events || prev.stat_events,
          stat_years: d.settings.stat_years || prev.stat_years,
        }))
      }
    }).catch(() => {})
    // Only the next three upcoming events — the homepage shows no more.
    if (!initialEvents) {
      fetch('/api/events?upcoming=3').then(r => r.json()).then(d => {
        const now = new Date()
        const upcoming = (d.events || []).filter(e => toKSTDate(e.event_date) >= now).sort((a, b) => toKSTDate(a.event_date) - toKSTDate(b.event_date)).slice(0, 3)
        setUpcomingEvents(upcoming)
      }).catch(() => {})
    }
  }, [])

  useEffect(() => {
    // Wait until we know whether the viewer is signed in; signed-out viewers
    // already have the server's list.
    if (status === 'loading') return
    if (initialNews && status !== 'authenticated') return
    // The server picks the three cards (at most one birthday); fetching every
    // article to choose three here cost ~290 KB on each homepage visit.
    fetch('/api/news?homepage=1').then(r => r.json()).then(d => {
      // Birthday posts are generated daily and outnumber real news, so on busy
      // days they filled every homepage slot. Show the newest one at most and
      // fill the rest with other news, still newest first.
      const picked = []
      let birthdays = 0
      for (const article of d.articles || []) {
        if (article.subcategory === 'birthday') {
          if (birthdays >= 1) continue
          birthdays++
        }
        picked.push(article)
        if (picked.length === 3) break
      }
      setLatestNews(picked)
    }).catch(() => {})
  }, [status])

  return (
    <>
      {/* Hero Section */}
      {/* On phones the hero content is taller than a short screen; centred, it spilled
          under the fixed header and banner at the top and under the stats card
          (-mt-16) at the bottom. The padding reserves both, so the section grows to
          fit instead. Desktop has the room and keeps its centring. */}
      <section className="relative min-h-[92vh] flex items-center justify-center overflow-hidden hero-texture pt-36 pb-28 md:pt-0 md:pb-0">
        {/* Background — rotating images */}
        <div className="absolute inset-0">
          {/* Previous image (behind) */}
          <img
            src={heroImages[prevIdx].src}
            srcSet={heroSrcSet(heroImages[prevIdx])}
            sizes={HERO_SIZES}
            alt=""
            className="absolute inset-0 w-full h-full object-cover"
          />
          {/* Current image (fades in on top). The first slide is the largest thing
              on the page, so it is fetched at high priority. */}
          <img
            key={heroIdx}
            src={heroImages[heroIdx].src}
            srcSet={heroSrcSet(heroImages[heroIdx])}
            sizes={HERO_SIZES}
            fetchPriority={heroIdx === 0 ? 'high' : 'auto'}
            alt=""
            className="absolute inset-0 w-full h-full object-cover animate-fade-in"
          />
          <div className="absolute inset-0 bg-charcoal/70" />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-charcoal via-transparent to-charcoal/40" />

        {/* Hero arrows — desktop only. On a phone the vertical middle of the hero is
            where the subtitle wraps, so these covered it; phones get the control row
            under the buttons instead. */}
        <button onClick={goPrev} className="hidden md:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/30 backdrop-blur-sm border border-white/20 items-center justify-center text-white/70 hover:text-white hover:bg-black/50 transition-all cursor-pointer" aria-label="Previous image">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7"/></svg>
        </button>
        <button onClick={goNext} className="hidden md:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/30 backdrop-blur-sm border border-white/20 items-center justify-center text-white/70 hover:text-white hover:bg-black/50 transition-all cursor-pointer" aria-label="Next image">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7"/></svg>
        </button>

        {/* Geometric accent shapes */}
        <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-burnt-orange/8 rounded-full blur-[120px] translate-x-1/3 -translate-y-1/3" />
        <div className="absolute bottom-0 left-0 w-[400px] h-[400px] bg-gold/6 rounded-full blur-[100px] -translate-x-1/4 translate-y-1/4" />

        {/* Diagonal stripe decoration */}
        <div className="absolute top-0 right-0 w-2 h-40 bg-burnt-orange/60 transform rotate-12 translate-x-20 translate-y-20" />
        <div className="absolute top-0 right-0 w-2 h-28 bg-gold/40 transform rotate-12 translate-x-28 translate-y-16" />

        <div className="relative z-10 max-w-4xl mx-auto px-5 text-center">
          {/* Badge */}
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/10 backdrop-blur-sm border border-white/15 mb-8 opacity-0 animate-fade-in-up">
            <img src="/favicon.png" alt="UT Longhorn" className="w-5 h-5 object-contain" />
            <span className="text-white/90 text-sm font-medium tracking-wide">{t('hero.badge')}</span>
          </div>

          {/* Title */}
          <h1 className="font-display text-5xl md:text-7xl lg:text-8xl font-bold text-white mb-6 tracking-tight opacity-0 animate-fade-in-up animate-delay-100">
            {t('hero.title')}
          </h1>

          {/* Burnt orange accent line */}
          <div className="w-20 h-1 bg-burnt-orange mx-auto mb-8 rounded-full opacity-0 animate-fade-in-up animate-delay-200" />

          {/* Subtitle */}
          <p className="text-lg md:text-xl text-white/70 max-w-2xl mx-auto mb-10 leading-relaxed font-body opacity-0 animate-fade-in-up animate-delay-200">
            {t('hero.subtitle')}
          </p>

          {/* CTA Buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 opacity-0 animate-fade-in-up animate-delay-300">
            <Link href={session ? "/news" : "/signup"} className="btn-primary text-base !py-3.5 !px-8 no-underline">
              {session ? t('news.viewAll') : t('hero.joinBtn')}
            </Link>
            <Link href="/events" className="btn-secondary !border-white/30 !text-white hover:!bg-white/10 hover:!text-white text-base !py-3.5 !px-8 no-underline">
              {t('hero.eventsBtn')}
            </Link>
          </div>

          {/* Slide controls on phones: in the flow under the buttons, where they
              cannot cover text. The dots also show which photo is up. */}
          <div className="md:hidden mt-8 flex items-center justify-center gap-4 opacity-0 animate-fade-in-up animate-delay-300">
            <button onClick={goPrev} className="w-9 h-9 rounded-full bg-black/30 backdrop-blur-sm border border-white/20 flex items-center justify-center text-white/80 cursor-pointer" aria-label="Previous image">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7"/></svg>
            </button>
            <div className="flex items-center gap-2">
              {heroImages.map((_, i) => (
                <button
                  key={i}
                  onClick={() => goTo(i)}
                  aria-label={`Show image ${i + 1}`}
                  aria-current={i === heroIdx ? 'true' : undefined}
                  className={`h-1.5 rounded-full transition-all cursor-pointer border-0 p-0 ${i === heroIdx ? 'w-5 bg-white' : 'w-1.5 bg-white/40'}`}
                />
              ))}
            </div>
            <button onClick={goNext} className="w-9 h-9 rounded-full bg-black/30 backdrop-blur-sm border border-white/20 flex items-center justify-center text-white/80 cursor-pointer" aria-label="Next image">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7"/></svg>
            </button>
          </div>
        </div>

        {/* Scroll indicator */}
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 animate-bounce">
          <svg className="w-5 h-5 text-white/30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
          </svg>
        </div>
      </section>

      {/* Stats Strip */}
      <section className="relative -mt-16 z-20 max-w-5xl mx-auto px-5">
        <div className="bg-white rounded-2xl shadow-xl border border-charcoal/5 p-8 md:p-10">
          <div className="grid grid-cols-3 gap-8 md:gap-12">
            <div className="text-center">
              <div className="font-display text-3xl md:text-4xl font-bold text-burnt-orange mb-1">{stats.stat_members}</div>
              <div className="text-sm text-charcoal-light font-medium">{t('stats.members')}</div>
            </div>
            <div className="text-center border-x border-charcoal/10">
              <div className="font-display text-3xl md:text-4xl font-bold text-burnt-orange mb-1">{stats.stat_events}</div>
              <div className="text-sm text-charcoal-light font-medium">{t('stats.events')}</div>
            </div>
            <div className="text-center">
              <div className="font-display text-3xl md:text-4xl font-bold text-burnt-orange mb-1">{stats.stat_years}</div>
              <div className="text-sm text-charcoal-light font-medium">{t('stats.years')}</div>
            </div>
          </div>
        </div>
      </section>

      {/* The signed-in member's own to-do list; renders nothing when logged out. */}
      <NextUp />

      {/* Upcoming Events Preview */}
      <section className="max-w-7xl mx-auto px-5 md:px-8 py-20 md:py-28">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-4">
          <div>
            <span className="badge mb-3 inline-block">{t('nav.events')}</span>
            <h2 className="section-heading">{t('events.title')}</h2>
            <p className="section-subheading">{t('events.subtitle')}</p>
          </div>
          <Link href="/events" className="text-burnt-orange font-semibold text-sm hover:text-burnt-dark transition-colors no-underline flex items-center gap-1.5 shrink-0">
            {t('events.viewAll')}
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7"/></svg>
          </Link>
        </div>

        {upcomingEvents.length === 0 ? (
          <div className="card p-12 text-center text-charcoal-light">{t('events.noEvents')}</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {upcomingEvents.map(event => {
              const d = toKSTDate(event.event_date)
              const month = d.toLocaleDateString('en-US', { month: 'short', timeZone: 'Asia/Seoul' }).toUpperCase()
              const day = d.toLocaleDateString('en-US', { day: 'numeric', timeZone: 'Asia/Seoul' })
              return (
                <Link key={event.id} href={`/events/${event.id}`} className="card overflow-hidden group cursor-pointer no-underline">
                  <div className="h-1.5 bg-gradient-to-r from-burnt-orange to-gold" />
                  <div className="p-6">
                    <div className="flex items-start gap-4">
                      <div className="shrink-0 w-14 text-center">
                        <div className="text-xs font-bold text-burnt-orange tracking-wider uppercase">{month}</div>
                        <div className="font-display text-2xl font-bold text-charcoal">{day}</div>
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-display text-lg font-semibold text-charcoal mt-0.5 group-hover:text-burnt-orange transition-colors">{event.title}</h3>
                        {event.title_ko && <p className="text-sm text-charcoal-light mt-0.5">{event.title_ko}</p>}
                        {(event.location || event.location_ko) && (
                          <div className="flex items-center gap-1.5 mt-3 text-xs text-charcoal-light">
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
                            {event.location_ko || event.location}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </section>

      {/* Divider */}
      <div className="max-w-7xl mx-auto px-5 md:px-8">
        <div className="h-px bg-gradient-to-r from-transparent via-charcoal/10 to-transparent" />
      </div>

      {/* Latest News Preview */}
      <section className="max-w-7xl mx-auto px-5 md:px-8 py-20 md:py-28">
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-4">
          <div>
            <span className="badge mb-3 inline-block">{t('nav.news')}</span>
            <h2 className="section-heading">{t('news.title')}</h2>
            <p className="section-subheading">{t('news.subtitle')}</p>
          </div>
          <Link href="/news" className="text-burnt-orange font-semibold text-sm hover:text-burnt-dark transition-colors no-underline flex items-center gap-1.5 shrink-0">
            {t('news.viewAll')}
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7"/></svg>
          </Link>
        </div>

        {latestNews.length === 0 ? (
          <div className="card p-12 text-center text-charcoal-light">{t('news.noNews')}</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {latestNews.map(article => {
              const dateStr = new Date(article.created_at).toLocaleDateString(locale === 'ko' ? 'ko-KR' : 'en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Seoul' })
              const title = locale === 'ko' ? (article.title_ko || article.title) : (article.title || article.title_ko)
              const subtitle = locale === 'ko' ? (article.title_ko && article.title) : (article.title && article.title_ko)
              const content = locale === 'ko' ? (article.content_ko || article.content) : (article.content || article.content_ko)
              const CardTag = article.external_url ? 'a' : Link
              const linkProps = article.external_url
                ? { href: article.external_url, target: '_blank', rel: 'noopener noreferrer' }
                : { href: `/news/${article.id}` }
              return (
                <CardTag key={article.id} {...linkProps} className="card overflow-hidden group cursor-pointer no-underline">
                  <div className="h-44 bg-gradient-to-br from-cream to-cream-light relative overflow-hidden">
                    {article.image_url ? (
                      <NewsThumb src={article.image_url} alt={title} sizes="(min-width: 768px) 400px, 100vw" />
                    ) : article.subcategory === 'birthday' ? (
                      <BirthdayArt
                        name={locale === 'ko' ? (article.author_name_ko || article.author_name) : article.author_name}
                        year={article.author_graduation_year}
                        photoUrl={article.author_profile_image_url}
                        locale={locale}
                      />
                    ) : (
                      <div className="absolute inset-0 diagonal-accent" />
                    )}
                    <div className="absolute bottom-3 left-4">
                      <span className="text-[0.65rem] font-semibold bg-white/90 text-charcoal-light px-2.5 py-1 rounded-full">{dateStr}</span>
                    </div>
                  </div>
                  <div className="p-5">
                    <h3 className="font-display text-base font-semibold text-charcoal group-hover:text-burnt-orange transition-colors leading-snug">{title}</h3>
                    {subtitle && <p className="text-sm text-charcoal-light mt-0.5 mb-2">{subtitle}</p>}
                    {content && <p className="text-sm text-charcoal-light/80 leading-relaxed line-clamp-2">{content}</p>}
                  </div>
                </CardTag>
              )
            })}
          </div>
        )}
      </section>

      {/* CTA Section */}
      <section className="relative overflow-hidden">
        <div className="bg-gradient-to-br from-burnt-orange to-burnt-dark py-20 md:py-24">
          {/* Decorative elements */}
          <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-white/5 rounded-full blur-[100px] translate-x-1/3 -translate-y-1/3" />
          <div className="absolute bottom-0 left-0 w-[300px] h-[300px] bg-burnt-deep/30 rounded-full blur-[80px] -translate-x-1/4 translate-y-1/4" />

          <div className="relative z-10 max-w-3xl mx-auto px-5 text-center">
            <img src="/favicon.png" alt="UT Longhorn" className="w-12 h-12 object-contain mx-auto mb-6 opacity-20" />
            <h2 className="font-display text-3xl md:text-4xl font-bold text-white mb-4">
              {t('hero.joinBtn')}
            </h2>
            <p className="text-white/80 text-lg mb-8 leading-relaxed">
              {t('hero.subtitle')}
            </p>
            <Link href={session ? "/events" : "/signup"} className="inline-flex items-center justify-center gap-2 px-8 py-3.5 bg-white text-burnt-orange font-semibold rounded-lg hover:bg-cream transition-all duration-200 hover:-translate-y-0.5 shadow-lg no-underline">
              {session ? t('hero.eventsBtn') : t('hero.joinBtn')}
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3"/></svg>
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}
