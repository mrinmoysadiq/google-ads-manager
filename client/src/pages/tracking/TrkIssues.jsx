import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import Modal from '../facebook/shared/Modal'
import { trkApi } from './trkApi'
import { C, btn, card, eyebrow, h1Style, statusBtn, inputStyle, labelStyle, apiError, shortDate, timeOf, sinceLabel, daysOpen } from './trkUi'
import { Page, PlatformTag, Icon, Empty, Loading, Thumbs, ShotDrop, InformBox } from './TrkParts'

// Broken tracking that isn't fixed yet, and the fix history.
export default function TrkIssues() {
  const [tab, setTab] = useState('open')
  const [issues, setIssues] = useState(null)
  const [openCount, setOpenCount] = useState(undefined)
  const [informName, setInformName] = useState('')
  const [fixing, setFixing] = useState(null)

  useEffect(() => { trkApi.settings().then(s => setInformName(s.inform_name)).catch(() => {}) }, [])
  const load = useCallback((quiet = false) => {
    if (!quiet) setIssues(null)
    trkApi.issues(tab).then(r => { setIssues(r); if (tab === 'open') setOpenCount(r.length) }).catch(e => toast.error(apiError(e, "Couldn't load issues")))
    if (tab !== 'open') trkApi.issues('open').then(r => setOpenCount(r.length)).catch(() => {})
  }, [tab])
  useEffect(() => { load() }, [load])
  // Reload when coming back to the tab, so issues closed elsewhere (e.g. checked Working on the daily check) drop off.
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') load(true) }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load])

  const replace = u => setIssues(list => list.map(i => (i.id === u.id ? u : i)))
  const uninformed = tab === 'open' && issues ? issues.filter(i => !i.informed_at).length : 0

  return (
    <Page openIssues={openCount} width={1000}>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 22 }}>
        <div>
          <div style={eyebrow}>Issues</div>
          <h1 style={h1Style}>{tab === 'open' ? 'Still broken' : 'Fixed'}</h1>
        </div>
        <div role="tablist" style={{ display: 'inline-flex', padding: 3, borderRadius: 10, background: 'rgba(55,53,47,0.023)', border: `1px solid ${C.border}` }}>
          {[['open', `Open${openCount !== undefined ? ` · ${openCount}` : ''}`], ['fixed', 'Fixed']].map(([v, l]) => (
            <button key={v} role="tab" aria-selected={tab === v} onClick={() => setTab(v)}
              style={{ padding: '7px 16px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 13.5, fontWeight: 500, background: tab === v ? C.raised : 'transparent', color: tab === v ? C.text : C.muted, boxShadow: tab === v ? 'inset 0 1px 0 rgba(55,53,47,0.045), 0 1px 2px rgba(15,15,15,0.088)' : 'none' }}>{l}</button>
          ))}
        </div>
      </div>

      {uninformed > 0 && (
        <div style={{ ...card, display: 'flex', alignItems: 'center', gap: 10, padding: '12px 18px', fontSize: 13.5, marginBottom: 16, color: C.text, boxShadow: `inset 2px 0 0 ${C.broken}, ${C.shadow}` }}>
          <Icon name="alert" size={15} color={C.broken} />
          <span><strong style={{ fontWeight: 600 }}>{uninformed} not reported</strong> <span style={{ color: C.muted }}>to {informName} yet</span></span>
        </div>
      )}

      {!issues ? <Loading /> : issues.length === 0 ? (
        tab === 'open'
          ? <Empty title="No open issues" action={<Link to="/tracking" style={{ ...btn.ghost, textDecoration: 'none' }}>Go to today’s check</Link>}/>
          : <Empty title="Nothing fixed yet" />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {issues.map(i => <IssueCard key={i.id} issue={i} informName={informName} onChange={replace} onFix={() => setFixing(i)} />)}
        </div>
      )}

      {fixing && (
        <FixModal issue={fixing} onClose={() => setFixing(null)}
          onFixed={() => { setIssues(list => list.filter(x => x.id !== fixing.id)); setOpenCount(n => (n || 1) - 1); setFixing(null) }} />
      )}
    </Page>
  )
}

function IssueCard({ issue, informName, onChange, onFix }) {
  const open = issue.status === 'open'
  const brokenShots = issue.shots.filter(s => s.kind !== 'fix')
  const fixShots = issue.shots.filter(s => s.kind === 'fix')
  const days = daysOpen(issue)
  return (
    <article style={{ ...card, padding: '20px 22px', boxShadow: `inset 2px 0 0 ${open ? C.broken : C.working}, ${C.shadow}` }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, color: C.text, fontSize: 16.5, fontWeight: 600, letterSpacing: '-0.01em' }}>{issue.client_name}</h3>
            <span style={{ color: C.faint }}>·</span>
            <span style={{ color: '#37352f', fontSize: 14.5 }}>{issue.step_label}</span>
            <PlatformTag platform={issue.step_platform} small />
          </div>
          <div style={{ color: C.muted, fontSize: 12.5, marginTop: 6 }}>
            Broken since {shortDate(issue.opened_date)}, {timeOf(issue.opened_at)}{issue.opened_by ? ` · found by ${issue.opened_by}` : ''}
          </div>
        </div>
        {open ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: days >= 2 ? C.brokenText : C.openText }}>
              <Icon name="clock" size={13} />Open {sinceLabel(issue)}
            </span>
            <button onClick={onFix} style={{ ...statusBtn.working, padding: '7px 13px', fontSize: 13 }}><Icon name="check" size={13} stroke={2.4} />Mark fixed</button>
          </div>
        ) : (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: C.workingText }}><Icon name="check" size={13} stroke={2.2} />
            Fixed {days === 0 ? 'same day' : `after ${days} day${days > 1 ? 's' : ''}`}
          </span>
        )}
      </div>

      {issue.note && <p style={{ margin: '14px 0 0', color: '#37352f', fontSize: 14, lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{issue.note}</p>}
      {brokenShots.length > 0 && <div style={{ marginTop: 12 }}><Thumbs shots={brokenShots} size={60} /></div>}

      <div style={{ marginTop: 12 }}><InformBox issue={issue} informName={informName} onChange={onChange} compact={!open} /></div>

      {!open && (
        <div style={{ marginTop: 14, paddingTop: 14, borderTop: `1px solid ${C.hair}` }}>
          <div style={{ color: C.workingText, fontSize: 13.5, fontWeight: 500 }}>
            Fixed {shortDate(issue.fixed_at.slice(0, 10))}, {timeOf(issue.fixed_at)}{issue.fixed_by ? ` by ${issue.fixed_by}` : ''}
          </div>
          {issue.fix_note && <div style={{ color: C.muted, fontSize: 13.5, marginTop: 4 }}>{issue.fix_note}</div>}
          {fixShots.length > 0 && <div style={{ marginTop: 10 }}><Thumbs shots={fixShots} size={60} /></div>}
        </div>
      )}
    </article>
  )
}

function FixModal({ issue, onClose, onFixed }) {
  const [pending, setPending] = useState([])
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const save = async () => {
    if (!pending.length) return toast.error("Add a screenshot that shows it's working again")
    setSaving(true)
    try {
      await trkApi.fixIssue(issue.id, { note, images: pending.map(p => ({ data: p.data, width: p.width, height: p.height })) })
      toast.success('Issue closed')
      onFixed()
    } catch (e) { toast.error(apiError(e, "Couldn't save")) }
    finally { setSaving(false) }
  }
  return (
    <Modal title="Mark as fixed" subtitle={`${issue.client_name} · ${issue.step_label}`} onClose={onClose} width={520}
      footer={<>
        <button onClick={onClose} style={btn.ghost}>Cancel</button>
        <button onClick={save} disabled={saving} style={{ ...statusBtn.working, opacity: pending.length ? 1 : 0.5 }}>{saving ? 'Saving…' : 'Close issue'}</button>
      </>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <label style={labelStyle}>Proof it works again <span style={{ color: C.brokenText }}>*</span></label>
          <ShotDrop listening pending={pending} onAdd={imgs => setPending(p => [...p, ...imgs])} onRemove={s => setPending(p => p.filter(x => x.id !== s.id))} />
        </div>
        <div>
          <label style={labelStyle}>What was wrong / what fixed it</label>
          <textarea value={note} onChange={e => setNote(e.target.value)} rows={3} style={{ ...inputStyle(false), resize: 'vertical' }}
            placeholder="e.g. GTM trigger was paused after the site update — re-published the container" />
        </div>
      </div>
    </Modal>
  )
}
