import { useCallback, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import SheetGrid from '../../facebook/shared/SheetGrid'
import ColumnsManager from '../../facebook/shared/ColumnsManager'
import { customPatch, layoutColumns, useSheetColumns, withCustom } from '../../facebook/shared/sheetColumns'
import { C, CAMPAIGN_TYPES, CHANGE_TYPES, LEVELS, campaignTypeMeta, initials, isPmax, levelMeta, typeMeta } from '../shared/gUi'
import { NAME_KIND, PARENT_OF, nameOptions, parentsFor, useSavedNames } from '../shared/names'
import { todayLocal, shortStamp } from '../../../utils/dates'
import { PRIORITIES, STATUSES, dueInfo } from '../../facebook/actions/actionUi'

// Soft coloured tag, Airtable-style.
const Pill = ({ color, children }) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: '100%', padding: '1px 10px 1px 8px', borderRadius: 999,
    background: `${color}1a`, boxShadow: `inset 0 0 0 1px ${color}33`, color, fontSize: 12.5, fontWeight: 600, lineHeight: '22px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
    <span style={{ width: 6, height: 6, borderRadius: '50%', background: color, flexShrink: 0 }} />{children}
  </span>
)

// Stable colour per name, for client tiles and people.
const HUES = ['#818cf8', '#60a5fa', '#34d399', '#fbbf24', '#f472b6', '#a78bfa', '#2dd4bf', '#fb923c', '#f87171', '#38bdf8']
const hueOf = (name = '') => HUES[[...name].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7) % HUES.length]

const ClientTag = ({ name }) => (
  <span style={{ display: 'inline-flex', alignItems: 'flex-start', gap: 10, minWidth: 0 }}>
    <span style={{ width: 24, height: 24, borderRadius: 7, flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      background: `${hueOf(name)}24`, color: hueOf(name), fontSize: 10.5, fontWeight: 750, letterSpacing: '0.02em' }}>{initials(name)}</span>
    <span style={{ fontWeight: 600, lineHeight: '24px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
  </span>
)

const Person = ({ name }) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
    <span style={{ width: 22, height: 22, borderRadius: '50%', flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      background: `linear-gradient(135deg, ${hueOf(name)}, ${hueOf(name + '·')})`, color: '#111', fontSize: 9.5, fontWeight: 800 }}>{initials(name)}</span>
    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name.split(/\s+/)[0]}</span>
  </span>
)

const DateCell = ({ value }) => {
  const [y, m, d] = value.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return (
    <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 6, fontVariantNumeric: 'tabular-nums' }}>
      <span>{shortStamp(dt)}</span>
      <span style={{ color: C.faint, fontSize: 12.5 }}>{dt.toLocaleDateString(undefined, { weekday: 'short' })}</span>
    </span>
  )
}

// Campaign › ad group › ad / keyword, each wrapping instead of being cut off.
const NameText = ({ value, tone }) => <span style={{ color: tone, fontSize: 13.5 }}>{value}</span>

// "Today", "Yesterday", "Monday, 30th Nov'26" headers for the change log.
function dayGroup(row) {
  if (!row.date) return null
  const today = todayLocal()
  const [y, m, d] = row.date.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  const days = Math.round((new Date(today + 'T00:00:00') - dt) / 86400000)
  const full = `${dt.toLocaleDateString('en-US', { weekday: 'long' })}, ${shortStamp(dt)}`
  if (days === 0) return { key: row.date, label: 'Today', sub: full }
  if (days === 1) return { key: row.date, label: 'Yesterday', sub: full }
  return { key: row.date, label: full }
}

const accountCol = accounts => ({
  key: 'ad_account', label: 'Client', width: 210, type: 'select', sticky: true, placeholder: 'Pick a client',
  options: accounts.map(a => ({ value: a.name, label: a.name })),
  render: r => <ClientTag name={r.ad_account} />,
})
const peopleOptions = (buyers, me) => {
  const opts = buyers.map(b => ({ value: b.name, label: b.name }))
  if (me && !opts.some(o => o.value === me)) opts.unshift({ value: me, label: me })
  return opts
}

export function ChangeSheet({ entries, accounts, buyers, scopeAccount, me, onUpdate, onCreate, onExpand }) {
  const showAccount = !scopeAccount
  const layout = useSheetColumns('google', 'changes')
  const [managing, setManaging] = useState(false)
  const names = useSavedNames()
  const accountOf = row => row.ad_account || scopeAccount
  const nameCol = (key, label, width, tone) => ({
    key, label, width, type: 'combo', placeholder: typeof label === 'function' ? label({}) : label,
    render: r => <NameText value={r[key]} tone={tone} />,
    suggest: row => nameOptions(names.items(accountOf(row)), NAME_KIND[key], PARENT_OF[key] && row[PARENT_OF[key]]),
    onForget: (row, name) => names.hide(accountOf(row), NAME_KIND[key], name),
    emptyLabel: row => accountOf(row) ? `No saved ${(typeof label === 'function' ? label(row) : label).toLowerCase()} names yet — type one, it’s saved with the change` : 'Pick the client first to see saved names',
  })
  const defs = useMemo(() => [
    ...(showAccount ? [accountCol(accounts)] : []),
    { key: 'what_changed', label: 'Update', width: 340, type: 'longtext', placeholder: 'Type the update…', sticky: !showAccount,
      render: r => <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontWeight: 500 }}>{r.what_changed}</span> },
    { key: 'before_value', label: 'Before', width: 120, type: 'text', placeholder: 'e.g. $50/day',
      render: r => <span style={{ color: C.muted }}>{r.before_value}</span> },
    { key: 'after_value', label: 'After', width: 140, type: 'text', placeholder: 'e.g. $80/day',
      render: r => r.after_value ? <span style={{ display: 'inline-flex', gap: 6, fontWeight: 600 }}>{r.before_value && <span style={{ color: C.faint, fontWeight: 400 }}>→</span>}{r.after_value}</span> : null },
    { key: 'why_changed', label: 'Why', width: 260, type: 'longtext', render: r => <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', color: '#b3aea6' }}>{r.why_changed}</span> },
    { key: 'date', label: 'Date', width: 118, type: 'date', render: r => <DateCell value={r.date} /> },
    { key: 'media_buyer', label: 'By', width: 150, type: 'select', options: peopleOptions(buyers, me), render: r => <Person name={r.media_buyer} /> },
    { key: 'changes_made_to', label: 'Type', width: 186, type: 'select', options: CHANGE_TYPES.map(t => ({ value: t.value, label: t.value })),
      render: r => <Pill color={typeMeta(r.changes_made_to).color}>{r.changes_made_to}</Pill> },
    { key: 'campaign_type', label: 'Campaign type', width: 150, type: 'select', options: CAMPAIGN_TYPES.map(t => ({ value: t.value, label: t.value })),
      render: r => <Pill color={campaignTypeMeta(r.campaign_type).color}>{campaignTypeMeta(r.campaign_type).short}</Pill> },
    { key: 'change_level', label: 'Level', width: 120, type: 'select', options: LEVELS.map(l => ({ value: l.value, label: l.short })),
      render: r => <Pill color={levelMeta(r.change_level).color}>{levelMeta(r.change_level).short}</Pill> },
    nameCol('campaign_name', 'Campaign', 260, C.text),
    { ...nameCol('ad_group_name', row => isPmax(row.campaign_type) ? 'Asset group' : 'Ad group', 240, '#c9c4bb'), label: 'Ad group / asset group' },
    { ...nameCol('ad_name', () => 'Ad / keyword', 230, '#bdb8ae'), label: 'Ad / keyword' },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [showAccount, accounts, buyers, me, names.items])
  const columns = useMemo(() => layoutColumns(defs, layout.cols), [defs, layout.cols])

  // Picking a known name fills in its campaign type, campaign and ad group when those are empty.
  const withParents = (row, key, value) => {
    const patch = { [key]: value }
    if (!(key in NAME_KIND)) return patch
    Object.entries(parentsFor(names.items(accountOf(row)), key, value)).forEach(([k, v]) => { if (!row[k]) patch[k] = v })
    return patch
  }

  const rows = useMemo(() => withCustom(entries), [entries])
  return (
    <>
    <SheetGrid columns={columns} rows={rows} groupBy={dayGroup}
      onResize={layout.resize} onAddColumn={() => setManaging(true)}
      onChange={async (row, key, value) => {
        if (key.startsWith('cf_')) return onUpdate(row, customPatch(row, key, value))
        const patch = withParents(row, key, value)
        await onUpdate(row, patch)
        if (key in NAME_KIND || key === 'ad_account') names.refresh(key === 'ad_account' ? value : accountOf(row))
      }}
      onExpand={onExpand}
      emptyHint="No changes yet" />
    {managing && <ColumnsManager module="google" sheet="changes" title="Change log columns" onClose={() => setManaging(false)} />}
    </>
  )
}

export function ActionSheet({ items, accounts, buyers, scopeAccount, me, onUpdate, onCreate, onToggleDone, onExpand }) {
  const showAccount = !scopeAccount
  const layout = useSheetColumns('google', 'actions')
  const [managing, setManaging] = useState(false)
  const defs = useMemo(() => [
    ...(showAccount ? [accountCol(accounts)] : []),
    { key: 'title', label: 'Action item', width: 340, type: 'longtext', placeholder: 'What does the client want?',
      render: r => <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontWeight: 500, textDecorationLine: r.status === 'done' ? 'line-through' : 'none', textDecorationColor: 'rgba(255,255,255,0.3)' }}>{r.title}</span> },
    { key: 'added_date', label: 'Added', width: 120, type: 'date', render: r => <DateCell value={r.added_date} /> },
    { key: 'due_date', label: 'Due', width: 160, type: 'date',
      render: r => { const d = dueInfo(r); return <span style={{ color: d?.color || C.text, fontWeight: d?.late ? 600 : 400 }}>{d?.label}</span> } },
    { key: 'details', label: 'Notes', width: 260, type: 'longtext', render: r => <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', color: '#b3aea6' }}>{r.details}</span> },
    { key: 'requested_date', label: 'Requested', width: 120, type: 'date', render: r => <DateCell value={r.requested_date} /> },
    { key: 'status', label: 'Status', width: 140, type: 'select', defaultHidden: true, options: STATUSES.map(s => ({ value: s.value, label: s.label })),
      render: r => { const s = STATUSES.find(x => x.value === r.status); return s ? <Pill color={s.color}>{s.label}</Pill> : null } },
    { key: 'assignee', label: 'Assigned to', width: 150, type: 'select', defaultHidden: true, options: peopleOptions(buyers, me), render: r => <Person name={r.assignee} /> },
    { key: 'priority', label: 'Priority', width: 120, type: 'select', defaultHidden: true, options: PRIORITIES.map(p => ({ value: p.value, label: p.label })),
      render: r => { const p = PRIORITIES.find(x => x.value === r.priority); return p ? <Pill color={p.color}>{p.label}</Pill> : null } },
    { key: 'requested_by', label: 'Requested by', width: 160, type: 'text', defaultHidden: true },
    // Read-only: who added the item and who marked it done (set by the server from the signed-in user).
    { key: 'created_by', label: 'Added by', width: 140, editable: false, render: r => <Person name={r.created_by} /> },
    { key: 'completed_by', label: 'Done by', width: 190, editable: false,
      render: r => r.status === 'done' && r.completed_by
        ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Person name={r.completed_by} />{r.completed_at && <span style={{ color: C.faint, fontSize: 12.5 }}>{shortStamp(new Date(r.completed_at.replace(' ', 'T') + 'Z'))}</span>}</span>
        : null },
  ], [showAccount, accounts, buyers, me])
  const columns = useMemo(() => layoutColumns(defs, layout.cols, [{ key: '__done', label: '', width: 48, type: 'check', sticky: true }]), [defs, layout.cols])

  const rows = useMemo(() => withCustom(items).map(i => ({ ...i, added_date: i.added_date || i.created_at?.slice(0, 10) || null, __done: i.status === 'done' })), [items])
  const rowStyle = useCallback(r => r.status === 'done' ? { opacity: 0.5 } : null, [])
  return (
    <>
    <SheetGrid columns={columns} rows={rows} rowStyle={rowStyle}
      onResize={layout.resize} onAddColumn={() => setManaging(true)}
      onChange={(row, key, value) => {
        if (key === '__done') return onToggleDone(row, !!value)
        if (key.startsWith('cf_')) return onUpdate(row, customPatch(row, key, value))
        if (key === 'status') {
          if (value === 'done') return onToggleDone(row, true)
          if (!value) return
        }
        if (key === 'title' && !value) { toast.error('An action item needs a description'); return }
        onUpdate(row, { [key]: value })
      }}
      onExpand={onExpand}
      emptyHint="No action items" />
    {managing && <ColumnsManager module="google" sheet="actions" title="Action item columns" onClose={() => setManaging(false)} />}
    </>
  )
}
