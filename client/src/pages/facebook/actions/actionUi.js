import { C } from '../shared/fbUi'
import { todayLocal, fmtDate } from '../../../utils/dates'

export const STATUSES = [
  { value: 'todo', label: 'To do', color: '#8a8680' },
  { value: 'in_progress', label: 'In progress', color: '#3b82f6' },
  { value: 'done', label: 'Done', color: '#22c55e' },
]
export const statusMeta = v => STATUSES.find(s => s.value === v) || STATUSES[0]

export const PRIORITIES = [
  { value: 'high', label: 'High', color: '#ef4444' },
  { value: 'normal', label: 'Normal', color: '#a8a29e' },
  { value: 'low', label: 'Low', color: '#78716c' },
]
export const priorityMeta = v => PRIORITIES.find(p => p.value === v) || PRIORITIES[1]

// Due date as a short label + colour. Done items never show as late.
export function dueInfo(item) {
  if (!item.due_date) return null
  const today = todayLocal()
  if (item.status === 'done') return { label: fmtDate(item.due_date), color: C.muted }
  const [y, m, d] = item.due_date.split('-').map(Number)
  const days = Math.round((new Date(y, m - 1, d) - new Date(today + 'T00:00:00')) / 86400000)
  if (days < 0) return { label: days === -1 ? 'Overdue · yesterday' : `Overdue · ${-days} days`, color: '#f87171', late: true }
  if (days === 0) return { label: 'Due today', color: '#fbbf24' }
  if (days === 1) return { label: 'Due tomorrow', color: C.text }
  return { label: `Due ${fmtDate(item.due_date)}`, color: C.muted }
}

// What the "mark done" change form starts with.
export function changeSeedFromAction(item, myBuyer) {
  const why = item.requested_by ? `Client request from ${item.requested_by}` : 'Client request'
  return {
    ad_account: item.ad_account,
    date: todayLocal(),
    media_buyer: item.assignee || myBuyer || null,
    what_changed: [item.title, item.details].filter(Boolean).join('\n'),
    why_changed: `${why}: ${item.title}`,
  }
}
