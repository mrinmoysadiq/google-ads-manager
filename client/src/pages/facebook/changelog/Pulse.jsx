import { C, CHANGE_TYPES, typeMeta } from '../shared/fbUi'
import { todayLocal, daysAgoLocal } from '../../../utils/dates'

/* At-a-glance strip above the sheet: a few numbers and the mix of change types. */

function Tile({ label, value, sub, tone, children, span = 1 }) {
  return (
    <div style={{ gridColumn: `span ${span}`, padding: '16px 18px', minWidth: 0, position: 'relative' }}>
      <div style={{ color: '#7d7973', fontSize: 11.5, fontWeight: 600, letterSpacing: '0.07em', textTransform: 'uppercase' }}>{label}</div>
      {children || (
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 8 }}>
          <span style={{ color: tone || C.text, fontSize: 26, fontWeight: 700, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{value}</span>
          {sub && <span style={{ color: C.muted, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sub}</span>}
        </div>
      )}
    </div>
  )
}

function Strip({ children, cols }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(${cols > 4 ? 150 : 170}px, 1fr))`, borderRadius: 16, overflow: 'hidden',
      background: 'linear-gradient(180deg, rgba(255,255,255,0.035), rgba(255,255,255,0.015))', border: '1px solid rgba(255,255,255,0.07)',
      boxShadow: '0 1px 0 rgba(255,255,255,0.04) inset' }}>
      {children}
    </div>
  )
}

function MixBar({ byType = {}, total }) {
  const parts = CHANGE_TYPES.map(t => ({ ...t, n: byType[t.value] || 0 })).filter(p => p.n > 0).sort((a, b) => b.n - a.n)
  const sum = parts.reduce((n, p) => n + p.n, 0)
  if (!sum) return <div style={{ color: C.faint, fontSize: 13.5, marginTop: 12 }}>No typed changes yet</div>
  return (
    <>
      <div style={{ display: 'flex', height: 8, borderRadius: 99, overflow: 'hidden', gap: 2, marginTop: 12, background: 'rgba(255,255,255,0.04)' }}>
        {parts.map(p => <div key={p.value} title={`${p.value}: ${p.n}`} style={{ flex: p.n, background: p.color, minWidth: 4 }} />)}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', marginTop: 10 }}>
        {parts.slice(0, 4).map(p => (
          <span key={p.value} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: C.muted, fontSize: 12.5, whiteSpace: 'nowrap' }}>
            <span style={{ width: 7, height: 7, borderRadius: 2, background: p.color }} />{p.value}
            <span style={{ color: C.faint, fontVariantNumeric: 'tabular-nums' }}>{Math.round(p.n / sum * 100)}%</span>
          </span>
        ))}
        {total > sum && <span style={{ color: C.faint, fontSize: 12.5 }}>{total - sum} untyped</span>}
      </div>
    </>
  )
}

export function ChangePulse({ stats, clients, lastLabel, rangeLabel, topType }) {
  const top = topType ? typeMeta(topType) : null
  return (
    <Strip cols={5}>
      <Tile label="Changes" value={stats?.total ?? '–'} sub={rangeLabel} />
      {clients != null
        ? <Tile label="Clients touched" value={clients} />
        : <Tile label="Most changed" value={top ? <span style={{ fontSize: 18, color: top.color }}>{top.value}</span> : '–'} />}
      <Tile label="Last change" value={<span style={{ fontSize: 20 }}>{lastLabel || '–'}</span>} />
      <Tile label="Change mix" span={2}><MixBar byType={stats?.byType} total={stats?.total || 0} /></Tile>
    </Strip>
  )
}

export function ActionPulse({ items }) {
  const today = todayLocal()
  const weekOut = (() => { const d = new Date(today + 'T00:00:00'); d.setDate(d.getDate() + 7); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })()
  const weekAgo = daysAgoLocal(6)
  const open = items.filter(i => i.status !== 'done')
  const overdue = open.filter(i => i.due_date && i.due_date < today).length
  const dueSoon = open.filter(i => i.due_date && i.due_date >= today && i.due_date <= weekOut).length
  const doing = open.filter(i => i.status === 'in_progress').length
  const doneWeek = items.filter(i => i.status === 'done' && (i.completed_at || '').slice(0, 10) >= weekAgo).length
  const high = open.filter(i => i.priority === 'high').length
  return (
    <Strip cols={5}>
      <Tile label="Open" value={open.length} sub={high ? `${high} high priority` : null} />
      <Tile label="Overdue" value={overdue} tone={overdue ? '#f87171' : C.text} />
      <Tile label="Due this week" value={dueSoon} tone={dueSoon ? '#fbbf24' : C.text} />
      <Tile label="In progress" value={doing} tone={doing ? '#60a5fa' : C.text} />
      <Tile label="Done · 7 days" value={doneWeek} tone={doneWeek ? '#4ade80' : C.text} />
    </Strip>
  )
}
