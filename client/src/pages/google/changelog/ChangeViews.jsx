import { C, CAMPAIGN_TYPES, CHANGE_TYPES, LEVELS, campaignTypeMeta, levelMeta, typeMeta } from '../shared/gUi'
import { fmtDate } from '../../../utils/dates'

const clamp = n => ({ display: '-webkit-box', WebkitLineClamp: n, WebkitBoxOrient: 'vertical', overflow: 'hidden' })

export const BOARD_GROUPS = [
  { key: 'level', label: 'Level' },
  { key: 'type', label: 'Change type' },
  { key: 'campaign', label: 'Campaign type' },
  { key: 'buyer', label: 'Team member' },
]

function columnsFor(groupBy, entries, buyers) {
  if (groupBy === 'campaign') {
    const cols = CAMPAIGN_TYPES.map(t => ({ key: t.value, label: t.value, color: t.color, match: e => e.campaign_type === t.value }))
    cols.push({ key: '_none', label: 'No campaign type', color: C.faint, match: e => !CAMPAIGN_TYPES.some(t => t.value === e.campaign_type) })
    return cols
  }
  if (groupBy === 'type') {
    const cols = CHANGE_TYPES.map(t => ({ key: t.value, label: t.value, color: t.color, match: e => e.changes_made_to === t.value }))
    cols.push({ key: '_none', label: 'No type', color: C.faint, match: e => !e.changes_made_to || !CHANGE_TYPES.some(t => t.value === e.changes_made_to) })
    return cols
  }
  if (groupBy === 'buyer') {
    const names = [...new Set([...buyers.map(b => b.name), ...entries.map(e => e.media_buyer).filter(Boolean)])]
    const cols = names.map(n => ({ key: n, label: n, color: C.accent, match: e => e.media_buyer === n }))
    cols.push({ key: '_none', label: 'No team member', color: C.faint, match: e => !e.media_buyer })
    return cols
  }
  const cols = LEVELS.map(l => ({ key: l.value, label: l.short, color: l.color, match: e => e.change_level === l.value }))
  if (entries.some(e => !LEVELS.some(l => l.value === e.change_level))) {
    cols.push({ key: '_none', label: 'No level', color: C.faint, match: e => !LEVELS.some(l => l.value === e.change_level) })
  }
  return cols
}

export function ChangeBoard({ entries, buyers, groupBy, showAccount, onOpen }) {
  const cols = columnsFor(groupBy, entries, buyers)
    .map(c => ({ ...c, items: entries.filter(c.match) }))
    .filter(c => (groupBy === 'level' && c.key !== '_none') || c.items.length > 0)

  return (
    <div style={{ display: 'flex', gap: 16, overflowX: 'auto', paddingBottom: 10, alignItems: 'flex-start' }}>
      {cols.map(col => (
        <section key={col.key} style={{ flex: '0 0 300px', background: 'rgba(255,255,255,0.019)', border: `1px solid ${C.border}`, borderRadius: 8, padding: 12 }}>
          <header style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 4px 12px' }}>
            <span style={{ width: 9, height: 9, borderRadius: '50%', background: col.color }} />
            <span style={{ color: C.text, fontSize: 15, fontWeight: 600 }}>{col.label}</span>
            <span style={{ color: C.muted, fontSize: 14 }}>{col.items.length}</span>
          </header>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {col.items.map(e => (
              <article key={e.id} onClick={() => onOpen(e)}
                style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: 14, cursor: 'pointer' }}
                onMouseEnter={ev => { ev.currentTarget.style.borderColor = 'rgba(255,255,255,0.168)' }}
                onMouseLeave={ev => { ev.currentTarget.style.borderColor = C.border }}>
                {showAccount && e.ad_account && <div style={{ color: C.text, fontSize: 14, fontWeight: 600, marginBottom: 6 }}>{e.ad_account}</div>}
                <div style={{ color: C.text, fontSize: 14.5, lineHeight: 1.5, whiteSpace: 'pre-wrap', ...clamp(4) }}>{e.what_changed}</div>
                {(e.before_value || e.after_value) && (
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 8, padding: '3px 10px', borderRadius: 7, background: `${typeMeta(e.changes_made_to).color}14`, fontSize: 13.5, fontVariantNumeric: 'tabular-nums' }}>
                    <span style={{ color: C.muted }}>{e.before_value || '—'}</span><span style={{ color: C.faint }}>→</span><span style={{ color: C.text, fontWeight: 650 }}>{e.after_value || '—'}</span>
                  </div>
                )}
                {e.campaign_name && <div style={{ color: C.muted, fontSize: 13, marginTop: 8, ...clamp(1) }}>{e.campaign_name}{e.ad_group_name ? ` › ${e.ad_group_name}` : ''}</div>}
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10, color: C.muted, fontSize: 13 }}>
                  <span>{fmtDate(e.date)}</span>
                  {groupBy !== 'type' && e.changes_made_to && <><span style={{ color: C.faint }}>·</span><span>{e.changes_made_to}</span></>}
                  {groupBy !== 'campaign' && e.campaign_type && <><span style={{ color: C.faint }}>·</span><span style={{ color: campaignTypeMeta(e.campaign_type).color }}>{campaignTypeMeta(e.campaign_type).short}</span></>}
                  {groupBy !== 'level' && e.change_level && <><span style={{ color: C.faint }}>·</span><span>{levelMeta(e.change_level).short}</span></>}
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
