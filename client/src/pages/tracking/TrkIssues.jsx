import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import Modal from '../facebook/shared/Modal'
import { trkApi } from './trkApi'
import { C, btn, inputStyle, labelStyle, apiError, shortDate, timeOf, sinceLabel, daysOpen } from './trkUi'
import { Page, PlatformTag, Empty, Loading, Thumbs, ShotDrop, InformBox } from './TrkParts'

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
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 18 }}>
        <div>
          <h1 style={{ margin: 0, color: C.text, fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em' }}>{tab === 'open' ? 'Still broken' : 'Fixed'}</h1>
        </div>
        <div role="tablist" style={{ display: 'inline-flex', padding: 3, borderRadius: 10, background: C.card, border: `1px solid ${C.border}` }}>
          {[['open', `Open${openCount !== undefined ? ` · ${openCount}` : ''}`], ['fixed', 'Fixed']].map(([v, l]) => (
            <button key={v} role="tab" aria-selected={tab === v} onClick={() => setTab(v)}
              style={{ padding: '7px 14px', borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 14, fontWeight: 600, background: tab === v ? C.raised : 'transparent', color: tab === v ? C.text : C.muted }}>{l}</button>
          ))}
        </div>
      </div>

      {uninformed > 0 && (
        <div style={{ border: '1px solid rgba(239,68,68,0.4)', background: 'rgba(239,68,68,0.08)', color: '#fca5a5', borderRadius: 10, padding: '10px 14px', fontSize: 14, marginBottom: 14, fontWeight: 600 }}>
          {uninformed} not reported to {informName}
        </div>
      )}

      {!issues ? <Loading /> : issues.length === 0 ? (
        tab === 'open'
          ? <Empty title="No open issues" action={<Link to="/tracking" style={{ ...btn.ghost, textDecoration: 'none' }}>Go to today’s check</Link>}/>
          : <Empty title="Nothing fixed yet" />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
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
    <article style={{ background: C.card, border: `1px solid ${open ? 'rgba(239,68,68,0.3)' : C.border}`, borderRadius: 12, padding: '16px 18px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, color: C.text, fontSize: 16, fontWeight: 700 }}>{issue.client_name}</h3>
            <span style={{ color: C.muted }}>·</span>
            <span style={{ color: C.text, fontSize: 14.5 }}>{issue.step_label}</span>
            <PlatformTag platform={issue.step_platform} small />
          </div>
          <div style={{ color: C.muted, fontSize: 13, marginTop: 4 }}>
            Broken since {shortDate(issue.opened_date)}, {timeOf(issue.opened_at)}{issue.opened_by ? ` · found by ${issue.opened_by}` : ''}
          </div>
        </div>
        {open ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ padding: '4px 10px', borderRadius: 999, fontSize: 12.5, fontWeight: 700, color: days >= 2 ? '#f87171' : C.open, background: days >= 2 ? C.brokenSoft : C.openSoft }}>
              Open {sinceLabel(issue)}
            </span>
            <button onClick={onFix} style={{ ...btn.primary, background: C.working, color: '#06290f', padding: '7px 12px', fontSize: 13 }}>Mark fixed</button>
          </div>
        ) : (
          <span style={{ padding: '4px 10px', borderRadius: 999, fontSize: 12.5, fontWeight: 700, color: C.working, background: C.workingSoft }}>
            Fixed {days === 0 ? 'same day' : `after ${days} day${days > 1 ? 's' : ''}`}
          </span>
        )}
      </div>

      {issue.note && <p style={{ margin: '12px 0 0', color: C.text, fontSize: 14, whiteSpace: 'pre-wrap' }}>{issue.note}</p>}
      {brokenShots.length > 0 && <div style={{ marginTop: 12 }}><Thumbs shots={brokenShots} size={60} /></div>}

      <div style={{ marginTop: 12 }}><InformBox issue={issue} informName={informName} onChange={onChange} compact={!open} /></div>

      {!open && (
        <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${C.border}` }}>
          <div style={{ color: C.working, fontSize: 13.5, fontWeight: 600 }}>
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
        <button onClick={save} disabled={saving} style={{ ...btn.primary, background: C.working, color: '#06290f', opacity: pending.length ? 1 : 0.6 }}>{saving ? 'Saving…' : 'Close issue'}</button>
      </>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <label style={labelStyle}>Proof it works again <span style={{ color: '#f87171' }}>*</span></label>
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
