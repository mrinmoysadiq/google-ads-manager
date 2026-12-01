import { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import SheetGrid from '../shared/SheetGrid'
import { C, CHANGE_TYPES, LEVELS, levelMeta } from '../shared/fbUi'
import { todayLocal } from '../../../utils/dates'
import { PRIORITIES, STATUSES, dueInfo, priorityMeta, statusMeta } from '../actions/actionUi'

const Dot = ({ color, children, textColor }) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: textColor || C.text }}>
    <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, flexShrink: 0 }} />{children}
  </span>
)

const accountCol = accounts => ({
  key: 'ad_account', label: 'Client', width: 190, type: 'select', sticky: true, placeholder: 'Client',
  options: accounts.map(a => ({ value: a.name, label: a.name })),
  render: r => <span style={{ fontWeight: 550 }}>{r.ad_account}</span>,
})
const buyerOptions = buyers => buyers.map(b => ({ value: b.name, label: b.name }))

// Rows that only exist on screen until their required cell is filled.
function useDraft(base, required, create) {
  const [draft, setDraft] = useState({})
  const row = { id: '__new', __draft: true, ...base, ...draft }
  async function change(key, value) {
    const next = { ...base, ...draft, [key]: value }
    const missing = required.filter(k => !next[k])
    if (missing.length) {
      setDraft(d => ({ ...d, [key]: value }))
      if (key === required[required.length - 1] && value) toast('Pick the client to save this row')
      return
    }
    setDraft({})
    const saved = await create(next)
    if (!saved) setDraft(Object.fromEntries(Object.entries(next).filter(([k]) => !(k in base))))
  }
  return [row, change]
}

export function ChangeSheet({ entries, accounts, buyers, scopeAccount, onUpdate, onCreate, onExpand }) {
  const showAccount = !scopeAccount
  const [draftRow, changeDraft] = useDraft(
    { date: todayLocal(), ...(scopeAccount ? { ad_account: scopeAccount } : {}) },
    ['ad_account', 'what_changed'],
    onCreate,
  )
  const columns = useMemo(() => [
    ...(showAccount ? [accountCol(accounts)] : []),
    { key: 'date', label: 'Date', width: 120, type: 'date' },
    { key: 'what_changed', label: 'What changed', width: 380, type: 'longtext', placeholder: 'Type what you changed…' },
    { key: 'why_changed', label: 'Why', width: 280, type: 'longtext' },
    { key: 'change_level', label: 'Level', width: 120, type: 'select', options: LEVELS.map(l => ({ value: l.value, label: l.short })),
      render: r => <Dot color={levelMeta(r.change_level).color}>{levelMeta(r.change_level).short}</Dot> },
    { key: 'changes_made_to', label: 'Type', width: 180, type: 'select', options: CHANGE_TYPES.map(t => ({ value: t.value, label: t.value })) },
    { key: 'campaign_name', label: 'Campaign', width: 220, type: 'text' },
    { key: 'media_buyer', label: 'By', width: 140, type: 'select', options: buyerOptions(buyers) },
  ], [showAccount, accounts, buyers])

  const rows = [draftRow, ...entries]
  return (
    <SheetGrid columns={columns} rows={rows}
      onChange={(row, key, value) => row.__draft ? changeDraft(key, value) : onUpdate(row, { [key]: value })}
      onExpand={row => !row.__draft && onExpand(row)}
      emptyHint="No changes yet — type in the first row to add one." />
  )
}

export function ActionSheet({ items, accounts, buyers, scopeAccount, myBuyer, onUpdate, onCreate, onToggleDone, onExpand }) {
  const showAccount = !scopeAccount
  const [draftRow, changeDraft] = useDraft(
    { requested_date: todayLocal(), status: 'todo', priority: 'normal', assignee: myBuyer || null, ...(scopeAccount ? { ad_account: scopeAccount } : {}) },
    ['ad_account', 'title'],
    onCreate,
  )
  const columns = useMemo(() => [
    { key: '__done', label: '✓', width: 52, type: 'check', sticky: true },
    ...(showAccount ? [accountCol(accounts)] : []),
    { key: 'title', label: 'Action item', width: 340, type: 'longtext', placeholder: 'What does the client want?' },
    { key: 'details', label: 'Notes', width: 260, type: 'longtext' },
    { key: 'status', label: 'Status', width: 130, type: 'select', options: STATUSES.map(s => ({ value: s.value, label: s.label })),
      render: r => <Dot color={statusMeta(r.status).color} textColor={r.status === 'done' ? '#4ade80' : C.text}>{statusMeta(r.status).label}{r.status === 'done' && r.change_log_id ? ' · logged' : ''}</Dot> },
    { key: 'assignee', label: 'Assigned', width: 140, type: 'select', options: buyerOptions(buyers) },
    { key: 'due_date', label: 'Due', width: 150, type: 'date',
      render: r => { const d = dueInfo(r); return <span style={{ color: d?.color || C.text }}>{d?.label}</span> } },
    { key: 'priority', label: 'Priority', width: 110, type: 'select', options: PRIORITIES.map(p => ({ value: p.value, label: p.label })),
      render: r => <Dot color={priorityMeta(r.priority).color} textColor={r.priority === 'high' ? '#f87171' : C.text}>{priorityMeta(r.priority).label}</Dot> },
    { key: 'requested_by', label: 'Requested by', width: 150, type: 'text' },
    { key: 'requested_date', label: 'Requested', width: 120, type: 'date' },
  ], [showAccount, accounts, buyers])

  const rows = [draftRow, ...items.map(i => ({ ...i, __done: i.status === 'done' }))]
  return (
    <SheetGrid columns={columns} rows={rows}
      rowStyle={r => r.status === 'done' && !r.__draft ? { opacity: 0.55 } : null}
      onChange={(row, key, value) => {
        if (row.__draft) { if (key !== '__done') changeDraft(key, value); return }
        if (key === '__done') return onToggleDone(row, !!value)
        if (key === 'status') {
          if (value === 'done') return onToggleDone(row, true)
          if (!value) return
        }
        if (key === 'title' && !value) { toast.error('An action item needs a description'); return }
        onUpdate(row, { [key]: value })
      }}
      onExpand={row => !row.__draft && onExpand(row)}
      emptyHint="No action items — type in the first row when a client asks for something." />
  )
}
