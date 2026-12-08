import { C } from '../shared/fbUi'
import { todayLocal, fmtDate } from '../../../utils/dates'

export const STATUSES = [
  { value: 'todo', label: 'To do', color: '#787774' },
  { value: 'in_progress', label: 'In progress', color: '#337ea9' },
  { value: 'done', label: 'Done', color: '#448361' },
]
export const statusMeta = v => STATUSES.find(s => s.value === v) || STATUSES[0]

export const PRIORITIES = [
  { value: 'high', label: 'High', color: '#d44c47' },
  { value: 'normal', label: 'Normal', color: '#787774' },
  { value: 'low', label: 'Low', color: '#9b9a97' },
]
export const priorityMeta = v => PRIORITIES.find(p => p.value === v) || PRIORITIES[1]

// Due date as a short label + colour. Done items never show as late.
export function dueInfo(item) {
  if (!item.due_date) return null
  const today = todayLocal()
  if (item.status === 'done') return { label: fmtDate(item.due_date), color: C.muted }
  const [y, m, d] = item.due_date.split('-').map(Number)
  const days = Math.round((new Date(y, m - 1, d) - new Date(today + 'T00:00:00')) / 86400000)
  if (days < 0) return { label: days === -1 ? 'Overdue · yesterday' : `Overdue · ${-days} days`, color: '#d44c47', late: true }
  if (days === 0) return { label: 'Due today', color: '#cb912f' }
  if (days === 1) return { label: 'Due tomorrow', color: C.text }
  return { label: `Due ${fmtDate(item.due_date)}`, color: C.muted }
}

// What the "mark done" change form starts with.
// "Why" is left empty for the person to fill in.
export function changeSeedFromAction(item, myBuyer) {
  return {
    ad_account: item.ad_account,
    date: todayLocal(),
    media_buyer: item.assignee || myBuyer || null,
    what_changed: [item.title, item.details].filter(Boolean).join('\n'),
  }
}
