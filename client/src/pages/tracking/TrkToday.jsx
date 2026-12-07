import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { isAdmin } from '../../utils/auth'
import { trkApi } from './trkApi'
import {
  C, btn, inputStyle, apiError, todayStr, longDate, isWorkday, dueAt, durationLabel, fmtTime, timeOf, shortDate,
  sinceLabel, clientDayState, STATE_META, platformMeta, PHONE_SLOTS, phoneKey, numbersFilled, numbersMatch,
} from './trkUi'
import { Page, PlatformTag, Dot, Empty, Loading, Thumbs, ShotDrop, InformBox, linkBtn, Kbd, NumbersTable } from './TrkParts'

const key = (clientId, stepId) => `${clientId}:${stepId}`
// The server writes "Numbers don't match: …" when a phone match is saved broken without a note; don't carry it into an edit.
const savedNote = (check, phone) => (phone && check?.note?.startsWith("Numbers don't match:") ? '' : check?.note || '')

// The tracking specialist's daily screen: a queue of clients on the left, the selected client's
// steps on the right. Every step needs a screenshot and a Working / Broken result.
export default function TrkToday() {
  const date = todayStr()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [clientId, setClientId] = useState(null)
  const [drafts, setDrafts] = useState({})       // key → { pending: [], note }
  const [editing, setEditing] = useState({})     // key → true when a saved step is reopened
  const [activeStep, setActiveStep] = useState(null)
  const [saving, setSaving] = useState(null)
  const [now, setNow] = useState(() => new Date())

  const load = useCallback(() => {
    trkApi.day(date).then(d => { setData(d); setError(null) }).catch(e => setError(apiError(e, "Couldn't load today's check")))
  }, [date])
  useEffect(() => { load() }, [load])
  // Reload when coming back to the tab, so issues fixed elsewhere (Issues page, another person) drop off.
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load])
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t) }, [])

  // Warn before leaving with screenshots that aren't saved yet.
  const hasUnsaved = Object.values(drafts).some(d => d.pending?.length)
  useEffect(() => {
    if (!hasUnsaved) return
    const h = e => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [hasUnsaved])

  const checksByKey = useMemo(() => new Map((data?.checks || []).map(c => [key(c.client_id, c.step_id), c])), [data])
  const issuesByKey = useMemo(() => new Map((data?.open_issues || []).map(i => [key(i.client_id, i.step_id), i])), [data])
  const stepsById = useMemo(() => new Map((data?.steps || []).map(s => [s.id, s])), [data])
  const clients = useMemo(() => (data?.clients || []).filter(c => c.step_ids.length), [data])
  const states = useMemo(() => new Map(clients.map(c => [c.id, clientDayState(c, checksByKey)])), [clients, checksByKey])

  const firstOpenClient = useCallback((after = null) => {
    const list = clients
    const start = after ? list.findIndex(c => c.id === after) + 1 : 0
    const ordered = [...list.slice(start), ...list.slice(0, start)]
    return ordered.find(c => { const s = states.get(c.id); return s.done < s.total }) || null
  }, [clients, states])

  // Pick a client to start with: the first one that isn't finished.
  useEffect(() => {
    if (!data || clientId) return
    const c = firstOpenClient() || clients[0]
    if (c) setClientId(c.id)
  }, [data, clientId, clients, firstOpenClient])

  const client = clients.find(c => c.id === clientId) || null

  // Default paste target: the first unfinished step of the selected client.
  const firstOpenStep = useCallback((c) => c?.step_ids.find(id => !checksByKey.has(key(c.id, id)) || editing[key(c.id, id)]) ?? null, [checksByKey, editing])
  useEffect(() => {
    if (!client) return
    if (activeStep && activeStep.startsWith(`${client.id}:`)) return
    const s = firstOpenStep(client)
    setActiveStep(s ? key(client.id, s) : null)
  }, [client, activeStep, firstOpenStep])

  if (error) return <Page><Empty title="Something went wrong">{error}</Empty></Page>
  if (!data) return <Page><Loading /></Page>

  const { settings } = data
  const totals = clients.reduce((a, c) => { const s = states.get(c.id); a.steps += s.total; a.done += s.done; a.clientsDone += s.done === s.total ? 1 : 0; return a }, { steps: 0, done: 0, clientsDone: 0 })
  const allDone = clients.length > 0 && totals.clientsDone === clients.length
  const due = dueAt(date, settings.due_time)
  const lastCheck = (data.checks || []).reduce((m, c) => (c.checked_at > m ? c.checked_at : m), '')
  const workday = isWorkday(date, settings.workdays)
  const openIssues = data.open_issues || []

  const draftOf = k => drafts[k] || { pending: [], note: null }
  const setDraft = (k, patch) => setDrafts(d => ({ ...d, [k]: { ...draftOf(k), ...d[k], ...patch } }))

  const save = async (c, stepId, status) => {
    const k = key(c.id, stepId)
    const draft = draftOf(k)
    const existing = checksByKey.get(k)
    const phone = stepsById.get(stepId)?.kind === 'phone_match'
    const note = (draft.note ?? savedNote(existing, phone)).trim()
    const numbers = phone ? { ...(existing?.numbers || {}), ...(draft.numbers || {}) } : undefined
    if (phone) {
      const missing = PHONE_SLOTS.find(sl => phoneKey(numbers[sl.key]).length < 7)
      if (missing) return toast.error(`Enter the ${missing.short} number`)
      const noShot = PHONE_SLOTS.find(sl => !draft.pending.some(p => p.slot === sl.key) && !existing?.shots?.some(x => x.slot === sl.key))
      if (noShot) return toast.error(`Add a screenshot of the ${noShot.short} number`)
      if (status === 'working' && !numbersMatch(numbers)) return toast.error("The numbers don't match — mark it Broken")
    }
    if (!draft.pending.length && !existing?.shots?.length) return toast.error('Add a screenshot first')
    if (existing && existing.status !== status && !draft.pending.length) return toast.error(`Add a new screenshot that shows it's ${status === 'working' ? 'working now' : 'broken'}`)
    if (status === 'broken' && !note && !(phone && !numbersMatch(numbers))) return toast.error("Say what's broken in the note")
    setSaving(k + status)
    try {
      const r = await trkApi.saveCheck({
        date, client_id: c.id, step_id: stepId, status, note, numbers,
        images: draft.pending.map(p => ({ data: p.data, width: p.width, height: p.height, slot: p.slot })),
      })
      const nextChecks = [...data.checks.filter(x => x.id !== r.check.id), r.check]
      let nextIssues = data.open_issues
      if (r.issue && r.issue.status === 'open') nextIssues = [...nextIssues.filter(i => i.id !== r.issue.id), r.issue]
      if (r.issue_closed) nextIssues = nextIssues.filter(i => i.id !== r.issue.id)
      setData(d => ({ ...d, checks: nextChecks, open_issues: nextIssues }))
      setDrafts(d => { const n = { ...d }; delete n[k]; return n })
      setEditing(e => { const n = { ...e }; delete n[k]; return n })

      if (status === 'broken') toast.error(r.issue_opened ? `Issue opened — inform ${settings.inform_name} now` : 'Saved as broken — the issue is still open', { duration: 5000 })
      else if (r.issue_closed) toast.success('Working again — issue closed')
      else toast.success('Saved')

      // Move on: next unfinished step of this client, or the next client.
      const map = new Map(nextChecks.map(x => [key(x.client_id, x.step_id), x]))
      const nextStep = c.step_ids.find(id => !map.has(key(c.id, id)))
      if (nextStep) setActiveStep(key(c.id, nextStep))
      else if (status === 'working' || r.issue?.informed_at) {
        const nextClient = clients.find((x, i) => i > clients.indexOf(c) && x.step_ids.some(id => !map.has(key(x.id, id))))
          || clients.find(x => x.step_ids.some(id => !map.has(key(x.id, id))))
        if (nextClient) {
          toast(`${c.name} done → ${nextClient.name}`, { icon: '✓' })
          setTimeout(() => { setClientId(nextClient.id); setActiveStep(null); window.scrollTo({ top: 0, behavior: 'smooth' }) }, 500)
        } else setActiveStep(null)
      } else setActiveStep(null)
    } catch (e) {
      toast.error(apiError(e, "Couldn't save"))
    } finally { setSaving(null) }
  }

  const removeCheck = async (check, k) => {
    if (!check || !window.confirm('Delete this check and its screenshots?')) return
    try {
      await trkApi.deleteCheck(check.id)
      setEditing(e => { const n = { ...e }; delete n[k]; return n })
      setActiveStep(k)
      load()
      toast.success('Deleted')
    } catch (e) { toast.error(apiError(e, "Couldn't delete")) }
  }

  const onIssueChange = updated => setData(d => ({ ...d, open_issues: d.open_issues.map(i => (i.id === updated.id ? updated : i)) }))
  const pickClient = id => { setClientId(id); setActiveStep(null); window.scrollTo({ top: 0, behavior: 'smooth' }) }

  return (
    <Page openIssues={openIssues.length} width={1320}>
      {/* Header: date, progress, deadline */}
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 16 }}>
        <h1 style={{ margin: 0, color: C.text, fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em' }}>{longDate(date)}</h1>
        <DueChip allDone={allDone} due={due} now={now} lastCheck={lastCheck} dueTime={settings.due_time} workday={workday} />
      </div>

      {clients.length > 0 && (
        <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: '14px 16px', marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
            <div style={{ color: C.text, fontSize: 15, fontWeight: 600 }}>
              {allDone ? 'All clients checked' : <>{totals.clientsDone} / {clients.length} clients</>}
            </div>
            <div style={{ color: C.muted, fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>{totals.done} / {totals.steps} steps</div>
          </div>
          <div style={{ height: 8, borderRadius: 4, background: 'rgba(255,255,255,0.06)', marginTop: 10, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${totals.steps ? (totals.done / totals.steps) * 100 : 0}%`, background: allDone ? C.working : C.brand, borderRadius: 4, transition: 'width .3s' }} />
          </div>
        </div>
      )}

      {!workday && clients.length > 0 && (
        <div style={{ ...banner, borderColor: C.borderStrong, background: 'rgba(255,255,255,0.03)', color: C.muted }}>
          Not a check day
        </div>
      )}

      {openIssues.length > 0 && <OpenIssuesStrip issues={openIssues} onPick={pickClient} informName={settings.inform_name} />}

      {clients.length === 0 ? (
        <Empty title="No clients to check yet"
          action={isAdmin() ? <Link to="/tracking/settings" style={{ ...btn.primary, textDecoration: 'none' }}>Add tracking clients</Link> : null}>
          {isAdmin() ? null : 'Ask an admin to add clients.'}
        </Empty>
      ) : (
        <div className="trk-today" style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 300px) 1fr', gap: 18, alignItems: 'start' }}>
          {/* Queue */}
          <nav aria-label="Clients" style={{ position: 'sticky', top: 130, background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: 6, maxHeight: 'calc(100vh - 150px)', overflowY: 'auto' }}>
            {clients.map(c => {
              const s = states.get(c.id)
              const issues = c.step_ids.filter(id => issuesByKey.has(key(c.id, id))).length
              const sel = c.id === clientId
              const meta = STATE_META[s.state]
              return (
                <button key={c.id} onClick={() => pickClient(c.id)}
                  style={{ width: '100%', textAlign: 'left', display: 'flex', alignItems: 'center', gap: 10, padding: '10px 10px', borderRadius: 8, border: 'none', cursor: 'pointer',
                    background: sel ? 'rgba(101,219,56,0.10)' : 'transparent', boxShadow: sel ? `inset 2px 0 0 ${C.brand}` : 'none' }}>
                  <StateIcon state={s.state} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', color: s.state === 'done' ? C.muted : C.text, fontSize: 14, fontWeight: sel ? 600 : 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</span>
                    <span style={{ display: 'block', color: s.state === 'broken' ? '#f87171' : C.faint, fontSize: 12, marginTop: 1 }}>
                      {s.state === 'partial' ? `${s.done} / ${s.total}` : s.state === 'broken' ? `Broken · ${timeOf(s.last)}` : s.state === 'done' ? timeOf(s.last) : ''}
                    </span>
                  </span>
                  {issues > 0 && <span title={`${issues} open issue${issues > 1 ? 's' : ''}`} style={{ minWidth: 18, height: 18, borderRadius: 9, background: C.brokenSoft, color: '#f87171', border: '1px solid rgba(239,68,68,0.4)', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0 5px' }}>!</span>}
                </button>
              )
            })}
          </nav>

          {/* Selected client */}
          {client && (
            <section aria-label={client.name}>
              <ClientHeader client={client} state={states.get(client.id)}
                next={states.get(client.id).done === states.get(client.id).total ? firstOpenClient(client.id) : null}
                onNext={c => pickClient(c.id)} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {client.step_ids.map((stepId, idx) => {
                  const k = key(client.id, stepId)
                  const step = stepsById.get(stepId)
                  if (!step) return null
                  return (
                    <StepCard key={k} n={idx + 1} step={step} check={checksByKey.get(k)} issue={issuesByKey.get(k)}
                      draft={draftOf(k)} editing={!!editing[k]} active={activeStep === k} saving={saving}
                      informName={settings.inform_name} sKey={k}
                      onActivate={() => setActiveStep(k)}
                      onDraft={patch => setDraft(k, patch)}
                      onEdit={() => { setEditing(e => ({ ...e, [k]: true })); setActiveStep(k) }}
                      onCancelEdit={() => { setEditing(e => { const n = { ...e }; delete n[k]; return n }); setDrafts(d => { const n = { ...d }; delete n[k]; return n }) }}
                      onSave={status => save(client, stepId, status)}
                      onDelete={isAdmin() ? () => removeCheck(checksByKey.get(k), k) : null}
                      onIssueChange={onIssueChange} />
                  )
                })}
              </div>
            </section>
          )}
        </div>
      )}
      <style>{`@media (max-width: 820px) { .trk-today { grid-template-columns: 1fr !important; } .trk-today > nav { position: static !important; max-height: 260px !important; } }`}</style>
    </Page>
  )
}

const banner = { border: '1px solid', borderRadius: 10, padding: '10px 14px', fontSize: 14, marginBottom: 16 }

function DueChip({ allDone, due, now, lastCheck, dueTime, workday }) {
  let text, color, bg
  if (allDone) {
    const late = lastCheck && new Date(lastCheck) > due
    text = `Done ${timeOf(lastCheck)}${late ? ' · late' : ''}`
    color = late ? C.open : C.working; bg = late ? C.openSoft : C.workingSoft
  } else if (!workday) {
    text = 'Day off'; color = C.muted; bg = 'rgba(255,255,255,0.05)'
  } else if (now > due) {
    text = `Overdue ${durationLabel(now - due)}`; color = '#f87171'; bg = C.brokenSoft
  } else {
    const left = due - now
    text = `Due ${fmtTime(dueTime)}`
    color = left < 60 * 60000 ? C.open : C.text; bg = left < 60 * 60000 ? C.openSoft : 'rgba(255,255,255,0.05)'
  }
  return <div style={{ padding: '8px 14px', borderRadius: 999, background: bg, color, fontSize: 14, fontWeight: 600, border: `1px solid ${color}40` }}>{text}</div>
}

function StateIcon({ state }) {
  const s = 22
  if (state === 'done') return <span style={{ ...circle(s), background: C.working, color: '#06290f' }}>✓</span>
  if (state === 'broken') return <span style={{ ...circle(s), background: C.broken, color: '#fff' }}>!</span>
  if (state === 'partial') return <span style={{ ...circle(s), border: '2px solid #a5aaee', background: 'linear-gradient(90deg, rgba(165,170,238,0.35) 50%, transparent 50%)' }} />
  return <span style={{ ...circle(s), border: `2px solid ${C.pending}` }} />
}
const circle = s => ({ width: s, height: s, borderRadius: '50%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800, flexShrink: 0, boxSizing: 'border-box' })

function ClientHeader({ client, state, next, onNext }) {
  const admin = isAdmin()
  const site = client.website ? (/^https?:\/\//.test(client.website) ? client.website : `https://${client.website}`) : null
  return (
    <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: '14px 18px', marginBottom: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', minWidth: 0 }}>
          <h2 style={{ margin: 0, color: C.text, fontSize: 20, fontWeight: 700, letterSpacing: '-0.01em' }}>{client.name}</h2>
          <LinkChip platform="google" name={client.gads_account_name} clientId={client.id} admin={admin} />
          <LinkChip platform="meta" name={client.meta_account_name} clientId={client.id} admin={admin} />
          {site && <a href={site} target="_blank" rel="noreferrer" title={client.website} style={{ color: C.muted, fontSize: 13, textDecoration: 'none' }}>Site ↗</a>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ color: C.muted, fontSize: 13, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{state.done} / {state.total}</span>
          {next && <button type="button" onClick={() => onNext(next)} style={{ ...btn.primary, padding: '7px 12px', fontSize: 13 }}>{next.name} →</button>}
        </div>
      </div>
      {client.test_notes && (
        <div style={{ marginTop: 10, color: '#c9ccf5', fontSize: 13.5, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{client.test_notes}</div>
      )}
    </div>
  )
}

// Linked account → coloured chip (account name on hover). Missing → "+ Meta" that opens the client in Settings.
function LinkChip({ platform, name, clientId, admin }) {
  const p = platformMeta(platform)
  const base = { display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 9px', borderRadius: 999, fontSize: 12.5, fontWeight: 600, textDecoration: 'none' }
  if (name) return <span title={name} style={{ ...base, color: p.color, background: `${p.color}1f`, border: `1px solid ${p.color}55` }}><Dot color={p.color} size={6} />{p.short}</span>
  if (!admin) return <span title={`No ${p.label} account linked`} style={{ ...base, color: C.faint, border: `1px dashed ${C.borderStrong}` }}>No {p.short}</span>
  return <Link to={`/tracking/settings?edit=${clientId}`} title={`Link a ${p.label} account`} style={{ ...base, color: C.muted, border: `1px dashed ${C.borderStrong}` }}>+ {p.short}</Link>
}

function OpenIssuesStrip({ issues, onPick, informName }) {
  const uninformed = issues.filter(i => !i.informed_at).length
  return (
    <div style={{ ...banner, borderColor: 'rgba(239,68,68,0.35)', background: 'rgba(239,68,68,0.07)', color: C.text }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'baseline' }}>
        <strong style={{ color: '#fca5a5' }}>{issues.length} open issue{issues.length > 1 ? 's' : ''}</strong>
        {uninformed ? <span style={{ color: '#f87171', fontSize: 13, fontWeight: 600 }}>{uninformed} not reported to {informName}</span> : null}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
        {issues.map(i => (
          <button key={i.id} onClick={() => onPick(i.client_id)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 10px', borderRadius: 999, border: '1px solid rgba(239,68,68,0.35)', background: 'rgba(0,0,0,0.2)', color: C.text, fontSize: 12.5, cursor: 'pointer' }}>
            <Dot color={C.broken} size={7} />
            {i.client_name} · {i.step_label}
          </button>
        ))}
      </div>
    </div>
  )
}

function StepCard({ n, step, check, issue, draft, editing, active, saving, informName, sKey, onActivate, onDraft, onEdit, onCancelEdit, onSave, onDelete, onIssueChange }) {
  const open = !check || editing
  const note = draft.note ?? savedNote(check, step.kind === 'phone_match')
  const hasShot = draft.pending.length > 0 || (check?.shots?.length > 0 && !editing) || (editing && check?.shots?.length > 0)
  const status = check?.status
  const fixed = status === 'broken' ? check?.issue_fixed : null
  const border = active && open ? 'rgba(101,219,56,0.55)' : status === 'broken' && !open && !fixed ? 'rgba(239,68,68,0.4)' : C.border
  const isSaving = s => saving === sKey + s
  const [showHelp, setShowHelp] = useState(false)

  // A broken step whose issue was opened before today, still waiting for today's check.
  const carried = issue && !check

  return (
    <article onMouseDown={() => { if (open && !active) onActivate() }} onFocusCapture={() => { if (open && !active) onActivate() }}
      style={{ background: C.card, border: `1px solid ${border}`, borderRadius: 12, padding: '14px 16px', boxShadow: active && open ? '0 0 0 3px rgba(101,219,56,0.08)' : 'none', transition: 'border-color .15s' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
        <StepNumber n={n} status={open ? null : status} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, color: C.text, fontSize: 15.5, fontWeight: 600 }}>{step.label}</h3>
            <PlatformTag platform={step.platform} small />
            {step.help && open && (
              <button type="button" onClick={() => setShowHelp(v => !v)} aria-label="How to check this" title={step.help}
                style={{ width: 20, height: 20, borderRadius: '50%', border: `1px solid ${showHelp ? C.accentText : C.borderStrong}`, background: 'transparent', color: showHelp ? C.accentText : C.faint, fontSize: 11.5, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>i</button>
            )}
            {!open && (
              <span style={{ marginLeft: 'auto', color: C.muted, fontSize: 12.5 }}>
                <span style={{ color: status === 'working' ? C.working : '#f87171', fontWeight: 600 }}>{status === 'working' ? 'Working' : 'Broken'}</span>
                {fixed && <span style={{ color: C.working, fontWeight: 600 }}> → Fixed</span>}
                {' · '}{timeOf(check.checked_at)}{check.checked_by ? ` · ${check.checked_by}` : ''}
              </span>
            )}
          </div>
          {step.help && open && showHelp && <p style={{ margin: '6px 0 0', color: C.muted, fontSize: 13.5, lineHeight: 1.5 }}>{step.help}</p>}

          {carried && (
            <div style={{ marginTop: 10, padding: '10px 12px', borderRadius: 8, background: C.openSoft, border: '1px solid rgba(245,158,11,0.35)', color: '#f5d29a', fontSize: 13.5 }}>
              <strong>Broken since {shortDate(issue.opened_date)}</strong>{issue.note ? ` — ${issue.note}` : ''}
            </div>
          )}
          {carried && !issue.informed_at && <div style={{ marginTop: 10 }}><InformBox issue={issue} informName={informName} onChange={onIssueChange} compact /></div>}

          {open ? (
            <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {step.kind === 'phone_match' ? (
                <PhoneMatch check={check} draft={draft} editing={editing} active={active} onActivate={onActivate} onDraft={onDraft} />
              ) : (
                <>
                  {editing && check?.shots?.length > 0 && (
                    <div>
                      <Thumbs shots={check.shots} size={44} />
                    </div>
                  )}
                  <ShotDrop listening={active} pending={draft.pending}
                    label={editing ? 'New screenshot' : 'Screenshot'}
                    onAdd={imgs => { onActivate(); onDraft({ pending: [...draft.pending, ...imgs] }) }}
                    onRemove={s => onDraft({ pending: draft.pending.filter(p => p.id !== s.id) })} />
                </>
              )}
              <textarea value={note} onChange={e => onDraft({ note: e.target.value })} rows={1}
                placeholder="Note"
                style={{ ...inputStyle(false), resize: 'vertical', minHeight: 40, fontSize: 14 }} />
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <button type="button" onClick={() => onSave('working')} disabled={!!saving}
                  style={{ ...btn.primary, background: hasShot ? C.working : 'rgba(34,197,94,0.25)', color: hasShot ? '#06290f' : '#9bd3ad', cursor: saving ? 'wait' : 'pointer' }}>
                  {isSaving('working') ? 'Saving…' : '✓ Working'}
                </button>
                <button type="button" onClick={() => onSave('broken')} disabled={!!saving}
                  style={{ ...btn.danger, opacity: hasShot ? 1 : 0.6, cursor: saving ? 'wait' : 'pointer' }}>
                  {isSaving('broken') ? 'Saving…' : '✕ Broken'}
                </button>
                {editing && <button type="button" onClick={onCancelEdit} style={{ ...btn.ghost, padding: '9px 12px' }}>Cancel</button>}
              </div>
            </div>
          ) : (
            <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {step.kind === 'phone_match' && check.numbers && <NumbersTable numbers={check.numbers} shots={check.shots} />}
              {step.kind !== 'phone_match' && <Thumbs shots={check.shots} size={48} />}
              {check.note && <div style={{ color: '#c9c4bb', fontSize: 13.5, whiteSpace: 'pre-wrap' }}>{check.note}</div>}
              {fixed && (
                <div style={{ padding: '9px 12px', borderRadius: 8, background: C.workingSoft, border: '1px solid rgba(34,197,94,0.35)', color: C.working, fontSize: 13.5 }}>
                  <strong>Fixed {timeOf(fixed.fixed_at)}{fixed.fixed_by ? ` by ${fixed.fixed_by}` : ''}</strong>
                  {fixed.fix_note ? <span style={{ color: '#c9c4bb' }}> — {fixed.fix_note}</span> : null}
                </div>
              )}
              {status === 'broken' && issue && <InformBox issue={issue} informName={informName} onChange={onIssueChange} />}
              <div style={{ display: 'flex', gap: 16 }}>
                <button type="button" onClick={onEdit} style={linkBtn}>Change</button>
                {onDelete && <button type="button" onClick={onDelete} style={{ ...linkBtn, color: '#f87171' }}>Delete</button>}
              </div>
            </div>
          )}
        </div>
      </div>
    </article>
  )
}

function StepNumber({ n, status }) {
  if (status === 'working') return <span style={{ ...circle(28), background: C.workingSoft, color: C.working, border: '1px solid rgba(34,197,94,0.4)', fontSize: 14 }}>✓</span>
  if (status === 'broken') return <span style={{ ...circle(28), background: C.brokenSoft, color: '#f87171', border: '1px solid rgba(239,68,68,0.4)', fontSize: 14 }}>✕</span>
  return <span style={{ ...circle(28), border: `1px solid ${C.borderStrong}`, color: C.muted, fontSize: 13 }}>{n}</span>
}

// Phone number match: a row per source with the number and its screenshot. ⌘V lands in the active row,
// then moves to the next row that still needs a screenshot.
function PhoneMatch({ check, draft, editing, active, onActivate, onDraft }) {
  const numbers = { ...(check?.numbers || {}), ...(draft.numbers || {}) }
  const hasShot = key => draft.pending.some(p => p.slot === key) || (check?.shots || []).some(s => s.slot === key)
  const [slot, setSlot] = useState(() => (PHONE_SLOTS.find(s => !hasShot(s.key)) || PHONE_SLOTS[0]).key)
  const filled = numbersFilled(numbers)
  const match = numbersMatch(numbers)
  const landing = numbers.landing

  const add = (key, imgs) => {
    onActivate()
    const pending = [...draft.pending, ...imgs.map(i => ({ ...i, slot: key }))]
    onDraft({ pending })
    const next = PHONE_SLOTS.find(s => s.key !== key && !pending.some(p => p.slot === s.key) && !(check?.shots || []).some(x => x.slot === s.key))
    if (next) setSlot(next.key)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {PHONE_SLOTS.map(s => {
        const v = numbers[s.key] || ''
        const off = filled && !match && s.key !== 'landing' && v && phoneKey(v) !== phoneKey(landing)
        const saved = editing ? (check?.shots || []).filter(x => x.slot === s.key) : []
        const sel = active && slot === s.key
        return (
          <div key={s.key} onMouseDown={() => setSlot(s.key)} onFocusCapture={() => setSlot(s.key)}
            style={{ display: 'grid', gridTemplateColumns: 'minmax(150px, 190px) minmax(150px, 210px) 1fr', gap: 10, alignItems: 'start',
              padding: 8, borderRadius: 10, background: sel ? 'rgba(101,219,56,0.04)' : 'rgba(255,255,255,0.015)', border: `1px solid ${sel ? 'rgba(101,219,56,0.25)' : C.border}` }}
            className="trk-phone-row">
            <div style={{ paddingTop: 9, color: C.text, fontSize: 13.5, fontWeight: 600 }}>{s.label}</div>
            <input value={v} onChange={e => onDraft({ numbers: { ...(draft.numbers || {}), [s.key]: e.target.value } })}
              placeholder="Number" inputMode="tel" aria-label={`${s.short} number`}
              style={{ ...inputStyle(false), fontSize: 14, fontVariantNumeric: 'tabular-nums', borderColor: off ? 'rgba(239,68,68,0.6)' : undefined }} />
            <div style={{ minWidth: 0 }}>
              {saved.length > 0 && <div style={{ marginBottom: 6 }}><Thumbs shots={saved} size={40} /></div>}
              <ShotDrop compact listening={sel} label={hasShot(s.key) ? 'Add another' : 'Screenshot'}
                pending={draft.pending.filter(p => p.slot === s.key)}
                onAdd={imgs => add(s.key, imgs)}
                onRemove={x => onDraft({ pending: draft.pending.filter(p => p.id !== x.id) })} />
            </div>
          </div>
        )
      })}
      {filled && (
        <div style={{ padding: '8px 12px', borderRadius: 8, fontSize: 13.5, fontWeight: 600,
          background: match ? C.workingSoft : C.brokenSoft, color: match ? C.working : '#f87171',
          border: `1px solid ${match ? 'rgba(34,197,94,0.35)' : 'rgba(239,68,68,0.35)'}` }}>
          {match ? '✓ All three numbers match' : "✕ The numbers don't match — mark it Broken"}
        </div>
      )}
      <style>{`@media (max-width: 760px) { .trk-phone-row { grid-template-columns: 1fr !important; } }`}</style>
    </div>
  )
}
