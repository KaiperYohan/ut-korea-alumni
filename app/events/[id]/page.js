'use client'

import { useState, useEffect, use } from 'react'
import { useSession } from 'next-auth/react'
import Link from 'next/link'
import { useT, useLanguage } from '../../components/LanguageProvider'
import { linkify } from '@/lib/linkify'
import EventImage, { ImageLightbox } from '../../components/EventImage'

const GUEST_TEXT = {
  en: {
    count: (n, guests) => `${n} attending${guests > 0 ? ` (incl. ${guests} guest${guests === 1 ? '' : 's'})` : ''}`,
    cap: n => `limit ${n}`,
    maybe: 'Maybe',
    left: n => `${n} spot${n === 1 ? '' : 's'} left`,
    fullShort: 'This event is full',
    full: n => (n ? `Only ${n} spot${n === 1 ? '' : 's'} left — bring fewer guests.` : 'Sorry, this event is full.'),
    past: 'This event has already taken place.',
    failed: 'Could not save your RSVP. Please try again.',
    bringing: 'Bringing guests?',
    fewer: 'One fewer guest', more: 'One more guest',
    limit: n => `up to ${n}`,
    namesPlaceholder: 'Guest names (optional), e.g. spouse Jane Kim, friend',
    save: 'Save guests', saving: 'Saving…', saved: 'Saved ✓',
    youTotal: n => (n === 1 ? 'Just you' : `You + ${n - 1} = ${n} people`),
    organiser: 'Attendee list (organizers only)',
    summary: (m, gst, maybe) => `${m} member${m === 1 ? '' : 's'} + ${gst} guest${gst === 1 ? '' : 's'} = ${m + gst} people${maybe ? ` · ${maybe} maybe` : ''}`,
    csv: 'Download CSV',
    colName: 'Name', colStatus: 'RSVP', colGuests: 'Guests', colGuestNames: 'Guest names',
  },
  ko: {
    count: (n, guests) => `${n}명 참석${guests > 0 ? ` (동반 ${guests}명 포함)` : ''}`,
    cap: n => `정원 ${n}명`,
    maybe: '미정',
    left: n => `${n}자리 남음`,
    fullShort: '정원이 마감되었습니다',
    full: n => (n ? `${n}자리만 남았어요 — 동반 인원을 줄여 주세요.` : '죄송합니다, 정원이 마감되었습니다.'),
    past: '이미 지난 행사입니다.',
    failed: '저장하지 못했습니다. 다시 시도해 주세요.',
    bringing: '동반인이 있으신가요?',
    fewer: '동반인 한 명 줄이기', more: '동반인 한 명 늘리기',
    limit: n => `최대 ${n}명`,
    namesPlaceholder: '동반인 이름 (선택) 예: 배우자 김지은, 친구 1명',
    save: '동반인 저장', saving: '저장 중…', saved: '저장됨 ✓',
    youTotal: n => (n === 1 ? '본인 1명' : `본인 + 동반 ${n - 1}명 = 총 ${n}명`),
    organiser: '참석자 명단 (운영진 전용)',
    summary: (m, gst, maybe) => `회원 ${m}명 + 동반 ${gst}명 = 총 ${m + gst}명${maybe ? ` · 미정 ${maybe}명` : ''}`,
    csv: 'CSV 다운로드',
    colName: '이름', colStatus: '응답', colGuests: '동반', colGuestNames: '동반인 이름',
  },
}

export default function EventDetailPage({ params }) {
  const { id } = use(params)
  const t = useT()
  const { locale } = useLanguage()
  const { data: session } = useSession()
  const [event, setEvent] = useState(null)
  const [rsvps, setRsvps] = useState([])
  const [myRsvp, setMyRsvp] = useState(null)
  const [mine, setMine] = useState(null) // { status, guest_count, guest_names } as saved
  const [guests, setGuests] = useState(0)
  const [guestNames, setGuestNames] = useState('')
  const [canManage, setCanManage] = useState(false)
  const [rsvpError, setRsvpError] = useState('')
  const [saving, setSaving] = useState(false)
  const [savedNote, setSavedNote] = useState(false)
  const [loading, setLoading] = useState(true)
  const [activeImageIdx, setActiveImageIdx] = useState(0)
  const [lightboxIdx, setLightboxIdx] = useState(null)
  const g = GUEST_TEXT[locale === 'ko' ? 'ko' : 'en']

  const fetchEvent = async () => {
    const res = await fetch(`/api/events/${id}`, { cache: 'no-store' })
    const data = await res.json()
    setEvent(data.event)
    setRsvps(data.rsvps || [])
    setCanManage(Boolean(data.canManage))
    if (session?.user?.id) {
      const found = (data.rsvps || []).find(r => String(r.member_id) === String(session.user.id))
      setMyRsvp(found?.status || null)
      setMine(found || null)
      setGuests(found?.guest_count || 0)
      setGuestNames(found?.guest_names || '')
    }
    setLoading(false)
  }

  useEffect(() => { fetchEvent() }, [id, session])

  const postRsvp = async (status, guestCount, names) => {
    setRsvpError('')
    setSaving(true)
    try {
      const res = await fetch(`/api/events/${id}/rsvp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, guests: guestCount, guestNames: names }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setRsvpError(data.code === 'full' ? g.full(data.remaining) : data.code === 'past' ? g.past : (data.error || g.failed))
        return false
      }
      return true
    } finally {
      setSaving(false)
    }
  }

  const handleRsvp = async (status) => {
    if (!session || saving) return
    if (myRsvp === status) {
      // Cancel RSVP
      setRsvpError('')
      await fetch(`/api/events/${id}/rsvp`, { method: 'DELETE' })
      setMyRsvp(null)
    } else {
      // Keep any guests already entered when switching back to attending.
      const keep = status === 'attending' ? guests : 0
      if (!(await postRsvp(status, keep, guestNames))) return
      setMyRsvp(status)
    }
    fetchEvent()
  }

  const saveGuests = async () => {
    if (!(await postRsvp('attending', guests, guestNames))) return
    setSavedNote(true)
    setTimeout(() => setSavedNote(false), 2500)
    fetchEvent()
  }

  const downloadCsv = () => {
    const rows = [['Status', 'Name', 'Korean name', 'Guests', 'Guest names', 'Headcount', 'RSVP at']]
    for (const r of [...rsvps].sort((a, b) => a.status.localeCompare(b.status) || a.name.localeCompare(b.name))) {
      const count = r.status === 'attending' ? 1 + (r.guest_count || 0) : 0
      rows.push([r.status, r.name, r.name_ko || '', r.guest_count || 0, r.guest_names || '', count, String(r.created_at || '').slice(0, 16).replace('T', ' ')])
    }
    const csv = '﻿' + rows.map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `event-${id}-rsvps.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center pt-20 text-charcoal-light">{t('common.loading')}</div>
  }

  if (!event) {
    return <div className="min-h-screen flex items-center justify-center pt-20 text-charcoal-light">Event not found</div>
  }

  // event_date is stored as text "YYYY-MM-DDTHH:mm" in KST — append +09:00 to parse correctly
  const eventDate = new Date((event.event_date || '').slice(0, 16) + ':00+09:00')
  const isPast = eventDate < new Date()

  const attending = rsvps.filter(r => r.status === 'attending')
  const guestTotal = attending.reduce((n, r) => n + (r.guest_count || 0), 0)
  const headcount = event.attendee_count ?? attending.length + guestTotal
  const maxGuests = event.max_guests ?? 5
  // Spots left for me: the cap minus everyone else's headcount.
  const myCount = myRsvp === 'attending' ? 1 + (mine?.guest_count || 0) : 0
  const spotsLeft = event.max_attendees ? Math.max(0, event.max_attendees - (attending.length + guestTotal - myCount)) : null
  const guestLimit = spotsLeft === null ? maxGuests : Math.max(0, Math.min(maxGuests, spotsLeft - 1))
  const isFull = spotsLeft !== null && spotsLeft === 0 && myRsvp !== 'attending'
  const guestsDirty = myRsvp === 'attending' && (guests !== (mine?.guest_count || 0) || (guests > 0 && guestNames.trim() !== (mine?.guest_names || '')))
  const countLabel = g.count(headcount, event.attendee_override ? 0 : guestTotal)

  return (
    <div className="min-h-screen pt-24 pb-16 px-5 md:px-8">
      <div className="max-w-3xl mx-auto">
        {/* Back link */}
        <Link href="/events" className="inline-flex items-center gap-1.5 text-sm text-charcoal-light hover:text-burnt-orange transition-colors mb-6 no-underline">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7"/></svg>
          {t('common.back')}
        </Link>

        <div className="card overflow-hidden">
          {/* Event images */}
          {(() => {
            let images = []
            if (event.image_url) {
              try { const p = JSON.parse(event.image_url); images = Array.isArray(p) ? p : [event.image_url] } catch { images = [event.image_url] }
            }
            if (images.length === 0) return null
            const openLabel = locale === 'ko' ? '전체 보기' : 'View full image'
            const shown = images[activeImageIdx] ? activeImageIdx : 0
            const lightbox = <ImageLightbox images={images} index={lightboxIdx} onIndex={setLightboxIdx} onClose={() => setLightboxIdx(null)} closeLabel={locale === 'ko' ? '닫기' : 'Close'} />
            const main = <EventImage src={images[shown]} alt={event.title} className="w-full h-64 md:h-80" onOpen={() => setLightboxIdx(shown)} openLabel={openLabel} />
            if (images.length === 1) return <>{main}{lightbox}</>
            return (
              <div>
                {main}
                {lightbox}
                <div className="flex gap-1 p-2 bg-charcoal/5 overflow-x-auto">
                  {images.map((url, i) => (
                    <img key={i} src={url} alt={`${event.title} ${i + 1}`} className={`w-20 h-14 object-cover rounded cursor-pointer flex-shrink-0 transition-opacity ${i === activeImageIdx ? 'ring-2 ring-burnt-orange opacity-100' : 'opacity-60 hover:opacity-100'}`} onClick={() => setActiveImageIdx(i)} />
                  ))}
                </div>
              </div>
            )
          })()}

          {/* Date header */}
          <div className="bg-gradient-to-r from-burnt-orange to-burnt-dark p-6 md:p-8 text-white">
            <div className="text-sm font-semibold opacity-80 uppercase tracking-wider mb-1">
              {eventDate.toLocaleDateString(locale === 'ko' ? 'ko-KR' : 'en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Seoul' })}
            </div>
            <h1 className="font-display text-2xl md:text-3xl font-bold">
              {locale === 'ko' && event.title_ko ? event.title_ko : event.title}
            </h1>
            {locale === 'ko' && event.title_ko && (
              <p className="text-white/70 mt-1">{event.title}</p>
            )}
          </div>

          <div className="p-6 md:p-8">
            {/* Meta info */}
            <div className="flex flex-wrap gap-6 mb-8 text-sm text-charcoal-light">
              <div className="flex items-center gap-2">
                <svg className="w-5 h-5 text-burnt-orange" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                {event.time_tba
                  ? `${eventDate.toLocaleDateString(locale === 'ko' ? 'ko-KR' : 'en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Seoul' })} · TBA`
                  : `${eventDate.toLocaleDateString(locale === 'ko' ? 'ko-KR' : 'en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Seoul' })} · ${eventDate.toLocaleTimeString(locale === 'ko' ? 'ko-KR' : 'en-US', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' })} KST`}
              </div>
              {(event.location || event.location_ko || event.location_tba) && (
                <div className="flex items-center gap-2">
                  <svg className="w-5 h-5 text-burnt-orange" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/></svg>
                  {event.location_tba ? 'TBA' : (locale === 'ko' && event.location_ko ? event.location_ko : event.location)}
                </div>
              )}
              <div className="flex items-center gap-2">
                <svg className="w-5 h-5 text-burnt-orange" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
                {countLabel}
                {event.max_attendees && !isPast ? <span className="text-charcoal-light/80">· {g.cap(event.max_attendees)}</span> : null}
              </div>
            </div>

            {/* Description */}
            {(event.description || event.description_ko) && (
              <div className="prose prose-charcoal max-w-none mb-8">
                <p className="text-charcoal leading-relaxed whitespace-pre-wrap">
                  {linkify(locale === 'ko' && event.description_ko ? event.description_ko : event.description)}
                </p>
              </div>
            )}

            {/* External link */}
            {event.external_url && (
              <div className="mb-8">
                <a href={event.external_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-burnt-orange hover:text-burnt-dark font-semibold text-sm no-underline transition-colors">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"/></svg>
                  {locale === 'ko' ? '관련 링크 보기' : 'View Link'}
                </a>
              </div>
            )}

            {/* RSVP buttons */}
            {!isPast && session && (
              <div className="mb-8">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    onClick={() => handleRsvp('attending')}
                    disabled={saving || isFull}
                    className={`px-6 py-2.5 rounded-lg font-semibold text-sm transition-all cursor-pointer border-none disabled:cursor-not-allowed disabled:opacity-60 ${
                      myRsvp === 'attending'
                        ? 'bg-green-600 text-white'
                        : 'bg-charcoal/5 text-charcoal hover:bg-green-50 hover:text-green-700'
                    }`}
                  >
                    {myRsvp === 'attending' ? '✓ ' : ''}{t('events.attending')}
                  </button>
                  <button
                    onClick={() => handleRsvp('maybe')}
                    disabled={saving}
                    className={`px-6 py-2.5 rounded-lg font-semibold text-sm transition-all cursor-pointer border-none disabled:opacity-60 ${
                      myRsvp === 'maybe'
                        ? 'bg-amber-500 text-white'
                        : 'bg-charcoal/5 text-charcoal hover:bg-amber-50 hover:text-amber-700'
                    }`}
                  >
                    {g.maybe}
                  </button>
                  {spotsLeft !== null && myRsvp !== 'attending' && (
                    <span className={`text-sm font-medium ${isFull ? 'text-red-600' : 'text-charcoal-light'}`}>
                      {isFull ? g.fullShort : g.left(spotsLeft)}
                    </span>
                  )}
                </div>

                {/* Guests: only once the member has said they are coming. */}
                {myRsvp === 'attending' && maxGuests > 0 && (
                  <div className="mt-4 rounded-xl border border-charcoal/10 bg-cream-light/60 p-4">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <span className="text-sm font-semibold text-charcoal">{g.bringing}</span>
                      <div className="inline-flex items-center rounded-lg border border-charcoal/15 bg-white">
                        <button type="button" aria-label={g.fewer} onClick={() => setGuests(n => Math.max(0, n - 1))} disabled={guests <= 0}
                          className="w-10 h-10 text-lg text-charcoal disabled:text-charcoal/25 cursor-pointer disabled:cursor-default bg-transparent border-none">−</button>
                        <span className="w-10 text-center font-semibold text-charcoal tabular-nums" aria-live="polite">{guests}</span>
                        <button type="button" aria-label={g.more} onClick={() => setGuests(n => Math.min(guestLimit, n + 1))} disabled={guests >= guestLimit}
                          className="w-10 h-10 text-lg text-charcoal disabled:text-charcoal/25 cursor-pointer disabled:cursor-default bg-transparent border-none">+</button>
                      </div>
                      <span className="text-xs text-charcoal-light">{g.limit(guestLimit)}</span>
                    </div>
                    {guests > 0 && (
                      <input
                        type="text"
                        value={guestNames}
                        maxLength={300}
                        onChange={e => setGuestNames(e.target.value)}
                        placeholder={g.namesPlaceholder}
                        className="mt-3 w-full px-3 py-2.5 rounded-lg border border-charcoal/15 bg-white text-sm text-charcoal focus:outline-none focus:ring-2 focus:ring-burnt-orange/30 focus:border-burnt-orange"
                      />
                    )}
                    <div className="mt-3 flex items-center gap-3">
                      <button type="button" onClick={saveGuests} disabled={!guestsDirty || saving}
                        className="btn-primary text-sm !py-2 !px-4 disabled:opacity-50 disabled:cursor-not-allowed">
                        {saving ? g.saving : g.save}
                      </button>
                      {savedNote && <span className="text-sm text-green-700">{g.saved}</span>}
                      {!savedNote && !guestsDirty && <span className="text-sm text-charcoal-light">{g.youTotal(1 + (mine?.guest_count || 0))}</span>}
                    </div>
                  </div>
                )}

                {rsvpError && <p className="mt-3 text-sm text-red-600" role="alert">{rsvpError}</p>}
              </div>
            )}

            {/* Attendees list */}
            {rsvps.length > 0 && (
              <div>
                <h3 className="font-display text-lg font-semibold text-charcoal mb-4">{countLabel}</h3>
                <div className="flex flex-wrap gap-2">
                  {attending.map(r => (
                    <span key={r.id} className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-cream-light rounded-full text-sm text-charcoal">
                      <span className="w-5 h-5 rounded-full bg-burnt-orange/20 text-burnt-orange text-[0.6rem] font-bold flex items-center justify-center">
                        {r.name[0]}
                      </span>
                      {r.name}
                      {r.guest_count > 0 && <span className="text-xs font-semibold text-burnt-orange">+{r.guest_count}</span>}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Organiser view: who is coming, with guests, and a CSV. */}
            {canManage && rsvps.length > 0 && (
              <div className="mt-8 rounded-xl border border-charcoal/10 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-charcoal/[0.03]">
                  <div>
                    <h3 className="font-semibold text-charcoal text-sm">{g.organiser}</h3>
                    <p className="text-xs text-charcoal-light">{g.summary(attending.length, guestTotal, rsvps.filter(r => r.status === 'maybe').length)}</p>
                  </div>
                  <button type="button" onClick={downloadCsv} className="btn-secondary text-xs !py-1.5 !px-3">{g.csv}</button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-charcoal-light border-b border-charcoal/10">
                        <th className="px-4 py-2 font-medium">{g.colName}</th>
                        <th className="px-4 py-2 font-medium">{g.colStatus}</th>
                        <th className="px-4 py-2 font-medium text-right">{g.colGuests}</th>
                        <th className="px-4 py-2 font-medium">{g.colGuestNames}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...rsvps].sort((a, b) => a.status.localeCompare(b.status) || a.name.localeCompare(b.name)).map(r => (
                        <tr key={r.id} className="border-b border-charcoal/5 last:border-0">
                          <td className="px-4 py-2 text-charcoal whitespace-nowrap">{r.name}{r.name_ko ? <span className="text-charcoal-light"> ({r.name_ko})</span> : null}</td>
                          <td className="px-4 py-2 whitespace-nowrap">
                            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${r.status === 'attending' ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700'}`}>
                              {r.status === 'attending' ? t('events.attending') : g.maybe}
                            </span>
                          </td>
                          <td className="px-4 py-2 text-right tabular-nums text-charcoal">{r.guest_count || 0}</td>
                          <td className="px-4 py-2 text-charcoal-light">{r.guest_names || ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
