'use client'

import { useState, useEffect, useMemo } from 'react'
import { useSession } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { useT } from '../components/LanguageProvider'
import { COMMITTEES, buildOrgSlots } from '@/lib/committees'
import MemberPicker, { sortMembers, matchesMember } from '../components/MemberPicker'
import PromotionsAdmin from '../components/PromotionsAdmin'
import DuesBankImport from '../components/DuesBankImport'
import DuesNoticesPanel from '../components/DuesNoticesPanel'
import { NOTICE_SETTING_PREFIX } from '@/lib/duesNoticeTemplate'
import { MEMBER_STATUSES, statusMeta } from '@/lib/memberStatus'
import { currentDuesYear, duesYearLabel, duesDeadline, duesLapseDate, selectableDuesYears, isDuesCurrent, paidThrough, formatKrw, duesRateSettingKey, DUES_RATE_TIERS, DUES_AMOUNT_KRW } from '@/lib/dues'

const duesTierLabel = (tier) => DUES_RATE_TIERS.find(t => t.key === tier)?.en || 'General Member'

export default function AdminPage() {
  const t = useT()
  const { data: session, status } = useSession()
  const router = useRouter()
  const [activeTab, setActiveTab] = useState('analytics')
  const [members, setMembers] = useState([])
  const [events, setEvents] = useState([])
  const [articles, setArticles] = useState([])
  const [submissions, setSubmissions] = useState([])
  const [loading, setLoading] = useState(true)
  const [orgSlots, setOrgSlots] = useState(() => buildOrgSlots([]))
  const [orgSaving, setOrgSaving] = useState(false)
  const [pastPresidents, setPastPresidents] = useState([])
  const [pastPresidentsSaving, setPastPresidentsSaving] = useState(false)
  const [teams, setTeams] = useState([])
  const [teamSavingId, setTeamSavingId] = useState(null)
  // Per-team search text for the team member checklist, keyed by team id.
  const [teamMemberQuery, setTeamMemberQuery] = useState({})
  // Members offered by every member picker. Memoized so the ~40 org chart pickers
  // share one list instead of re-filtering on every render.
  // Org chart, teams and past presidents are alumni roles, so visitors are not offered.
  const approvedMemberList = useMemo(() => members.filter(m => m.is_approved && m.membership_level !== 'visitor'), [members])
  const [newTeamName, setNewTeamName] = useState('')
  const [memberSearch, setMemberSearch] = useState('')
  const [siteSettings, setSiteSettings] = useState({ stat_members: '150+', stat_events: '50+', stat_years: '15+', notice: '', notice_ko: '', greeting_president: '', greeting_president_ko: '' })
  const [settingsSaving, setSettingsSaving] = useState(false)
  const [analytics, setAnalytics] = useState(null)
  const [analyticsLoading, setAnalyticsLoading] = useState(false)
  const [analyticsError, setAnalyticsError] = useState(null)

  // Dues state
  const [duesYear, setDuesYear] = useState(() => currentDuesYear())
  const [dues, setDues] = useState(null)
  const [duesLoading, setDuesLoading] = useState(false)
  const [duesError, setDuesError] = useState(null)
  const [duesSearch, setDuesSearch] = useState('')
  const [duesFilter, setDuesFilter] = useState('unpaid')
  const [recordingId, setRecordingId] = useState(null)

  // Event form state
  const [eventForm, setEventForm] = useState({ title: '', titleKo: '', description: '', descriptionKo: '', eventDate: '', location: '', locationKo: '', maxAttendees: '', externalUrl: '', timeTba: false, locationTba: false, attendeeOverride: '', maxGuests: '' })
  const [eventImageUrls, setEventImageUrls] = useState([])
  const [editingEvent, setEditingEvent] = useState(null)
  const [uploadingEventImage, setUploadingEventImage] = useState(false)

  const [translatingEvent, setTranslatingEvent] = useState(false)
  const [translatingNews, setTranslatingNews] = useState(false)

  // News form state
  const [newsForm, setNewsForm] = useState({ title: '', titleKo: '', content: '', contentKo: '', published: false, category: 'utaka_news', externalUrl: '' })
  const [editingNews, setEditingNews] = useState(null)

  useEffect(() => {
    if (status === 'unauthenticated') router.push('/login')
    if (status === 'authenticated' && !session?.user?.isAdmin) router.push('/')
  }, [status, session, router])

  const fetchAll = async () => {
    setLoading(true)
    const [membersRes, eventsRes, newsRes, subsRes, orgRes, settingsRes, ppRes, teamsRes] = await Promise.all([
      fetch('/api/admin/members'),
      fetch('/api/events'),
      fetch('/api/admin/news'),
      fetch('/api/admin/submissions'),
      fetch('/api/admin/org'),
      fetch('/api/admin/settings'),
      fetch('/api/admin/past-presidents'),
      fetch('/api/admin/teams'),
    ])
    const [membersData, eventsData, newsData, subsData, orgData, settingsData, ppData, teamsData] = await Promise.all([
      membersRes.json(),
      eventsRes.json(),
      newsRes.json(),
      subsRes.json(),
      orgRes.json(),
      settingsRes.json(),
      ppRes.json(),
      teamsRes.json(),
    ])
    setMembers(membersData.members || [])
    setEvents(eventsData.events || [])
    setArticles(newsData.articles || [])
    setSubmissions(subsData.submissions || [])
    setOrgSlots(buildOrgSlots(orgData.positions || []))
    setPastPresidents(ppData.pastPresidents || [])
    setTeams(teamsData.teams || [])
    if (settingsData.settings) {
      setSiteSettings(prev => ({ ...prev, ...settingsData.settings }))
    }
    setLoading(false)
  }

  useEffect(() => {
    if (status === 'authenticated' && session?.user?.isAdmin) {
      fetchAll()
      fetchAnalytics()
    }
  }, [status, session])

  const handleMemberAction = async (id, action, level) => {
    if (action === 'delete' && !confirm('Delete this member?')) return
    await fetch('/api/admin/members', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, action, level }),
    })
    fetchAll()
  }

  const handleMemberStatus = async (member, status) => {
    const next = MEMBER_STATUSES.find(o => o.value === status)
    if (!next) return
    // Statuses that revoke sign-in are hard to notice once applied, so confirm.
    if (!next.canLogin && !confirm(`Set ${member.name} to ${next.label}?

${next.description}`)) return
    await fetch('/api/admin/members', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: member.id, action: 'set_status', status }),
    })
    fetchAll()
  }

  const [recordForm, setRecordForm] = useState({ amount: DUES_AMOUNT_KRW, paidAt: '', note: '' })

  const fetchDues = async (year) => {
    const target = year ?? duesYear
    setDuesLoading(true)
    setDuesError(null)
    try {
      const res = await fetch(`/api/admin/dues?year=${target}`)
      const data = await res.json()
      if (res.ok) setDues(data)
      else setDuesError(data.error || 'Failed to load dues.')
    } catch {
      setDuesError('Failed to load dues.')
    }
    setDuesLoading(false)
  }

  const openRecord = (member) => {
    setRecordingId(member.id)
    setRecordForm({
      // Prefilled with the rate this member's position carries, not a flat figure.
      amount: member.expectedAmount ?? DUES_AMOUNT_KRW,
      paidAt: new Date().toISOString().slice(0, 10),
      note: '',
    })
  }

  const handleDeletePayment = async (member, payment) => {
    const detail = [
      payment.amount ? `${Number(payment.amount).toLocaleString()} KRW` : null,
      payment.paidAt ? new Date(payment.paidAt).toLocaleDateString() : null,
    ].filter(Boolean).join(' · ')
    if (!confirm(`Remove this ${duesYearLabel(duesYear)} payment for ${member.name}?\n\n${detail || 'No amount or date recorded'}\n\nIf it is their only payment for the year, they lose full member benefits.`)) return
    const res = await fetch(`/api/admin/dues?id=${payment.id}`, { method: 'DELETE' })
    if (res.ok) fetchDues()
    else alert('Failed to remove payment.')
  }

  const submitRecord = async (member) => {
    // Instalments and corrections are legitimate, so a second payment is allowed
    // rather than blocked — but it is worth a look before it goes in.
    if (member.payment_count > 0 &&
        !confirm(`${member.name} already has ${member.payment_count} payment(s) recorded for ${duesYearLabel(duesYear)}. Record another?`)) {
      return
    }
    const res = await fetch('/api/admin/dues', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        memberId: member.id,
        duesYear,
        amount: Number(recordForm.amount) || null,
        paidAt: recordForm.paidAt || null,
        note: recordForm.note || null,
      }),
    })
    if (res.ok) {
      setRecordingId(null)
      fetchDues()
    } else {
      const data = await res.json()
      alert(data.error || 'Failed to record payment.')
    }
  }

  const translateText = async (text, from, to) => {
    const res = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, from, to }),
    })
    if (!res.ok) return null
    const data = await res.json()
    return data.translated
  }

  const handleTranslateEvent = async (direction) => {
    setTranslatingEvent(true)
    try {
      if (direction === 'en-to-ko') {
        const [titleKo, descriptionKo, locationKo] = await Promise.all([
          eventForm.title ? translateText(eventForm.title, 'en', 'ko') : Promise.resolve(''),
          eventForm.description ? translateText(eventForm.description, 'en', 'ko') : Promise.resolve(''),
          eventForm.location ? translateText(eventForm.location, 'en', 'ko') : Promise.resolve(''),
        ])
        setEventForm(p => ({ ...p, titleKo: titleKo || p.titleKo, descriptionKo: descriptionKo || p.descriptionKo, locationKo: locationKo || p.locationKo }))
      } else {
        const [title, description, location] = await Promise.all([
          eventForm.titleKo ? translateText(eventForm.titleKo, 'ko', 'en') : Promise.resolve(''),
          eventForm.descriptionKo ? translateText(eventForm.descriptionKo, 'ko', 'en') : Promise.resolve(''),
          eventForm.locationKo ? translateText(eventForm.locationKo, 'ko', 'en') : Promise.resolve(''),
        ])
        setEventForm(p => ({ ...p, title: title || p.title, description: description || p.description, location: location || p.location }))
      }
    } catch { }
    setTranslatingEvent(false)
  }

  const handleTranslateNews = async (direction) => {
    setTranslatingNews(true)
    try {
      if (direction === 'en-to-ko') {
        const [titleKo, contentKo] = await Promise.all([
          newsForm.title ? translateText(newsForm.title, 'en', 'ko') : Promise.resolve(''),
          newsForm.content ? translateText(newsForm.content, 'en', 'ko') : Promise.resolve(''),
        ])
        setNewsForm(p => ({ ...p, titleKo: titleKo || p.titleKo, contentKo: contentKo || p.contentKo }))
      } else {
        const [title, content] = await Promise.all([
          newsForm.titleKo ? translateText(newsForm.titleKo, 'ko', 'en') : Promise.resolve(''),
          newsForm.contentKo ? translateText(newsForm.contentKo, 'ko', 'en') : Promise.resolve(''),
        ])
        setNewsForm(p => ({ ...p, title: title || p.title, content: content || p.content }))
      }
    } catch { }
    setTranslatingNews(false)
  }

  const handleEventSubmit = async (e) => {
    e.preventDefault()
    const url = editingEvent ? `/api/events/${editingEvent}` : '/api/events'
    const method = editingEvent ? 'PUT' : 'POST'
    // Store the datetime-local value as-is (YYYY-MM-DDTHH:mm), no timezone conversion
    const payload = { ...eventForm, imageUrl: JSON.stringify(eventImageUrls), eventDate: (eventForm.eventDate || '').slice(0, 16) }
    const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      alert(data.error || 'Failed to save event')
      return
    }
    setEventForm({ title: '', titleKo: '', description: '', descriptionKo: '', eventDate: '', location: '', locationKo: '', maxAttendees: '', externalUrl: '', timeTba: false, locationTba: false, attendeeOverride: '', maxGuests: '' })
    setEventImageUrls([])
    setEditingEvent(null)
    fetchAll()
  }

  const handleEditEvent = (event) => {
    setEditingEvent(event.id)
    setEventForm({
      title: event.title, titleKo: event.title_ko || '', description: event.description || '', descriptionKo: event.description_ko || '',
      eventDate: (event.event_date || '').slice(0, 16), location: event.location || '', locationKo: event.location_ko || '', maxAttendees: event.max_attendees || '',
      externalUrl: event.external_url || '',
      timeTba: event.time_tba || false, locationTba: event.location_tba || false,
      attendeeOverride: event.attendee_override || '',
      maxGuests: event.max_guests ?? '',
    })
    setEventImageUrls((() => { try { const p = JSON.parse(event.image_url); return Array.isArray(p) ? p : event.image_url ? [event.image_url] : [] } catch { return event.image_url ? [event.image_url] : [] } })())
    setTimeout(() => document.getElementById('event-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }

  const handleEventImageUpload = async (e) => {
    const files = Array.from(e.target.files || [])
    if (files.length === 0) return
    setUploadingEventImage(true)
    for (const file of files) {
      const formData = new FormData()
      formData.append('file', file)
      try {
        const res = await fetch('/api/events/image', { method: 'POST', body: formData })
        const data = await res.json()
        if (res.ok) {
          setEventImageUrls(prev => [...prev, data.url])
        }
      } catch {}
    }
    setUploadingEventImage(false)
    if (e.target) e.target.value = ''
  }

  const handleDeleteEvent = async (id) => {
    if (!confirm('Delete this event?')) return
    await fetch(`/api/events/${id}`, { method: 'DELETE' })
    fetchAll()
  }

  const handleNewsSubmit = async (e) => {
    e.preventDefault()
    const url = editingNews ? `/api/news/${editingNews}` : '/api/news'
    const method = editingNews ? 'PUT' : 'POST'
    await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newsForm) })
    setNewsForm({ title: '', titleKo: '', content: '', contentKo: '', published: false, category: 'utaka_news', externalUrl: '' })
    setEditingNews(null)
    fetchAll()
  }

  const handleEditNews = (article) => {
    setEditingNews(article.id)
    setNewsForm({
      title: article.title, titleKo: article.title_ko || '', content: article.content, contentKo: article.content_ko || '',
      published: article.published, category: article.category || 'utaka_news', externalUrl: article.external_url || '',
    })
    setTimeout(() => document.getElementById('news-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
  }

  const handleSubmissionAction = async (id, action) => {
    await fetch(`/api/admin/submissions/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    })
    fetchAll()
  }

  const [scraping, setScraping] = useState(false)
  const [scrapeResult, setScrapeResult] = useState(null)

  const handleScrape = async () => {
    setScraping(true)
    setScrapeResult(null)
    try {
      const res = await fetch('/api/admin/scrape-news', { method: 'POST' })
      const data = await res.json()
      if (res.ok) {
        const warnMsg = data.warning ? ` Warning: ${data.warning}` : ''
        setScrapeResult(`Imported ${data.imported} articles, skipped ${data.skipped} duplicates.${warnMsg}`)
        fetchAll()
      } else {
        setScrapeResult(`Error: ${data.error}`)
      }
    } catch {
      setScrapeResult('Failed to sync.')
    }
    setScraping(false)
  }

  const handleClearAndResync = async () => {
    if (!confirm('This will delete all scraped SXSK articles and re-import them. Continue?')) return
    setScraping(true)
    setScrapeResult(null)
    try {
      // One request: the articles are fetched before anything is deleted, and
      // the clear and re-import share a transaction. A failure here leaves the
      // existing articles untouched rather than wiping them.
      const res = await fetch('/api/admin/scrape-news?mode=replace', { method: 'POST' })
      const data = await res.json()
      if (res.ok) {
        // Backfill OG images for newly imported articles
        const imgRes = await fetch('/api/news/backfill-images', { method: 'POST' })
        const imgData = await imgRes.json()
        const imgMsg = imgRes.ok ? ` Backfilled ${imgData.updated}/${imgData.total} images.` : ''
        const warnMsg = data.warning ? `\n\nWarning: ${data.warning}` : ''
        const pairInfo = data.pairs ? `\n\nPairs:\n${data.pairs.map(p => `EN: ${p.en || '—'} | KO: ${p.ko || '—'}`).join('\n')}` : ''
        setScrapeResult(`Cleared ${data.deleted} old articles. Re-imported ${data.imported} articles.${imgMsg}${warnMsg}${pairInfo}`)
        fetchAll()
      } else {
        setScrapeResult(`Nothing was deleted — import failed: ${data.error}`)
      }
    } catch {
      setScrapeResult('Failed to clear & re-sync.')
    }
    setScraping(false)
  }

  const handleDeleteNews = async (id) => {
    if (!confirm('Delete this article?')) return
    await fetch(`/api/news/${id}`, { method: 'DELETE' })
    fetchAll()
  }

  // Slot helpers — orgSlots holds one array of member ids per committee/role,
  // seeded from saved positions and grown/shrunk by the admin.
  const roleSlots = (committeeKey, role) => orgSlots[committeeKey]?.[role] ?? []

  const setRoleSlots = (committeeKey, role, next) => {
    setOrgSlots(prev => ({
      ...prev,
      [committeeKey]: { ...(prev[committeeKey] || {}), [role]: next },
    }))
  }

  const setSlotMember = (committeeKey, role, index, memberId) => {
    const next = [...roleSlots(committeeKey, role)]
    next[index] = memberId
    setRoleSlots(committeeKey, role, next)
  }

  const addSlot = (committeeKey, role) => {
    setRoleSlots(committeeKey, role, [...roleSlots(committeeKey, role), ''])
  }

  const removeSlot = (committeeKey, role, index) => {
    setRoleSlots(committeeKey, role, roleSlots(committeeKey, role).filter((_, i) => i !== index))
  }

  const handleOrgSave = async () => {
    setOrgSaving(true)
    const positions = []
    let sortOrder = 0
    for (const committee of COMMITTEES) {
      for (const roleInfo of committee.roles) {
        for (const memberId of roleSlots(committee.key, roleInfo.role)) {
          positions.push({
            committee: committee.key,
            role: roleInfo.role,
            member_id: memberId || null,
            sort_order: sortOrder++,
          })
        }
      }
    }
    await fetch('/api/admin/org', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ positions }),
    })
    await fetchAll()
    setOrgSaving(false)
  }

  const handlePastPresidentsSave = async () => {
    setPastPresidentsSaving(true)
    await fetch('/api/admin/past-presidents', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pastPresidents }),
    })
    await fetchAll()
    setPastPresidentsSaving(false)
  }

  const updatePastPresident = (idx, field, value) => {
    setPastPresidents(prev => prev.map((pp, i) => i === idx ? { ...pp, [field]: value } : pp))
  }

  const addPastPresident = () => {
    setPastPresidents(prev => [...prev, { id: `new-${Date.now()}`, member_id: '', term_start: '', term_end: '' }])
  }

  const removePastPresident = (idx) => {
    setPastPresidents(prev => prev.filter((_, i) => i !== idx))
  }

  const updateTeam = (id, field, value) => {
    setTeams(prev => prev.map(t => t.id === id ? { ...t, [field]: value } : t))
  }

  const toggleTeamMember = (teamId, memberId, checked) => {
    setTeams(prev => prev.map(t => {
      if (t.id !== teamId) return t
      const ids = t.member_ids || []
      const next = checked
        ? [...ids, memberId].filter((v, i, a) => a.indexOf(v) === i)
        : ids.filter(id => id !== memberId)
      return { ...t, member_ids: next }
    }))
  }

  const handleTeamSave = async (team) => {
    setTeamSavingId(team.id)
    await fetch('/api/admin/teams', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: team.id,
        name_en: team.name_en,
        name_ko: team.name_ko,
        description_en: team.description_en,
        description_ko: team.description_ko,
        leader_label_en: team.leader_label_en,
        leader_label_ko: team.leader_label_ko,
        sort_order: team.sort_order,
        leader_member_id: team.leader_member_id || null,
        member_ids: team.member_ids || [],
      }),
    })
    await fetchAll()
    setTeamSavingId(null)
  }

  const handleTeamDelete = async (id) => {
    if (!confirm('Delete this team and all its assignments?')) return
    await fetch(`/api/admin/teams?id=${id}`, { method: 'DELETE' })
    await fetchAll()
  }

  const handleTeamCreate = async () => {
    const name = newTeamName.trim()
    if (!name) return
    await fetch('/api/admin/teams', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name_en: name, leader_label_en: 'Leader' }),
    })
    setNewTeamName('')
    await fetchAll()
  }

  const fetchAnalytics = async () => {
    setAnalyticsLoading(true)
    setAnalyticsError(null)
    try {
      const res = await fetch('/api/admin/analytics')
      const data = await res.json()
      if (data.error) {
        setAnalyticsError(data.error)
        setAnalytics(null)
      } else {
        setAnalytics(data)
      }
    } catch (e) {
      setAnalyticsError(e.message)
      setAnalytics(null)
    }
    setAnalyticsLoading(false)
  }

  const handleSettingsSave = async () => {
    setSettingsSaving(true)
    await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      // Email wording is edited in the Dues tab and saved from there. Sending the copy
      // loaded with this page would overwrite those edits with stale text.
      body: JSON.stringify({ settings: Object.fromEntries(Object.entries(siteSettings).filter(([k]) => !k.startsWith(NOTICE_SETTING_PREFIX))) }),
    })
    // Dues rates live in these settings, and the Dues tab caches amounts computed
    // from them. Drop that copy so the next visit shows the rates just saved.
    setDues(null)
    setSettingsSaving(false)
  }

  if (status === 'loading' || loading) {
    return <div className="min-h-screen flex items-center justify-center pt-20 text-charcoal-light">Loading...</div>
  }

  if (!session?.user?.isAdmin) return null

  const pendingCount = members.filter(m => statusMeta(m.status, m.is_approved).value === 'pending').length
  const executiveCount = members.filter(m => m.membership_level === 'executive').length
  // Full is derived from the dues ledger now, not stored, so this counts members
  // whose dues are current. Executives and visitors are counted separately.
  const alumniNonExec = members.filter(m => m.membership_level !== 'executive' && m.membership_level !== 'visitor')
  const fullCount = alumniNonExec.filter(m => isDuesCurrent(m.dues_year_paid)).length
  const generalCount = alumniNonExec.filter(m => !isDuesCurrent(m.dues_year_paid)).length
  const visitorCount = members.filter(m => m.membership_level === 'visitor').length
  const inputClass = "w-full px-3 py-2 rounded-lg border border-charcoal/15 bg-white text-charcoal text-sm focus:outline-none focus:ring-2 focus:ring-burnt-orange/30 focus:border-burnt-orange"

  const pendingSubmissions = submissions.length

  const tabs = [
    { id: 'analytics', label: 'Dashboard' },
    { id: 'members', label: `Members ${pendingCount > 0 ? `(${pendingCount})` : ''}` },
    { id: 'dues', label: 'Dues' },
    { id: 'submissions', label: `Submissions ${pendingSubmissions > 0 ? `(${pendingSubmissions})` : ''}` },
    { id: 'events', label: 'Events' },
    { id: 'promotions', label: 'Promotions' },
    { id: 'news', label: 'News/SXSK' },
    { id: 'org', label: 'Organization' },
    { id: 'settings', label: 'Settings' },
  ]

  return (
    <div className="min-h-screen pt-24 pb-16 px-5 md:px-8">
      <div className="max-w-6xl mx-auto">
        <h1 className="section-heading mb-6">Admin Panel</h1>

        {/* Tabs */}
        <div className="flex gap-1 mb-8 border-b border-charcoal/10 overflow-x-auto">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id)
                if (tab.id === 'analytics' && !analytics && !analyticsLoading) fetchAnalytics()
                // Reload on every visit, not just the first: rates edited in Settings,
                // or payments recorded elsewhere, would otherwise stay stale until a
                // full page refresh.
                if (tab.id === 'dues' && !duesLoading) fetchDues()
              }}
              className={`px-5 py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer bg-transparent border-t-0 border-x-0 ${
                activeTab === tab.id
                  ? 'border-burnt-orange text-burnt-orange'
                  : 'border-transparent text-charcoal-light hover:text-charcoal'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Dues Tab */}
        {activeTab === 'dues' && (() => {
          const q = duesSearch.trim().toLowerCase()
          const all = dues?.members || []
          const matches = all.filter(m => {
            if (duesFilter === 'paid' && !m.payment_count) return false
            if (duesFilter === 'unpaid' && m.payment_count) return false
            if (!q) return true
            return [m.name, m.name_ko, m.email, String(m.graduation_year || '')]
              .some(v => (v || '').toLowerCase().includes(q))
          })
          const isOpenYear = duesYear === dues?.currentDuesYear
          return (
            <div className="space-y-4">
              <DuesNoticesPanel />
              <DuesBankImport members={approvedMemberList} onRecorded={() => fetchDues()} />
              <div className="card p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-charcoal">
                      Dues {duesYearLabel(duesYear)}
                    </h2>
                    <p className="text-xs text-charcoal-light mt-1">
                      Covers Oct 1 {duesYear} – Sep 30 {duesYear + 1}. Due {duesDeadline(duesYear)}; unpaid members
                      lapse to general benefits on {duesLapseDate(duesYear)}.
                    </p>
                  </div>
                  <select
                    value={duesYear}
                    onChange={(e) => { const y = Number(e.target.value); setDuesYear(y); fetchDues(y) }}
                    className="px-3 py-2 text-sm rounded-lg border border-charcoal/15 bg-white text-charcoal cursor-pointer"
                  >
                    {selectableDuesYears().map(y => (
                      <option key={y} value={y}>{duesYearLabel(y)}{y === currentDuesYear() ? ' (open)' : ''}</option>
                    ))}
                  </select>
                </div>

                {duesLoading && <p className="text-sm text-charcoal-light py-4">Loading dues…</p>}
                {duesError && <p className="text-sm text-red-700 py-4">{duesError}</p>}

                {dues && !duesLoading && (
                  <>
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-5">
                      {[
                        { label: 'Billable', value: dues.summary.billable, tone: 'text-charcoal' },
                        { label: 'Paid', value: dues.summary.paid, tone: 'text-green-700' },
                        { label: 'Unpaid', value: dues.summary.unpaid, tone: 'text-amber-600' },
                        { label: 'Collected', value: `${dues.summary.collected.toLocaleString()} KRW`, tone: 'text-green-700' },
                        { label: 'Expected', value: `${(dues.summary.expected || 0).toLocaleString()} KRW`, tone: 'text-charcoal-light' },
                      ].map(s => (
                        <div key={s.label} className="p-3 rounded-xl bg-cream-light/50">
                          <p className="text-[0.65rem] uppercase tracking-wide text-charcoal-light font-medium">{s.label}</p>
                          <p className={`font-display font-bold ${s.tone}`}>{s.value}</p>
                        </div>
                      ))}
                    </div>

                    {!isOpenYear && (
                      <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-4">
                        Viewing a year other than the open one ({duesYearLabel(dues.currentDuesYear)}).
                      </p>
                    )}

                    <div className="flex flex-col sm:flex-row gap-2 mb-4">
                      <input
                        type="text"
                        value={duesSearch}
                        onChange={(e) => setDuesSearch(e.target.value)}
                        placeholder="Search name, email, or class year…"
                        className="flex-1 px-3 py-2 text-sm rounded-lg border border-charcoal/15"
                      />
                      <div className="flex gap-1">
                        {['unpaid', 'paid', 'all'].map(f => (
                          <button
                            key={f}
                            onClick={() => setDuesFilter(f)}
                            className={`px-3 py-2 text-xs font-semibold rounded-lg cursor-pointer border-none capitalize ${
                              duesFilter === f ? 'bg-burnt-orange text-white' : 'bg-charcoal/10 text-charcoal'
                            }`}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    </div>

                    <p className="text-xs text-charcoal-light mb-2">{matches.length} shown</p>

                    <div className="space-y-2">
                      {matches.length === 0 && (
                        <p className="text-sm text-charcoal-light py-6 text-center">No members match.</p>
                      )}
                      {matches.map(m => (
                        <div key={m.id} className="border border-charcoal/10 rounded-xl p-3">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-semibold text-charcoal text-sm">{m.name}</span>
                                {m.name_ko && <span className="text-xs text-charcoal-light">({m.name_ko})</span>}
                                {m.membership_level === 'executive' && (
                                  <span className="text-[0.6rem] font-bold bg-purple-100 text-purple-800 px-1.5 py-0.5 rounded uppercase">Exec</span>
                                )}
                                {m.payment_count > 0 ? (
                                  <span className="text-[0.6rem] font-bold bg-green-100 text-green-800 px-1.5 py-0.5 rounded uppercase">
                                    Paid{m.payment_count > 1 ? ` ×${m.payment_count}` : ''}
                                  </span>
                                ) : (
                                  <span className="text-[0.6rem] font-bold bg-amber-200 text-amber-800 px-1.5 py-0.5 rounded uppercase">Unpaid</span>
                                )}
                              </div>
                              <p className="text-xs text-charcoal-light truncate">
                                {m.email}
                                {m.payment_count > 0 && ` · ${Number(m.paid_total).toLocaleString()} KRW`}
                                {m.last_paid_at && ` · ${new Date(m.last_paid_at).toLocaleDateString()}`}
                                {!m.payment_count && m.latest_dues_year && ` · last paid ${duesYearLabel(m.latest_dues_year)}`}
                              </p>
                              <p className="text-xs mt-0.5">
                                <span className="text-charcoal-light">Rate: </span>
                                <span className="font-medium text-charcoal">{formatKrw(m.expectedAmount)}</span>
                                <span className="text-charcoal-light"> ({duesTierLabel(m.tier)})</span>
                                {m.payment_count > 0 && Number(m.paid_total) !== Number(m.expectedAmount) && (
                                  <span className="ml-2 text-amber-700 font-medium">
                                    paid {Number(m.paid_total) > Number(m.expectedAmount) ? 'over' : 'under'} by {formatKrw(Math.abs(Number(m.paid_total) - Number(m.expectedAmount)))}
                                  </span>
                                )}
                              </p>
                            </div>
                            {recordingId !== m.id && (
                              <button
                                onClick={() => openRecord(m)}
                                className="px-3 py-1.5 bg-green-600 text-white text-xs font-semibold rounded-lg cursor-pointer border-none hover:bg-green-700 shrink-0"
                              >
                                Record payment
                              </button>
                            )}
                          </div>

                          {/* Individual payments, so a mis-recorded one can be removed. */}
                          {(m.payments || []).length > 0 && (
                            <div className="mt-2 pt-2 border-t border-charcoal/5 space-y-1">
                              {m.payments.map(p => (
                                <div key={p.id} className="flex items-center gap-2 text-xs text-charcoal-light">
                                  <span className="font-medium text-charcoal">
                                    {p.amount ? `${Number(p.amount).toLocaleString()} KRW` : 'No amount'}
                                  </span>
                                  <span>{p.paidAt ? new Date(p.paidAt).toLocaleDateString() : 'no date'}</span>
                                  {p.method && <span className="text-charcoal-light/70">{p.method}</span>}
                                  {p.note && <span className="truncate italic">{p.note}</span>}
                                  <button
                                    onClick={() => handleDeletePayment(m, p)}
                                    title="Remove this payment"
                                    className="ml-auto px-2 py-0.5 bg-red-100 text-red-700 text-[0.65rem] font-semibold rounded cursor-pointer border-none hover:bg-red-200 shrink-0"
                                  >
                                    Remove
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}

                          {recordingId === m.id && (
                            <div className="mt-3 pt-3 border-t border-charcoal/10 flex flex-col sm:flex-row gap-2">
                              <input
                                type="number"
                                value={recordForm.amount}
                                onChange={(e) => setRecordForm({ ...recordForm, amount: e.target.value })}
                                placeholder="Amount"
                                className="px-3 py-2 text-sm rounded-lg border border-charcoal/15 sm:w-32"
                              />
                              <input
                                type="date"
                                value={recordForm.paidAt}
                                onChange={(e) => setRecordForm({ ...recordForm, paidAt: e.target.value })}
                                className="px-3 py-2 text-sm rounded-lg border border-charcoal/15 sm:w-40"
                              />
                              <input
                                type="text"
                                value={recordForm.note}
                                onChange={(e) => setRecordForm({ ...recordForm, note: e.target.value })}
                                placeholder="Bank memo / note"
                                className="flex-1 px-3 py-2 text-sm rounded-lg border border-charcoal/15"
                              />
                              <div className="flex gap-1">
                                <button
                                  onClick={() => submitRecord(m)}
                                  className="px-3 py-2 bg-burnt-orange text-white text-xs font-semibold rounded-lg cursor-pointer border-none"
                                >
                                  Save
                                </button>
                                <button
                                  onClick={() => setRecordingId(null)}
                                  className="px-3 py-2 bg-charcoal/10 text-charcoal text-xs font-semibold rounded-lg cursor-pointer border-none"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          )
        })()}

        {/* Members Tab */}
        {activeTab === 'members' && (() => {
          const q = memberSearch.trim().toLowerCase()
          const filteredMembers = q
            ? members.filter(m => {
                const fields = [m.name, m.name_ko, m.email, m.company, m.title, m.major, m.location, m.visitor_school, String(m.graduation_year || ''), m.membership_level === 'visitor' ? 'visitor' : '']
                return fields.some(f => f && String(f).toLowerCase().includes(q))
              })
            : members
          return (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
              <input
                type="search"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Search by name, email, company, major, year..."
                className={inputClass + ' max-w-md'}
              />
              {q && (
                <span className="text-xs text-charcoal-light">
                  {filteredMembers.length} of {members.length} match
                </span>
              )}
            </div>
            <button
              onClick={() => {
                const headers = ['Name', 'Name (KO)', 'Email', 'Graduation Year', 'Major', 'Location', 'Company', 'Title', 'Role', 'Full Member', 'Dues Paid', 'Status', 'Admin', 'Joined']
                const escape = (v) => {
                  if (v == null) return ''
                  const s = String(v)
                  return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s
                }
                const rows = members.map(m => [
                  m.name, m.name_ko, m.email, m.graduation_year, m.major, m.location, m.company, m.title,
                  m.membership_level === 'executive' || m.membership_level === 'visitor' ? m.membership_level : 'general',
                  m.membership_level === 'visitor' ? 'No' : (m.membership_level === 'executive' || isDuesCurrent(m.dues_year_paid)) ? 'Yes' : 'No',
                  m.dues_year_paid ? duesYearLabel(m.dues_year_paid) : '',
                  statusMeta(m.status, m.is_approved).label, m.is_admin ? 'Yes' : 'No',
                  m.created_at ? new Date(m.created_at).toLocaleDateString() : ''
                ].map(escape).join(','))
                const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n')
                const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
                const url = URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url
                a.download = `members_${new Date().toISOString().slice(0, 10)}.csv`
                a.click()
                URL.revokeObjectURL(url)
              }}
              className="px-4 py-2 bg-charcoal text-white text-sm font-semibold rounded-lg hover:bg-charcoal/80 transition-colors cursor-pointer border-none"
            >
              Download CSV ({members.length})
            </button>
            {filteredMembers.length === 0 && (
              <p className="text-sm text-charcoal-light py-8 text-center">No members match &ldquo;{memberSearch}&rdquo;.</p>
            )}
            {filteredMembers.map(member => {
              const st = statusMeta(member.status, member.is_approved)
              // Same check the server enforces, so the badge cannot disagree with
              // whether the member actually has directory access.
              const isExec = member.membership_level === 'executive'
              const isVisitor = member.membership_level === 'visitor'
              const duesCurrent = !isVisitor && isDuesCurrent(member.dues_year_paid)
              const isFull = isExec || duesCurrent
              return (
              <div key={member.id} className={`card p-4 flex flex-col sm:flex-row sm:items-center gap-3 ${st.value === 'pending' ? 'border-amber-300 bg-amber-50/30' : ''}${!st.active && st.value !== 'pending' ? 'border-red-200 bg-red-50/20' : ''}`}>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-sm ${isFull ? 'font-bold text-burnt-orange' : 'font-semibold text-charcoal'}`}>{member.name}</span>
                    {member.name_ko && <span className="text-xs text-charcoal-light">({member.name_ko})</span>}
                    {member.is_admin && <span className="text-[0.6rem] font-bold bg-burnt-orange text-white px-1.5 py-0.5 rounded uppercase">Admin</span>}
                    {st.value !== 'active' && <span className={`text-[0.6rem] font-bold px-1.5 py-0.5 rounded uppercase ${st.badge}`} title={st.description}>{st.label}</span>}
                    {isFull && (
                      <span
                        className="text-[0.6rem] font-bold bg-green-100 text-green-800 px-1.5 py-0.5 rounded uppercase"
                        title={isExec
                          ? 'Executive — full benefits regardless of dues'
                          : `Dues current — paid ${duesYearLabel(member.dues_year_paid)}, benefits through ${paidThrough(member.dues_year_paid)}`}
                      >
                        Full
                      </span>
                    )}
                    <span className={`text-[0.6rem] font-bold px-1.5 py-0.5 rounded uppercase ${
                      isExec ? 'bg-purple-100 text-purple-800' : isVisitor ? 'bg-sky-100 text-sky-800' : 'bg-charcoal/10 text-charcoal-light'
                    }`}>
                      {isExec ? 'executive' : isVisitor ? 'visitor' : 'general'}
                    </span>
                  </div>
                  <div className="text-xs text-charcoal-light mt-0.5">
                    {member.email} · {isVisitor
                      ? <>Visiting from {member.visitor_school || '—'}{member.visit_period && ` (${member.visit_period})`}</>
                      : <>{member.graduation_year ? `Class of ${member.graduation_year}` : 'No year'} · {member.major || 'No major'}</>}
                    {member.company && ` · ${member.company}`}
                  </div>
                  <div className="text-xs mt-0.5">
                    {isVisitor ? (
                      <span className="text-charcoal-light">Visitor — not alumni, no dues, not in the directory</span>
                    ) : duesCurrent ? (
                      <span className="text-green-700 font-medium">
                        Dues {duesYearLabel(member.dues_year_paid)} · benefits through {paidThrough(member.dues_year_paid)}
                      </span>
                    ) : member.dues_year_paid ? (
                      <span className="text-amber-700 font-medium">
                        Dues lapsed · last paid {duesYearLabel(member.dues_year_paid)}
                      </span>
                    ) : (
                      <span className="text-charcoal-light">No dues recorded</span>
                    )}
                  </div>
                </div>
                <div className="flex gap-2 shrink-0 flex-wrap">
                  <select
                    value={member.membership_level || 'general'}
                    onChange={(e) => handleMemberAction(member.id, 'set_level', e.target.value)}
                    className="px-2 py-1.5 text-xs font-semibold rounded-lg border border-charcoal/15 bg-white text-charcoal cursor-pointer focus:outline-none focus:ring-2 focus:ring-burnt-orange/30"
                  >
                    <option value="general">General</option>
                    <option value="executive">Executive</option>
                    <option value="visitor">Visitor</option>
                  </select>
                  <select
                    value={st.value}
                    onChange={(e) => handleMemberStatus(member, e.target.value)}
                    title={st.description}
                    className="px-2 py-1.5 text-xs font-semibold rounded-lg border border-charcoal/15 bg-white text-charcoal cursor-pointer focus:outline-none focus:ring-2 focus:ring-burnt-orange/30"
                  >
                    {MEMBER_STATUSES.map(o => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                  {st.value === 'pending' && (
                    <button onClick={() => handleMemberAction(member.id, 'approve')} className="px-3 py-1.5 bg-green-600 text-white text-xs font-semibold rounded-lg cursor-pointer border-none hover:bg-green-700">Approve</button>
                  )}
                  {!member.is_admin ? (
                    <button onClick={() => handleMemberAction(member.id, 'make_admin')} className="px-3 py-1.5 bg-burnt-orange/10 text-burnt-orange text-xs font-semibold rounded-lg cursor-pointer border-none hover:bg-burnt-orange/20">Make Admin</button>
                  ) : (
                    <button onClick={() => handleMemberAction(member.id, 'remove_admin')} className="px-3 py-1.5 bg-charcoal/10 text-charcoal text-xs font-semibold rounded-lg cursor-pointer border-none hover:bg-charcoal/20">Remove Admin</button>
                  )}
                  <button onClick={() => handleMemberAction(member.id, 'delete')} className="px-3 py-1.5 bg-red-100 text-red-700 text-xs font-semibold rounded-lg cursor-pointer border-none hover:bg-red-200">Delete</button>
                </div>
              </div>
              )
            })}
          </div>
          )
        })()}

        {/* Submissions Tab */}
        {activeTab === 'promotions' && <PromotionsAdmin />}

        {activeTab === 'submissions' && (
          <div className="space-y-3">
            {submissions.length === 0 ? (
              <p className="text-charcoal-light text-sm py-8 text-center">No pending submissions.</p>
            ) : submissions.map(sub => (
              <div key={sub.id} className="card p-4 border-amber-200 bg-amber-50/20">
                <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <h4 className="font-semibold text-charcoal text-sm">{sub.title}</h4>
                      <span className={`text-[0.6rem] font-bold px-1.5 py-0.5 rounded uppercase ${
                        sub.category === 'utaka_news' ? 'bg-orange-100 text-orange-800' :
                        sub.category === 'members_news' ? 'bg-blue-100 text-blue-800' :
                        sub.category === 'sxsk' ? 'bg-green-100 text-green-800' :
                        'bg-purple-100 text-purple-800'
                      }`}>
                        {sub.category === 'utaka_news' ? 'UTAKA News' :
                         sub.category === 'members_news' ? 'Members News' :
                         sub.category === 'sxsk' ? 'SXSK' : 'PR'}
                      </span>
                      {sub.subcategory && (
                        <span className="text-[0.6rem] font-bold bg-charcoal/10 text-charcoal-light px-1.5 py-0.5 rounded uppercase">
                          {sub.subcategory.replace(/_/g, ' ')}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-charcoal-light">
                      {t('news.by')} {sub.author_name || 'Unknown'} ({sub.author_email}) · {new Date(sub.created_at).toLocaleDateString()}
                    </p>
                    <p className="text-sm text-charcoal mt-2 line-clamp-3">{sub.content?.slice(0, 300)}{sub.content?.length > 300 ? '...' : ''}</p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button onClick={() => handleSubmissionAction(sub.id, 'approve')} className="px-3 py-1.5 bg-green-600 text-white text-xs font-semibold rounded-lg cursor-pointer border-none hover:bg-green-700">Approve</button>
                    <button onClick={() => handleSubmissionAction(sub.id, 'reject')} className="px-3 py-1.5 bg-red-100 text-red-700 text-xs font-semibold rounded-lg cursor-pointer border-none hover:bg-red-200">Reject</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Events Tab */}
        {activeTab === 'events' && (
          <div>
            {/* Event form */}
            <form id="event-form" onSubmit={handleEventSubmit} className="card p-6 mb-8 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold text-charcoal">{editingEvent ? 'Edit Event' : 'Create Event'}</h3>
                <div className="flex gap-2">
                  <button type="button" disabled={translatingEvent || (!eventForm.title && !eventForm.description)} onClick={() => handleTranslateEvent('en-to-ko')}
                    className="flex items-center gap-1 px-2.5 py-1 bg-blue-50 text-blue-700 text-xs font-semibold rounded-lg cursor-pointer border border-blue-200 hover:bg-blue-100 disabled:opacity-50 disabled:cursor-not-allowed">
                    {translatingEvent ? '...' : 'EN → KO'}
                  </button>
                  <button type="button" disabled={translatingEvent || (!eventForm.titleKo && !eventForm.descriptionKo)} onClick={() => handleTranslateEvent('ko-to-en')}
                    className="flex items-center gap-1 px-2.5 py-1 bg-blue-50 text-blue-700 text-xs font-semibold rounded-lg cursor-pointer border border-blue-200 hover:bg-blue-100 disabled:opacity-50 disabled:cursor-not-allowed">
                    {translatingEvent ? '...' : 'KO → EN'}
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-charcoal mb-1">Title (EN) *</label>
                  <input type="text" value={eventForm.title} onChange={e => setEventForm(p => ({ ...p, title: e.target.value }))} required className={inputClass} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-charcoal mb-1">Title (KO)</label>
                  <input type="text" value={eventForm.titleKo} onChange={e => setEventForm(p => ({ ...p, titleKo: e.target.value }))} className={inputClass} />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-charcoal mb-1">Date & Time (KST) *</label>
                  <input type="datetime-local" step="1800" value={eventForm.eventDate} onChange={e => setEventForm(p => ({ ...p, eventDate: e.target.value }))} required className={inputClass} />
                  <label className={`flex items-center gap-2 mt-1.5 cursor-pointer ${eventForm.timeTba ? 'bg-amber-50 border border-amber-300 rounded-lg px-2 py-1 -mx-2' : ''}`}>
                    <input type="checkbox" checked={eventForm.timeTba} onChange={e => setEventForm(p => ({ ...p, timeTba: e.target.checked }))} className="rounded" />
                    <span className={`text-xs ${eventForm.timeTba ? 'text-amber-700 font-semibold' : 'text-charcoal-light'}`}>
                      Time TBA {eventForm.timeTba ? '— time will show as "TBA" on event page' : '(show date only)'}
                    </span>
                  </label>
                </div>
                <div>
                  <label className="block text-xs font-medium text-charcoal mb-1">Max Attendees</label>
                  <input type="number" value={eventForm.maxAttendees} onChange={e => setEventForm(p => ({ ...p, maxAttendees: e.target.value }))} className={inputClass} placeholder="No limit" />
                  <p className="text-[0.7rem] text-charcoal-light mt-1">Counts members and their guests. RSVPs stop when it is reached.</p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-charcoal mb-1">Max Guests per Member</label>
                  <input type="number" min="0" max="20" value={eventForm.maxGuests} onChange={e => setEventForm(p => ({ ...p, maxGuests: e.target.value }))} className={inputClass} placeholder="5" />
                  <p className="text-[0.7rem] text-charcoal-light mt-1">0 = members only, no guests. Empty = 5.</p>
                </div>
                <div>
                  <label className="block text-xs font-medium text-charcoal mb-1">Attendee Count Override</label>
                  <input type="number" value={eventForm.attendeeOverride} onChange={e => setEventForm(p => ({ ...p, attendeeOverride: e.target.value }))} className={inputClass} placeholder="Leave empty to use RSVP count" />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-charcoal mb-1">Location (EN)</label>
                  <input type="text" value={eventForm.location} onChange={e => setEventForm(p => ({ ...p, location: e.target.value }))} className={inputClass} disabled={eventForm.locationTba} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-charcoal mb-1">Location (KO)</label>
                  <input type="text" value={eventForm.locationKo} onChange={e => setEventForm(p => ({ ...p, locationKo: e.target.value }))} className={inputClass} disabled={eventForm.locationTba} />
                </div>
              </div>
              <label className={`flex items-center gap-2 cursor-pointer -mt-2 ${eventForm.locationTba ? 'bg-amber-50 border border-amber-300 rounded-lg px-2 py-1' : ''}`}>
                <input type="checkbox" checked={eventForm.locationTba} onChange={e => setEventForm(p => ({ ...p, locationTba: e.target.checked }))} className="rounded" />
                <span className={`text-xs ${eventForm.locationTba ? 'text-amber-700 font-semibold' : 'text-charcoal-light'}`}>
                  Location TBA {eventForm.locationTba ? '— location will show as "TBA" on event page' : ''}
                </span>
              </label>
              <div>
                <label className="block text-xs font-medium text-charcoal mb-1">Description (EN)</label>
                <textarea value={eventForm.description} onChange={e => setEventForm(p => ({ ...p, description: e.target.value }))} rows={3} className={inputClass + ' resize-none'} />
              </div>
              <div>
                <label className="block text-xs font-medium text-charcoal mb-1">Description (KO)</label>
                <textarea value={eventForm.descriptionKo} onChange={e => setEventForm(p => ({ ...p, descriptionKo: e.target.value }))} rows={3} className={inputClass + ' resize-none'} />
              </div>
              <div>
                <label className="block text-xs font-medium text-charcoal mb-1">Link (Optional)</label>
                <input type="url" value={eventForm.externalUrl} onChange={e => setEventForm(p => ({ ...p, externalUrl: e.target.value }))} className={inputClass} placeholder="https://..." />
              </div>
              <div>
                <label className="block text-xs font-medium text-charcoal mb-1">Event Images {eventImageUrls.length > 0 && <span className="text-charcoal-light font-normal">({eventImageUrls.length} uploaded — first image = thumbnail)</span>}</label>
                <div className="flex items-center gap-3">
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple={true} onChange={handleEventImageUpload} disabled={uploadingEventImage} className="text-sm text-charcoal-light file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-burnt-orange/10 file:text-burnt-orange hover:file:bg-burnt-orange/20 file:cursor-pointer" />
                  {uploadingEventImage && <span className="text-xs text-charcoal-light">Uploading...</span>}
                </div>
                <p className="text-[0.65rem] text-charcoal-light mt-1">You can select multiple files at once, or upload more one at a time. Each upload adds to the list.</p>
                {eventImageUrls.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {eventImageUrls.map((url, idx) => (
                      <div key={url} className={`relative group ${idx === 0 ? 'ring-2 ring-burnt-orange rounded' : ''}`}>
                        <img src={url} alt={`Image ${idx + 1}`} className="w-20 h-14 object-cover rounded" />
                        {idx === 0 && <span className="absolute -top-2 -left-1 bg-burnt-orange text-white text-[0.55rem] font-bold px-1 rounded">Thumb</span>}
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity rounded flex items-center justify-center gap-1">
                          {idx > 0 && <button type="button" onClick={() => setEventImageUrls(prev => { const imgs = [...prev]; [imgs[idx-1], imgs[idx]] = [imgs[idx], imgs[idx-1]]; return imgs })} className="text-white text-xs bg-transparent border-none cursor-pointer">&larr;</button>}
                          <button type="button" onClick={() => setEventImageUrls(prev => prev.filter((_, i) => i !== idx))} className="text-red-300 text-xs bg-transparent border-none cursor-pointer">&times;</button>
                          {idx < eventImageUrls.length - 1 && <button type="button" onClick={() => setEventImageUrls(prev => { const imgs = [...prev]; [imgs[idx], imgs[idx+1]] = [imgs[idx+1], imgs[idx]]; return imgs })} className="text-white text-xs bg-transparent border-none cursor-pointer">&rarr;</button>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex gap-3">
                <button type="submit" className="btn-primary text-sm">{editingEvent ? 'Update' : 'Create'} Event</button>
                {editingEvent && (
                  <button type="button" onClick={() => { setEditingEvent(null); setEventImageUrls([]); setEventForm({ title: '', titleKo: '', description: '', descriptionKo: '', eventDate: '', location: '', locationKo: '', maxAttendees: '', externalUrl: '', timeTba: false, locationTba: false, attendeeOverride: '', maxGuests: '' }) }} className="btn-secondary text-sm">Cancel</button>
                )}
              </div>
            </form>

            {/* Events list */}
            <div className="space-y-3">
              {events.map(event => (
                <div key={event.id} className="card p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <h4 className="font-semibold text-charcoal text-sm">{event.title}</h4>
                    {event.title_ko && <p className="text-xs text-charcoal-light">{event.title_ko}</p>}
                    <p className="text-xs text-charcoal-light mt-0.5">
                      {new Date(event.event_date).toLocaleDateString()} · {event.location || 'No location'} · {event.attendee_count || 0} attending{event.guest_total ? ` (incl. ${event.guest_total} guests)` : ''}
                    </p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button onClick={() => handleEditEvent(event)} className="px-3 py-1.5 bg-burnt-orange/10 text-burnt-orange text-xs font-semibold rounded-lg cursor-pointer border-none hover:bg-burnt-orange/20">Edit</button>
                    <button onClick={() => handleDeleteEvent(event.id)} className="px-3 py-1.5 bg-red-100 text-red-700 text-xs font-semibold rounded-lg cursor-pointer border-none hover:bg-red-200">Delete</button>
                  </div>
                </div>
              ))}
              {events.length === 0 && <p className="text-charcoal-light text-sm py-8 text-center">No events yet.</p>}
            </div>
          </div>
        )}

        {/* News Tab */}
        {activeTab === 'news' && (
          <div>
            {/* Sync from SXSK */}
            <div className="card p-4 mb-6 flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1">
                <h4 className="font-semibold text-charcoal text-sm">Sync from SXSK.news</h4>
                <p className="text-xs text-charcoal-light mt-0.5">Import articles from the sxsk.news RSS feed (English + Korean)</p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={handleScrape}
                  disabled={scraping}
                  className="px-4 py-2 bg-burnt-orange text-white text-xs font-semibold rounded-lg cursor-pointer border-none hover:bg-burnt-orange/90 disabled:opacity-50 whitespace-nowrap"
                >
                  {scraping ? 'Syncing...' : 'Sync Now'}
                </button>
                <button
                  onClick={handleClearAndResync}
                  disabled={scraping}
                  className="px-4 py-2 bg-red-100 text-red-700 text-xs font-semibold rounded-lg cursor-pointer border-none hover:bg-red-200 disabled:opacity-50 whitespace-nowrap"
                >
                  {scraping ? 'Working...' : 'Clear & Re-sync'}
                </button>
              </div>
            </div>
            {scrapeResult && (
              <div className={`mb-6 px-4 py-2 rounded-lg text-sm whitespace-pre-wrap ${scrapeResult.startsWith('Error') ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}>
                {scrapeResult}
              </div>
            )}

            {/* News form */}
            <form id="news-form" onSubmit={handleNewsSubmit} className="card p-6 mb-8 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold text-charcoal">{editingNews ? 'Edit Article' : 'Create News Article'}</h3>
                <div className="flex gap-2">
                  <button type="button" disabled={translatingNews || (!newsForm.title && !newsForm.content)} onClick={() => handleTranslateNews('en-to-ko')}
                    className="flex items-center gap-1 px-2.5 py-1 bg-blue-50 text-blue-700 text-xs font-semibold rounded-lg cursor-pointer border border-blue-200 hover:bg-blue-100 disabled:opacity-50 disabled:cursor-not-allowed">
                    {translatingNews ? '...' : 'EN → KO'}
                  </button>
                  <button type="button" disabled={translatingNews || (!newsForm.titleKo && !newsForm.contentKo)} onClick={() => handleTranslateNews('ko-to-en')}
                    className="flex items-center gap-1 px-2.5 py-1 bg-blue-50 text-blue-700 text-xs font-semibold rounded-lg cursor-pointer border border-blue-200 hover:bg-blue-100 disabled:opacity-50 disabled:cursor-not-allowed">
                    {translatingNews ? '...' : 'KO → EN'}
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-charcoal mb-1">Title (EN) *</label>
                  <input type="text" value={newsForm.title} onChange={e => setNewsForm(p => ({ ...p, title: e.target.value }))} required className={inputClass} />
                </div>
                <div>
                  <label className="block text-xs font-medium text-charcoal mb-1">Title (KO)</label>
                  <input type="text" value={newsForm.titleKo} onChange={e => setNewsForm(p => ({ ...p, titleKo: e.target.value }))} className={inputClass} />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-charcoal mb-1">Category</label>
                  <select value={newsForm.category} onChange={e => setNewsForm(p => ({ ...p, category: e.target.value }))} className={inputClass}>
                    <option value="utaka_news">UTAKA News</option>
                    <option value="sxsk">SXSK</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-charcoal mb-1">External URL</label>
                  <input type="url" value={newsForm.externalUrl} onChange={e => setNewsForm(p => ({ ...p, externalUrl: e.target.value }))} placeholder="https://..." className={inputClass} />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-charcoal mb-1">Content (EN) *</label>
                <textarea value={newsForm.content} onChange={e => setNewsForm(p => ({ ...p, content: e.target.value }))} rows={6} required className={inputClass + ' resize-none'} />
              </div>
              <div>
                <label className="block text-xs font-medium text-charcoal mb-1">Content (KO)</label>
                <textarea value={newsForm.contentKo} onChange={e => setNewsForm(p => ({ ...p, contentKo: e.target.value }))} rows={6} className={inputClass + ' resize-none'} />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={newsForm.published} onChange={e => setNewsForm(p => ({ ...p, published: e.target.checked }))} className="w-4 h-4 accent-burnt-orange" />
                <span className="text-sm text-charcoal">Publish immediately</span>
              </label>
              <div className="flex gap-3">
                <button type="submit" className="btn-primary text-sm">{editingNews ? 'Update' : 'Create'} Article</button>
                {editingNews && (
                  <button type="button" onClick={() => { setEditingNews(null); setNewsForm({ title: '', titleKo: '', content: '', contentKo: '', published: false, category: 'utaka_news', externalUrl: '' }) }} className="btn-secondary text-sm">Cancel</button>
                )}
              </div>
            </form>

            {/* Articles list */}
            <div className="space-y-3">
              {articles.map(article => (
                <div key={article.id} className={`card p-4 flex flex-col sm:flex-row sm:items-center gap-3 ${!article.published ? 'opacity-60' : ''}`}>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-semibold text-charcoal text-sm">{article.title}</h4>
                      {!article.published && <span className="text-[0.6rem] font-bold bg-charcoal/10 text-charcoal px-1.5 py-0.5 rounded uppercase">Draft</span>}
                      {article.category && (
                        <span className={`text-[0.6rem] font-bold px-1.5 py-0.5 rounded uppercase ${
                          article.category === 'utaka_news' ? 'bg-orange-100 text-orange-800' :
                          article.category === 'members_news' ? 'bg-blue-100 text-blue-800' :
                          article.category === 'sxsk' ? 'bg-green-100 text-green-800' :
                          'bg-purple-100 text-purple-800'
                        }`}>{
                          article.category === 'utaka_news' ? 'UTAKA News' :
                          article.category === 'members_news' ? 'Members News' :
                          article.category === 'sxsk' ? 'SXSK' : 'PR'
                        }</span>
                      )}
                      {article.approval_status === 'pending' && <span className="text-[0.6rem] font-bold bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded uppercase">Pending</span>}
                      {article.approval_status === 'rejected' && <span className="text-[0.6rem] font-bold bg-red-100 text-red-800 px-1.5 py-0.5 rounded uppercase">Rejected</span>}
                    </div>
                    {article.title_ko && <p className="text-xs text-charcoal-light">{article.title_ko}</p>}
                    <p className="text-xs text-charcoal-light mt-0.5">
                      {new Date(article.created_at).toLocaleDateString()} · {article.author_name || 'Unknown'}
                    </p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button onClick={() => handleEditNews(article)} className="px-3 py-1.5 bg-burnt-orange/10 text-burnt-orange text-xs font-semibold rounded-lg cursor-pointer border-none hover:bg-burnt-orange/20">Edit</button>
                    <button onClick={() => handleDeleteNews(article.id)} className="px-3 py-1.5 bg-red-100 text-red-700 text-xs font-semibold rounded-lg cursor-pointer border-none hover:bg-red-200">Delete</button>
                  </div>
                </div>
              ))}
              {articles.length === 0 && <p className="text-charcoal-light text-sm py-8 text-center">No articles yet.</p>}
            </div>
          </div>
        )}

        {/* Settings Tab */}
        {activeTab === 'settings' && (
          <div className="card p-6 md:p-8">
            <h2 className="font-display text-xl font-semibold text-charcoal mb-6">Site Settings</h2>
            <div className="space-y-6">
              <div>
                <h3 className="font-display text-base font-semibold text-charcoal mb-3">Important Notice Banner</h3>
                <p className="text-sm text-charcoal-light mb-4">Displayed at the top of every page. Leave blank to hide.</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-charcoal mb-1">Notice (EN)</label>
                    <input
                      type="text"
                      value={siteSettings.notice || ''}
                      onChange={(e) => setSiteSettings(prev => ({ ...prev, notice: e.target.value }))}
                      className={inputClass}
                      placeholder="e.g. Annual General Meeting on April 5th at 7PM KST"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-charcoal mb-1">Notice (KO)</label>
                    <input
                      type="text"
                      value={siteSettings.notice_ko || ''}
                      onChange={(e) => setSiteSettings(prev => ({ ...prev, notice_ko: e.target.value }))}
                      className={inputClass}
                      placeholder="예: 4월 5일 오후 7시 정기총회"
                    />
                  </div>
                </div>
              </div>
              <div>
                <h3 className="font-display text-base font-semibold text-charcoal mb-3">President&apos;s Greeting (About Page)</h3>
                <p className="text-sm text-charcoal-light mb-4">Displayed in the Greetings section on the About page. Leave blank to hide.</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-charcoal mb-1">Greeting (EN)</label>
                    <textarea
                      value={siteSettings.greeting_president || ''}
                      onChange={(e) => setSiteSettings(prev => ({ ...prev, greeting_president: e.target.value }))}
                      className={inputClass}
                      rows={8}
                      placeholder="President's greeting message in English..."
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-charcoal mb-1">Greeting (KO)</label>
                    <textarea
                      value={siteSettings.greeting_president_ko || ''}
                      onChange={(e) => setSiteSettings(prev => ({ ...prev, greeting_president_ko: e.target.value }))}
                      className={inputClass}
                      rows={8}
                      placeholder="회장 인사말을 한국어로 입력하세요..."
                    />
                  </div>
                </div>
              </div>
              <div>
                <h3 className="font-display text-base font-semibold text-charcoal mb-3">Homepage Stats</h3>
                <p className="text-sm text-charcoal-light mb-4">These numbers are displayed on the front page stats section.</p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-charcoal mb-1">Members</label>
                    <input
                      type="text"
                      value={siteSettings.stat_members}
                      onChange={(e) => setSiteSettings(prev => ({ ...prev, stat_members: e.target.value }))}
                      className={inputClass}
                      placeholder="150+"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-charcoal mb-1">Events Held</label>
                    <input
                      type="text"
                      value={siteSettings.stat_events}
                      onChange={(e) => setSiteSettings(prev => ({ ...prev, stat_events: e.target.value }))}
                      className={inputClass}
                      placeholder="50+"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-charcoal mb-1">Years Active</label>
                    <input
                      type="text"
                      value={siteSettings.stat_years}
                      onChange={(e) => setSiteSettings(prev => ({ ...prev, stat_years: e.target.value }))}
                      className={inputClass}
                      placeholder="15+"
                    />
                  </div>
                </div>
              </div>
              <div>
                <h3 className="font-display text-base font-semibold text-charcoal mb-3">Annual Dues Rates</h3>
                <p className="text-sm text-charcoal-light mb-4">
                  Amount in KRW owed for one dues year. A member holding more than one position pays the
                  highest rate that applies — the president who also chairs a committee pays the president
                  rate. Leave blank to use the default shown in the placeholder.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {DUES_RATE_TIERS.map(tier => {
                    const key = duesRateSettingKey(tier.key)
                    return (
                      <div key={tier.key}>
                        <label className="block text-xs font-medium text-charcoal mb-1">
                          {tier.en} <span className="text-charcoal-light font-normal">{tier.ko}</span>
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={siteSettings[key] ?? ''}
                          onChange={(e) => setSiteSettings(prev => ({ ...prev, [key]: e.target.value }))}
                          className={inputClass}
                          placeholder={tier.fallback.toLocaleString('en-US')}
                        />
                      </div>
                    )
                  })}
                </div>
              </div>
              <button
                onClick={handleSettingsSave}
                disabled={settingsSaving}
                className="btn-primary !py-2.5 !px-6 cursor-pointer"
              >
                {settingsSaving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </div>
        )}

        {/* Dashboard Tab */}
        {activeTab === 'analytics' && (
          <div className="space-y-6">
            {/* Quick Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
              <div className="card p-6 text-center">
                <div className="font-display text-3xl font-bold text-burnt-orange">{members.length}</div>
                <div className="text-sm text-charcoal-light mt-1">Total Members</div>
              </div>
              <div className="card p-6 text-center">
                <div className="font-display text-3xl font-bold text-amber-600">{pendingCount}</div>
                <div className="text-sm text-charcoal-light mt-1">Pending Approval</div>
              </div>
              <div className="card p-6 text-center">
                <div className="font-display text-3xl font-bold text-burnt-orange">{events.length}</div>
                <div className="text-sm text-charcoal-light mt-1">Total Events</div>
              </div>
              <div className="card p-6 text-center">
                <div className="font-display text-3xl font-bold text-burnt-orange">{articles.length}</div>
                <div className="text-sm text-charcoal-light mt-1">News Articles</div>
              </div>
              {pendingSubmissions > 0 && (
                <div className="card p-6 text-center border-amber-300 bg-amber-50/30">
                  <div className="font-display text-3xl font-bold text-amber-600">{pendingSubmissions}</div>
                  <div className="text-sm text-charcoal-light mt-1">Pending Submissions</div>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
              <div className="card p-5 text-center">
                <div className="font-display text-2xl font-bold text-purple-700">{executiveCount}</div>
                <div className="text-sm text-charcoal-light mt-1">Executive</div>
              </div>
              <div className="card p-5 text-center">
                <div className="font-display text-2xl font-bold text-blue-700">{fullCount}</div>
                <div className="text-sm text-charcoal-light mt-1">Full</div>
              </div>
              <div className="card p-5 text-center">
                <div className="font-display text-2xl font-bold text-charcoal-light">{generalCount}</div>
                <div className="text-sm text-charcoal-light mt-1">General</div>
              </div>
              <div className="card p-5 text-center">
                <div className="font-display text-2xl font-bold text-sky-700">{visitorCount}</div>
                <div className="text-sm text-charcoal-light mt-1">Visitors</div>
              </div>
            </div>

            {analyticsLoading ? (
              <div className="text-center py-12 text-charcoal-light">Loading analytics...</div>
            ) : !analytics ? (
              <div className="text-center py-12">
                <p className="text-charcoal-light mb-3">Failed to load analytics.</p>
                {analyticsError && <p className="text-red-500 text-xs mb-3 font-mono">{analyticsError}</p>}
                <button onClick={fetchAnalytics} className="btn-secondary !py-2 !px-5 text-sm cursor-pointer">Retry</button>
              </div>
            ) : (
              <>
                {/* Member Activity */}
                <div className="card p-6">
                  <h2 className="font-display text-lg font-semibold text-charcoal mb-4">Member Activity</h2>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="text-center p-4 bg-green-50 rounded-xl">
                      <div className="font-display text-2xl font-bold text-green-700">{analytics.recentLogins?.last_7d || 0}</div>
                      <div className="text-xs text-charcoal-light mt-1">Active (7 days)</div>
                    </div>
                    <div className="text-center p-4 bg-blue-50 rounded-xl">
                      <div className="font-display text-2xl font-bold text-blue-700">{analytics.recentLogins?.last_30d || 0}</div>
                      <div className="text-xs text-charcoal-light mt-1">Active (30 days)</div>
                    </div>
                    <div className="text-center p-4 bg-amber-50 rounded-xl">
                      <div className="font-display text-2xl font-bold text-amber-700">{analytics.recentLogins?.never_logged_in || 0}</div>
                      <div className="text-xs text-charcoal-light mt-1">Never Logged In</div>
                    </div>
                    <div className="text-center p-4 bg-charcoal/5 rounded-xl">
                      <div className="font-display text-2xl font-bold text-charcoal">{analytics.recentLogins?.total || 0}</div>
                      <div className="text-xs text-charcoal-light mt-1">Total Members</div>
                    </div>
                  </div>
                </div>

                {/* Profile Completeness */}
                <div className="card p-6">
                  <h2 className="font-display text-lg font-semibold text-charcoal mb-4">Profile Completeness</h2>
                  {analytics.profileCompleteness?.total ? (() => {
                    const pc = analytics.profileCompleteness
                    const total = Number(pc.total) || 1
                    const fields = [
                      { label: 'Korean Name', count: Number(pc.has_name_ko) || 0 },
                      { label: 'Grad Year', count: Number(pc.has_grad_year) || 0 },
                      { label: 'Major', count: Number(pc.has_major) || 0 },
                      { label: 'Location', count: Number(pc.has_location) || 0 },
                      { label: 'Company', count: Number(pc.has_company) || 0 },
                      { label: 'Job Title', count: Number(pc.has_title) || 0 },
                      { label: 'Bio', count: Number(pc.has_bio) || 0 },
                      { label: 'Photo', count: Number(pc.has_photo) || 0 },
                    ]
                    const avgPct = Math.round(fields.reduce((s, f) => s + (f.count / total) * 100, 0) / fields.length)
                    return (
                      <div>
                        <div className="flex items-center gap-4 mb-5">
                          <div className="relative w-20 h-20">
                            <svg viewBox="0 0 36 36" className="w-20 h-20 -rotate-90">
                              <circle cx="18" cy="18" r="15.9" fill="none" stroke="#e5e7eb" strokeWidth="3" />
                              <circle cx="18" cy="18" r="15.9" fill="none" stroke="#BF5700" strokeWidth="3"
                                strokeDasharray={`${avgPct} ${100 - avgPct}`} strokeLinecap="round" />
                            </svg>
                            <div className="absolute inset-0 flex items-center justify-center">
                              <span className="font-display text-lg font-bold text-burnt-orange">{avgPct}%</span>
                            </div>
                          </div>
                          <div className="text-sm text-charcoal-light">Average profile completion across all {total} members</div>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                          {fields.map(f => {
                            const pct = Math.round((f.count / total) * 100)
                            return (
                              <div key={f.label} className="text-center">
                                <div className="text-xs text-charcoal-light mb-1">{f.label}</div>
                                <div className="w-full bg-charcoal/5 rounded-full h-2 overflow-hidden">
                                  <div className="h-full bg-burnt-orange/70 rounded-full" style={{ width: `${pct}%` }} />
                                </div>
                                <div className="text-xs font-medium text-charcoal mt-1">{f.count}/{total} ({pct}%)</div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })() : <p className="text-sm text-charcoal-light">No data.</p>}
                </div>

                {/* Signups Over Time */}
                <div className="card p-6">
                  <h2 className="font-display text-lg font-semibold text-charcoal mb-4">Weekly Signups (Last 12 Weeks)</h2>
                  {analytics.signupsByWeek?.length > 0 ? (
                    <div className="flex items-end gap-1.5" style={{ height: '160px' }}>
                      {analytics.signupsByWeek.map(w => {
                        const max = Math.max(...analytics.signupsByWeek.map(x => Number(x.count)), 1)
                        const barH = Math.max((Number(w.count) / max) * 120, 4)
                        const d = new Date(w.week)
                        const label = `${d.getMonth() + 1}/${d.getDate()}`
                        return (
                          <div key={w.week} className="flex-1 flex flex-col items-center justify-end">
                            <span className="text-xs font-medium text-charcoal mb-1">{w.count}</span>
                            <div
                              className="w-full bg-burnt-orange/80 rounded-t-md"
                              style={{ height: `${barH}px` }}
                            />
                            <span className="text-[10px] text-charcoal-light mt-1 whitespace-nowrap">
                              {label}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    <p className="text-sm text-charcoal-light">No signup data available.</p>
                  )}
                </div>

                {/* Membership Breakdown */}
                <div className="card p-6">
                  <h2 className="font-display text-lg font-semibold text-charcoal mb-4">Membership Levels</h2>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-charcoal/10">
                          <th className="text-left py-2 font-medium text-charcoal-light">Level</th>
                          <th className="text-right py-2 font-medium text-charcoal-light">Total</th>
                          <th className="text-right py-2 font-medium text-charcoal-light">Active</th>
                          <th className="text-right py-2 font-medium text-charcoal-light">Pending</th>
                          <th className="text-right py-2 font-medium text-charcoal-light">Inactive</th>
                        </tr>
                      </thead>
                      <tbody>
                        {analytics.membershipLevels?.map(l => (
                          <tr key={l.level} className="border-b border-charcoal/5">
                            <td className="py-2 capitalize font-medium">{l.level || 'general'}</td>
                            <td className="py-2 text-right">{l.total}</td>
                            <td className="py-2 text-right text-green-700">{l.approved}</td>
                            <td className="py-2 text-right text-amber-600">{l.pending}</td>
                            <td className="py-2 text-right text-charcoal-light">{l.inactive ?? 0}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* By Location */}
                  <div className="card p-6">
                    <h2 className="font-display text-lg font-semibold text-charcoal mb-4">Top Locations</h2>
                    <div className="space-y-2">
                      {analytics.membersByLocation?.map(l => {
                        const max = Math.max(...analytics.membersByLocation.map(x => Number(x.count)), 1)
                        return (
                          <div key={l.location} className="flex items-center gap-3">
                            <span className="text-sm text-charcoal w-28 truncate shrink-0">{l.location}</span>
                            <div className="flex-1 bg-charcoal/5 rounded-full h-5 overflow-hidden">
                              <div
                                className="h-full bg-burnt-orange/70 rounded-full"
                                style={{ width: `${(Number(l.count) / max) * 100}%` }}
                              />
                            </div>
                            <span className="text-sm font-medium text-charcoal w-8 text-right">{l.count}</span>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  {/* By Major */}
                  <div className="card p-6">
                    <h2 className="font-display text-lg font-semibold text-charcoal mb-4">Top Majors</h2>
                    <div className="space-y-2">
                      {analytics.membersByMajor?.map(m => {
                        const max = Math.max(...analytics.membersByMajor.map(x => Number(x.count)), 1)
                        return (
                          <div key={m.major} className="flex items-center gap-3">
                            <span className="text-sm text-charcoal w-28 truncate shrink-0">{m.major}</span>
                            <div className="flex-1 bg-charcoal/5 rounded-full h-5 overflow-hidden">
                              <div
                                className="h-full bg-blue-500/70 rounded-full"
                                style={{ width: `${(Number(m.count) / max) * 100}%` }}
                              />
                            </div>
                            <span className="text-sm font-medium text-charcoal w-8 text-right">{m.count}</span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </div>

                {/* Graduation Year Distribution */}
                <div className="card p-6">
                  <h2 className="font-display text-lg font-semibold text-charcoal mb-4">Graduation Year Distribution</h2>
                  {analytics.membersByYear?.length > 0 ? (
                    <div className="flex items-end gap-1 overflow-x-auto" style={{ height: '140px' }}>
                      {analytics.membersByYear.map(y => {
                        const max = Math.max(...analytics.membersByYear.map(x => Number(x.count)), 1)
                        const barH = Math.max((Number(y.count) / max) * 100, 4)
                        return (
                          <div key={y.year} className="flex flex-col items-center justify-end min-w-[28px]">
                            <span className="text-[10px] font-medium text-charcoal mb-1">{y.count}</span>
                            <div
                              className="w-5 bg-gold/80 rounded-t-sm"
                              style={{ height: `${barH}px` }}
                            />
                            <span className="text-[9px] text-charcoal-light mt-1 whitespace-nowrap">
                              {String(y.year).slice(-2)}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    <p className="text-sm text-charcoal-light">No graduation year data.</p>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Event Stats */}
                  <div className="card p-6">
                    <h2 className="font-display text-lg font-semibold text-charcoal mb-4">Event RSVPs</h2>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="text-center p-3 bg-burnt-orange/5 rounded-lg">
                        <div className="font-display text-xl font-bold text-burnt-orange">{analytics.eventAttendance?.events_with_rsvps || 0}</div>
                        <div className="text-[11px] text-charcoal-light mt-0.5">Events w/ RSVPs</div>
                      </div>
                      <div className="text-center p-3 bg-burnt-orange/5 rounded-lg">
                        <div className="font-display text-xl font-bold text-burnt-orange">{analytics.eventAttendance?.attending || 0}</div>
                        <div className="text-[11px] text-charcoal-light mt-0.5">Attending</div>
                      </div>
                      <div className="text-center p-3 bg-burnt-orange/5 rounded-lg">
                        <div className="font-display text-xl font-bold text-burnt-orange">{analytics.eventAttendance?.total_rsvps || 0}</div>
                        <div className="text-[11px] text-charcoal-light mt-0.5">Total RSVPs</div>
                      </div>
                    </div>
                    {analytics.topEvents?.length > 0 && (
                      <div className="mt-4">
                        <h3 className="text-xs font-medium text-charcoal-light mb-2 uppercase tracking-wide">Top Events by Attendance</h3>
                        <div className="space-y-1.5">
                          {analytics.topEvents.map(e => (
                            <div key={e.id} className="flex justify-between items-center text-sm">
                              <span className="text-charcoal truncate mr-2">{e.title}</span>
                              <span className="font-medium text-burnt-orange shrink-0">{e.attendees}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* News Stats */}
                  <div className="card p-6">
                    <h2 className="font-display text-lg font-semibold text-charcoal mb-4">News Articles</h2>
                    <div className="grid grid-cols-3 gap-3 mb-4">
                      <div className="text-center p-3 bg-blue-50 rounded-lg">
                        <div className="font-display text-xl font-bold text-blue-700">{analytics.totalViews?.total_views || 0}</div>
                        <div className="text-[11px] text-charcoal-light mt-0.5">Total Reads</div>
                      </div>
                      <div className="text-center p-3 bg-blue-50 rounded-lg">
                        <div className="font-display text-xl font-bold text-blue-700">{analytics.totalViews?.total_articles || 0}</div>
                        <div className="text-[11px] text-charcoal-light mt-0.5">Published</div>
                      </div>
                      <div className="text-center p-3 bg-blue-50 rounded-lg">
                        <div className="font-display text-xl font-bold text-blue-700">{analytics.totalViews?.avg_views || 0}</div>
                        <div className="text-[11px] text-charcoal-light mt-0.5">Avg Reads</div>
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-charcoal/10">
                            <th className="text-left py-2 font-medium text-charcoal-light">Category</th>
                            <th className="text-right py-2 font-medium text-charcoal-light">Total</th>
                            <th className="text-right py-2 font-medium text-charcoal-light">Published</th>
                            <th className="text-right py-2 font-medium text-charcoal-light">Pending</th>
                          </tr>
                        </thead>
                        <tbody>
                          {analytics.newsByCategory?.map(c => (
                            <tr key={c.category} className="border-b border-charcoal/5">
                              <td className="py-2 font-medium">{c.category?.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()) || 'Unknown'}</td>
                              <td className="py-2 text-right">{c.count}</td>
                              <td className="py-2 text-right text-green-700">{c.published}</td>
                              <td className="py-2 text-right text-amber-600">{c.pending}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* Most Read Articles */}
                {analytics.articleViews?.length > 0 && (
                  <div className="card p-6">
                    <h2 className="font-display text-lg font-semibold text-charcoal mb-4">Most Read Articles</h2>
                    <div className="space-y-2">
                      {analytics.articleViews.map((a, i) => {
                        const max = Math.max(...analytics.articleViews.map(x => Number(x.views)), 1)
                        return (
                          <div key={a.id} className="flex items-center gap-3">
                            <span className="text-xs font-medium text-charcoal-light w-5 shrink-0">{i + 1}</span>
                            <span className="text-sm text-charcoal truncate flex-1">{a.title}</span>
                            <div className="w-24 bg-charcoal/5 rounded-full h-4 overflow-hidden shrink-0">
                              <div className="h-full bg-blue-500/70 rounded-full" style={{ width: `${(Number(a.views) / max) * 100}%` }} />
                            </div>
                            <span className="text-sm font-medium text-charcoal w-10 text-right shrink-0">{a.views}</span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                <div className="text-center">
                  <button
                    onClick={fetchAnalytics}
                    className="btn-secondary !py-2 !px-5 text-sm cursor-pointer"
                  >
                    Refresh Analytics
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Organization Tab */}
        {activeTab === 'org' && (
          <div className="card p-6 md:p-8">
            <h2 className="font-display text-xl font-semibold text-charcoal mb-6">Organization Chart</h2>
            <p className="text-sm text-charcoal-light mb-6">
              Assign members to committee positions. Only approved members are shown.
              Use <span className="font-medium">+ Add slot</span> to open another position and
              <span className="font-medium"> ×</span> to remove one. Empty slots are not saved.
            </p>
            <form onSubmit={(e) => { e.preventDefault(); handleOrgSave() }}>
              <div className="space-y-8">
                {COMMITTEES.map(committee => (
                  <div key={committee.key} className="border border-charcoal/10 rounded-xl p-5">
                    <h3 className="font-display text-lg font-semibold text-charcoal mb-1">{committee.en}</h3>
                    <p className="text-xs text-charcoal-light mb-4">{committee.ko}</p>
                    <div className="space-y-4">
                      {committee.roles.map(roleInfo => {
                        const slots = roleSlots(committee.key, roleInfo.role)
                        const min = roleInfo.minSlots ?? 1
                        const atMax = roleInfo.maxSlots != null && slots.length >= roleInfo.maxSlots
                        return (
                          <div key={roleInfo.role}>
                            <div className="flex items-center justify-between gap-3 mb-1.5">
                              <label className="text-xs font-medium text-charcoal-light">
                                {roleInfo.en}
                                <span className="text-charcoal-light/60"> · {slots.length}</span>
                              </label>
                              {!atMax && (
                                <button
                                  type="button"
                                  onClick={() => addSlot(committee.key, roleInfo.role)}
                                  className="text-xs font-medium text-burnt-orange hover:text-burnt-dark cursor-pointer bg-transparent border-0 px-0"
                                >
                                  + Add slot
                                </button>
                              )}
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                              {slots.map((value, i) => (
                                <div key={i} className="flex items-center gap-2">
                                  <MemberPicker
                                    members={approvedMemberList}
                                    value={value}
                                    onChange={(id) => setSlotMember(committee.key, roleInfo.role, i, id)}
                                    className={inputClass}
                                    emptyLabel="— Empty —"
                                    ariaLabel={`${committee.en} — ${roleInfo.en} ${i + 1}`}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => removeSlot(committee.key, roleInfo.role, i)}
                                    disabled={slots.length <= min}
                                    title={slots.length <= min ? `At least ${min} slot${min > 1 ? 's' : ''} required` : 'Remove this slot'}
                                    aria-label={`Remove ${roleInfo.en} slot ${i + 1}`}
                                    className="shrink-0 w-8 h-8 rounded-lg border border-charcoal/15 bg-white text-charcoal-light hover:text-red-600 hover:border-red-300 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer leading-none"
                                  >
                                    ×
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-6">
                <button
                  type="submit"
                  disabled={orgSaving}
                  className="btn-primary !py-2.5 !px-6 cursor-pointer"
                >
                  {orgSaving ? 'Saving...' : 'Save Organization Chart'}
                </button>
              </div>
            </form>

            <div className="mt-10 pt-8 border-t border-charcoal/10">
              <h2 className="font-display text-xl font-semibold text-charcoal mb-2">Past Presidents</h2>
              <p className="text-sm text-charcoal-light mb-6">Listed in display order on the About page.</p>
              <div className="space-y-3">
                {pastPresidents.map((pp, idx) => (
                  <div key={pp.id} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end border border-charcoal/10 rounded-xl p-4">
                    <div className="md:col-span-6">
                      <label className="block text-xs font-medium text-charcoal-light mb-1">Member</label>
                      <MemberPicker
                        members={approvedMemberList}
                        value={pp.member_id || ''}
                        onChange={(id) => updatePastPresident(idx, 'member_id', id)}
                        className={inputClass}
                        emptyLabel="— Select member —"
                        ariaLabel={`Past president ${idx + 1}`}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-charcoal-light mb-1">Term start</label>
                      <input
                        type="number"
                        value={pp.term_start || ''}
                        onChange={(e) => updatePastPresident(idx, 'term_start', e.target.value)}
                        className={inputClass}
                        placeholder="2015"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-charcoal-light mb-1">Term end</label>
                      <input
                        type="number"
                        value={pp.term_end || ''}
                        onChange={(e) => updatePastPresident(idx, 'term_end', e.target.value)}
                        className={inputClass}
                        placeholder="2019"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <button
                        type="button"
                        onClick={() => removePastPresident(idx)}
                        className="text-sm text-red-600 hover:text-red-800 cursor-pointer bg-transparent border-0 px-0"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
                {pastPresidents.length === 0 && (
                  <p className="text-sm text-charcoal-light">No past presidents yet.</p>
                )}
              </div>
              <div className="mt-4 flex gap-3">
                <button
                  type="button"
                  onClick={addPastPresident}
                  className="px-4 py-2 rounded-lg border border-charcoal/15 text-sm text-charcoal hover:bg-charcoal/5 cursor-pointer"
                >
                  + Add past president
                </button>
                <button
                  type="button"
                  onClick={handlePastPresidentsSave}
                  disabled={pastPresidentsSaving}
                  className="btn-primary !py-2.5 !px-6 cursor-pointer"
                >
                  {pastPresidentsSaving ? 'Saving...' : 'Save Past Presidents'}
                </button>
              </div>
            </div>

            <div className="mt-10 pt-8 border-t border-charcoal/10">
              <h2 className="font-display text-xl font-semibold text-charcoal mb-2">Teams</h2>
              <p className="text-sm text-charcoal-light mb-6">Activity teams (orchestra, golf, running crew, etc.). Each saves independently.</p>

              <div className="flex gap-2 mb-6">
                <input
                  type="text"
                  value={newTeamName}
                  onChange={(e) => setNewTeamName(e.target.value)}
                  placeholder="New team name (English)"
                  className={inputClass + ' max-w-sm'}
                />
                <button
                  type="button"
                  onClick={handleTeamCreate}
                  disabled={!newTeamName.trim()}
                  className="px-4 py-2 rounded-lg border border-charcoal/15 text-sm text-charcoal hover:bg-charcoal/5 cursor-pointer disabled:opacity-50"
                >
                  + Add team
                </button>
              </div>

              <div className="space-y-6">
                {teams.map(team => {
                  const approvedMembers = approvedMemberList
                  return (
                    <div key={team.id} className="border border-charcoal/10 rounded-xl p-5">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
                        <div>
                          <label className="block text-xs font-medium text-charcoal-light mb-1">Name (English)</label>
                          <input type="text" value={team.name_en || ''} onChange={(e) => updateTeam(team.id, 'name_en', e.target.value)} className={inputClass} />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-charcoal-light mb-1">Name (Korean)</label>
                          <input type="text" value={team.name_ko || ''} onChange={(e) => updateTeam(team.id, 'name_ko', e.target.value)} className={inputClass} />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-charcoal-light mb-1">Leader title (English)</label>
                          <input type="text" value={team.leader_label_en || ''} onChange={(e) => updateTeam(team.id, 'leader_label_en', e.target.value)} className={inputClass} placeholder="Director / Captain / Crew Leader" />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-charcoal-light mb-1">Leader title (Korean)</label>
                          <input type="text" value={team.leader_label_ko || ''} onChange={(e) => updateTeam(team.id, 'leader_label_ko', e.target.value)} className={inputClass} placeholder="단장 / 주장 / 크루 리더" />
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-xs font-medium text-charcoal-light mb-1">Description (English)</label>
                          <textarea value={team.description_en || ''} onChange={(e) => updateTeam(team.id, 'description_en', e.target.value)} className={inputClass} rows={2} />
                        </div>
                        <div className="md:col-span-2">
                          <label className="block text-xs font-medium text-charcoal-light mb-1">Description (Korean)</label>
                          <textarea value={team.description_ko || ''} onChange={(e) => updateTeam(team.id, 'description_ko', e.target.value)} className={inputClass} rows={2} />
                        </div>
                      </div>

                      <div className="mb-4">
                        <label className="block text-xs font-medium text-charcoal-light mb-1">{team.leader_label_en || 'Leader'}</label>
                        <MemberPicker
                          members={approvedMembers}
                          value={team.leader_member_id || ''}
                          onChange={(id) => updateTeam(team.id, 'leader_member_id', id || null)}
                          className={inputClass}
                          emptyLabel="— None —"
                          ariaLabel={`${team.name_en || 'Team'} leader`}
                        />
                      </div>

                      <div className="mb-4">
                        <label className="block text-xs font-medium text-charcoal-light mb-2">Members ({(team.member_ids || []).length} selected)</label>
                        {(() => {
                          const query = teamMemberQuery[team.id] || ''
                          const chosen = new Set(team.member_ids || [])
                          // A–Z, with members already on the team pinned first so the
                          // current roster stays visible while searching for more.
                          const ordered = sortMembers(approvedMembers)
                            .sort((a, b) => (chosen.has(b.id) ? 1 : 0) - (chosen.has(a.id) ? 1 : 0))
                          const shown = ordered.filter(m => chosen.has(m.id) || matchesMember(m, query))
                          return (
                            <>
                              <input
                                type="text"
                                value={query}
                                onChange={(e) => setTeamMemberQuery(prev => ({ ...prev, [team.id]: e.target.value }))}
                                placeholder="Search name, 한글 이름, email or year…"
                                className={`${inputClass} mb-2`}
                                aria-label={`Search members for ${team.name_en || 'team'}`}
                              />
                              <div className="max-h-48 overflow-y-auto border border-charcoal/10 rounded-lg p-3 space-y-1">
                                {shown.map(m => {
                                  const checked = chosen.has(m.id)
                                  return (
                                    <label key={m.id} className={`flex items-center gap-2 text-sm cursor-pointer ${checked ? 'text-charcoal font-medium' : 'text-charcoal'}`}>
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={(e) => toggleTeamMember(team.id, m.id, e.target.checked)}
                                      />
                                      {m.name}{m.name_ko ? ` (${m.name_ko})` : ''} — {m.graduation_year || '?'}
                                    </label>
                                  )
                                })}
                                {query && shown.length === chosen.size && (
                                  <p className="text-xs text-charcoal-light">No other members match “{query}”.</p>
                                )}
                              </div>
                            </>
                          )
                        })()}
                      </div>

                      <div className="flex gap-3">
                        <button
                          type="button"
                          onClick={() => handleTeamSave(team)}
                          disabled={teamSavingId === team.id}
                          className="btn-primary !py-2 !px-5 cursor-pointer"
                        >
                          {teamSavingId === team.id ? 'Saving...' : 'Save Team'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleTeamDelete(team.id)}
                          className="text-sm text-red-600 hover:text-red-800 cursor-pointer bg-transparent border-0 px-0"
                        >
                          Delete team
                        </button>
                      </div>
                    </div>
                  )
                })}
                {teams.length === 0 && (
                  <p className="text-sm text-charcoal-light">No teams yet. Add one above.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
