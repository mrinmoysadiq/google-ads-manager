import { useEffect, useMemo, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import Modal from '../facebook/shared/Modal'
import toast from 'react-hot-toast'
import { isAdmin } from '../../utils/auth'
import { trkApi } from './trkApi'
import {
  C, btn, card, eyebrow, h1Style, apiError, todayStr, addDays, longDate, dayLabel, isWorkday, dueAt, durationLabel, fmtTime, timeOf, shortDate,
  clientDayState, sinceLabel, QUICK_SECONDS,
} from './trkUi'
import { Page, PlatformTag, Icon, Dot, Empty, Loading, Thumbs, InformBox, NumbersTable } from './TrkParts'
import DateInput from '../../components/DateInput'

const key = (c, s) => `${c}:${s}`

// Manager view of one day: who checked what, when, with which screenshots.
export default function TrkOverview() {
  const [params, setParams] = useSearchParams()
  const date = params.get('date') || todayStr()
  const focusClient = Number(params.get('client')) || null
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [detail, setDetail] = useState(null) // { client, step }

  useEffect(() => {
    setData(null)
    trkApi.day(date).then(setData).catch(e => setError(apiError(e, "Couldn't load this day")))
  }, [date])

  const setDate = d => setParams(d === todayStr() ? {} : { date: d })

  const model = useMemo(() => {
    if (!data) return null
    const checksByKey = new Map(data.checks.map(c => [key(c.client_id, c.step_id), c]))
    const issuesByKey = new Map(data.open_issues.map(i => [key(i.client_id, i.step_id), i]))
    const clients = data.clients.filter(c => c.step_ids.length)
    const states = new Map(clients.map(c => [c.id, clientDayState(c, checksByKey)]))
    // Timeline with the gap since the previous save by the same person.
    const sorted = [...data.checks].sort((a, b) => a.checked_at.localeCompare(b.checked_at))
    const lastBy = {}
    const timeline = sorted.map(c => {
      const prev = lastBy[c.checked_by]
      lastBy[c.checked_by] = c.checked_at
      const gap = prev ? (new Date(c.checked_at) - new Date(prev)) / 1000 : null
      return { ...c, gap, quick: gap !== null && gap < QUICK_SECONDS }
    })
    const quickIds = new Set(timeline.filter(t => t.quick).map(t => t.id))
    const people = [...new Set(sorted.map(c => c.checked_by).filter(Boolean))]
    return { checksByKey, issuesByKey, clients, states, timeline, quickIds, people }
  }, [data])

  if (error) return <Page><Empty title="Something went wrong">{error}</Empty></Page>
  if (!data || !model) return <Page><DateBar date={date} setDate={setDate} /><Loading /></Page>

  const { settings, steps } = data
  const { checksByKey, issuesByKey, clients, states, timeline, quickIds, people } = model
  const usedSteps = steps.filter(s => clients.some(c => c.step_ids.includes(s.id)))
  const stepsById = new Map(steps.map(s => [s.id, s]))
  const due = dueAt(date, settings.due_time)
  const now = new Date()
  const workday = isWorkday(date, settings.workdays)
  const isPast = date < todayStr()
  const totalSteps = clients.reduce((n, c) => n + c.step_ids.length, 0)
  const doneSteps = data.checks.filter(c => clients.some(x => x.id === c.client_id && x.step_ids.includes(c.step_id))).length
  const clientsDone = clients.filter(c => { const s = states.get(c.id); return s.done === s.total }).length
  const brokenToday = data.checks.filter(c => c.status === 'broken').length
  const first = timeline[0]?.checked_at, last = timeline[timeline.length - 1]?.checked_at
  const doneAfterDue = data.checks.filter(c => new Date(c.checked_at) > due).length
  const shotsToday = data.checks.reduce((n, c) => n + (c.shots?.length || 0), 0)
  const uninformed = data.open_issues.filter(i => !i.informed_at).length
  const overdue = workday && (isPast || now > due) && doneSteps < totalSteps

  let deadline
  if (!workday) deadline = { text: 'Not a check day', color: C.muted }
  else if (doneSteps >= totalSteps && totalSteps) deadline = last && new Date(last) > due ? { text: `Finished late · ${timeOf(last)}`, color: C.open } : { text: `On time · ${timeOf(last)}`, color: C.working }
  else if (overdue) deadline = { text: isPast ? 'Missed' : 'Overdue', color: C.brokenText }
  else deadline = { text: `Due ${fmtTime(settings.due_time)}`, color: C.text }

  return (
    <Page openIssues={date === todayStr() ? data.open_issues.length : undefined}>
      <DateBar date={date} setDate={setDate} />

      {clients.length === 0 ? (
        <Empty title="No tracking clients yet" action={<Link to="/tracking/settings" style={{ ...btn.primary, textDecoration: 'none' }}>Open settings</Link>} />
      ) : (
        <>
          {/* Summary */}
          <div style={{ ...card, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', marginBottom: 18, overflow: 'hidden' }}>
            <Stat label="Clients checked" value={`${clientsDone} / ${clients.length}`} sub={`${doneSteps} / ${totalSteps} steps`} color={clientsDone === clients.length ? C.working : C.text} />
            <Stat label="Deadline" value={deadline.text} color={deadline.color} sub={workday && doneAfterDue ? `${doneAfterDue} late` : null} small />
            <Stat label="Broken found" value={brokenToday} color={brokenToday ? C.brokenText : C.text}
              sub={data.fixed_today.length ? `${data.fixed_today.length} fixed` : null} />
            <Stat label="Open issues" value={data.open_issues.length} color={data.open_issues.length ? C.open : C.text}
              sub={uninformed ? <span style={{ color: C.brokenText }}>{uninformed} not reported</span> : null} />
            <Stat label="Activity" value={first ? `${timeOf(first)} – ${timeOf(last)}` : '—'} small
              sub={first ? people.join(', ') : null} />
          </div>

          {quickIds.size > 0 && (
            <div style={{ ...card, display: 'flex', alignItems: 'center', gap: 10, padding: '12px 18px', fontSize: 13.5, marginBottom: 18, color: C.text, boxShadow: `inset 2px 0 0 ${C.open}, ${C.shadow}` }}>
              <Icon name="bolt" size={15} color={C.open} />
              <span><strong style={{ fontWeight: 600 }}>{quickIds.size} step{quickIds.size > 1 ? 's' : ''}</strong> <span style={{ color: C.muted }}>saved less than {QUICK_SECONDS}s after the previous one — worth a look</span></span>
            </div>
          )}

          {/* Grid: clients × steps */}
          <div style={{ ...card, overflowX: 'auto', marginBottom: 28 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 160 + usedSteps.length * 150 }}>
              <thead>
                <tr>
                  <th style={{ ...th, textAlign: 'left', position: 'sticky', left: 0, background: '#1d1d21', zIndex: 1, paddingLeft: 18 }}>Client</th>
                  {usedSteps.map(s => (
                    <th key={s.id} style={th}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                        <span style={{ color: '#cfcac2', fontWeight: 500, fontSize: 12.5, lineHeight: 1.35, textTransform: 'none', letterSpacing: 0 }}>{s.label}</span>
                        <PlatformTag platform={s.platform} small />
                      </div>
                    </th>
                  ))}
                  <th style={{ ...th, textAlign: 'right', paddingRight: 18 }}>Done</th>
                </tr>
              </thead>
              <tbody>
                {clients.map(c => {
                  const st = states.get(c.id)
                  return (
                    <tr key={c.id} style={{ background: focusClient === c.id ? C.brandFaint : 'transparent' }}>
                      <td style={{ ...td, position: 'sticky', left: 0, background: focusClient === c.id ? '#1f2421' : '#1d1d21', zIndex: 1, fontWeight: 500, color: C.text, whiteSpace: 'nowrap', paddingLeft: 18 }}>{c.name}</td>
                      {usedSteps.map(s => {
                        if (!c.step_ids.includes(s.id)) return <td key={s.id} style={{ ...td, textAlign: 'center', color: C.faint }}>—</td>
                        const chk = checksByKey.get(key(c.id, s.id))
                        const issue = issuesByKey.get(key(c.id, s.id))
                        return (
                          <td key={s.id} style={{ ...td, textAlign: 'center', padding: 6 }}>
                            <Cell check={chk} issue={issue} quick={chk && quickIds.has(chk.id)} late={chk && new Date(chk.checked_at) > due}
                              missed={!chk && overdue} past={isPast} onOpen={() => setDetail({ client: c, step: s })} />
                          </td>
                        )
                      })}
                      <td style={{ ...td, textAlign: 'right', whiteSpace: 'nowrap', color: st.done === st.total ? (st.broken ? C.brokenText : C.working) : C.muted, fontSize: 13, fontVariantNumeric: 'tabular-nums', paddingRight: 18 }}>
                        {st.done === st.total ? timeOf(st.last) : `${st.done}/${st.total}`}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Timeline */}
          <h2 style={h2}>Activity</h2>
          {timeline.length === 0 ? (
            <div style={{ color: C.muted, fontSize: 14, padding: '6px 0 20px' }}>{workday ? 'Nothing checked yet.' : 'No checks on this day.'}</div>
          ) : (
            <div style={{ ...card, overflow: 'hidden', marginBottom: 22 }}>
              {timeline.map((t, i) => {
                const client = data.clients.find(c => c.id === t.client_id)
                const step = stepsById.get(t.step_id)
                return (
                  <button key={t.id} onClick={() => client && step && setDetail({ client, step })}
                    style={{ width: '100%', display: 'grid', gridTemplateColumns: '78px 70px 1fr auto', gap: 12, alignItems: 'center', padding: '12px 18px', border: 'none', borderTop: i ? `1px solid ${C.hair}` : 'none', background: 'transparent', cursor: 'pointer', textAlign: 'left' }}>
                    <span style={{ color: C.text, fontSize: 13.5, fontVariantNumeric: 'tabular-nums' }}>{timeOf(t.checked_at)}</span>
                    <span style={{ color: t.quick ? C.open : C.faint, fontSize: 12, fontWeight: t.quick ? 600 : 400, display: 'inline-flex', alignItems: 'center', gap: 4, fontVariantNumeric: 'tabular-nums' }}>{t.gap === null ? 'start' : <>{t.quick ? <Icon name="bolt" size={11} /> : '+'}{t.gap < 90 ? `${Math.round(t.gap)}s` : durationLabel(t.gap * 1000)}</>}</span>
                    <span style={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Dot color={t.status === 'working' ? C.working : C.broken} size={6} />
                      <span style={{ color: C.text, fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {client?.name || 'Removed client'} <span style={{ color: C.muted }}>· {step?.label || 'Removed step'}</span>
                      </span>
                    </span>
                    <span style={{ color: C.faint, fontSize: 12.5, whiteSpace: 'nowrap' }}><span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><CamIcon />{t.shots?.length || 0} · {t.checked_by}</span></span>
                  </button>
                )
              })}
            </div>
          )}
        </>
      )}

      {detail && (
        <CheckDetail client={detail.client} step={detail.step} check={checksByKey.get(key(detail.client.id, detail.step.id))}
          issue={issuesByKey.get(key(detail.client.id, detail.step.id))} date={date} informName={settings.inform_name}
          quick={quickIds.has(checksByKey.get(key(detail.client.id, detail.step.id))?.id)}
          onIssueChange={u => setData(d => ({ ...d, open_issues: d.open_issues.map(i => (i.id === u.id ? u : i)) }))}
          onDelete={isAdmin() ? async check => {
            if (!window.confirm('Delete this check and its screenshots?')) return
            try {
              await trkApi.deleteCheck(check.id)
              setDetail(null)
              setData(await trkApi.day(date))
              toast.success('Deleted')
            } catch (e) { toast.error(apiError(e, "Couldn't delete")) }
          } : null}
          onClose={() => setDetail(null)} />
      )}
    </Page>
  )
}

const th = { padding: '16px 10px 14px', borderBottom: `1px solid ${C.border}`, color: '#7d7973', fontSize: 10.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.12em', verticalAlign: 'bottom', textAlign: 'center' }
const td = { padding: '10px 12px', borderBottom: `1px solid ${C.hair}`, fontSize: 14 }
const h2 = { ...eyebrow, margin: '0 0 12px' }

function DateBar({ date, setDate }) {
  const today = todayStr()
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 22 }}>
      <div>
        <div style={eyebrow}>Overview</div>
        <h1 style={h1Style}>{longDate(date)}</h1>
      </div>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <button onClick={() => setDate(addDays(date, -1))} aria-label="Previous day" style={{ ...btn.ghost, padding: '8px 11px' }}><Icon name="arrow" size={13} style={{ transform: 'scaleX(-1)' }} /></button>
        <DateInput value={date} max={today} onChange={e => e.target.value && setDate(e.target.value)}
          style={{ background: C.raised, color: C.text, border: `1px solid ${C.borderStrong}`, borderRadius: 8, padding: '7px 10px', fontSize: 14, colorScheme: 'dark' }} />
        <button onClick={() => setDate(addDays(date, 1))} disabled={date >= today} aria-label="Next day" style={{ ...btn.ghost, padding: '8px 11px', opacity: date >= today ? 0.4 : 1 }}><Icon name="arrow" size={13} /></button>
        {date !== today && <button onClick={() => setDate(today)} style={{ ...btn.ghost, padding: '8px 12px' }}>Today</button>}
      </div>
    </div>
  )
}

function Stat({ label, value, sub, color = C.text, small }) {
  return (
    <div style={{ padding: '18px 22px', borderRight: `1px solid ${C.hair}`, marginRight: -1 }}>
      <div style={{ ...eyebrow, fontSize: 10.5 }}>{label}</div>
      <div style={{ color, fontSize: small ? 17 : 28, fontWeight: 600, marginTop: small ? 10 : 8, lineHeight: 1.15, letterSpacing: small ? '-0.01em' : '-0.03em', fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      {sub && <div style={{ color: C.muted, fontSize: 12.5, marginTop: 6 }}>{sub}</div>}
    </div>
  )
}

function Cell({ check, issue, quick, late, missed, past, onOpen }) {
  if (!check) {
    return (
      <button onClick={onOpen} title={issue ? 'Open issue, not re-checked' : missed ? 'Not checked' : 'Not checked yet'}
        style={{ ...cellBtn, color: missed ? '#b98a84' : C.faint, background: issue ? C.openSoft : 'transparent' }}>
        <Dot color={issue ? C.open : missed ? '#8a5650' : C.pending} ring={!issue} size={7} />
        <span style={{ fontSize: 12, letterSpacing: '0.01em' }}>{issue ? 'open issue' : missed ? (past ? 'missed' : 'overdue') : '—'}</span>
      </button>
    )
  }
  const working = check.status === 'working'
  return (
    <button onClick={onOpen}
      style={{ ...cellBtn, background: working ? 'rgba(255,255,255,0.025)' : C.brokenSoft, borderColor: working ? C.hair : C.brokenLine }}>
      <Dot color={working ? C.working : C.broken} size={6} />
      <span style={{ color: C.text, fontSize: 12.5, fontVariantNumeric: 'tabular-nums' }}>{timeOf(check.checked_at)}</span>
      <span title={`${check.shots?.length || 0} screenshot(s)`} style={{ color: C.faint, fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 3 }}><CamIcon />{check.shots?.length || 0}</span>
      {quick && <span title={`Saved within ${QUICK_SECONDS}s of the previous step`} style={{ display: 'inline-flex' }}><Icon name="bolt" size={11} color={C.open} /></span>}
      {late && <span title="After the deadline" style={{ color: C.open, fontSize: 10.5, letterSpacing: '0.06em', textTransform: 'uppercase' }}>late</span>}
    </button>
  )
}
const cellBtn = { whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 7, padding: '7px 10px', borderRadius: 8, border: '1px solid transparent', background: 'transparent', cursor: 'pointer', minWidth: 112, justifyContent: 'center' }

function CheckDetail({ client, step, check, issue, date, informName, quick, onIssueChange, onDelete, onClose }) {
  return (
    <Modal title={`${client.name} · ${step.label}`} subtitle={longDate(date)} onClose={onClose} width={760}
      footer={<>
        {onDelete && check && <button onClick={() => onDelete(check)} style={{ ...btn.danger, marginRight: 'auto' }}>Delete</button>}
        <button onClick={onClose} style={btn.ghost}>Close</button>
      </>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <PlatformTag platform={step.platform} />
          {check ? (
            <span style={{ color: check.status === 'working' ? C.working : C.brokenText, fontWeight: 600, fontSize: 14 }}>
              {check.status === 'working' ? 'Working' : 'Broken'}
            </span>
          ) : <span style={{ color: C.muted, fontSize: 14 }}>Not checked</span>}
          {check && <span style={{ color: C.muted, fontSize: 13.5 }}>· {timeOf(check.checked_at)} by {check.checked_by}</span>}
          {quick && <span style={{ color: C.open, fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 5 }}><Icon name="bolt" size={12} />saved within {QUICK_SECONDS}s of the previous step</span>}
        </div>
        {check?.note && <div style={{ color: C.text, fontSize: 14, whiteSpace: 'pre-wrap', background: 'rgba(255,255,255,0.03)', border: `1px solid ${C.border}`, borderRadius: 8, padding: '10px 12px' }}>{check.note}</div>}
        {step.kind === 'phone_match' && check?.numbers && <NumbersTable numbers={check.numbers} shots={check.shots} />}
        {step.kind !== 'phone_match' && check?.shots?.length > 0 && <Thumbs shots={check.shots} size={110} />}
        {issue && (
          <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 14 }}>
            <div style={{ color: C.openText, fontWeight: 600, fontSize: 14 }}>Open issue · broken since {shortDate(issue.opened_date)} ({sinceLabel(issue)})</div>
            {issue.note && <div style={{ color: C.muted, fontSize: 13.5, marginTop: 4 }}>{issue.note}</div>}
            <div style={{ marginTop: 10 }}><InformBox issue={issue} informName={informName} onChange={onIssueChange} /></div>
          </div>
        )}
      </div>
    </Modal>
  )
}

function CamIcon() {
  return <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><circle cx="12" cy="13" r="3.5" /></svg>
}
