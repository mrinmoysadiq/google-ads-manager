import { useState } from 'react'
import { C, CHANGE_TYPES, LEVELS, levelMeta } from '../shared/fbUi'
import { fmtDate } from '../../../utils/dates'

const th = { padding: '12px 16px', textAlign: 'left', color: C.muted, fontSize: 13.5, fontWeight: 500, whiteSpace: 'nowrap', borderBottom: `1px solid ${C.border}` }
const td = { padding: '14px 16px', verticalAlign: 'top', borderBottom: `1px solid ${C.border}`, fontSize: 14.5, color: C.text }
const clamp = n => ({ display: '-webkit-box', WebkitLineClamp: n, WebkitBoxOrient: 'vertical', overflow: 'hidden' })

const ico = d => <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d={d} /></svg>
const ICON_DUP = 'M8 8V5a2 2 0 012-2h9a2 2 0 012 2v9a2 2 0 01-2 2h-3M5 8h9a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2v-9a2 2 0 012-2z'
const ICON_DEL = 'M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4h6v3'

function RowAction({ label, danger, onClick, children }) {
  return (
    <button onClick={e => { e.stopPropagation(); onClick() }} title={label} aria-label={label}
      style={{ width: 30, height: 30, border: 'none', borderRadius: 7, background: 'transparent', color: C.muted, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
      onMouseEnter={e => { e.currentTarget.style.background = danger ? 'rgba(239,68,68,0.12)' : 'rgba(255,255,255,0.07)'; e.currentTarget.style.color = danger ? '#f87171' : C.text }}
      onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = C.muted }}>
      {children}
    </button>
  )
}

const Level = ({ value }) => {
  const l = levelMeta(value)
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, whiteSpace: 'nowrap' }}><span style={{ width: 8, height: 8, borderRadius: '50%', background: l.color }} />{l.short}</span>
}

export function ChangeTable({ entries, showAccount, onOpen, onDuplicate, onDelete, onSelectAccount }) {
  const [hover, setHover] = useState(null)
  return (
    <div style={{ border: `1px solid ${C.border}`, borderRadius: 12, overflowX: 'auto', background: C.card }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 900 }}>
        <thead>
          <tr>
            <th style={th}>Date</th>
            {showAccount && <th style={th}>Account</th>}
            <th style={th}>Level</th>
            <th style={th}>Type</th>
            <th style={th}>What changed</th>
            <th style={th}>Why</th>
            <th style={th}>By</th>
            <th style={{ ...th, width: 70 }} />
          </tr>
        </thead>
        <tbody>
          {entries.map(e => {
            const path = [e.campaign_name, e.ad_set_name, e.ad_name].filter(Boolean).join(' › ')
            return (
              <tr key={e.id} onClick={() => onOpen(e)} onMouseEnter={() => setHover(e.id)} onMouseLeave={() => setHover(null)}
                style={{ cursor: 'pointer', background: hover === e.id ? 'rgba(255,255,255,0.025)' : 'transparent' }}>
                <td style={{ ...td, whiteSpace: 'nowrap', color: C.muted }}>{fmtDate(e.date)}</td>
                {showAccount && (
                  <td style={{ ...td, whiteSpace: 'nowrap' }}>
                    <button onClick={ev => { ev.stopPropagation(); onSelectAccount(e.ad_account) }} style={{ border: 'none', background: 'none', padding: 0, color: C.text, fontSize: 14.5, fontWeight: 550, cursor: 'pointer' }}>{e.ad_account || '—'}</button>
                  </td>
                )}
                <td style={td}><Level value={e.change_level} /></td>
                <td style={{ ...td, whiteSpace: 'nowrap', color: e.changes_made_to ? C.text : C.faint }}>{e.changes_made_to || '—'}</td>
                <td style={{ ...td, minWidth: 260, maxWidth: 420 }}>
                  <div style={{ ...clamp(2), lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{e.what_changed}</div>
                  {path && <div style={{ color: C.muted, fontSize: 13, marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={path}>{path}</div>}
                  {e.action_item_id && <div style={{ color: '#4ade80', fontSize: 13, marginTop: 4 }}>✓ From action item</div>}
                </td>
                <td style={{ ...td, color: C.muted, minWidth: 180, maxWidth: 300 }}><div style={{ ...clamp(2), lineHeight: 1.5 }}>{e.why_changed || '—'}</div></td>
                <td style={{ ...td, whiteSpace: 'nowrap', color: C.muted }}>{e.media_buyer || '—'}</td>
                <td style={{ ...td, padding: '10px 10px', whiteSpace: 'nowrap' }}>
                  <div style={{ display: 'flex', gap: 2, opacity: hover === e.id ? 1 : 0 }}>
                    <RowAction label="Log a similar change" onClick={() => onDuplicate(e)}>{ico(ICON_DUP)}</RowAction>
                    <RowAction label="Delete" danger onClick={() => onDelete(e)}>{ico(ICON_DEL)}</RowAction>
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

export const BOARD_GROUPS = [
  { key: 'level', label: 'Level' },
  { key: 'type', label: 'Change type' },
  { key: 'buyer', label: 'Media buyer' },
]

function columnsFor(groupBy, entries, buyers) {
  if (groupBy === 'type') {
    const cols = CHANGE_TYPES.map(t => ({ key: t.value, label: t.value, color: C.accent, match: e => e.changes_made_to === t.value }))
    cols.push({ key: '_none', label: 'No type', color: C.faint, match: e => !e.changes_made_to || !CHANGE_TYPES.some(t => t.value === e.changes_made_to) })
    return cols
  }
  if (groupBy === 'buyer') {
    const names = [...new Set([...buyers.map(b => b.name), ...entries.map(e => e.media_buyer).filter(Boolean)])]
    const cols = names.map(n => ({ key: n, label: n, color: C.accent, match: e => e.media_buyer === n }))
    cols.push({ key: '_none', label: 'No media buyer', color: C.faint, match: e => !e.media_buyer })
    return cols
  }
  return LEVELS.map(l => ({ key: l.value, label: l.short, color: l.color, match: e => e.change_level === l.value }))
}

export function ChangeBoard({ entries, buyers, groupBy, showAccount, onOpen }) {
  const cols = columnsFor(groupBy, entries, buyers)
    .map(c => ({ ...c, items: entries.filter(c.match) }))
    .filter(c => groupBy === 'level' || c.items.length > 0)

  return (
    <div style={{ display: 'flex', gap: 16, overflowX: 'auto', paddingBottom: 10, alignItems: 'flex-start' }}>
      {cols.map(col => (
        <section key={col.key} style={{ flex: '0 0 300px', background: 'rgba(255,255,255,0.02)', border: `1px solid ${C.border}`, borderRadius: 14, padding: 12 }}>
          <header style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 4px 12px' }}>
            <span style={{ width: 9, height: 9, borderRadius: '50%', background: col.color }} />
            <span style={{ color: C.text, fontSize: 15, fontWeight: 600 }}>{col.label}</span>
            <span style={{ color: C.muted, fontSize: 14 }}>{col.items.length}</span>
          </header>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {col.items.map(e => (
              <article key={e.id} onClick={() => onOpen(e)}
                style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: 14, cursor: 'pointer' }}
                onMouseEnter={ev => { ev.currentTarget.style.borderColor = 'rgba(255,255,255,0.18)' }}
                onMouseLeave={ev => { ev.currentTarget.style.borderColor = C.border }}>
                {showAccount && e.ad_account && <div style={{ color: C.text, fontSize: 14, fontWeight: 600, marginBottom: 6 }}>{e.ad_account}</div>}
                <div style={{ color: C.text, fontSize: 14.5, lineHeight: 1.5, whiteSpace: 'pre-wrap', ...clamp(4) }}>{e.what_changed}</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10, color: C.muted, fontSize: 13 }}>
                  <span>{fmtDate(e.date)}</span>
                  {groupBy !== 'type' && e.changes_made_to && <><span style={{ color: C.faint }}>·</span><span>{e.changes_made_to}</span></>}
                  {groupBy !== 'level' && <><span style={{ color: C.faint }}>·</span><span>{levelMeta(e.change_level).short}</span></>}
                  {groupBy !== 'buyer' && e.media_buyer && <><span style={{ color: C.faint }}>·</span><span>{e.media_buyer}</span></>}
                </div>
              </article>
            ))}
            {col.items.length === 0 && <p style={{ color: C.faint, fontSize: 14, textAlign: 'center', padding: '20px 8px', margin: 0 }}>None</p>}
          </div>
        </section>
      ))}
    </div>
  )
}
