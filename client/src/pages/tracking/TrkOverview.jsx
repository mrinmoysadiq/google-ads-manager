import { useEffect, useMemo, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import Modal from '../facebook/shared/Modal'
import toast from 'react-hot-toast'
import { isAdmin } from '../../utils/auth'
import { trkApi } from './trkApi'
import {
  C, btn, card, eyebrow, h1Style, apiError, todayStr, addDays, longDate, dayLabel, isWorkday, dueAt, durationLabel, fmtTime, timeOf, shortDate,
  clientDayState, sinceLabel, QUICK_SECONDS, tagStyle,
} from './trkUi'
import { Page, PlatformTag, Icon, Dot, Empty, Loading, Thumbs, InformBox, NumbersTable } from './TrkParts'
import TrkClientDay from './TrkClientDay'
import { useColumnDrag } from '../../hooks/useColumnDrag'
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
  const [panel, setPanel] = useState(null) // client whose whole day is open in the side panel
  const [filter, setFilter] = useState('all')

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

  // Admins can drag the step columns to reorder the steps (the daily check follows the same order).
  const stepKeys = useMemo(() => (data && model ? data.steps.filter(s => model.clients.some(c => c.step_ids.includes(s.id))).map(s => String(s.id)) : []), [data, model])
  const moveSteps = keys => {
    const before = data.steps
    const pos = new Map(keys.map((k, i) => [k, i]))
    const moved = before.filter(s => pos.has(String(s.id))).sort((a, b) => pos.get(String(a.id)) - pos.get(String(b.id)))
    let n = 0
    const next = before.map(s => (pos.has(String(s.id)) ? moved[n++] : s))
    setData(d => ({ ...d, steps: next }))
    trkApi.reorderSteps(next.map(s => s.id))
      .then(() => toast.success('Step order saved · the daily check uses it too'))
      .catch(() => { setData(d => ({ ...d, steps: before })); toast.error("Couldn't save the order") })
  }
  const stepDrag = useColumnDrag({ keys: stepKeys, onMove: moveSteps, enabled: isAdmin(), color: C.brand })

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

  const attention = c => { const st = states.get(c.id); return st.broken > 0 || c.step_ids.some(id => issuesByKey.has(key(c.id, id))) || (overdue && st.done < st.total) }
  const notDone = c => { const st = states.get(c.id); return st.done < st.total }
  const FILTERS = [
    { id: 'all', label: 'All clients', test: () => true },
    { id: 'attention', label: 'Needs attention', test: attention },
    { id: 'todo', label: 'Not finished', test: notDone },
  ]
  const shown = clients.filter((FILTERS.find(f => f.id === filter) || FILTERS[0]).test)

  return (
    <Page openIssues={date === todayStr() ? data.open_issues.length : undefined}>
      <DateBar date={date} setDate={setDate} />

      {clients.length === 0 ? (
        <Empty title="No tracking clients yet" action={<Link to="/tracking/settings" style={{ ...btn.primary, textDecoration: 'none' }}>Open settings</Link>} />
      ) : (
        <>
          {/* Summary */}
          <div style={{ ...card, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', marginBottom: 18, overflow: 'hidden' }}>
            <Stat label="Clients done" value={`${clientsDone} of ${clients.length}`} sub={`${doneSteps} of ${totalSteps} steps checked`} color={clientsDone === clients.length ? C.working : C.text} />
            <Stat label="Deadline" value={deadline.text} color={deadline.color} sub={workday && doneAfterDue ? `${doneAfterDue} step${doneAfterDue > 1 ? 's' : ''} checked late` : workday ? `due ${fmtTime(settings.due_time)}` : null} small />
            <Stat label="Broken found" value={brokenToday} color={brokenToday ? C.brokenText : C.text}
              sub={data.fixed_today.length ? `${data.fixed_today.length} fixed this day` : 'steps marked broken'} />
            <Stat label="Open issues" value={data.open_issues.length} color={data.open_issues.length ? C.openText : C.text}
              sub={uninformed ? <span style={{ color: C.brokenText }}>{uninformed} not reported yet</span> : 'all clients, still broken'} />
            <Stat label="Checked by" value={people.length ? people.join(', ') : '—'} small
              sub={first ? `${timeOf(first)} – ${timeOf(last)} · ${shotsToday} screenshot${shotsToday === 1 ? '' : 's'}` : 'nothing checked'} />
          </div>

          {quickIds.size > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 16px', fontSize: 14.5, marginBottom: 18, color: C.text, background: C.openSoft, borderRadius: 8 }}>
              <Icon name="bolt" size={16} color={C.open} />
              <span><strong style={{ fontWeight: 600 }}>{quickIds.size} step{quickIds.size > 1 ? 's were' : ' was'} saved less than {QUICK_SECONDS} seconds</strong> after the previous one. They're marked <Icon name="bolt" size={12} color={C.open} style={{ display: 'inline', verticalAlign: '-1px' }} /> below — open them to check the screenshots.</span>
            </div>
          )}

          {/* Filter + hint */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
            <div role="tablist" style={{ display: 'inline-flex', gap: 2, padding: 2, background: 'rgba(255,255,255,0.063)', borderRadius: 8 }}>
              {FILTERS.map(f => {
                const n = clients.filter(f.test).length
                const on = filter === f.id
                return (
                  <button key={f.id} role="tab" aria-selected={on} onClick={() => setFilter(f.id)}
                    style={{ border: 'none', cursor: 'pointer', borderRadius: 6, padding: '6px 12px', fontSize: 14, fontWeight: on ? 600 : 500, color: on ? C.text : C.muted, background: on ? '#373737' : 'transparent', boxShadow: on ? '0 1px 2px rgba(0,0,0,0.25)' : 'none' }}>
                    {f.label} <span style={{ color: f.id === 'attention' && n ? C.brokenText : C.muted, fontWeight: 500 }}>{n}</span>
                  </button>
                )
              })}
            </div>
            <span style={{ color: C.muted, fontSize: 14 }}>Click a client for its full day, or a cell for one step</span>
          </div>

          {/* Grid: clients × steps */}
          <div style={{ ...card, overflowX: 'auto', marginBottom: 32 }}>
            {shown.length === 0 ? (
              <div style={{ padding: '28px 18px', color: C.muted, fontSize: 14.5, textAlign: 'center' }}>Nothing here — {filter === 'attention' ? 'no client needs attention.' : 'every client is finished.'}</div>
            ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 240 + usedSteps.length * 150 }}>
              <thead>
                <tr>
                  <th style={{ ...th, textAlign: 'left', position: 'sticky', left: 0, background: '#202020', zIndex: 1, paddingLeft: 18, minWidth: 220 }}>Client</th>
                  {usedSteps.map(s => (
                    <th key={s.id} {...stepDrag.props(String(s.id))} title={isAdmin() ? 'Drag to reorder the steps (the daily check follows this order)' : undefined}
                      style={{ ...th, minWidth: 140, ...stepDrag.style(String(s.id)) }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                        <span style={{ color: C.text, fontWeight: 500, fontSize: 13.5, lineHeight: 1.35 }}>{s.label}</span>
                        <PlatformTag platform={s.platform} small />
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map(c => {
                  const st = states.get(c.id)
                  const tag = st.broken ? ['red', `${st.broken} broken`] : st.done === st.total ? ['green', 'All working'] : st.done ? ['yellow', `${st.done} of ${st.total}`] : overdue ? ['red', isPast ? 'Missed' : 'Not started'] : ['gray', 'Not started']
                  return (
                    <tr key={c.id} className="trk-row" style={{ background: focusClient === c.id ? C.brandFaint : 'transparent' }}>
                      <td style={{ ...td, position: 'sticky', left: 0, background: '#202020', zIndex: 1, paddingLeft: 18 }}>
                        <button className="trk-hover" onClick={() => setPanel(c)} title={`See everything checked for ${c.name}`}
                          style={{ background: 'none', border: 'none', borderRadius: 6, padding: '4px 6px', margin: '-4px -6px', cursor: 'pointer', textAlign: 'left', display: 'block' }}>
                          <span style={{ display: 'block', color: C.text, fontWeight: 600, fontSize: 15, whiteSpace: 'nowrap' }}>{c.name}</span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                            <span style={tagStyle(tag[0], { fontSize: 13, height: 20 })}>{tag[1]}</span>
                            {st.done === st.total && st.last && <span style={{ color: C.muted, fontSize: 13 }}>{timeOf(st.last)}</span>}
                          </span>
                        </button>
                      </td>
                      {usedSteps.map(s => {
                        if (!c.step_ids.includes(s.id)) return <td key={s.id} style={{ ...td, textAlign: 'center', color: C.faint, fontSize: 13 }} title="Not used for this client">n/a</td>
                        const chk = checksByKey.get(key(c.id, s.id))
                        const issue = issuesByKey.get(key(c.id, s.id))
                        return (
                          <td key={s.id} style={{ ...td, textAlign: 'center', padding: 6 }}>
                            <Cell check={chk} issue={issue} quick={chk && quickIds.has(chk.id)} late={chk && new Date(chk.checked_at) > due}
                              missed={!chk && overdue} past={isPast} onOpen={() => setDetail({ client: c, step: s })} />
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
            )}
          </div>

          {/* Timeline */}
          <h2 style={h2}>Activity log</h2>
          <p style={{ color: C.muted, fontSize: 14, margin: '-6px 0 12px' }}>Every step saved this day, in order. The gap is the time since that person's previous save.</p>
          {timeline.length === 0 ? (
            <div style={{ color: C.muted, fontSize: 14.5, padding: '6px 0 20px' }}>{workday ? 'Nothing checked yet.' : 'No checks on this day.'}</div>
          ) : (
            <div style={{ ...card, overflow: 'hidden', marginBottom: 22 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '90px 80px 1fr auto', gap: 12, padding: '10px 18px', borderBottom: `1px solid ${C.border}`, color: C.muted, fontSize: 13, fontWeight: 500 }}>
                <span>Time</span><span>Gap</span><span>Client · step</span><span>Proof · by</span>
              </div>
              {timeline.map((t, i) => {
                const client = data.clients.find(c => c.id === t.client_id)
                const step = stepsById.get(t.step_id)
                return (
                  <button key={t.id} className="trk-hover" onClick={() => client && step && setDetail({ client, step })}
                    style={{ width: '100%', display: 'grid', gridTemplateColumns: '90px 80px 1fr auto', gap: 12, alignItems: 'center', padding: '11px 18px', border: 'none', borderTop: i ? `1px solid ${C.border}` : 'none', background: 'transparent', cursor: 'pointer', textAlign: 'left' }}>
                    <span style={{ color: C.text, fontSize: 14, fontVariantNumeric: 'tabular-nums' }}>{timeOf(t.checked_at)}</span>
                    <span style={{ color: t.quick ? C.openText : C.muted, fontSize: 13.5, fontWeight: t.quick ? 600 : 400, display: 'inline-flex', alignItems: 'center', gap: 4, fontVariantNumeric: 'tabular-nums' }}>{t.gap === null ? 'first' : <>{t.quick ? <Icon name="bolt" size={12} /> : '+'}{t.gap < 90 ? `${Math.round(t.gap)}s` : durationLabel(t.gap * 1000)}</>}</span>
                    <span style={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={tagStyle(t.status === 'working' ? 'green' : 'red', { fontSize: 13 })}>{t.status === 'working' ? 'Working' : 'Broken'}</span>
                      <span style={{ color: C.text, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {client?.name || 'Removed client'} <span style={{ color: C.muted }}>· {step?.label || 'Removed step'}</span>
                      </span>
                    </span>
                    <span style={{ color: C.muted, fontSize: 13.5, whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 5 }}><CamIcon />{t.shots?.length || 0} · {t.checked_by}</span>
                  </button>
                )
              })}
            </div>
          )}
        </>
      )}

      {panel && <TrkClientDay clientId={panel.id} clientName={panel.name} date={date} onClose={() => setPanel(null)}
        onChanged={() => trkApi.day(date).then(setData)} />}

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

const th = { padding: '14px 10px 12px', borderBottom: `1px solid ${C.border}`, color: C.muted, fontSize: 13, fontWeight: 500, verticalAlign: 'bottom', textAlign: 'center' }
const td = { padding: '12px 12px', borderBottom: `1px solid ${C.border}`, fontSize: 14.5 }
const h2 = { margin: '0 0 12px', color: C.text, fontSize: 18, fontWeight: 600 }

function DateBar({ date, setDate }) {
  const today = todayStr()
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 22 }}>
      <div>
        <div style={eyebrow}>Overview</div>
        <h1 style={h1Style}>{longDate(date)}</h1>
        <p style={{ margin: '8px 0 0', color: C.muted, fontSize: 15 }}>Every client's checks for this day — who checked what, when, and the screenshots.</p>
      </div>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <button onClick={() => setDate(addDays(date, -1))} aria-label="Previous day" style={{ ...btn.ghost, padding: '8px 11px' }}><Icon name="arrow" size={13} style={{ transform: 'scaleX(-1)' }} /></button>
        <DateInput value={date} max={today} onChange={e => e.target.value && setDate(e.target.value)}
          style={{ background: '#202020', color: C.text, border: `1px solid ${C.borderStrong}`, borderRadius: 6, padding: '6px 10px', fontSize: 14 }} />
        <button onClick={() => setDate(addDays(date, 1))} disabled={date >= today} aria-label="Next day" style={{ ...btn.ghost, padding: '8px 11px', opacity: date >= today ? 0.4 : 1 }}><Icon name="arrow" size={13} /></button>
        {date !== today && <button onClick={() => setDate(today)} style={{ ...btn.ghost, padding: '8px 12px' }}>Today</button>}
      </div>
    </div>
  )
}

function Stat({ label, value, sub, color = C.text, small }) {
  return (
    <div style={{ padding: '16px 20px', borderRight: `1px solid ${C.border}`, marginRight: -1 }}>
      <div style={{ color: C.muted, fontSize: 14, fontWeight: 500 }}>{label}</div>
      <div style={{ color, fontSize: small ? 18 : 26, fontWeight: 600, marginTop: small ? 9 : 6, lineHeight: 1.2, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      {sub && <div style={{ color: C.muted, fontSize: 13, marginTop: 4 }}>{sub}</div>}
    </div>
  )
}

function Cell({ check, issue, quick, late, missed, past, onOpen }) {
  let tag, label, sub
  if (!check) {
    if (issue) { tag = 'yellow'; label = 'Open issue'; sub = 'not re-checked' }
    else if (missed) { tag = 'red'; label = past ? 'Missed' : 'Not checked'; sub = null }
    else { tag = null; label = 'Not checked'; sub = 'yet' }
  } else {
    const working = check.status === 'working'
    tag = working ? 'green' : 'red'; label = working ? 'Working' : 'Broken'
    sub = timeOf(check.checked_at)
  }
  const title = check ? `${label} · ${timeOf(check.checked_at)} by ${check.checked_by} · ${check.shots?.length || 0} screenshot(s) — click for details` : `${label} — click for details`
  return (
    <button className="trk-hover" onClick={onOpen} title={title}
      style={{ border: 'none', background: 'transparent', cursor: 'pointer', borderRadius: 6, padding: '5px 8px', display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 3, minWidth: 110 }}>
      {tag ? <span style={tagStyle(tag, { fontSize: 13 })}>{label}</span> : <span style={{ color: C.muted, fontSize: 13.5 }}>{label}</span>}
      {(sub || check) && (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: C.muted, fontSize: 13, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
          {sub}
          {check && <span title={`${check.shots?.length || 0} screenshot(s)`} style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}><CamIcon />{check.shots?.length || 0}</span>}
          {quick && <span title={`Saved within ${QUICK_SECONDS}s of the previous step`} style={{ display: 'inline-flex' }}><Icon name="bolt" size={12} color={C.open} /></span>}
          {late && <span title="After the deadline" style={{ color: C.openText, fontWeight: 500 }}>late</span>}
        </span>
      )}
    </button>
  )
}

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
        {check?.note && <div style={{ color: C.text, fontSize: 14, whiteSpace: 'pre-wrap', background: 'rgba(255,255,255,0.028)', border: `1px solid ${C.border}`, borderRadius: 8, padding: '10px 12px' }}>{check.note}</div>}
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
