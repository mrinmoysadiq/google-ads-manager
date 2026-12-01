import { useState } from 'react'
import { C, levelMeta } from '../shared/fbUi'

function Action({ label, onClick, danger, children }) {
  return (
    <button onClick={e => { e.stopPropagation(); onClick() }} title={label} aria-label={label}
      style={{ width: 32, height: 32, border: 'none', borderRadius: 8, background: 'transparent', color: C.muted, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
      onMouseEnter={e => { e.currentTarget.style.background = danger ? 'rgba(239,68,68,0.12)' : 'rgba(255,255,255,0.07)'; e.currentTarget.style.color = danger ? '#f87171' : C.text }}
      onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = C.muted }}>
      {children}
    </button>
  )
}

const ico = (d) => <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d={d} /></svg>

const fmtTime = (createdAt) => {
  if (!createdAt) return ''
  const d = new Date(createdAt.replace(' ', 'T') + 'Z')
  return isNaN(d) ? '' : d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

const Dot = () => <span aria-hidden style={{ color: C.faint }}>·</span>

// One logged change in the timeline.
export default function ChangeCard({ entry, showAccount, onEdit, onDuplicate, onDelete, onSelectAccount }) {
  const [hover, setHover] = useState(false)
  const [open, setOpen] = useState(false)
  const lvl = levelMeta(entry.change_level)
  const path = [entry.campaign_name, entry.ad_set_name, entry.ad_name].filter(Boolean)
  const text = entry.what_changed || ''
  const long = text.length > 240 || text.split('\n').length > 3
  const time = fmtTime(entry.created_at)

  return (
    <article onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onClick={() => onEdit(entry)}
      style={{ position: 'relative', padding: '18px 20px', background: hover ? '#282828' : C.card, border: `1px solid ${C.border}`, borderRadius: 12, cursor: 'pointer', transition: 'background .12s' }}>

      {/* Top line: account · level · type */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', paddingRight: 110, fontSize: 14, color: C.muted }}>
        {showAccount && entry.ad_account && <>
          <button onClick={e => { e.stopPropagation(); onSelectAccount(entry.ad_account) }}
            style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', color: C.text, fontWeight: 600, fontSize: 15 }}>
            {entry.ad_account}
          </button>
          <Dot />
        </>}
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: lvl.color }} />{lvl.short}
        </span>
        {entry.changes_made_to && <><Dot /><span>{entry.changes_made_to}</span></>}
      </div>

      {/* What changed */}
      {text && (
        <p style={{ margin: '10px 0 0', color: C.text, fontSize: 15.5, lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word', ...(open ? {} : { display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }) }}>
          {text}
        </p>
      )}
      {long && (
        <button onClick={e => { e.stopPropagation(); setOpen(o => !o) }} style={{ border: 'none', background: 'none', padding: 0, marginTop: 4, color: C.accentText, fontSize: 14, cursor: 'pointer' }}>
          {open ? 'Show less' : 'Show more'}
        </button>
      )}

      {entry.why_changed && (
        <p style={{ margin: '10px 0 0', color: C.muted, fontSize: 14.5, lineHeight: 1.55, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
          <span style={{ color: '#aaa59d', fontWeight: 600 }}>Why: </span>{entry.why_changed}
        </p>
      )}

      {/* Footer: where · who · when */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 14, fontSize: 13.5, color: C.muted }}>
        {path.length > 0 && <>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }} title={path.join(' › ')}>{path.join(' › ')}</span>
          <Dot />
        </>}
        <span>{entry.media_buyer || 'No media buyer'}</span>
        {time && <><Dot /><span>{time}</span></>}
      </div>

      <div style={{ position: 'absolute', top: 12, right: 12, display: 'flex', gap: 2, opacity: hover ? 1 : 0, transition: 'opacity .12s' }}>
        <Action label="Edit" onClick={() => onEdit(entry)}>{ico('M15.2 5.2l3.6 3.6M4 20l4.3-1 10.5-10.5a2.5 2.5 0 00-3.6-3.6L4.7 15.4 4 20z')}</Action>
        <Action label="Log a similar change" onClick={() => onDuplicate(entry)}>{ico('M8 8V5a2 2 0 012-2h9a2 2 0 012 2v9a2 2 0 01-2 2h-3M5 8h9a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2v-9a2 2 0 012-2z')}</Action>
        <Action label="Delete" danger onClick={() => onDelete(entry)}>{ico('M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4h6v3')}</Action>
      </div>
    </article>
  )
}
