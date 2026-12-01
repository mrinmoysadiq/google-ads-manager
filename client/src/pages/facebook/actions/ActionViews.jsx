import { useState } from 'react'
import { C } from '../shared/fbUi'
import { fmtDate } from '../../../utils/dates'
import { STATUSES, dueInfo, priorityMeta, statusMeta } from './actionUi'

const th = { padding: '12px 16px', textAlign: 'left', color: C.muted, fontSize: 13.5, fontWeight: 500, whiteSpace: 'nowrap', borderBottom: `1px solid ${C.border}` }
const td = { padding: '14px 16px', verticalAlign: 'middle', borderBottom: `1px solid ${C.border}`, fontSize: 14.5, color: C.text }

function CheckCircle({ done, onClick }) {
  const [hover, setHover] = useState(false)
  return (
    <button onClick={e => { e.stopPropagation(); onClick() }} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
      aria-label={done ? 'Done' : 'Mark done'} title={done ? 'Done' : 'Mark done'}
      style={{ width: 22, height: 22, borderRadius: '50%', flexShrink: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0,
        border: `2px solid ${done ? '#22c55e' : hover ? '#22c55e' : 'rgba(255,255,255,0.25)'}`, background: done ? '#22c55e' : 'transparent', color: done ? '#0b0b0b' : '#22c55e' }}>
      {(done || hover) && <svg width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3.5}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>}
    </button>
  )
}

function StatusSelect({ item, onMove, onComplete }) {
  const s = statusMeta(item.status)
  if (item.status === 'done') {
    return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#4ade80', fontSize: 14 }}>Done{item.change_log_id ? ' · logged' : ''}</span>
  }
  return (
    <select value={item.status} onClick={e => e.stopPropagation()}
      onChange={e => { const v = e.target.value; v === 'done' ? onComplete(item) : onMove(item, v) }}
      style={{ background: `${s.color}1f`, color: item.status === 'todo' ? C.text : '#93c5fd', border: 'none', borderRadius: 8, padding: '6px 8px', fontSize: 14, cursor: 'pointer', outline: 'none' }}>
      {STATUSES.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  )
}

const Due = ({ item }) => {
  const d = dueInfo(item)
  return d ? <span style={{ color: d.color, fontSize: 14, whiteSpace: 'nowrap' }}>{d.label}</span> : <span style={{ color: C.faint }}>—</span>
}

const Priority = ({ value }) => {
  const p = priorityMeta(value)
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: value === 'high' ? '#f87171' : C.muted, fontSize: 14 }}>
    <span style={{ width: 8, height: 8, borderRadius: '50%', background: p.color }} />{p.label}
  </span>
}

export function ActionTable({ items, showAccount, onOpen, onMove, onComplete }) {
  return (
    <div style={{ border: `1px solid ${C.border}`, borderRadius: 12, overflowX: 'auto', background: C.card }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 820 }}>
        <thead>
          <tr>
            <th style={{ ...th, width: 22, paddingRight: 0 }} />
            <th style={th}>Action item</th>
            {showAccount && <th style={th}>Account</th>}
            <th style={th}>Status</th>
            <th style={th}>Priority</th>
            <th style={th}>Due</th>
            <th style={th}>Assigned</th>
          </tr>
        </thead>
        <tbody>
          {items.map(it => {
            const done = it.status === 'done'
            return (
              <tr key={it.id} onClick={() => onOpen(it)} style={{ cursor: 'pointer', opacity: done ? 0.6 : 1 }}
                onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.025)' }}
                onMouseLeave={e => { e.currentTarget.style.background = 'transparent' }}>
                <td style={{ ...td, paddingRight: 0 }}><CheckCircle done={done} onClick={() => done ? onOpen(it) : onComplete(it)} /></td>
                <td style={{ ...td, maxWidth: 420 }}>
                  <div style={{ fontWeight: 550, lineHeight: 1.4 }}>{it.title}</div>
                  {(it.details || it.requested_by) && (
                    <div style={{ color: C.muted, fontSize: 13.5, marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {it.requested_by && <>From {it.requested_by}{it.details ? ' · ' : ''}</>}{it.details}
                    </div>
                  )}
                </td>
                {showAccount && <td style={{ ...td, whiteSpace: 'nowrap', color: C.muted }}>{it.ad_account || '—'}</td>}
                <td style={td}><StatusSelect item={it} onMove={onMove} onComplete={onComplete} /></td>
                <td style={td}><Priority value={it.priority} /></td>
                <td style={td}><Due item={it} /></td>
                <td style={{ ...td, whiteSpace: 'nowrap', color: it.assignee ? C.text : C.faint }}>{it.assignee || '—'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function BoardCard({ item, showAccount, onOpen, onComplete, onDragStart }) {
  const done = item.status === 'done'
  const due = dueInfo(item)
  return (
    <div draggable={!done} onDragStart={e => onDragStart(e, item)} onClick={() => onOpen(item)}
      style={{ background: C.card, border: `1px solid ${due?.late ? 'rgba(248,113,113,0.35)' : C.border}`, borderRadius: 10, padding: '14px 14px', cursor: done ? 'pointer' : 'grab', opacity: done ? 0.7 : 1 }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        <div style={{ marginTop: 1 }}><CheckCircle done={done} onClick={() => done ? onOpen(item) : onComplete(item)} /></div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ color: C.text, fontSize: 15, fontWeight: 550, lineHeight: 1.4 }}>{item.title}</div>
          {showAccount && item.ad_account && <div style={{ color: C.muted, fontSize: 13.5, marginTop: 4 }}>{item.ad_account}</div>}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 12, paddingLeft: 32, fontSize: 13.5, color: C.muted }}>
        {item.priority === 'high' && <span style={{ color: '#f87171' }}>High</span>}
        {done
          ? <span style={{ color: '#4ade80' }}>{item.change_log_id ? 'Logged' : 'Closed'}{item.completed_at ? ` · ${fmtDate(item.completed_at.slice(0, 10))}` : ''}</span>
          : due && <span style={{ color: due.color }}>{due.label}</span>}
        {item.assignee && <span style={{ marginLeft: 'auto' }}>{item.assignee}</span>}
      </div>
    </div>
  )
}

export function ActionBoard({ items, showAccount, onOpen, onMove, onComplete }) {
  const [over, setOver] = useState(null)
  const [showAllDone, setShowAllDone] = useState(false)

  const onDragStart = (e, item) => { e.dataTransfer.setData('text/plain', String(item.id)); e.dataTransfer.effectAllowed = 'move' }
  const onDrop = (e, status) => {
    e.preventDefault(); setOver(null)
    const item = items.find(i => String(i.id) === e.dataTransfer.getData('text/plain'))
    if (!item || item.status === status) return
    status === 'done' ? onComplete(item) : onMove(item, status)
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(260px, 1fr))', gap: 16, overflowX: 'auto', paddingBottom: 8 }}>
      {STATUSES.map(s => {
        let col = items.filter(i => i.status === s.value)
        const total = col.length
        if (s.value === 'done' && !showAllDone) col = col.slice(0, 15)
        return (
          <section key={s.value}
            onDragOver={e => { e.preventDefault(); setOver(s.value) }} onDragLeave={() => setOver(o => o === s.value ? null : o)} onDrop={e => onDrop(e, s.value)}
            style={{ background: over === s.value ? 'rgba(87,94,207,0.08)' : 'rgba(255,255,255,0.02)', border: `1px solid ${over === s.value ? 'rgba(87,94,207,0.5)' : C.border}`, borderRadius: 14, padding: 12, minHeight: 200, transition: 'background .1s' }}>
            <header style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 4px 12px' }}>
              <span style={{ width: 9, height: 9, borderRadius: '50%', background: s.color }} />
              <span style={{ color: C.text, fontSize: 15, fontWeight: 600 }}>{s.label}</span>
              <span style={{ color: C.muted, fontSize: 14 }}>{total}</span>
            </header>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {col.map(it => <BoardCard key={it.id} item={it} showAccount={showAccount} onOpen={onOpen} onComplete={onComplete} onDragStart={onDragStart} />)}
              {total === 0 && <p style={{ color: C.faint, fontSize: 14, textAlign: 'center', padding: '24px 8px', margin: 0 }}>{s.value === 'done' ? 'Drop here to mark done' : 'Nothing here'}</p>}
              {s.value === 'done' && total > col.length && (
                <button onClick={() => setShowAllDone(true)} style={{ border: 'none', background: 'none', color: C.accentText, fontSize: 14, cursor: 'pointer', padding: 6 }}>Show all {total}</button>
              )}
            </div>
          </section>
        )
      })}
    </div>
  )
}
