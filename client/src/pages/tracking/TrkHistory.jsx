import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { trkApi } from './trkApi'
import { C, btn, card, eyebrow, h1Style, apiError, todayStr, ymd, pad, parseYmd, isWorkday, dueAt, timeOf, fmtTime, shortDate } from './trkUi'
import { Page, Icon, Empty, Loading } from './TrkParts'
import TrkClientDay from './TrkClientDay'

const monthOf = s => s.slice(0, 7)
const shiftMonth = (m, n) => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}` }

// Month calendar: clients × days. Shows at a glance which days were checked, missed or broken.
export default function TrkHistory() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const today = todayStr()
  const month = params.get('month') || monthOf(today)
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [open, setOpen] = useState(null) // { clientId, clientName, date } — the client-day panel

  const [y, m] = month.split('-').map(Number)
  const from = `${month}-01`
  const to = ymd(new Date(y, m, 0))

  const reload = () => trkApi.history(from, to).then(setData).catch(e => setError(apiError(e, "Couldn't load history")))
  useEffect(() => { setData(null); reload() }, [from, to]) // eslint-disable-line react-hooks/exhaustive-deps

  const model = useMemo(() => {
    if (!data) return null
    const { settings, clients, days } = data
    const byKey = new Map(days.map(d => [`${d.client_id}:${d.date}`, d]))
    const dates = []
    for (let d = 1; d <= new Date(y, m, 0).getDate(); d++) {
      const s = `${month}-${pad(d)}`
      if (s > today) break
      if (isWorkday(s, settings.workdays) || days.some(x => x.date === s)) dates.push(s)
    }
    const cellState = (client, date) => {
      const created = (client.created_at || '').slice(0, 10)
      const row = byKey.get(`${client.id}:${date}`)
      if (!row) {
        if (created && date < created) return { state: 'none' }
        if (!isWorkday(date, settings.workdays)) return { state: 'none' }
        if (date === today && new Date() <= dueAt(date, settings.due_time)) return { state: 'pending' }
        return { state: 'missed' }
      }
      const late = new Date(row.last_at) > dueAt(date, settings.due_time)
      if (row.broken > 0) return { state: 'broken', row, late }
      if (row.done < client.expected) return { state: 'partial', row, late }
      return { state: 'done', row, late }
    }
    const grid = clients.map(c => ({ client: c, cells: dates.map(d => cellState(c, d)) }))
    const dayStats = dates.map((d, i) => {
      const cells = grid.map(r => r.cells[i])
      const relevant = cells.filter(x => x.state !== 'none')
      const complete = relevant.filter(x => x.state === 'done' || x.state === 'broken').length
      const last = days.filter(x => x.date === d).reduce((mx, x) => (x.last_at > mx ? x.last_at : mx), '')
      return { date: d, complete, total: relevant.length, late: last && new Date(last) > dueAt(d, settings.due_time), last }
    })
    const workdaysSoFar = dayStats.filter(d => d.total > 0 && isWorkday(d.date, settings.workdays) && !(d.date === today && new Date() <= dueAt(d.date, settings.due_time)))
    const fullDays = workdaysSoFar.filter(d => d.total && d.complete === d.total)
    const onTime = fullDays.filter(d => !d.late)
    const missedCells = grid.reduce((n, r) => n + r.cells.filter(c => c.state === 'missed').length, 0)
    const brokenCells = grid.reduce((n, r) => n + r.cells.filter(c => c.state === 'broken').length, 0)
    return { dates, grid, dayStats, summary: { workdays: workdaysSoFar.length, full: fullDays.length, onTime: onTime.length, missedCells, brokenCells } }
  }, [data, month, today, y, m])

  const monthName = new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const canNext = shiftMonth(month, 1) <= monthOf(today)
  const dueLabel = data ? fmtTime(data.settings.due_time) : ''

  return (
    <Page>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 20 }}>
        <div>
          <div style={eyebrow}>History</div>
          <h1 style={h1Style}>{monthName}</h1>
          <p style={{ margin: '8px 0 0', color: C.muted, fontSize: 15, lineHeight: 1.5 }}>
            One row per client, one square per day. <strong style={{ color: C.text, fontWeight: 600 }}>Click a square</strong> to see what was checked for that client that day.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button onClick={() => setParams({ month: shiftMonth(month, -1) })} aria-label="Previous month" title="Previous month" style={{ ...btn.ghost, padding: '7px 10px' }}><Icon name="arrow" size={14} style={{ transform: 'scaleX(-1)' }} /></button>
          <button onClick={() => canNext && setParams(shiftMonth(month, 1) === monthOf(today) ? {} : { month: shiftMonth(month, 1) })} disabled={!canNext} aria-label="Next month" title="Next month" style={{ ...btn.ghost, padding: '7px 10px', opacity: canNext ? 1 : 0.4 }}><Icon name="arrow" size={14} /></button>
          {month !== monthOf(today) && <button onClick={() => setParams({})} style={btn.ghost}>This month</button>}
        </div>
      </div>

      {error ? <Empty title="Something went wrong">{error}</Empty> : !model ? <Loading /> : model.grid.length === 0 ? (
        <Empty title="No tracking clients yet" />
      ) : (
        <>
          <div style={{ ...card, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', marginBottom: 22, overflow: 'hidden' }}>
            <Stat label="Days fully checked" value={`${model.summary.full} of ${model.summary.workdays}`} sub="every client done that day"
              color={model.summary.full === model.summary.workdays ? C.working : C.text} />
            <Stat label="Finished on time" value={`${model.summary.onTime} of ${model.summary.workdays}`} sub={`all done before ${dueLabel}`}
              color={model.summary.onTime === model.summary.workdays ? C.working : C.openText} />
            <Stat label="Not checked" value={model.summary.missedCells} sub="client-days nobody checked"
              color={model.summary.missedCells ? C.brokenText : C.text} />
            <Stat label="Broken found" value={model.summary.brokenCells} sub="client-days with a broken step"
              color={model.summary.brokenCells ? C.brokenText : C.text} />
          </div>

          <Legend />

          <div style={{ ...card, overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', width: '100%', minWidth: 260 + model.dates.length * 48 }}>
              <thead>
                <tr>
                  <th style={{ ...th, textAlign: 'left', position: 'sticky', left: 0, background: '#202020', zIndex: 1, minWidth: 220, paddingLeft: 18, paddingRight: 16 }}>Client</th>
                  {model.dayStats.map(d => {
                    const dt = parseYmd(d.date)
                    const isToday = d.date === today
                    const full = d.total && d.complete === d.total
                    return (
                      <th key={d.date} style={{ ...th, width: 48, padding: '10px 2px' }}>
                        <button className="trk-hover" onClick={() => navigate(`/tracking/overview?date=${d.date}`)}
                          title={`See all clients on ${shortDate(d.date)} — ${d.complete} of ${d.total} done${d.last ? `, last check ${timeOf(d.last)}` : ''}${d.late ? ', finished late' : ''}`}
                          style={{ background: isToday ? C.brandSoft : 'none', border: 'none', borderRadius: 6, cursor: 'pointer', padding: '4px 0', width: 44, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
                          <span style={{ fontSize: 13, color: isToday ? C.brand : C.muted }}>{dt.toLocaleDateString('en-US', { weekday: 'short' })}</span>
                          <span style={{ fontSize: 15, fontWeight: 600, color: isToday ? C.brand : C.text, fontVariantNumeric: 'tabular-nums' }}>{dt.getDate()}</span>
                          <span style={{ fontSize: 13, fontWeight: 500, color: full ? (d.late ? C.openText : C.working) : C.muted, fontVariantNumeric: 'tabular-nums' }}>
                            {d.total ? (full ? (d.late ? 'late' : '✓') : `${d.complete}/${d.total}`) : ''}
                          </span>
                        </button>
                      </th>
                    )
                  })}
                  <th style={{ ...th, textAlign: 'left', paddingLeft: 16, paddingRight: 18, minWidth: 150, width: '100%' }}>This month</th>
                </tr>
              </thead>
              <tbody>
                {model.grid.map(({ client, cells }) => {
                  const missed = cells.filter(c => c.state === 'missed').length
                  const broken = cells.filter(c => c.state === 'broken').length
                  return (
                    <tr key={client.id}>
                      <td style={{ ...td, position: 'sticky', left: 0, background: '#202020', zIndex: 1, color: C.text, fontWeight: 500, whiteSpace: 'nowrap', paddingLeft: 18 }}>{client.name}</td>
                      {cells.map((cell, i) => (
                        <td key={i} style={{ ...td, padding: '6px 2px', textAlign: 'center' }}>
                          <HistCell cell={cell} expected={client.expected} active={open && open.clientId === client.id && open.date === model.dates[i]}
                            onOpen={() => setOpen({ clientId: client.id, clientName: client.name, date: model.dates[i] })} />
                        </td>
                      ))}
                      <td style={{ ...td, paddingLeft: 16, paddingRight: 18, whiteSpace: 'nowrap', fontSize: 13.5 }}>
                        {!missed && !broken ? <span style={{ color: C.working }}>All good</span> : (
                          <span style={{ color: C.muted }}>
                            {missed > 0 && <span style={{ color: C.brokenText }}>{missed} not checked</span>}
                            {missed > 0 && broken > 0 && ' · '}
                            {broken > 0 && <span style={{ color: C.brokenText }}>{broken} broken</span>}
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {open && <TrkClientDay key={`${open.clientId}`} clientId={open.clientId} clientName={open.clientName} date={open.date}
        onClose={() => setOpen(null)} onChanged={reload} />}
    </Page>
  )
}

const th = { padding: '12px 4px', borderBottom: `1px solid ${C.border}`, color: C.muted, fontSize: 13, fontWeight: 500, verticalAlign: 'bottom' }
const td = { padding: '8px 12px', borderBottom: `1px solid ${C.border}`, fontSize: 14.5 }

const CELL = {
  done: { bg: '#24452f', fg: '#9fdcb4', border: 'transparent', label: 'All working', help: 'every step checked, nothing broken' },
  broken: { bg: '#5c2b27', fg: '#ffaea6', border: 'transparent', label: 'Broken found', help: 'at least one step broken' },
  partial: { bg: '#5b4520', fg: '#f3d39b', border: 'transparent', label: 'Partly checked', help: 'some steps not done' },
  missed: { bg: 'transparent', fg: '#e06c66', border: 'rgba(223,84,82,0.45)', label: 'Not checked', help: 'nobody checked it' },
  pending: { bg: 'transparent', fg: C.faint, border: C.borderStrong, dashed: true, label: 'Due later today', help: '' },
  none: { label: '' },
}

function cellGlyph(cell, expected) {
  if (cell.state === 'done') return <Icon name="check" size={15} stroke={2.6} />
  if (cell.state === 'broken') return <Icon name="x" size={14} stroke={2.6} />
  if (cell.state === 'partial') return <span style={{ fontSize: 12.5, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{cell.row.done}/{expected}</span>
  if (cell.state === 'missed') return <span style={{ fontSize: 15, fontWeight: 600, lineHeight: 1 }}>–</span>
  if (cell.state === 'pending') return <Icon name="clock" size={13} />
  return null
}

function HistCell({ cell, expected, onOpen, active }) {
  const meta = CELL[cell.state]
  if (cell.state === 'none') return <span style={{ display: 'inline-block', width: 36, height: 30 }} />
  const title = [
    meta.label,
    cell.row ? `${cell.row.done} of ${expected} steps` : null,
    cell.row?.broken ? `${cell.row.broken} broken` : null,
    cell.row ? `${timeOf(cell.row.first_at)}–${timeOf(cell.row.last_at)}` : null,
    cell.late ? 'finished after the deadline' : null,
    'click for details',
  ].filter(Boolean).join(' · ')
  return (
    <button className="trk-cell" onClick={onOpen} title={title} aria-label={title}
      style={{ width: 36, height: 30, borderRadius: 6, border: `1px ${meta.dashed ? 'dashed' : 'solid'} ${meta.border}`, background: meta.bg, color: meta.fg, cursor: 'pointer', padding: 0, position: 'relative', verticalAlign: 'middle', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        boxShadow: active ? `0 0 0 2px #202020, 0 0 0 4px ${C.brand}` : 'none' }}>
      {cellGlyph(cell, expected)}
      {cell.late && <span style={{ position: 'absolute', top: -4, right: -4, width: 9, height: 9, borderRadius: '50%', background: C.open, border: '2px solid #202020' }} />}
    </button>
  )
}

function Legend() {
  const items = ['done', 'broken', 'partial', 'missed', 'pending']
  return (
    <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', marginBottom: 14, color: C.text, fontSize: 14, alignItems: 'center' }}>
      {items.map(k => (
        <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <span style={{ width: 26, height: 22, borderRadius: 5, background: CELL[k].bg, color: CELL[k].fg, border: `1px ${CELL[k].dashed ? 'dashed' : 'solid'} ${CELL[k].border}`, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', transform: 'scale(0.9)' }}>
            {cellGlyph({ state: k, row: { done: 3 } }, 7)}
          </span>
          {CELL[k].label}
        </span>
      ))}
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
        <span style={{ width: 9, height: 9, borderRadius: '50%', background: C.open, display: 'inline-block' }} />Finished late
      </span>
      <span style={{ color: C.muted, marginLeft: 'auto' }}>Click a date to see all clients that day</span>
    </div>
  )
}

function Stat({ label, value, sub, color = C.text }) {
  return (
    <div style={{ padding: '16px 20px', borderRight: `1px solid ${C.border}`, marginRight: -1 }}>
      <div style={{ color: C.muted, fontSize: 14, fontWeight: 500 }}>{label}</div>
      <div style={{ color, fontSize: 26, fontWeight: 600, marginTop: 6, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      {sub && <div style={{ color: C.muted, fontSize: 13, marginTop: 4 }}>{sub}</div>}
    </div>
  )
}
