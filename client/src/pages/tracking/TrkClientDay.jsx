import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { isAdmin } from '../../utils/auth'
import { trkApi } from './trkApi'
import { C, btn, tagStyle, apiError, todayStr, addDays, longDate, dayLabel, isWorkday, dueAt, fmtTime, timeOf, shortDate, sinceLabel } from './trkUi'
import { PlatformTag, Icon, Thumbs, NumbersTable, Loading } from './TrkParts'

// Side panel: everything one client had checked on one day — each step's result, note, screenshots and issue.
// ‹ › (or ← →) step through days for the same client.
export default function TrkClientDay({ clientId, clientName, date: startDate, onClose, onChanged }) {
  const [date, setDate] = useState(startDate)
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const today = todayStr()

  const load = useCallback(() => {
    setData(null); setError(null)
    trkApi.day(date).then(setData).catch(e => setError(apiError(e, "Couldn't load this day")))
  }, [date])
  useEffect(() => { load() }, [load])

  useEffect(() => {
    const onKey = e => {
      if (document.querySelector('[data-lightbox]')) return
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowLeft') setDate(d => addDays(d, -1))
      if (e.key === 'ArrowRight') setDate(d => (d < today ? addDays(d, 1) : d))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, today])

  const remove = async check => {
    if (!window.confirm('Delete this check and its screenshots?')) return
    try { await trkApi.deleteCheck(check.id); toast.success('Deleted'); load(); onChanged?.() }
    catch (e) { toast.error(apiError(e, "Couldn't delete")) }
  }

  let body
  if (error) body = <p style={{ color: C.brokenText, fontSize: 14 }}>{error}</p>
  else if (!data) body = <Loading />
  else {
    const client = data.clients.find(c => c.id === clientId)
    const checks = data.checks.filter(c => c.client_id === clientId)
    const stepIds = [...new Set([...(client?.step_ids || []), ...checks.map(c => c.step_id)])]
    const steps = data.steps.filter(s => stepIds.includes(s.id))
    const byStep = new Map(checks.map(c => [c.step_id, c]))
    const issues = new Map(data.open_issues.filter(i => i.client_id === clientId).map(i => [i.step_id, i]))
    const s = data.settings
    const workday = isWorkday(date, s.workdays)
    const due = dueAt(date, s.due_time)
    const overdue = workday && (date < today || new Date() > due)
    const broken = checks.filter(c => c.status === 'broken').length
    const done = steps.filter(st => byStep.has(st.id)).length
    const people = [...new Set(checks.map(c => c.checked_by).filter(Boolean))]
    const first = checks[0]?.checked_at, last = checks[checks.length - 1]?.checked_at
    const late = last && new Date(last) > due

    let verdict
    if (!steps.length) verdict = ['gray', 'No steps for this client']
    else if (broken) verdict = ['red', `${broken} broken`]
    else if (done === steps.length) verdict = ['green', 'All working']
    else if (done) verdict = ['yellow', 'Partly checked']
    else if (!workday) verdict = ['gray', 'Not a check day']
    else if (overdue) verdict = ['red', date < today ? 'Missed — not checked' : 'Not checked yet · overdue']
    else verdict = ['gray', `Not checked yet · due ${fmtTime(s.due_time)}`]

    body = (
      <>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 6 }}>
          <span style={tagStyle(verdict[0], { fontWeight: 500 })}>{verdict[1]}</span>
          {steps.length > 0 && <span style={{ color: C.text, fontSize: 14 }}>{done} of {steps.length} steps checked</span>}
        </div>
        {first && (
          <p style={{ color: C.muted, fontSize: 14, margin: '0 0 4px' }}>
            Checked {timeOf(first)}{last !== first ? ` – ${timeOf(last)}` : ''} by {people.join(', ')}
            {late && <span style={{ color: C.openText, fontWeight: 500 }}> · finished after the {fmtTime(s.due_time)} deadline</span>}
          </p>
        )}
        {client && (client.gads_account_name || client.meta_account_name) && (
          <p style={{ color: C.muted, fontSize: 14, margin: 0 }}>
            {[client.gads_account_name && `Google Ads: ${client.gads_account_name}`, client.meta_account_name && `Meta: ${client.meta_account_name}`].filter(Boolean).join(' · ')}
          </p>
        )}

        <div style={{ marginTop: 22, borderTop: `1px solid ${C.border}` }}>
          {steps.map(st => (
            <StepResult key={st.id} step={st} check={byStep.get(st.id)} issue={issues.get(st.id)} missed={overdue}
              onDelete={isAdmin() ? remove : null} />
          ))}
        </div>
      </>
    )
  }

  return (
    <div onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}
      style={{ position: 'fixed', inset: 0, zIndex: 1200, background: 'rgba(0,0,0,0.625)' }}>
      <aside role="dialog" aria-label={`${clientName} on ${longDate(date)}`}
        style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: 'min(640px, 100vw)', background: '#252525', boxShadow: C.shadowLg, display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '16px 24px 18px', borderBottom: `1px solid ${C.border}` }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12 }}>
            <button onClick={() => setDate(d => addDays(d, -1))} aria-label="Previous day" title="Previous day (←)" style={navBtn}><Icon name="arrow" size={14} style={{ transform: 'scaleX(-1)' }} /></button>
            <button onClick={() => setDate(d => addDays(d, 1))} disabled={date >= today} aria-label="Next day" title="Next day (→)" style={{ ...navBtn, opacity: date >= today ? 0.35 : 1 }}><Icon name="arrow" size={14} /></button>
            <span style={{ color: C.text, fontSize: 14.5, fontWeight: 500, marginLeft: 4 }}>{dayLabel(date) === longDate(date).split(',')[0] ? longDate(date) : `${dayLabel(date)} · ${longDate(date)}`}</span>
            <button onClick={onClose} aria-label="Close" title="Close (Esc)" style={{ ...navBtn, marginLeft: 'auto' }}><Icon name="x" size={16} /></button>
          </div>
          <h2 style={{ margin: 0, color: C.text, fontFamily: C.serif, fontSize: 28, fontWeight: 700, lineHeight: 1.2 }}>{clientName}</h2>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 24px 28px' }}>{body}</div>
        <div style={{ padding: '12px 24px', borderTop: `1px solid ${C.border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <span style={{ color: C.muted, fontSize: 13 }}>Use ← → to move between days</span>
          <Link to={`/tracking/overview?date=${date}`} onClick={onClose} style={{ ...btn.ghost, textDecoration: 'none' }}>See all clients on this day</Link>
        </div>
      </aside>
    </div>
  )
}

const navBtn = { ...btn.icon, width: 30, height: 30, color: C.muted, border: `1px solid ${C.border}`, borderRadius: 6, background: '#202020' }

function StepResult({ step, check, issue, missed, onDelete }) {
  const working = check?.status === 'working'
  const state = !check ? (issue ? 'issue' : missed ? 'missed' : 'todo') : working ? 'working' : 'broken'
  const S = {
    working: { icon: 'check', color: C.working, bg: C.workingSoft, label: 'Working' },
    broken: { icon: 'x', color: C.broken, bg: C.brokenSoft, label: 'Broken' },
    issue: { icon: 'alert', color: C.open, bg: C.openSoft, label: 'Not re-checked · open issue' },
    missed: { icon: 'x', color: C.faint, bg: 'rgba(255,255,255,0.063)', label: 'Not checked' },
    todo: { icon: 'clock', color: C.faint, bg: 'rgba(255,255,255,0.063)', label: 'Not checked yet' },
  }[state]
  return (
    <div style={{ padding: '16px 0', borderBottom: `1px solid ${C.border}`, display: 'grid', gridTemplateColumns: '28px 1fr', gap: 12 }}>
      <span style={{ width: 26, height: 26, borderRadius: '50%', background: S.bg, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
        <Icon name={S.icon} size={14} color={S.color} stroke={2.2} />
      </span>
      <div style={{ minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ color: C.text, fontSize: 15, fontWeight: 600 }}>{step.label}</span>
          <PlatformTag platform={step.platform} small />
        </div>
        <div style={{ marginTop: 3, fontSize: 14, color: C.muted, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ color: state === 'working' ? C.working : state === 'broken' ? C.brokenText : state === 'issue' ? C.openText : C.muted, fontWeight: 500 }}>{S.label}</span>
          {check && <span>· {timeOf(check.checked_at)} by {check.checked_by}</span>}
          {check && onDelete && <button onClick={() => onDelete(check)} style={{ background: 'none', border: 'none', padding: 0, marginLeft: 6, color: C.brokenText, fontSize: 13, cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 3 }}>Delete</button>}
        </div>
        {check?.note && <div style={{ marginTop: 10, color: C.text, fontSize: 14, lineHeight: 1.5, whiteSpace: 'pre-wrap', background: '#252525', borderRadius: 6, padding: '8px 12px' }}>{check.note}</div>}
        {step.kind === 'phone_match' && check?.numbers && <div style={{ marginTop: 10 }}><NumbersTable numbers={check.numbers} shots={check.shots} /></div>}
        {step.kind !== 'phone_match' && check?.shots?.length > 0 && <div style={{ marginTop: 10 }}><Thumbs shots={check.shots} size={84} /></div>}
        {check?.issue_fixed && (
          <div style={{ marginTop: 10, color: C.working, fontSize: 13.5 }}>
            Fixed {shortDate(check.issue_fixed.fixed_at.slice(0, 10))} {timeOf(check.issue_fixed.fixed_at)} by {check.issue_fixed.fixed_by}{check.issue_fixed.fix_note ? ` — ${check.issue_fixed.fix_note}` : ''}
          </div>
        )}
        {issue && (
          <div style={{ marginTop: 10, fontSize: 13.5, color: C.openText }}>
            Open issue since {shortDate(issue.opened_date)} ({sinceLabel(issue)}){issue.informed_at ? ' · reported' : ' · not reported yet'} — <Link to="/tracking/issues" style={{ color: C.openText }}>Issues</Link>
          </div>
        )}
      </div>
    </div>
  )
}

