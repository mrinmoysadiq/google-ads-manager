import api from '../../utils/api'
import { shortStamp } from '../../utils/dates'
import { C as BASE } from '../facebook/shared/fbUi'

export { btn, inputStyle, labelStyle, selectStyles, tagStyle, TAGS } from '../facebook/shared/fbUi'

// Notion dark palette: blue for "in progress", green for "working", red for "broken", yellow for "open / late".
export const C = {
  ...BASE,
  brand: '#2383e2',
  brandSoft: 'rgba(35,131,226,0.14)',
  brandLine: 'rgba(35,131,226,0.5)',
  brandFaint: 'rgba(35,131,226,0.07)',
  working: '#529e72',
  workingText: '#6cc08e',
  workingSoft: '#1f2c24',
  workingLine: 'rgba(82,158,114,0.4)',
  broken: '#df5452',
  brokenText: '#ef7a74',
  brokenSoft: '#352222',
  brokenLine: 'rgba(223,84,82,0.4)',
  open: '#ca9849',
  openText: '#dcae62',
  openSoft: '#332b1c',
  openLine: 'rgba(202,152,73,0.45)',
  pending: '#8b8a86',
  hair: 'rgba(255,255,255,0.094)',
}

// Small grey label above a heading or a figure.
export const eyebrow = { color: '#8b8a86', fontSize: 13, fontWeight: 500 }
// Page heading: Notion's serif page title.
export const h1Style = { margin: '4px 0 0', color: C.text, fontFamily: C.serif, fontSize: 32, fontWeight: 700, letterSpacing: '-0.01em', lineHeight: 1.2 }
// Card surface shared by every tracking page.
export const card = { background: '#202020', border: `1px solid ${C.border}`, borderRadius: 8, boxShadow: 'none' }

// Status buttons: flat green "Working" and an outlined red "Broken".
const sb = { display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 6, fontSize: 14, fontWeight: 500, cursor: 'pointer', whiteSpace: 'nowrap', boxShadow: 'none' }
export const statusBtn = {
  working: { ...sb, background: '#2f7a4f', color: '#fff', border: '1px solid #2f7a4f' },
  broken: { ...sb, background: 'transparent', color: '#ef7a74', border: '1px solid rgba(223,84,82,0.45)' },
}

export const PLATFORMS = {
  site: { label: 'Website', short: 'Site', color: '#9d68d3' },
  google: { label: 'Google Ads', short: 'Google', color: '#ca9849' },
  meta: { label: 'Meta', short: 'Meta', color: '#529cca' },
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
