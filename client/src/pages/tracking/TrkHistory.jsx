import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { trkApi } from './trkApi'
import { C, btn, card, eyebrow, h1Style, apiError, todayStr, ymd, pad, parseYmd, isWorkday, dueAt, timeOf } from './trkUi'
import { Page, Icon, Empty, Loading } from './TrkParts'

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

  const [y, m] = month.split('-').map(Number)
  const from = `${month}-01`
  const to = ymd(new Date(y, m, 0))

  useEffect(() => {
    setData(null)
    trkApi.history(from, to).then(setData).catch(e => setError(apiError(e, "Couldn't load history")))
  }, [from, to])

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

  return (
    <Page>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 22 }}>
        <div>
          <div style={eyebrow}>History</div>
          <h1 style={h1Style}>{monthName}</h1>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button onClick={() => setParams({ month: shiftMonth(month, -1) })} aria-label="Previous month" style={{ ...btn.ghost, padding: '8px 11px' }}><Icon name="arrow" size={13} style={{ transform: 'scaleX(-1)' }} /></button>
          <button onClick={() => canNext && setParams(shiftMonth(month, 1) === monthOf(today) ? {} : { month: shiftMonth(month, 1) })} disabled={!canNext} aria-label="Next month" style={{ ...btn.ghost, padding: '8px 11px', opacity: canNext ? 1 : 0.4 }}><Icon name="arrow" size={13} /></button>
          {month !== monthOf(today) && <button onClick={() => setParams({})} style={{ ...btn.ghost, padding: '8px 12px' }}>This month</button>}
        </div>
      </div>

      {error ? <Empty title="Something went wrong">{error}</Empty> : !model ? <Loading /> : model.grid.length === 0 ? (
        <Empty title="No tracking clients yet" />
      ) : (
        <>
          <div style={{ ...card, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', marginBottom: 20, overflow: 'hidden' }}>
            <Stat label="Days fully checked" value={`${model.summary.full} / ${model.summary.workdays}`} color={model.summary.full === model.summary.workdays ? C.working : C.text} />
            <Stat label="On time" value={`${model.summary.onTime} / ${model.summary.workdays}`} color={model.summary.onTime === model.summary.workdays ? C.working : C.open} />
            <Stat label="Missed client-days" value={model.summary.missedCells} color={model.summary.missedCells ? C.brokenText : C.text} />
            <Stat label="Broken client-days" value={model.summary.brokenCells} color={model.summary.brokenCells ? C.brokenText : C.text} />
          </div>

          <Legend />

          <div style={{ ...card, overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', width: 'max-content', minWidth: 320 }}>
              <thead>
                <tr>
                  <th style={{ ...th, textAlign: 'left', position: 'sticky', left: 0, background: '#1d1d21', zIndex: 1, minWidth: 180, paddingLeft: 18, fontSize: 10.5, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#7d7973' }}>Client</th>
                  {model.dayStats.map(d => {
                    const dt = parseYmd(d.date)
                    const isToday = d.date === today
                    return (
                      <th key={d.date} style={{ ...th, minWidth: 38 }}>
                        <button onClick={() => navigate(`/tracking/overview?date=${d.date}`)} title={`${d.complete}/${d.total} clients · ${d.last ? `last check ${timeOf(d.last)}` : 'no checks'}${d.late ? ' · finished late' : ''}`}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: isToday ? C.brand : C.muted, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, width: '100%' }}>
                          <span style={{ fontSize: 10, letterSpacing: '0.08em', color: C.faint }}>{dt.toLocaleDateString('en-US', { weekday: 'narrow' })}</span>
                          <span style={{ fontSize: 13, fontWeight: isToday ? 600 : 500, color: isToday ? C.brand : C.text, fontVariantNumeric: 'tabular-nums' }}>{dt.getDate()}</span>
                          <span style={{ fontSize: 10, height: 12, display: 'inline-flex', alignItems: 'center', color: d.total && d.complete === d.total ? (d.late ? C.open : C.working) : C.faint }}>
                            {d.total ? (d.complete === d.total ? (d.late ? 'late' : <Icon name="check" size={10} stroke={2.4} />) : `${d.complete}/${d.total}`) : ''}
                          </span>
                        </button>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody>
                {model.grid.map(({ client, cells }) => (
                  <tr key={client.id}>
                    <td style={{ ...td, position: 'sticky', left: 0, background: '#1d1d21', zIndex: 1, color: C.text, fontWeight: 500, whiteSpace: 'nowrap', paddingLeft: 18 }}>{client.name}</td>
                    {cells.map((cell, i) => (
                      <td key={i} style={{ ...td, padding: 3, textAlign: 'center' }}>
                        <HistCell cell={cell} expected={client.expected}
                          onOpen={() => navigate(`/tracking/overview?date=${model.dates[i]}&client=${client.id}`)} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Page>
  )
}

const th = { padding: '14px 4px 12px', borderBottom: `1px solid ${C.border}`, color: C.faint, fontSize: 11.5, fontWeight: 600, verticalAlign: 'bottom' }
const td = { padding: '8px 12px', borderBottom: `1px solid ${C.hair}`, fontSize: 14 }

const CELL = {
  done: { bg: 'linear-gradient(180deg, rgba(108,196,150,0.55), rgba(108,196,150,0.38))', border: '1px solid rgba(108,196,150,0.35)', label: 'All working' },
  broken: { bg: 'linear-gradient(180deg, rgba(224,122,111,0.60), rgba(224,122,111,0.42))', border: '1px solid rgba(224,122,111,0.40)', label: 'Broken found' },
  partial: { bg: 'linear-gradient(135deg, rgba(212,168,95,0.45) 50%, rgba(212,168,95,0.12) 50%)', border: '1px solid rgba(212,168,95,0.30)', label: 'Partly checked' },
  missed: { bg: 'rgba(255,255,255,0.03)', border: `1px solid ${C.brokenLine}`, label: 'Missed' },
  pending: { bg: 'transparent', border: `1px dashed ${C.borderStrong}`, label: 'Due later today' },
  none: { bg: 'transparent', label: '' },
}

function HistCell({ cell, expected, onOpen }) {
  const meta = CELL[cell.state]
  if (cell.state === 'none') return <span style={{ display: 'inline-block', width: 26, height: 26 }} />
  const title = [
    meta.label,
    cell.row ? `${cell.row.done}/${expected} steps` : null,
    cell.row?.broken ? `${cell.row.broken} broken` : null,
    cell.row ? `${timeOf(cell.row.first_at)}–${timeOf(cell.row.last_at)}` : null,
    cell.late ? 'after the deadline' : null,
  ].filter(Boolean).join(' · ')
  return (
    <button onClick={onOpen} title={title} aria-label={title}
      style={{ width: 24, height: 24, borderRadius: 6, border: meta.border || 'none', background: meta.bg, cursor: 'pointer', padding: 0, position: 'relative', verticalAlign: 'middle', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08)' }}>
      {cell.late && <span style={{ position: 'absolute', top: -3, right: -3, width: 7, height: 7, borderRadius: '50%', background: C.open, border: '2px solid #1d1d21' }} />}
    </button>
  )
}

function Legend() {
  const items = ['done', 'broken', 'partial', 'missed', 'pending']
  return (
    <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', marginBottom: 14, color: C.muted, fontSize: 12, alignItems: 'center' }}>
      {items.map(k => (
        <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 12, height: 12, borderRadius: 3, background: CELL[k].bg, border: CELL[k].border || 'none', display: 'inline-block' }} />{CELL[k].label}
        </span>
      ))}
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
        <span style={{ width: 8, height: 8, borderRadius: '50%', background: C.open, display: 'inline-block' }} />Late
      </span>
    </div>
  )
}

function Stat({ label, value, color = C.text }) {
  return (
    <div style={{ padding: '18px 22px', borderRight: `1px solid ${C.hair}`, marginRight: -1 }}>
      <div style={{ ...eyebrow, fontSize: 10.5 }}>{label}</div>
      <div style={{ color, fontSize: 28, fontWeight: 600, marginTop: 8, letterSpacing: '-0.03em', lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
    </div>
  )
}
