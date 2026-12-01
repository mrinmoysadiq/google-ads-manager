import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Select from 'react-select'
import toast from 'react-hot-toast'
import FbNav, { NAV_OFFSET } from './shared/FbNav'
import Modal from './shared/Modal'
import FolderModal from './shared/FolderModal'
import QuickAccountModal from './shared/QuickAccountModal'
import { useFbDirectory } from './shared/useFbDirectory'
import { fbApi, apiError } from './shared/fbApi'
import { C, CHANGE_TYPES, LEVELS, btn, folderColor, selectStyles } from './shared/fbUi'
import ClientSidebar from './changelog/ClientSidebar'
import ChangeCard from './changelog/ChangeCard'
import ChangeDrawer from './changelog/ChangeDrawer'
import { getUser } from '../../utils/auth'
import { todayLocal, daysAgoLocal, fmtDate } from '../../utils/dates'

const PAGE = 40

const monthStart = () => todayLocal().slice(0, 8) + '01'
const DATE_PRESETS = [
  { key: '7d', label: '7 days', range: () => [daysAgoLocal(6), todayLocal()] },
  { key: '30d', label: '30 days', range: () => [daysAgoLocal(29), todayLocal()] },
  { key: 'month', label: 'This month', range: () => [monthStart(), todayLocal()] },
  { key: 'all', label: 'All time', range: () => ['', ''] },
]

const emptyFilters = { search: '', preset: 'all', date_from: '', date_to: '', change_level: '', changes_made_to: '', media_buyer: '' }

function useNarrow(px = 960) {
  const [narrow, setNarrow] = useState(() => window.innerWidth < px)
  useEffect(() => {
    const on = () => setNarrow(window.innerWidth < px)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [px])
  return narrow
}

function dayLabel(date) {
  if (date === todayLocal()) return 'Today'
  if (date === daysAgoLocal(1)) return 'Yesterday'
  const [y, m, d] = date.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  const wd = dt.toLocaleDateString('en-GB', { weekday: 'long' })
  return `${wd}, ${fmtDate(date)}`
}

function relDays(date) {
  if (!date) return null
  const [y, m, d] = date.split('-').map(Number)
  const days = Math.round((new Date(todayLocal() + 'T00:00:00') - new Date(y, m - 1, d)) / 86400000)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  return `${days} days ago`
}

function Chip({ active, color = C.accent, onClick, children, count }) {
  return (
    <button onClick={onClick} aria-pressed={active}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, borderRadius: 999, padding: '5px 11px', fontSize: 12.5, fontWeight: active ? 650 : 500, cursor: 'pointer', whiteSpace: 'nowrap', border: `1px solid ${active ? color + '80' : C.border}`, background: active ? color + '22' : 'transparent', color: active ? C.text : C.muted }}>
      {children}
      {count !== undefined && <span style={{ fontSize: 11, color: active ? C.text : C.faint, fontVariantNumeric: 'tabular-nums' }}>{count}</span>}
    </button>
  )
}

export default function FbChangeLog() {
  const [params, setParams] = useSearchParams()
  const directory = useFbDirectory()
  const { folders, accounts, addAccount, addFolder, refresh: refreshDirectory } = directory
  const narrow = useNarrow()

  // Which client is in view lives in the URL so it can be linked to (?folder=3 / ?account=Name / ?unfiled=1)
  const selection = useMemo(() => {
    if (params.get('account')) return { type: 'account', id: params.get('account') }
    if (params.get('folder')) return { type: 'folder', id: Number(params.get('folder')) }
    if (params.get('unfiled')) return { type: 'unfiled' }
    return { type: 'all' }
  }, [params])
  const select = useCallback((sel) => {
    const next = {}
    if (sel.type === 'account') next.account = sel.id
    if (sel.type === 'folder') next.folder = String(sel.id)
    if (sel.type === 'unfiled') next.unfiled = '1'
    setParams(next)
    setSidebarOpen(false)
  }, [setParams])

  const [filters, setFilters] = useState(emptyFilters)
  const [searchInput, setSearchInput] = useState('')
  const [entries, setEntries] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [stats, setStats] = useState(null)
  const [counts, setCounts] = useState({})
  const [buyers, setBuyers] = useState([])
  const [exporting, setExporting] = useState(false)

  const [drawer, setDrawer] = useState(null) // { mode, entry?, seed? }
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [folderModal, setFolderModal] = useState(null) // {} for new, folder for edit
  const [accountModal, setAccountModal] = useState(null) // { folderId }
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const reqId = useRef(0)

  useEffect(() => { fbApi.buyers().then(setBuyers).catch(() => {}) }, [])

  // Debounced search
  useEffect(() => {
    const t = setTimeout(() => setFilters(f => f.search === searchInput.trim() ? f : { ...f, search: searchInput.trim() }), 350)
    return () => clearTimeout(t)
  }, [searchInput])

  const scope = useMemo(() => {
    if (selection.type === 'account') return { ad_account: selection.id }
    if (selection.type === 'folder') return { folder_id: selection.id }
    if (selection.type === 'unfiled') return { folder_id: 'none' }
    return {}
  }, [selection])

  const query = useMemo(() => {
    const q = { ...scope }
    Object.entries(filters).forEach(([k, v]) => { if (v && k !== 'preset') q[k] = v })
    return q
  }, [scope, filters])
  const queryKey = JSON.stringify(query)

  const load = useCallback(async (pg = 1) => {
    const id = ++reqId.current
    pg === 1 ? setLoading(true) : setLoadingMore(true)
    try {
      const res = await fbApi.changes({ ...query, page: pg, limit: PAGE })
      if (id !== reqId.current) return
      setEntries(prev => pg === 1 ? res.data : [...prev, ...res.data])
      setTotal(res.total)
      setPage(pg)
    } catch {
      if (id === reqId.current) toast.error('Failed to load the change log')
    } finally {
      if (id === reqId.current) { setLoading(false); setLoadingMore(false) }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey])

  const loadSide = useCallback(() => {
    fbApi.changeStats(query).then(setStats).catch(() => {})
    const { search, date_from, date_to } = query
    fbApi.changeAccountCounts({ search, date_from, date_to })
      .then(rows => setCounts(Object.fromEntries(rows.filter(r => r.name).map(r => [r.name, r]))))
      .catch(() => {})
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey])

  useEffect(() => { load(1); loadSide() }, [load, loadSide])

  // "N" opens a new entry (when not typing)
  useEffect(() => {
    const onKey = e => {
      if (drawer || e.metaKey || e.ctrlKey || e.altKey) return
      const tag = (e.target.tagName || '').toLowerCase()
      if (tag === 'input' || tag === 'textarea' || e.target.isContentEditable) return
      if (e.key === 'n' || e.key === 'N') { e.preventDefault(); openNew() }
      if (e.key === '/') { e.preventDefault(); document.getElementById('fb-cl-search')?.focus() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const me = getUser()
  const myBuyer = buyers.find(b => b.name.toLowerCase() === (me?.name || '').toLowerCase())?.name || null

  function openNew() {
    setDrawer({ mode: 'new', seed: { ad_account: selection.type === 'account' ? selection.id : null, media_buyer: myBuyer } })
  }

  const setFilter = (key, val) => setFilters(f => ({ ...f, [key]: f[key] === val ? '' : val }))
  const setPreset = (p) => {
    const [date_from, date_to] = p.range()
    setFilters(f => ({ ...f, preset: p.key, date_from, date_to }))
  }
  const activeFilterCount = ['search', 'change_level', 'changes_made_to', 'media_buyer'].filter(k => filters[k]).length + (filters.date_from || filters.date_to ? 1 : 0)
  const clearFilters = () => { setFilters(emptyFilters); setSearchInput('') }

  function onSaved(saved, { isEdit }) {
    if (isEdit) setEntries(prev => prev.map(e => e.id === saved.id ? saved : e))
    else load(1)
    loadSide()
  }

  async function confirmDelete() {
    const target = deleteTarget
    setDeleteTarget(null)
    try {
      await fbApi.deleteChange(target.id)
      setEntries(prev => prev.filter(e => e.id !== target.id))
      setTotal(t => t - 1)
      loadSide()
      toast.success('Entry deleted')
    } catch (err) { toast.error(apiError(err, 'Failed to delete')) }
  }

  async function exportCsv() {
    setExporting(true)
    try {
      const resp = await fbApi.exportChanges(query)
      if (resp.status === 204) { toast('Nothing to export for these filters'); return }
      const url = URL.createObjectURL(new Blob([resp.data]))
      const a = document.createElement('a')
      const slug = selection.type === 'all' ? 'all' : String(heading.title).toLowerCase().replace(/[^a-z0-9]+/g, '-')
      a.href = url; a.download = `meta-change-log-${slug}-${todayLocal()}.csv`
      document.body.appendChild(a); a.click(); a.remove()
      URL.revokeObjectURL(url)
    } catch { toast.error('Export failed') }
    finally { setExporting(false) }
  }

  // Header for the current scope
  const heading = useMemo(() => {
    if (selection.type === 'account') {
      const acct = accounts.find(a => a.name === selection.id)
      return { title: selection.id, folder: acct?.folder_id ? folders.find(f => f.id === acct.folder_id) : null, account: acct }
    }
    if (selection.type === 'folder') {
      const folder = folders.find(f => f.id === selection.id)
      return { title: folder?.name || 'Folder', folderSelf: folder, sub: folder ? `${accounts.filter(a => a.folder_id === folder.id).length} ad accounts` : '' }
    }
    if (selection.type === 'unfiled') return { title: 'Accounts not in a folder' }
    return { title: 'All clients', sub: `${accounts.length} ad accounts · ${folders.length} folders` }
  }, [selection, accounts, folders])

  const lastChange = entries[0]?.date

  // Group into days
  const days = useMemo(() => {
    const out = []
    entries.forEach(e => {
      const last = out[out.length - 1]
      if (last && last.date === e.date) last.items.push(e)
      else out.push({ date: e.date, items: [e] })
    })
    return out
  }, [entries])

  const typeOptions = CHANGE_TYPES.map(t => ({ value: t.value, label: t.value, count: stats?.byType?.[t.value] || 0 }))
  const buyerOptions = buyers.map(b => ({ value: b.name, label: b.name, count: stats?.byBuyer?.[b.name] || 0 }))
  const countLabel = o => <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span>{o.label}</span>{o.count > 0 && <span style={{ color: C.faint }}>{o.count}</span>}</span>
  const levelTotal = stats ? Object.values(stats.byLevel || {}).reduce((a, b) => a + b, 0) : undefined

  const sidebar = (
    <ClientSidebar
      folders={folders}
      accounts={accounts}
      counts={counts}
      selection={selection}
      onSelect={select}
      onAddAccount={folderId => setAccountModal({ folderId })}
      onAddFolder={() => setFolderModal({})}
      onEditFolder={f => setFolderModal(f)}
    />
  )

  return (
    <div style={{ minHeight: '100vh', background: C.page }}>
      <FbNav />
      <div style={{ maxWidth: 1400, margin: '0 auto', display: 'flex', alignItems: 'stretch' }}>
        {/* Sidebar */}
        {!narrow && (
          <aside style={{ width: 268, flexShrink: 0, borderRight: `1px solid ${C.border}`, position: 'sticky', top: NAV_OFFSET, height: `calc(100vh - ${NAV_OFFSET}px)`, alignSelf: 'flex-start' }}>
            {sidebar}
          </aside>
        )}
        {narrow && sidebarOpen && (
          <>
            <div onClick={() => setSidebarOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 900 }} />
            <aside style={{ position: 'fixed', top: 0, left: 0, bottom: 0, width: 290, background: C.panel, zIndex: 901, borderRight: `1px solid ${C.borderStrong}` }}>{sidebar}</aside>
          </>
        )}

        {/* Main */}
        <main style={{ flex: 1, minWidth: 0, padding: narrow ? '18px 16px 60px' : '24px 32px 60px' }}>
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 18 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: C.muted, marginBottom: 4, flexWrap: 'wrap' }}>
                {narrow && (
                  <button onClick={() => setSidebarOpen(true)} style={{ ...btn.ghost, padding: '4px 10px', fontSize: 12, marginRight: 6 }}>☰ Clients</button>
                )}
                <button onClick={() => select({ type: 'all' })} style={{ border: 'none', background: 'none', padding: 0, color: C.muted, cursor: 'pointer', fontSize: 12.5 }}>Change log</button>
                {heading.folder && <>
                  <span style={{ color: C.faint }}>/</span>
                  <button onClick={() => select({ type: 'folder', id: heading.folder.id })} style={{ border: 'none', background: 'none', padding: 0, color: C.muted, cursor: 'pointer', fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ width: 7, height: 7, borderRadius: 2, background: folderColor(heading.folder) }} />{heading.folder.name}
                  </button>
                </>}
              </div>
              <h1 style={{ margin: 0, color: C.text, fontSize: 22, fontWeight: 750, letterSpacing: '-0.01em', display: 'flex', alignItems: 'center', gap: 10 }}>
                {heading.folderSelf && <span style={{ width: 12, height: 12, borderRadius: 4, background: folderColor(heading.folderSelf) }} />}
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{heading.title}</span>
                {heading.folderSelf && (
                  <button onClick={() => setFolderModal(heading.folderSelf)} style={{ ...btn.ghost, padding: '3px 9px', fontSize: 11.5 }}>Edit folder</button>
                )}
              </h1>
              <p style={{ margin: '4px 0 0', color: C.muted, fontSize: 13 }}>
                {loading ? 'Loading…' : <>
                  <strong style={{ color: C.text, fontWeight: 600 }}>{total}</strong> change{total === 1 ? '' : 's'}{activeFilterCount ? ' match your filters' : ''}
                  {lastChange && !activeFilterCount && <> · last one {relDays(lastChange)}</>}
                  {heading.sub && <> · {heading.sub}</>}
                </>}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {heading.folderSelf && (
                <button onClick={() => setAccountModal({ folderId: heading.folderSelf.id })} style={btn.ghost}>+ Add account</button>
              )}
              <button onClick={exportCsv} disabled={exporting} style={{ ...btn.ghost, opacity: exporting ? 0.6 : 1 }} title="Download what you see as CSV">
                <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v12m0 0l-4-4m4 4l4-4M4 20h16" /></svg>
                {exporting ? 'Exporting…' : 'Export'}
              </button>
              <button onClick={openNew} style={btn.primary} title="Shortcut: N">
                <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}><path strokeLinecap="round" d="M12 5v14M5 12h14" /></svg>
                Log change
              </button>
            </div>
          </div>

          {/* Filters */}
          <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: 12, marginBottom: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: '1 1 240px' }}>
                <svg width="14" height="14" fill="none" viewBox="0 0 24 24" stroke={C.muted} strokeWidth={2} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)' }}><path strokeLinecap="round" d="M21 21l-5-5m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                <input id="fb-cl-search" value={searchInput} onChange={e => setSearchInput(e.target.value)} placeholder="Search changes, campaigns, ads, reasons…  ( / )"
                  style={{ width: '100%', boxSizing: 'border-box', background: C.raised, border: `1px solid ${C.borderStrong}`, borderRadius: 8, padding: '8px 30px 8px 32px', color: C.text, fontSize: 13, outline: 'none' }} />
                {searchInput && <button onClick={() => setSearchInput('')} aria-label="Clear search" style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', ...btn.icon, width: 22, height: 22 }}>×</button>}
              </div>
              <div role="group" aria-label="Date range" style={{ display: 'flex', flexWrap: 'wrap', maxWidth: '100%', background: C.raised, border: `1px solid ${C.borderStrong}`, borderRadius: 8, padding: 2 }}>
                {DATE_PRESETS.map(p => {
                  const on = filters.preset === p.key
                  return (
                    <button key={p.key} onClick={() => setPreset(p)}
                      style={{ border: 'none', borderRadius: 6, padding: '6px 10px', fontSize: 12.5, fontWeight: on ? 650 : 500, cursor: 'pointer', background: on ? 'rgba(255,255,255,0.1)' : 'transparent', color: on ? C.text : C.muted, whiteSpace: 'nowrap' }}>
                      {p.label}
                    </button>
                  )
                })}
                <label style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '0 6px', borderRadius: 6, background: filters.preset === 'custom' ? 'rgba(255,255,255,0.1)' : 'transparent' }}>
                  <input type="date" value={filters.date_from} aria-label="From date" onChange={e => setFilters(f => ({ ...f, preset: 'custom', date_from: e.target.value }))} style={dateInput} />
                  <span style={{ color: C.faint, fontSize: 12 }}>–</span>
                  <input type="date" value={filters.date_to} aria-label="To date" onChange={e => setFilters(f => ({ ...f, preset: 'custom', date_to: e.target.value }))} style={dateInput} />
                </label>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <Chip active={!filters.change_level} color={C.text} onClick={() => setFilters(f => ({ ...f, change_level: '' }))} count={levelTotal}>All levels</Chip>
              {LEVELS.map(l => (
                <Chip key={l.value} active={filters.change_level === l.value} color={l.color} onClick={() => setFilter('change_level', l.value)} count={stats?.byLevel?.[l.value] || 0}>
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: l.color }} />{l.short}
                </Chip>
              ))}
              <span style={{ width: 1, height: 20, background: C.border, margin: '0 2px' }} />
              <div style={{ width: 200 }}>
                <Select options={typeOptions} value={filters.changes_made_to ? typeOptions.find(o => o.value === filters.changes_made_to) : null}
                  onChange={v => setFilters(f => ({ ...f, changes_made_to: v?.value || '' }))} formatOptionLabel={countLabel}
                  placeholder="Any change type" isClearable styles={selectStyles({ compact: true })} menuPortalTarget={document.body} />
              </div>
              <div style={{ width: 190 }}>
                <Select options={buyerOptions} value={filters.media_buyer ? { value: filters.media_buyer, label: filters.media_buyer } : null}
                  onChange={v => setFilters(f => ({ ...f, media_buyer: v?.value || '' }))} formatOptionLabel={countLabel}
                  placeholder="Anyone" isClearable styles={selectStyles({ compact: true })} menuPortalTarget={document.body} />
              </div>
              {activeFilterCount > 0 && (
                <button onClick={clearFilters} style={{ border: 'none', background: 'none', color: C.accentText, fontSize: 12.5, cursor: 'pointer', marginLeft: 'auto' }}>Clear filters ({activeFilterCount})</button>
              )}
            </div>
          </div>

          {/* Timeline */}
          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {[0, 1, 2].map(i => <div key={i} style={{ height: 110, borderRadius: 12, background: C.card, border: `1px solid ${C.border}`, opacity: 1 - i * 0.25 }} />)}
            </div>
          ) : entries.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '64px 20px', background: C.card, border: `1px dashed ${C.borderStrong}`, borderRadius: 14 }}>
              <div style={{ fontSize: 30, marginBottom: 8, opacity: 0.6 }}>🗒️</div>
              <p style={{ color: C.text, fontWeight: 600, fontSize: 15, margin: '0 0 4px' }}>
                {activeFilterCount ? 'No changes match these filters' : selection.type === 'all' ? 'No changes logged yet' : `Nothing logged for ${heading.title} yet`}
              </p>
              <p style={{ color: C.muted, fontSize: 13, margin: '0 0 16px' }}>
                {activeFilterCount ? 'Try a wider date range or clear the filters.' : 'Every budget, audience or creative tweak you log shows up here.'}
              </p>
              {activeFilterCount
                ? <button onClick={clearFilters} style={btn.ghost}>Clear filters</button>
                : <button onClick={openNew} style={btn.primary}>+ Log a change</button>}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
              {days.map(day => (
                <section key={day.date}>
                  <h2 style={{ position: 'sticky', top: NAV_OFFSET, zIndex: 5, margin: '0 0 8px', padding: '6px 0', background: C.page, display: 'flex', alignItems: 'baseline', gap: 8, fontSize: 12, fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', color: C.muted }}>
                    {dayLabel(day.date)}
                    <span style={{ fontWeight: 500, color: C.faint, textTransform: 'none', letterSpacing: 0 }}>{day.items.length} change{day.items.length === 1 ? '' : 's'}</span>
                  </h2>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {day.items.map(e => (
                      <ChangeCard key={e.id} entry={e} showAccount={selection.type !== 'account'} showFolder={selection.type === 'all'}
                        onEdit={en => setDrawer({ mode: 'edit', entry: en })}
                        onDuplicate={en => setDrawer({ mode: 'duplicate', seed: { ...en, id: undefined, date: todayLocal(), what_changed: '', why_changed: en.why_changed || '', media_buyer: myBuyer || en.media_buyer } })}
                        onDelete={setDeleteTarget}
                        onSelectAccount={name => select({ type: 'account', id: name })}
                      />
                    ))}
                  </div>
                </section>
              ))}
              {entries.length < total && (
                <button onClick={() => load(page + 1)} disabled={loadingMore} style={{ ...btn.ghost, alignSelf: 'center', padding: '9px 20px' }}>
                  {loadingMore ? 'Loading…' : `Show more (${total - entries.length} older)`}
                </button>
              )}
            </div>
          )}
        </main>
      </div>

      {drawer && (
        <ChangeDrawer
          key={drawer.entry?.id || drawer.mode}
          mode={drawer.mode}
          entry={drawer.entry}
          seed={drawer.seed}
          directory={directory}
          buyers={buyers}
          defaultFolderId={selection.type === 'folder' ? selection.id : null}
          onClose={() => setDrawer(null)}
          onSaved={onSaved}
        />
      )}

      {deleteTarget && (
        <Modal title="Delete this change?" subtitle={`${deleteTarget.ad_account || 'No account'} · ${fmtDate(deleteTarget.date)}`} onClose={() => setDeleteTarget(null)} width={400}
          footer={<>
            <button onClick={() => setDeleteTarget(null)} style={btn.ghost}>Cancel</button>
            <button onClick={confirmDelete} style={{ ...btn.danger, background: C.danger, color: '#fff' }}>Delete permanently</button>
          </>}>
          <p style={{ color: C.muted, fontSize: 13, margin: 0, lineHeight: 1.5 }}>“{(deleteTarget.what_changed || '').slice(0, 140)}{(deleteTarget.what_changed || '').length > 140 ? '…' : ''}”</p>
          <p style={{ color: C.muted, fontSize: 12.5, margin: '10px 0 0' }}>This can’t be undone.</p>
        </Modal>
      )}

      {folderModal && (
        <FolderModal folder={folderModal.id ? folderModal : null}
          onClose={() => setFolderModal(null)}
          onSaved={saved => { setFolderModal(null); addFolder(saved); refreshDirectory(); if (!folderModal.id) select({ type: 'folder', id: saved.id }) }}
          onDeleted={f => { setFolderModal(null); refreshDirectory(); if (selection.type === 'folder' && selection.id === f.id) select({ type: 'all' }) }}
        />
      )}

      {accountModal && (
        <QuickAccountModal
          initialFolderId={accountModal.folderId}
          folders={folders}
          onClose={() => setAccountModal(null)}
          onFolderCreated={addFolder}
          onCreated={(acct, { keepOpen }) => { addAccount(acct); refreshDirectory(); if (!keepOpen) { setAccountModal(null); select({ type: 'account', id: acct.name }) } }}
        />
      )}
    </div>
  )
}

const dateInput = { background: 'transparent', border: 'none', color: C.text, fontSize: 12, outline: 'none', colorScheme: 'dark', width: 118 }
