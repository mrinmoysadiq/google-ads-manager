import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import Select from 'react-select'
import toast from 'react-hot-toast'
import api from '../../utils/api'
import { fmtDate, todayLocal, daysAgoLocal } from '../../utils/dates'
import FbNav from './shared/FbNav'
import { groupAccountOptions } from './shared/fbUi'
import DateInput from '../../components/DateInput'

function isoDate(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function daysAgo(n) {
  const d = new Date(); d.setDate(d.getDate() - n); return isoDate(d)
}

// Last N days as array of date strings (newest first)
function lastNDays(n) {
  return Array.from({ length: n }, (_, i) => daysAgo(i))
}

const DATE_PRESETS = [
  { label: 'Last 7 days', from: () => daysAgoLocal(6), to: () => todayLocal() },
  { label: 'Last 14 days', from: () => daysAgoLocal(13), to: () => todayLocal() },
  { label: 'Last 30 days', from: () => daysAgoLocal(29), to: () => todayLocal() },
  { label: 'This month', from: () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01` }, to: () => todayLocal() },
  { label: 'All time', from: () => '', to: () => '' },
]

const selectStyles = {
  control: (base, state) => ({
    ...base, backgroundColor: '#ffffff',
    borderColor: state.isFocused ? 'rgba(35,131,226,0.6)' : 'rgba(55,53,47,0.16)',
    boxShadow: 'none', '&:hover': { borderColor: '#2383e2' },
    borderRadius: '8px', minHeight: '36px', fontSize: '13px',
  }),
  menu: (base) => ({ ...base, backgroundColor: '#ffffff', border: 'none', boxShadow: 'rgba(15,15,15,0.05) 0 0 0 1px, rgba(15,15,15,0.1) 0 3px 6px, rgba(15,15,15,0.2) 0 9px 24px', zIndex: 100 }),
  option: (base, state) => ({ ...base, backgroundColor: state.isSelected ? 'rgba(35,131,226,0.1)' : state.isFocused ? 'rgba(55,53,47,0.06)' : 'transparent', color: '#37352f', fontSize: '13px' }),
  singleValue: (base) => ({ ...base, color: '#37352f' }),
  placeholder: (base) => ({ ...base, color: '#5f5e5b' }),
  input: (base) => ({ ...base, color: '#37352f' }),
  indicatorSeparator: () => ({ display: 'none' }),
}

export default function FbAuditLog() {
  const [sessions, setSessions] = useState([])
  const [loading, setLoading] = useState(false)
  const [adAccounts, setAdAccounts] = useState([])
  const [mediaBuyers, setMediaBuyers] = useState([])
  const [folders, setFolders] = useState([])

  const [selectedAccount, setSelectedAccount] = useState(null)
  const [selectedBuyer, setSelectedBuyer] = useState(null)
  const [preset, setPreset] = useState('Last 7 days')
  const [dateFrom, setDateFrom] = useState(daysAgoLocal(6))
  const [dateTo, setDateTo] = useState(todayLocal())

  const [selectedSession, setSelectedSession] = useState(null)
  const [viewMode, setViewMode] = useState('calendar') // 'calendar' | 'table'

  useEffect(() => {
    Promise.all([api.get('/facebook/ad-accounts'), api.get('/facebook/media-buyers'), api.get('/facebook/folders')])
      .then(([a, b, f]) => {
        setFolders(f.data || [])
        setAdAccounts(a.data.filter(x => x.active))
        setMediaBuyers(b.data.filter(x => x.active).map(x => ({ value: x.name, label: x.name })))
      })
  }, [])

  const fetchSessions = (acct, buyer, from, to) => {
    setLoading(true)
    const params = { limit: 200 }
    if (acct) params.ad_account = acct
    if (buyer) params.media_buyer = buyer
    if (from) params.date_from = from
    if (to) params.date_to = to
    api.get('/facebook/audit-sessions', { params })
      .then(({ data }) => setSessions(data.data))
      .catch(() => toast.error('Failed to load audit log'))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    fetchSessions(selectedAccount?.value, selectedBuyer?.value, dateFrom, dateTo)
  }, [])

  const handleApply = () => {
    fetchSessions(selectedAccount?.value, selectedBuyer?.value, dateFrom, dateTo)
  }

  const handlePreset = (p) => {
    setPreset(p.label)
    const from = p.from()
    const to = p.to()
    setDateFrom(from)
    setDateTo(to)
    fetchSessions(selectedAccount?.value, selectedBuyer?.value, from, to)
  }

  const handleAccountFilter = (acct) => {
    setSelectedAccount(acct)
    fetchSessions(acct?.value, selectedBuyer?.value, dateFrom, dateTo)
  }

  const handleBuyerFilter = (buyer) => {
    setSelectedBuyer(buyer)
    fetchSessions(selectedAccount?.value, buyer?.value, dateFrom, dateTo)
  }

  // Build a map: date → account → session
  const sessionMap = {}
  sessions.forEach(s => {
    if (!sessionMap[s.date]) sessionMap[s.date] = {}
    sessionMap[s.date][s.ad_account] = s
  })

  // Accounts to show (filter by selectedAccount if set)
  const accountsToShow = selectedAccount
    ? adAccounts.filter(a => a.name === selectedAccount.value)
    : adAccounts

  // Days in range (for calendar view) — today is always the first column
  const days = (() => {
    const todayD = todayLocal()
    const start = dateFrom ? new Date(dateFrom + 'T00:00:00') : new Date()
    // End is whichever is later: dateTo or today (so today always shows)
    const endDate = dateTo ? new Date(dateTo + 'T00:00:00') : new Date()
    const todayDate = new Date(todayD + 'T00:00:00')
    const end = endDate > todayDate ? endDate : todayDate
    const result = []
    const cur = new Date(end)
    while (cur >= start && result.length < 60) {
      result.push(isoDate(cur))
      cur.setDate(cur.getDate() - 1)
    }
    return result
  })()

  const todayStr = todayLocal()

  const dateInputStyle = {
    backgroundColor: '#f7f7f5', border: '1px solid rgba(55,53,47,0.108)',
    color: '#37352f', borderRadius: '8px', padding: '6px 10px', fontSize: '13px', outline: 'none',
  }

  return (
    <div className="min-h-screen">
      <FbNav />
      <div className="max-w-7xl mx-auto px-4 py-6">

        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-[28px] font-bold text-[#37352f] tracking-tight">Daily Audit Log</h1>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setViewMode(v => v === 'calendar' ? 'table' : 'calendar')}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-[15px] transition-all"
              style={{ backgroundColor: 'rgba(55,53,47,0.045)', color: '#5f5e5b', border: '1px solid rgba(55,53,47,0.072)' }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = '#2383e2'; e.currentTarget.style.color = '#37352f' }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(55,53,47,0.072)'; e.currentTarget.style.color = '#5f5e5b' }}
            >
              {viewMode === 'calendar'
                ? <><svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" /></svg>Table View</>
                : <><svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>Calendar View</>
              }
            </button>
            <Link to="/facebook/admin?section=trash"
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-[15px] transition-all"
              style={{ backgroundColor: 'rgba(55,53,47,0.045)', color: '#5f5e5b', border: '1px solid rgba(55,53,47,0.072)' }}
              onMouseEnter={e => { e.currentTarget.style.color = '#37352f'; e.currentTarget.style.borderColor = 'rgba(212,76,71,0.4)' }}
              onMouseLeave={e => { e.currentTarget.style.color = '#5f5e5b'; e.currentTarget.style.borderColor = 'rgba(55,53,47,0.072)' }}
            >🗑 Trash</Link>
            <Link to="/facebook/start"
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-[15px] font-medium text-[#37352f]"
              style={{ backgroundColor: '#2383e2' }}
              onMouseEnter={e => e.currentTarget.style.backgroundColor = '#2383e2'}
              onMouseLeave={e => e.currentTarget.style.backgroundColor = '#2383e2'}
            >+ New Audit</Link>
          </div>
        </div>

        {/* Filters row */}
        <div className="rounded-lg p-4 mb-5" style={{ backgroundColor: '#ffffff', border: '1px solid rgba(55,53,47,0.072)' }}>
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-56">
              <label className="block text-[13px] text-[#5f5e5b] mb-1">Ad Account</label>
              <Select options={[{ value: '', label: 'All Accounts' }, ...groupAccountOptions(adAccounts, folders)]}
                value={selectedAccount} onChange={handleAccountFilter}
                placeholder="All…" styles={selectStyles} isClearable />
            </div>
            <div className="w-44">
              <label className="block text-[13px] text-[#5f5e5b] mb-1">Media Buyer</label>
              <Select options={mediaBuyers} value={selectedBuyer} onChange={handleBuyerFilter}
                placeholder="All…" styles={selectStyles} isClearable />
            </div>
            <div>
              <label className="block text-[13px] text-[#5f5e5b] mb-1">Date From</label>
              <DateInput value={dateFrom} onChange={e => setDateFrom(e.target.value)}
                style={dateInputStyle}
                onFocus={e => e.target.style.borderColor = '#2383e2'}
                onBlur={e => e.target.style.borderColor = 'rgba(55,53,47,0.108)'}
              />
            </div>
            <div>
              <label className="block text-[13px] text-[#5f5e5b] mb-1">Date To</label>
              <DateInput value={dateTo} onChange={e => setDateTo(e.target.value)}
                style={dateInputStyle}
                onFocus={e => e.target.style.borderColor = '#2383e2'}
                onBlur={e => e.target.style.borderColor = 'rgba(55,53,47,0.108)'}
              />
            </div>
            <button onClick={handleApply}
              className="px-4 py-1.5 rounded-lg text-[15px] font-medium text-[#37352f]"
              style={{ backgroundColor: '#2383e2' }}
              onMouseEnter={e => e.currentTarget.style.backgroundColor = '#2383e2'}
              onMouseLeave={e => e.currentTarget.style.backgroundColor = '#2383e2'}
            >Apply</button>

            {/* Quick presets */}
            <div className="flex gap-1.5 ml-auto flex-wrap">
              {DATE_PRESETS.map(p => (
                <button key={p.label} onClick={() => handlePreset(p)}
                  className="px-3 py-1.5 rounded-lg text-[13px] font-medium transition-all"
                  style={{
                    backgroundColor: preset === p.label ? 'rgba(35,131,226,0.2)' : 'rgba(55,53,47,0.036)',
                    color: preset === p.label ? '#2383e2' : '#5f5e5b',
                    border: `1px solid ${preset === p.label ? 'rgba(35,131,226,0.4)' : 'rgba(55,53,47,0.072)'}`,
                  }}
                >{p.label}</button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <svg className="w-8 h-8 animate-spin" fill="none" viewBox="0 0 24 24" style={{ color: '#2383e2' }}>
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
          </div>
        ) : accountsToShow.length === 0 ? (
          <div className="text-center py-16" style={{ color: '#5f5e5b' }}>
            <p className="text-[15px]">No ad accounts found. <Link to="/facebook/admin" className="underline" style={{ color: '#2383e2' }}>Add accounts in Admin</Link></p>
          </div>
        ) : viewMode === 'calendar' ? (
          <CalendarView
            accounts={accountsToShow}
            days={days}
            sessionMap={sessionMap}
            todayStr={todayStr}
            onViewSession={setSelectedSession}
          />
        ) : (
          <TableView
            sessions={sessions}
            onViewSession={setSelectedSession}
          />
        )}
      </div>

      {/* Session detail modal */}
      {selectedSession && (
        <SessionModal
          session={selectedSession}
          onClose={() => setSelectedSession(null)}
          onDelete={(id) => setSessions(prev => prev.filter(s => s.id !== id))}
        />
      )}
    </div>
  )
}

// ── Calendar / matrix view ────────────────────────────────────────────────────

function CalendarView({ accounts, days, sessionMap, todayStr, onViewSession }) {

  return (
    <>
      {/* Matrix table */}
      <div className="rounded-lg overflow-hidden" style={{ backgroundColor: '#ffffff', border: '1px solid rgba(55,53,47,0.072)' }}>
        <div className="overflow-x-auto">
          <table className="w-full text-[15px] border-collapse">
            <thead style={{ backgroundColor: '#ffffff', borderBottom: '1px solid rgba(55,53,47,0.072)' }}>
              <tr>
                <th className="px-4 py-3 text-left text-[13px] font-semibold sticky left-0 z-10" style={{ color: '#5f5e5b', backgroundColor: '#ffffff', minWidth: '160px' }}>
                  Ad Account
                </th>
                {days.map(d => (
                  <th key={d} className="px-2 py-3 text-center text-[13px] font-medium whitespace-nowrap" style={{ color: d === todayStr ? '#2383e2' : '#5f5e5b', minWidth: '80px' }}>
                    <div>{fmtDate(d).slice(0, -3)}</div>
                    {d === todayStr && <div className="text-[13px]" style={{ color: '#2383e2', fontSize: '11.5px' }}>Today</div>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {accounts.map((acct, ai) => (
                <tr key={acct.id} style={{ backgroundColor: ai % 2 === 0 ? '#ffffff' : '#f7f7f5', borderBottom: '1px solid rgba(55,53,47,0.036)' }}>
                  <td className="px-4 py-3 sticky left-0 z-10 text-[15px]" style={{ backgroundColor: ai % 2 === 0 ? '#ffffff' : '#f7f7f5' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <span style={{ color: '#37352f', fontWeight: 600 }}>{acct.name}</span>
                      {acct.assigned_buyers?.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
                          {acct.assigned_buyers.map(name => (
                            <span key={name} style={{ background: 'rgba(35,131,226,0.1)', color: '#2383e2', borderRadius: 8, padding: '1px 7px', fontSize: 13, fontWeight: 500 }}>{name}</span>
                          ))}
                        </div>
                      )}
                    </div>
                  </td>
                  {days.map(d => {
                    const session = sessionMap[d]?.[acct.name]
                    const isFuture = d > todayStr
                    if (isFuture) {
                      return (
                        <td key={d} className="px-2 py-2 text-center">
                          <div className="w-8 h-8 mx-auto rounded-lg flex items-center justify-center" style={{ backgroundColor: 'rgba(55,53,47,0.018)' }}>
                            <span className="text-[13px]" style={{ color: '#e9e9e7' }}>–</span>
                          </div>
                        </td>
                      )
                    }
                    if (session) {
                      return (
                        <td key={d} className="px-2 py-2 text-center">
                          <button onClick={() => onViewSession(session)}
                            className="w-8 h-8 mx-auto rounded-lg flex items-center justify-center transition-all group relative"
                            style={{ backgroundColor: session.issue_count > 0 ? 'rgba(203,145,47,0.2)' : 'rgba(68,131,97,0.15)' }}
                            title={`${session.media_buyer ? session.media_buyer + ' · ' : ''}${session.issue_count > 0 ? `${session.issue_count} issue(s)` : 'All clear'} — click to view`}
                            onMouseEnter={e => e.currentTarget.style.opacity = '0.8'}
                            onMouseLeave={e => e.currentTarget.style.opacity = '1'}
                          >
                            {session.issue_count > 0
                              ? <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="#cb912f" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" /></svg>
                              : <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="#448361" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                            }
                          </button>
                        </td>
                      )
                    }
                    return (
                      <td key={d} className="px-2 py-2 text-center">
                        <Link to="/facebook/start"
                          className="w-8 h-8 mx-auto rounded-lg flex items-center justify-center transition-all"
                          style={{ backgroundColor: 'rgba(212,76,71,0.15)', border: '1px solid rgba(212,76,71,0.3)' }}
                          title={`Missing audit for ${fmtDate(d)} — click to log`}
                          onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(212,76,71,0.25)'}
                          onMouseLeave={e => e.currentTarget.style.backgroundColor = 'rgba(212,76,71,0.15)'}
                        >
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="#d44c47" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </Link>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-5 px-4 py-3" style={{ borderTop: '1px solid rgba(55,53,47,0.054)', backgroundColor: '#ffffff' }}>
          <LegendItem color="rgba(68,131,97,0.15)" icon="✓" label="All clear" />
          <LegendItem color="rgba(203,145,47,0.2)" icon="⚠" label="Issues flagged" />
          <LegendItem color="rgba(212,76,71,0.15)" icon="✕" label="Missing audit" />
          <LegendItem color="rgba(55,53,47,0.018)" icon="–" label="Future date" />
        </div>
      </div>
    </>
  )
}

function LegendItem({ color, icon, label }) {
  return (
    <div className="flex items-center gap-1.5">
      <div className="w-5 h-5 rounded flex items-center justify-center text-[13px]" style={{ backgroundColor: color }}>{icon}</div>
      <span className="text-[13px]" style={{ color: '#5f5e5b' }}>{label}</span>
    </div>
  )
}

// ── Table view ────────────────────────────────────────────────────────────────

function TableView({ sessions, onViewSession }) {
  if (sessions.length === 0) {
    return (
      <div className="rounded-lg text-center py-16" style={{ backgroundColor: '#ffffff', border: '1px solid rgba(55,53,47,0.072)' }}>
        <p className="text-[15px]" style={{ color: '#5f5e5b' }}>No audit sessions found for the selected filters.</p>
      </div>
    )
  }
  return (
    <div className="rounded-lg overflow-hidden" style={{ backgroundColor: '#ffffff', border: '1px solid rgba(55,53,47,0.072)' }}>
      <div className="overflow-x-auto">
        <table className="w-full text-[15px]">
          <thead style={{ backgroundColor: '#ffffff', borderBottom: '1px solid rgba(55,53,47,0.072)' }}>
            <tr>
              {['Date', 'Ad Account', 'Media Buyer', 'Status', 'Issues', 'Actions'].map(col => (
                <th key={col} className="px-4 py-3 text-left text-[13px] font-semibold" style={{ color: '#5f5e5b' }}>{col}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sessions.map((s, i) => (
              <tr key={s.id} style={{ backgroundColor: i % 2 === 0 ? '#ffffff' : '#f7f7f5', borderBottom: '1px solid rgba(55,53,47,0.036)' }}>
                <td className="px-4 py-3 whitespace-nowrap text-[15px]" style={{ color: '#37352f' }}>{fmtDate(s.date)}</td>
                <td className="px-4 py-3 font-medium text-[15px]" style={{ color: '#37352f' }}>{s.ad_account}</td>
                <td className="px-4 py-3 text-[15px]" style={{ color: '#5f5e5b' }}>{s.media_buyer || '—'}</td>
                <td className="px-4 py-3">
                  {s.issue_count > 0
                    ? <span className="inline-flex items-center px-2 py-0.5 rounded text-[13px] font-medium" style={{ backgroundColor: 'rgba(203,145,47,0.15)', color: '#cb912f' }}>⚠ {s.issue_count} issue{s.issue_count > 1 ? 's' : ''}</span>
                    : <span className="inline-flex items-center px-2 py-0.5 rounded text-[13px] font-medium" style={{ backgroundColor: 'rgba(68,131,97,0.12)', color: '#448361' }}>✓ All clear</span>
                  }
                </td>
                <td className="px-4 py-3 text-[15px] max-w-xs">
                  {s.issue_count > 0 ? (
                    <span className="text-[13px]" style={{ color: '#5f5e5b' }}>
                      {s.answers.filter(a => a.hasIssue).map(a => a.question.split(' ').slice(0, 4).join(' ') + '…').join('; ')}
                    </span>
                  ) : <span style={{ color: '#87857f' }}>—</span>}
                </td>
                <td className="px-4 py-3">
                  <button onClick={() => onViewSession(s)} className="text-[13px] font-medium hover:underline" style={{ color: '#2383e2' }}>View</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ── Session detail modal ──────────────────────────────────────────────────────

function SessionModal({ session, onClose, onDelete }) {
  const perf = session.performance_data ? (typeof session.performance_data === 'string' ? JSON.parse(session.performance_data) : session.performance_data) : null
  const flagged = session.flagged_ads ? (typeof session.flagged_ads === 'string' ? JSON.parse(session.flagged_ads) : session.flagged_ads) : []
  const [deleting, setDeleting] = useState(false)

  const handleDelete = async () => {
    if (!window.confirm('Move this audit to trash? You can restore it within 7 days.')) return
    setDeleting(true)
    try {
      await api.delete(`/facebook/audit-sessions/${session.id}`)
      toast.success('Audit moved to trash')
      onDelete(session.id)
      onClose()
    } catch { toast.error('Failed to delete'); setDeleting(false) }
  }

  return (
    <div className="fixed inset-0 flex items-center justify-center z-50 px-4" style={{ backgroundColor: 'rgba(15,15,15,0.45)' }}>
      <div className="rounded-lg w-full max-w-xl max-h-[88vh] overflow-hidden flex flex-col" style={{ backgroundColor: '#ffffff', border: '1px solid rgba(55,53,47,0.108)' }}>
        <div className="flex items-center justify-between px-6 py-4" style={{ borderBottom: '1px solid rgba(55,53,47,0.072)' }}>
          <div>
            <h3 className="text-lg font-bold text-[#37352f]">Audit Details</h3>
            <p className="text-[15px] text-[#5f5e5b]">{session.ad_account} · {fmtDate(session.date)}</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-full" style={{ color: '#5f5e5b' }}
            onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'rgba(55,53,47,0.072)'; e.currentTarget.style.color = '#37352f' }}
            onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.color = '#5f5e5b' }}>
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        <div className="overflow-y-auto flex-1 px-6 py-4 space-y-5">
          {/* Meta */}
          <div className="grid grid-cols-3 gap-3">
            {[['Media Buyer', session.media_buyer || '—'], ['Date', fmtDate(session.date)], ['Status', session.issue_count > 0 ? `${session.issue_count} issue(s)` : 'All clear']].map(([label, val]) => (
              <div key={label} className="rounded-lg p-3" style={{ backgroundColor: '#f7f7f5' }}>
                <div className="text-[13px] mb-1" style={{ color: '#5f5e5b' }}>{label}</div>
                <div className="text-[15px] font-medium" style={{ color: '#37352f' }}>{val}</div>
              </div>
            ))}
          </div>

          {/* Checklist answers */}
          <div>
            <p className="text-[13px] font-semibold mb-2" style={{ color: '#5f5e5b' }}>Checklist</p>
            <div className="space-y-2">
              {session.answers.map((a, i) => (
                <div key={i} className="rounded-lg p-4" style={{ backgroundColor: '#f7f7f5', border: `1px solid ${a.hasIssue ? 'rgba(203,145,47,0.25)' : 'rgba(68,131,97,0.15)'}` }}>
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <p className="text-[15px] font-medium" style={{ color: '#37352f' }}>{a.question}</p>
                    <span className="text-[13px] font-semibold px-1.5 py-0.5 rounded flex-shrink-0"
                      style={a.hasIssue ? { backgroundColor: 'rgba(203,145,47,0.15)', color: '#cb912f' } : { backgroundColor: 'rgba(68,131,97,0.12)', color: '#448361' }}>
                      {a.answer?.toUpperCase()}
                    </span>
                  </div>
                  {a.note && <p className="text-[13px] whitespace-pre-wrap mt-1" style={{ color: '#5f5e5b' }}>{a.note}</p>}
                  {a.image && <img src={a.image} alt="Screenshot" className="mt-2 max-h-48 rounded-lg border border-[#e9e9e7] object-contain" />}
                </div>
              ))}
            </div>
          </div>

          {/* Performance data */}
          {perf && (
            <div>
              <p className="text-[13px] font-semibold mb-2" style={{ color: '#5f5e5b' }}>📊 Performance</p>
              {perf.type === 'multi' && perf.campaigns ? (
                <div className="space-y-3">
                  {perf.campaigns.map((c, i) => (
                    <div key={i} className="rounded-lg p-3" style={{ backgroundColor: '#f7f7f5', border: '1px solid rgba(55,53,47,0.054)' }}>
                      <div className="flex items-center gap-2 mb-2">
                        <p className="text-[15px] font-semibold" style={{ color: '#37352f' }}>{c.name}</p>
                        {c.target_cpl != null && <span className="text-[13px] px-1.5 py-0.5 rounded" style={{ background: 'rgba(55,53,47,0.045)', color: '#5f5e5b' }}>Target: {c.target_cpl}</span>}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        {[['7 Days', c.days7], ['3 Days', c.days3]].map(([label, d]) => d && (
                          <div key={label} className="rounded p-2" style={{ background: '#ffffff' }}>
                            <p className="text-[13px] mb-1" style={{ color: '#5f5e5b' }}>Last {label}</p>
                            {d.from && <p className="text-[13px] mb-1" style={{ color: '#d3d1cb' }}>{d.from} → {d.to}</p>}
                            <div className="flex gap-3">
                              <div><div className="text-[13px]" style={{ color: '#5f5e5b' }}>Leads</div><div className="text-[15px] font-semibold" style={{ color: '#37352f' }}>{d.leads || '—'}</div></div>
                              <div><div className="text-[13px]" style={{ color: '#5f5e5b' }}>CPL</div><div className="text-[15px] font-semibold" style={{ color: d.cpl ? '#448361' : '#87857f' }}>{d.cpl ? `$${d.cpl}` : '—'}</div></div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  {[['Last 7 Days', perf.days7], ['Last 3 Days', perf.days3]].map(([label, d]) => d && (
                    <div key={label} className="rounded-lg p-3" style={{ backgroundColor: '#f7f7f5' }}>
                      <p className="text-[13px] font-semibold mb-2" style={{ color: '#37352f' }}>{label}</p>
                      {d.from && <p className="text-[13px] mb-2" style={{ color: '#87857f' }}>{d.from} → {d.to}</p>}
                      <div className="flex gap-4">
                        <div><div className="text-[13px]" style={{ color: '#5f5e5b' }}>Leads</div><div className="text-[15px] font-semibold" style={{ color: '#37352f' }}>{d.leads || '—'}</div></div>
                        <div><div className="text-[13px]" style={{ color: '#5f5e5b' }}>CPL</div><div className="text-[15px] font-semibold" style={{ color: '#37352f' }}>{d.cpl ? `$${d.cpl}` : '—'}</div></div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Flagged ads */}
          {flagged && flagged.length > 0 && (
            <div>
              <p className="text-[13px] font-semibold mb-2" style={{ color: '#5f5e5b' }}>⚠ Flagged Ads ({flagged.length})</p>
              <div className="space-y-2">
                {flagged.map((ad, i) => (
                  <div key={i} className="rounded-lg p-3" style={{ backgroundColor: '#f7f7f5', border: '1px solid rgba(212,76,71,0.2)' }}>
                    <p className="text-[15px] font-medium" style={{ color: '#37352f' }}>{ad.ad_name || '—'}</p>
                    {ad.campaign_name && <p className="text-[13px] mt-0.5" style={{ color: '#5f5e5b' }}>Campaign: {ad.campaign_name}</p>}
                    {ad.action_taken && <p className="text-[13px] mt-1" style={{ color: '#cb912f' }}>Action: {ad.action_taken}</p>}
                    {ad.notes && <p className="text-[13px] mt-1" style={{ color: '#87857f' }}>{ad.notes}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 flex gap-2" style={{ borderTop: '1px solid rgba(55,53,47,0.072)', backgroundColor: '#ffffff' }}>
          <button onClick={handleDelete} disabled={deleting}
            className="px-4 py-2 rounded-lg text-[15px] font-medium transition-all"
            style={{ backgroundColor: 'rgba(212,76,71,0.1)', border: '1px solid rgba(212,76,71,0.3)', color: '#d44c47' }}
            onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(212,76,71,0.2)'}
            onMouseLeave={e => e.currentTarget.style.backgroundColor = 'rgba(212,76,71,0.1)'}
          >🗑 Delete</button>
          <button onClick={onClose}
            className="flex-1 py-2 px-4 rounded-lg text-[15px] font-medium text-[#37352f]"
            style={{ backgroundColor: '#f7f7f5', border: '1px solid rgba(55,53,47,0.09)' }}
            onMouseEnter={e => e.currentTarget.style.borderColor = '#2383e2'}
            onMouseLeave={e => e.currentTarget.style.borderColor = 'rgba(55,53,47,0.09)'}
          >Close</button>
        </div>
      </div>
    </div>
  )
}
