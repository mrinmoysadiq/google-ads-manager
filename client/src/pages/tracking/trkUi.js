import api from '../../utils/api'
import { shortStamp } from '../../utils/dates'
import { C as BASE } from '../facebook/shared/fbUi'

export { btn, inputStyle, labelStyle, selectStyles } from '../facebook/shared/fbUi'

// Quiet, desaturated palette: jade for "working", coral for "broken", brass for "open / late".
export const C = {
  ...BASE,
  brand: '#8fd0a4',
  brandSoft: 'rgba(143,208,164,0.08)',
  brandLine: 'rgba(143,208,164,0.30)',
  brandFaint: 'rgba(143,208,164,0.035)',
  working: '#6cc496',
  workingText: '#a3dcbb',
  workingSoft: 'rgba(108,196,150,0.08)',
  workingLine: 'rgba(108,196,150,0.28)',
  broken: '#e07a6f',
  brokenText: '#eea59c',
  brokenSoft: 'rgba(224,122,111,0.08)',
  brokenLine: 'rgba(224,122,111,0.30)',
  open: '#d4a85f',
  openText: '#e3c48f',
  openSoft: 'rgba(212,168,95,0.08)',
  openLine: 'rgba(212,168,95,0.30)',
  pending: '#57534d',
  hair: 'rgba(255,255,255,0.06)',
}

// Small uppercase label above a heading or a figure.
export const eyebrow = { color: '#7d7973', fontSize: 11, fontWeight: 600, letterSpacing: '0.12em', textTransform: 'uppercase' }
// Page heading.
export const h1Style = { margin: '4px 0 0', color: C.text, fontSize: 28, fontWeight: 600, letterSpacing: '-0.025em', lineHeight: 1.15 }
// Card surface shared by every tracking page.
export const card = { background: C.surface, border: `1px solid ${C.border}`, borderRadius: 14, boxShadow: C.shadow }

// Status buttons: a refined filled "Working" and a quiet "Broken".
export const statusBtn = {
  working: { display: 'inline-flex', alignItems: 'center', gap: 7, padding: '9px 16px', borderRadius: 9, fontSize: 14, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap',
    background: 'linear-gradient(180deg, #82d0a5 0%, #62b98b 100%)', color: '#0c2418', border: '1px solid rgba(255,255,255,0.12)',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.25), 0 1px 2px rgba(0,0,0,0.4), 0 8px 20px -10px rgba(108,196,150,0.55)' },
  broken: { display: 'inline-flex', alignItems: 'center', gap: 7, padding: '9px 16px', borderRadius: 9, fontSize: 14, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap',
    background: 'linear-gradient(180deg, rgba(224,122,111,0.12), rgba(224,122,111,0.06))', color: '#eea59c', border: '1px solid rgba(224,122,111,0.30)',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.04), 0 1px 2px rgba(0,0,0,0.35)' },
}

export const PLATFORMS = {
  site: { label: 'Website', short: 'Site', color: '#b3a6d9' },
  google: { label: 'Google Ads', short: 'Google', color: '#7fa7e6' },
  meta: { label: 'Meta', short: 'Meta', color: '#6f9be8' },
}
export const platformMeta = p => PLATFORMS[p] || PLATFORMS.site

export const apiError = (err, fallback = 'Something went wrong') => err?.response?.data?.error || fallback

// Full URL for a stored screenshot (the API may live on another origin in production).
export const shotSrc = url => (url ? `${(api.defaults.baseURL || '/api').replace(/\/$/, '')}${url}` : null)

// ─── dates (all local time) ──────────────────────────────────────────────────

export const pad = n => String(n).padStart(2, '0')
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const todayStr = () => ymd(new Date())
export const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
export const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d) }
export const isWorkday = (s, workdays) => workdays.includes(parseYmd(s).getDay())

export function dayLabel(s) {
  const t = todayStr()
  if (s === t) return 'Today'
  if (s === addDays(t, -1)) return 'Yesterday'
  return parseYmd(s).toLocaleDateString('en-US', { weekday: 'long' })
}
export const longDate = s => `${parseYmd(s).toLocaleDateString('en-US', { weekday: 'long' })}, ${shortStamp(parseYmd(s))}`
export const shortDate = s => shortStamp(parseYmd(s))
export const timeOf = iso => (iso ? new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '')
export const fmtTime = hhmm => { const [h, m] = hhmm.split(':').map(Number); const d = new Date(); d.setHours(h, m, 0, 0); return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) }

export function dueAt(date, dueTime) {
  const d = parseYmd(date); const [h, m] = dueTime.split(':').map(Number); d.setHours(h, m, 0, 0); return d
}
export function durationLabel(ms) {
  const mins = Math.max(0, Math.round(ms / 60000))
  if (mins < 60) return `${mins}m`
  const h = Math.floor(mins / 60), m = mins % 60
  return m ? `${h}h ${m}m` : `${h}h`
}
export function daysOpen(issue) {
  const start = parseYmd(issue.opened_date)
  const end = issue.fixed_at ? new Date(issue.fixed_at) : new Date()
  return Math.max(0, Math.round((new Date(end.getFullYear(), end.getMonth(), end.getDate()) - start) / 86400000))
}
export const sinceLabel = issue => {
  const n = daysOpen(issue)
  return n === 0 ? 'today' : n === 1 ? '1 day' : `${n} days`
}

// ─── per-client status for a day ─────────────────────────────────────────────

// checksByKey: Map of `${client_id}:${step_id}` → check
export function clientDayState(client, checksByKey) {
  const ids = client.step_ids || []
  const checks = ids.map(id => checksByKey.get(`${client.id}:${id}`)).filter(Boolean)
  const broken = checks.filter(c => c.status === 'broken').length
  const done = checks.length
  const total = ids.length
  const state = total === 0 ? 'empty' : done === 0 ? 'todo' : done < total ? 'partial' : broken ? 'broken' : 'done'
  const last = checks.reduce((m, c) => (c.checked_at > m ? c.checked_at : m), '')
  return { done, total, broken, state, last }
}

export const STATE_META = {
  todo: { label: 'Not started', color: C.pending },
  partial: { label: 'In progress', color: C.brand },
  done: { label: 'All working', color: C.working },
  broken: { label: 'Broken', color: C.broken },
  empty: { label: 'No steps', color: C.pending },
}

// Steps saved less than this many seconds after the previous one get a "quick" flag in the overview.
export const QUICK_SECONDS = 20

// ─── screenshots: compress in the browser before upload ──────────────────────

const MAX_SIDE = 1800

export async function compressImage(file) {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const w = Math.round(bitmap.width * scale), h = Math.round(bitmap.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w; canvas.height = h
  canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h)
  bitmap.close?.()
  let data = canvas.toDataURL('image/webp', 0.82)
  if (!data.startsWith('data:image/webp')) data = canvas.toDataURL('image/jpeg', 0.85)
  return { data, width: w, height: h, name: file.name || 'screenshot', id: `${Date.now()}-${Math.random().toString(36).slice(2)}` }
}

export function imageFilesFrom(dataTransfer) {
  if (!dataTransfer) return []
  const files = [...(dataTransfer.files || [])].filter(f => f.type.startsWith('image/'))
  if (files.length) return files
  return [...(dataTransfer.items || [])].filter(i => i.kind === 'file' && i.type.startsWith('image/')).map(i => i.getAsFile()).filter(Boolean)
}

// ─── phone number match steps (step.kind === 'phone_match') ─────────────────
// One number + a screenshot per source; all three must be the same number.
export const PHONE_SLOTS = [
  { key: 'landing', label: 'Landing page', short: 'Landing page' },
  { key: 'ads', label: 'Google Ads call asset', short: 'Call asset' },
  { key: 'ghl', label: 'GHL tracking number', short: 'GHL' },
]
// Compare on the last 10 digits so "+1 (555) 123-4567" and "555.123.4567" count as the same.
export const phoneKey = v => String(v || '').replace(/\D/g, '').slice(-10)
export const numbersFilled = n => PHONE_SLOTS.every(s => phoneKey(n?.[s.key]).length >= 7)
export const numbersMatch = n => numbersFilled(n) && PHONE_SLOTS.every(s => phoneKey(n[s.key]) === phoneKey(n.landing))
