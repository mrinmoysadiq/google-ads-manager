import { useState } from 'react'
import { C } from '../shared/gUi'
import { fmtDate } from '../../../utils/dates'
import { STATUSES, dueInfo } from '../../facebook/actions/actionUi'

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
      {(item.created_by || (done && item.completed_by)) && (
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 8, paddingLeft: 32, fontSize: 12.5, color: C.faint }}>
          {item.created_by && <span>Added by <span style={{ color: C.muted }}>{item.created_by}</span></span>}
          {done && item.completed_by && <span>Done by <span style={{ color: C.muted }}>{item.completed_by}</span></span>}
        </div>
      )}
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
