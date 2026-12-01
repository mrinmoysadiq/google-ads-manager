import { useState } from 'react'
import { C, initials, levelMeta } from '../shared/fbUi'
import { fmtDateTime } from '../../../utils/dates'

function Action({ label, onClick, danger, children }) {
  return (
    <button onClick={e => { e.stopPropagation(); onClick() }} title={label} aria-label={label}
      style={{ width: 28, height: 28, border: 'none', borderRadius: 6, background: 'transparent', color: C.muted, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
      onMouseEnter={e => { e.currentTarget.style.background = danger ? 'rgba(239,68,68,0.12)' : 'rgba(255,255,255,0.07)'; e.currentTarget.style.color = danger ? '#f87171' : C.text }}
      onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = C.muted }}>
      {children}
    </button>
  )
}

const ico = (d) => <svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d={d} /></svg>

// One logged change in the timeline.
export default function ChangeCard({ entry, showAccount, showFolder = true, onEdit, onDuplicate, onDelete, onSelectAccount }) {
  const [hover, setHover] = useState(false)
  const [open, setOpen] = useState(false)
  const lvl = levelMeta(entry.change_level)
  const path = [entry.campaign_name, entry.ad_set_name, entry.ad_name].filter(Boolean)
  const long = (entry.what_changed || '').length > 220 || (entry.what_changed || '').split('\n').length > 3

  return (
    <article onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)} onClick={() => onEdit(entry)}
      style={{ position: 'relative', display: 'flex', gap: 12, padding: '14px 16px', background: hover ? '#282828' : C.card, border: `1px solid ${C.border}`, borderRadius: 12, cursor: 'pointer', transition: 'background .12s' }}>
      <span aria-hidden style={{ width: 3, borderRadius: 3, background: lvl.color, opacity: 0.85, flexShrink: 0 }} />

      <div style={{ flex: 1, minWidth: 0 }}>
        {/* Meta line */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', paddingRight: 96 }}>
          {showAccount && entry.ad_account && (
            <button onClick={e => { e.stopPropagation(); onSelectAccount(entry.ad_account) }}
              style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', color: C.text, fontWeight: 650, fontSize: 13.5 }}>
              {entry.ad_account}
            </button>
          )}
          {showAccount && showFolder && entry.folder_name && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: C.muted, fontSize: 11.5 }}>
              <span style={{ width: 6, height: 6, borderRadius: 2, background: entry.folder_color || C.accent }} />{entry.folder_name}
            </span>
          )}
          <span style={{ fontSize: 11, fontWeight: 650, color: lvl.color, background: `${lvl.color}1f`, borderRadius: 5, padding: '2px 7px' }}>{lvl.short}</span>
          {entry.changes_made_to && (
            <span style={{ fontSize: 11, color: '#b5b0a8', background: 'rgba(255,255,255,0.06)', borderRadius: 5, padding: '2px 7px' }}>{entry.changes_made_to}</span>
          )}
        </div>

        {path.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 4, marginTop: 6, fontSize: 12, color: C.muted }}>
            {path.map((p, i) => (
              <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
                {i > 0 && <span style={{ color: C.faint }}>›</span>}
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 260 }} title={p}>{p}</span>
              </span>
            ))}
          </div>
        )}

        {entry.what_changed && (
          <p style={{ margin: '8px 0 0', color: C.text, fontSize: 13.5, lineHeight: 1.55, whiteSpace: 'pre-wrap', wordBreak: 'break-word', ...(open ? {} : { display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }) }}>
            {entry.what_changed}
          </p>
        )}
        {long && (
          <button onClick={e => { e.stopPropagation(); setOpen(o => !o) }} style={{ border: 'none', background: 'none', padding: 0, marginTop: 2, color: C.accentText, fontSize: 12, cursor: 'pointer' }}>
            {open ? 'Show less' : 'Show more'}
          </button>
        )}
        {entry.why_changed && (
          <p style={{ margin: '8px 0 0', padding: '6px 10px', borderLeft: `2px solid ${C.borderStrong}`, background: 'rgba(255,255,255,0.025)', borderRadius: '0 6px 6px 0', color: '#a29d95', fontSize: 12.5, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
            <span style={{ color: C.muted, fontWeight: 600 }}>Why · </span>{entry.why_changed}
          </p>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 11.5, color: C.muted }}>
          {entry.media_buyer ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 18, height: 18, borderRadius: '50%', background: 'rgba(87,94,207,0.25)', color: C.accentText, fontSize: 9, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{initials(entry.media_buyer)}</span>
              {entry.media_buyer}
            </span>
          ) : <span style={{ color: C.faint }}>No media buyer</span>}
          {entry.created_at && <span style={{ color: C.faint }}>· logged {fmtDateTime(entry.created_at.replace(' ', 'T') + 'Z')}{entry.logged_by && entry.logged_by !== entry.media_buyer ? ` by ${entry.logged_by}` : ''}</span>}
        </div>
      </div>

      <div style={{ position: 'absolute', top: 10, right: 10, display: 'flex', gap: 2, opacity: hover ? 1 : 0, transition: 'opacity .12s' }}>
        <Action label="Edit" onClick={() => onEdit(entry)}>{ico('M15.2 5.2l3.6 3.6M4 20l4.3-1 10.5-10.5a2.5 2.5 0 00-3.6-3.6L4.7 15.4 4 20z')}</Action>
        <Action label="Log a similar change" onClick={() => onDuplicate(entry)}>{ico('M8 8V5a2 2 0 012-2h9a2 2 0 012 2v9a2 2 0 01-2 2h-3M5 8h9a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2v-9a2 2 0 012-2z')}</Action>
        <Action label="Delete" danger onClick={() => onDelete(entry)}>{ico('M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4h6v3')}</Action>
      </div>
    </article>
  )
}
