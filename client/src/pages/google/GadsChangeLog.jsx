import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import Select from 'react-select'
import toast from 'react-hot-toast'
import GadsNav, { NAV_OFFSET } from './shared/GadsNav'

const readPref = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }
const writePref = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* ignore */ } }
import Modal from '../facebook/shared/Modal'
import FolderModal from './shared/FolderModal'
import QuickAccountModal from './shared/QuickAccountModal'
import { useGDirectory } from './shared/useGDirectory'
import { gApi, apiError } from './shared/gApi'
import { C, CAMPAIGN_TYPES, CHANGE_TYPES, LEVELS, btn, campaignTypeMeta, levelMeta, selectStyles } from './shared/gUi'
import ClientSidebar from './changelog/ClientSidebar'
import { ActionPulse, ChangePulse } from './changelog/Pulse'
import { ChangeBoard, BOARD_GROUPS } from './changelog/ChangeViews'
import { ChangeSheet, ActionSheet } from './changelog/LogSheets'
import ActionDrawer from './actions/ActionDrawer'
import { ActionBoard } from './actions/ActionViews'
import { changeSeedFromAction } from '../facebook/actions/actionUi'
import ChangeDrawer from './changelog/ChangeDrawer'
import { getUser } from '../../utils/auth'
import { todayLocal, daysAgoLocal, fmtDate } from '../../utils/dates'

const PAGE = 40

const monthStart = () => todayLocal().slice(0, 8) + '01'
const DATE_PRESETS = [
  { key: '7d', label: 'Last 7 days', range: () => [daysAgoLocal(6), todayLocal()] },
  { key: '30d', label: 'Last 30 days', range: () => [daysAgoLocal(29), todayLocal()] },
  { key: 'month', label: 'This month', range: () => [monthStart(), todayLocal()] },
  { key: 'all', label: 'All time', range: () => ['', ''] },
]

const emptyFilters = { search: '', preset: 'all', date_from: '', date_to: '', change_level: '', changes_made_to: '', campaign_type: '', media_buyer: '' }

function useNarrow(px = 960) {
  const [narrow, setNarrow] = useState(() => window.innerWidth < px)
  useEffect(() => {
    const on = () => setNarrow(window.innerWidth < px)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [px])
  return narrow
}

function relDays(date) {
  if (!date) return null
  const [y, m, d] = date.split('-').map(Number)
  const days = Math.round((new Date(todayLocal() + 'T00:00:00') - new Date(y, m - 1, d)) / 86400000)
  if (days <= 0) return 'today'
  if (days === 1) return 'yesterday'
  return `${days} days ago`
}

// Button that opens a small panel underneath; closes on outside click / Esc.
function Popover({ label, active, align = 'left', width = 300, children }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const onDown = e => { if (ref.current && !ref.current.contains(e.target) && !e.target.closest?.('[class*="menu"]')) setOpen(false) }
    const onKey = e => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button onClick={() => setOpen(o => !o)} aria-expanded={open}
        style={{ ...btn.ghost, height: 38, padding: '0 13px', borderRadius: 9, boxSizing: 'border-box', background: active ? C.accentSoft : C.card, borderColor: active ? 'rgba(87,94,207,0.5)' : C.border }}>
        {label}
        <svg width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4} style={{ opacity: 0.6 }}><path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" /></svg>
      </button>
      {open && (
        <div style={{ ...(window.innerWidth < 640
            ? { position: 'fixed', left: 16, right: 16, top: (ref.current?.getBoundingClientRect().bottom || 0) + 6 }
            : { position: 'absolute', top: 'calc(100% + 6px)', [align]: 0, width }), background: '#262626', border: `1px solid ${C.borderStrong}`, borderRadius: 12, boxShadow: '0 18px 48px rgba(0,0,0,0.5)', padding: 16, zIndex: 50 }}>
          {typeof children === 'function' ? children(() => setOpen(false)) : children}
        </div>
      )}
    </div>
  )
}

function ActiveChip({ onRemove, children }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 6px 5px 12px', borderRadius: 999, background: 'rgba(255,255,255,0.06)', color: C.text, fontSize: 13.5 }}>
      {children}
      <button onClick={onRemove} aria-label="Remove filter" style={{ ...btn.icon, width: 22, height: 22, borderRadius: 999, fontSize: 16 }}>×</button>
    </span>
  )
}

const sectionLabel = { fontSize: 13, fontWeight: 500, color: C.muted, margin: '0 0 8px' }

export default function GadsChangeLog() {
  const [params, setParams] = useSearchParams()
  const directory = useGDirectory()
  const { folders, accounts, addAccount, addFolder, refresh: refreshDirectory } = directory
  const narrow = useNarrow()
  const location = useLocation()
  const navigate = useNavigate()
  const tab = location.pathname.startsWith('/google/actions') ? 'actions' : 'changes'
  const switchTab = t => navigate({ pathname: t === 'actions' ? '/google/actions' : '/google/changelog', search: params.toString() ? `?${params}` : '' })
  const [views, setViews] = useState(() => readPref('gads_cl_views2', { actions: 'table', changes: 'table' }))
  const view = views[tab] || 'table'
  const setView = v => setViews(p => { const n = { ...p, [tab]: v }; writePref('gads_cl_views2', n); return n })
  const [sidebarHidden, setSidebarHiddenState] = useState(() => readPref('gads_cl_sidebar_hidden', false))
  const toggleSidebar = () => setSidebarHiddenState(h => { writePref('gads_cl_sidebar_hidden', !h); return !h })
  const [boardGroup, setBoardGroupState] = useState(() => readPref('gads_cl_board_group', 'level'))
  const setBoardGroup = g => { setBoardGroupState(g); writePref('gads_cl_board_group', g) }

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

  const [drawer, setDrawer] = useState(null) // { mode, entry?, seed?, actionItem? }
  const [actionDrawer, setActionDrawer] = useState(null) // { mode, item?, seed? }
  const [actions, setActions] = useState([])
  const [actionsLoading, setActionsLoading] = useState(true)
  const [actionAssignee, setActionAssignee] = useState('')
  const [showDone, setShowDone] = useState(true)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [folderModal, setFolderModal] = useState(null) // {} for new, folder for edit
  const [accountModal, setAccountModal] = useState(null) // { folderId }
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const reqId = useRef(0)

  useEffect(() => { gApi.buyers().then(setBuyers).catch(() => {}) }, [])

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
      const res = await gApi.changes({ ...query, page: pg, limit: PAGE })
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
    gApi.changeStats(query).then(setStats).catch(() => {})
    const { search, date_from, date_to } = query
    gApi.changeAccountCounts({ search, date_from, date_to })
      .then(rows => setCounts(Object.fromEntries(rows.filter(r => r.name).map(r => [r.name, r]))))
      .catch(() => {})
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey])

  useEffect(() => { load(1); loadSide() }, [load, loadSide])

  // Action items: all of them are loaded once and scoped client-side (they're few, and the sidebar needs every account's count).
  const loadActions = useCallback(() => {
    gApi.actions().then(setActions).catch(() => toast.error('Failed to load action items')).finally(() => setActionsLoading(false))
  }, [])
  useEffect(() => { loadActions() }, [loadActions])

  const accountFolder = useMemo(() => Object.fromEntries(accounts.map(a => [a.name, a.folder_id || null])), [accounts])
  const scopedActions = useMemo(() => actions.filter(it => {
    if (selection.type === 'account') return it.ad_account === selection.id
    if (selection.type === 'folder') return accountFolder[it.ad_account] === selection.id
    if (selection.type === 'unfiled') return !accountFolder[it.ad_account]
    return true
  }), [actions, selection, accountFolder])
  const visibleActions = useMemo(() => {
    const q = filters.search.toLowerCase()
    return scopedActions.filter(it =>
      (!actionAssignee || it.assignee === actionAssignee) &&
      (!q || [it.title, it.details, it.ad_account, it.requested_by, it.assignee].some(v => (v || '').toLowerCase().includes(q))))
  }, [scopedActions, filters.search, actionAssignee])
  const openCount = scopedActions.filter(i => i.status !== 'done').length
  const overdueCount = scopedActions.filter(i => i.status !== 'done' && i.due_date && i.due_date < todayLocal()).length
  const actionCounts = useMemo(() => {
    const out = {}
    actions.forEach(i => { if (i.status !== 'done' && i.ad_account) out[i.ad_account] = { cnt: (out[i.ad_account]?.cnt || 0) + 1 } })
    return out
  }, [actions])

  const upsertAction = saved => {
    setActions(prev => prev.some(i => i.id === saved.id) ? prev.map(i => i.id === saved.id ? saved : i) : [saved, ...prev])
    // Reopened: the server removed the change it had logged.
    if (saved.removed_change_id) { load(1); loadSide() }
  }
  async function moveAction(item, status) {
    setActions(prev => prev.map(i => i.id === item.id ? { ...i, status } : i))
    try { upsertAction(await gApi.updateAction(item.id, { status })) }
    catch (err) { setActions(prev => prev.map(i => i.id === item.id ? item : i)); toast.error(apiError(err, 'Could not move it')) }
  }
  // Sheet editing: one cell at a time, saved straight away.
  async function patchChange(entry, patch) {
    setEntries(prev => prev.map(e => e.id === entry.id ? { ...e, ...patch } : e))
    try {
      const saved = await gApi.updateChange(entry.id, patch)
      setEntries(prev => prev.map(e => e.id === saved.id ? saved : e))
      loadSide()
    } catch (err) {
      setEntries(prev => prev.map(e => e.id === entry.id ? entry : e))
      toast.error(apiError(err, 'Could not save'))
    }
  }
  async function createChangeRow(data) {
    try {
      const saved = await gApi.createChange(data)
      setEntries(prev => [saved, ...prev])
      setTotal(t => t + 1)
      loadSide()
      return saved
    } catch (err) { toast.error(apiError(err, 'Could not add the row')); return null }
  }
  async function patchAction(item, patch) {
    setActions(prev => prev.map(i => i.id === item.id ? { ...i, ...patch } : i))
    try { upsertAction(await gApi.updateAction(item.id, patch)) }
    catch (err) { setActions(prev => prev.map(i => i.id === item.id ? item : i)); toast.error(apiError(err, 'Could not save')) }
  }
  async function createActionRow(data) {
    try { const saved = await gApi.createAction(data); upsertAction(saved); return saved }
    catch (err) { toast.error(apiError(err, 'Could not add the row')); return null }
  }
  // Ticking an action item closes it and logs it as a change in one go; unticking reopens it.
  async function toggleActionDone(item, done) {
    if (!done) { moveAction(item, 'todo'); return }
    setActions(prev => prev.map(i => i.id === item.id ? { ...i, status: 'done' } : i))
    try {
      const res = await gApi.completeAction(item.id, changeSeedFromAction(item, myBuyer))
      upsertAction(res.item)
      if (res.change) { load(1); loadSide() }
      toast.success('Done · added to the change log')
    } catch (err) {
      setActions(prev => prev.map(i => i.id === item.id ? item : i))
      toast.error(apiError(err, 'Could not mark it done'))
    }
  }

  function completeAction(item) {
    setActionDrawer(null)
    setDrawer({ mode: 'complete', actionItem: item, seed: changeSeedFromAction(item, myBuyer) })
  }

  // "N" opens a new entry (when not typing)
  useEffect(() => {
    const onKey = e => {
      if (drawer || actionDrawer || e.metaKey || e.ctrlKey || e.altKey) return
      const tag = (e.target.tagName || '').toLowerCase()
      if (tag === 'input' || tag === 'textarea' || e.target.isContentEditable) return
      if (e.key === 'n' || e.key === 'N') { e.preventDefault(); openNew() }
      if (e.key === '/') { e.preventDefault(); document.getElementById('gads-cl-search')?.focus() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const me = getUser()
  // The signed-in person — as their media-buyer record when there is one, else by their own name.
  const myBuyer = buyers.find(b => b.name.toLowerCase() === (me?.name || '').toLowerCase())?.name || me?.name || null

  function openNew() {
    if (tab === 'actions') {
      setActionDrawer({ mode: 'new', seed: { ad_account: selection.type === 'account' ? selection.id : null, assignee: myBuyer } })
      return
    }
    setDrawer({ mode: 'new', seed: { ad_account: selection.type === 'account' ? selection.id : null, media_buyer: myBuyer } })
  }

  const setPreset = (p) => {
    const [date_from, date_to] = p.range()
    setFilters(f => ({ ...f, preset: p.key, date_from, date_to }))
  }
  const activeFilterCount = ['search', 'change_level', 'changes_made_to', 'campaign_type', 'media_buyer'].filter(k => filters[k]).length + (filters.date_from || filters.date_to ? 1 : 0)
  const clearFilters = () => { setFilters(emptyFilters); setSearchInput('') }
  const moreFilterCount = ['change_level', 'changes_made_to', 'campaign_type', 'media_buyer'].filter(k => filters[k]).length
  const dateLabel = filters.preset === 'custom'
    ? (filters.date_from || filters.date_to ? `${filters.date_from ? fmtDate(filters.date_from) : '…'} – ${filters.date_to ? fmtDate(filters.date_to) : 'today'}` : 'Custom range')
    : (DATE_PRESETS.find(p => p.key === filters.preset)?.label || 'All time')

  function onSaved(saved, { isEdit, isComplete }) {
    if (isComplete) {
      upsertAction(saved.item)
      if (saved.change) { load(1); loadSide() }
      return
    }
    if (isEdit) setEntries(prev => prev.map(e => e.id === saved.id ? saved : e))
    else load(1)
    loadSide()
  }

  async function confirmDelete() {
    const target = deleteTarget
    setDeleteTarget(null)
    try {
      await gApi.deleteChange(target.id)
      setEntries(prev => prev.filter(e => e.id !== target.id))
      setTotal(t => t - 1)
      loadSide()
      toast.success('Entry deleted')
    } catch (err) { toast.error(apiError(err, 'Failed to delete')) }
  }

  async function exportCsv() {
    setExporting(true)
    try {
      const resp = await gApi.exportChanges(query)
      if (resp.status === 204) { toast('Nothing to export for these filters'); return }
      const url = URL.createObjectURL(new Blob([resp.data]))
      const a = document.createElement('a')
      const slug = selection.type === 'all' ? 'all' : String(heading.title).toLowerCase().replace(/[^a-z0-9]+/g, '-')
      a.href = url; a.download = `google-ads-change-log-${slug}-${todayLocal()}.csv`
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
      return { title: folder?.name || 'Folder', folderSelf: folder, sub: folder ? `${accounts.filter(a => a.folder_id === folder.id).length} client accounts` : '' }
    }
    if (selection.type === 'unfiled') return { title: 'Accounts not in a folder' }
    return { title: 'All clients', sub: `${accounts.length} client accounts · ${folders.length} folders` }
  }, [selection, accounts, folders])

  const lastChange = entries[0]?.date

  const typeOptions = CHANGE_TYPES.map(t => ({ value: t.value, label: t.value, count: stats?.byType?.[t.value] || 0 }))
  const buyerOptions = buyers.map(b => ({ value: b.name, label: b.name, count: stats?.byBuyer?.[b.name] || 0 }))
  const countLabel = o => <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}><span>{o.label}</span>{o.count > 0 && <span style={{ color: C.faint }}>{o.count}</span>}</span>

  const sidebar = (
    <ClientSidebar
      folders={folders}
      accounts={accounts}
      counts={tab === 'actions' ? actionCounts : counts}
      selection={selection}
      onSelect={select}
      onAddAccount={folderId => setAccountModal({ folderId })}
      onAddFolder={() => setFolderModal({})}
      onEditFolder={f => setFolderModal(f)}
    />
  )

  return (
    <div style={{ minHeight: '100vh', background: C.page }}>
      <GadsNav />
      <div style={{ display: 'flex', alignItems: 'stretch' }}>
        {/* Sidebar */}
        {!narrow && !sidebarHidden && (
          <aside style={{ width: 280, flexShrink: 0, borderRight: `1px solid ${C.border}`, position: 'sticky', top: NAV_OFFSET, height: `calc(100vh - ${NAV_OFFSET}px)`, alignSelf: 'flex-start' }}>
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
        <main style={{ flex: 1, minWidth: 0, padding: narrow ? '20px 16px 64px' : '30px 32px 64px', position: 'relative',
          background: 'radial-gradient(900px 260px at 12% -40px, rgba(87,94,207,0.16), transparent 70%), radial-gradient(600px 220px at 95% -60px, rgba(24,119,242,0.10), transparent 70%)' }}>
          {/* Header */}
          {narrow && (
            <button onClick={() => setSidebarOpen(true)} style={{ ...btn.ghost, padding: '7px 12px', marginBottom: 16 }}>☰ Clients</button>
          )}
          {heading.folder && (
            <button onClick={() => select({ type: 'folder', id: heading.folder.id })} style={{ border: 'none', background: 'none', padding: 0, marginBottom: 6, color: C.muted, cursor: 'pointer', fontSize: 14, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              ← {heading.folder.name}
            </button>
          )}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 22 }}>
            <div style={{ minWidth: 0 }}>
              <h1 style={{ margin: 0, color: C.text, fontSize: 25, fontWeight: 700, letterSpacing: '-0.025em', overflow: 'hidden', textOverflow: 'ellipsis' }}>{heading.title}</h1>
              <p style={{ margin: '5px 0 0', color: C.muted, fontSize: 14 }}>
                {heading.sub || (tab === 'actions' ? 'Client requests, from asked to done' : 'Every change, by day')}
                {tab === 'changes' && activeFilterCount > 0 && !loading && <span style={{ color: C.accentText }}> · {total} match your filters</span>}
                {heading.folderSelf && <>
                  <span style={{ color: C.faint }}> · </span>
                  <button onClick={() => setAccountModal({ folderId: heading.folderSelf.id })} style={linkBtn}>Add account</button>
                  <span style={{ color: C.faint }}> · </span>
                  <button onClick={() => setFolderModal(heading.folderSelf)} style={linkBtn}>Edit folder</button>
                </>}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              {tab === 'changes' && (
                <button onClick={exportCsv} disabled={exporting} style={{ ...btn.ghost, opacity: exporting ? 0.6 : 1 }} title="Download what you see as CSV">
                  {exporting ? 'Exporting…' : 'Export'}
                </button>
              )}
              <button onClick={openNew} style={btn.primary} title="Shortcut: N">
                <svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}><path strokeLinecap="round" d="M12 5v14M5 12h14" /></svg>
                {tab === 'actions' ? 'Action item' : 'Log change'}
              </button>
            </div>
          </div>

          {/* At a glance */}
          <div style={{ marginBottom: 20 }}>
            {tab === 'actions'
              ? <ActionPulse items={scopedActions} />
              : <ChangePulse stats={stats} rangeLabel={filters.preset === 'all' ? 'all time' : dateLabel.toLowerCase()}
                  lastLabel={relDays(lastChange)}
                  clients={selection.type === 'account' ? null : Object.keys(counts).filter(n => selection.type === 'all' || (selection.type === 'folder' ? accountFolder[n] === selection.id : !accountFolder[n])).length}
                  topType={Object.entries(stats?.byType || {}).sort((a, b) => b[1] - a[1])[0]?.[0]} />}
          </div>

          {/* One toolbar: tabs · search · filters · view */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div role="tablist" style={{ display: 'flex', background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: 3, marginRight: 4 }}>
              {[{ key: 'actions', label: 'Action items', count: openCount }, { key: 'changes', label: 'Change log' }].map(t => {
                const on = tab === t.key
                return (
                  <button key={t.key} role="tab" aria-selected={on} onClick={() => switchTab(t.key)}
                    style={{ border: 'none', borderRadius: 7, padding: '0 14px', height: 32, cursor: 'pointer', fontSize: 14, fontWeight: on ? 600 : 500, color: on ? C.text : C.muted, background: on ? 'rgba(255,255,255,0.09)' : 'transparent', display: 'inline-flex', alignItems: 'center', gap: 8, transition: 'background .12s' }}>
                    {t.label}
                    {t.count > 0 && <span style={{ background: on ? C.accent : 'rgba(255,255,255,0.08)', color: on ? '#fff' : C.muted, borderRadius: 999, fontSize: 11.5, fontWeight: 700, minWidth: 18, height: 18, padding: '0 6px', boxSizing: 'border-box', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{t.count}</span>}
                  </button>
                )
              })}
            </div>
            <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 420 }}>
              <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke={C.muted} strokeWidth={2} style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)' }}><path strokeLinecap="round" d="M21 21l-5-5m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
              <input id="gads-cl-search" value={searchInput} onChange={e => setSearchInput(e.target.value)} placeholder={tab === 'actions' ? 'Search action items' : 'Search changes'}
                style={{ width: '100%', height: 38, boxSizing: 'border-box', background: C.card, border: `1px solid ${C.border}`, borderRadius: 9, padding: '0 34px 0 38px', color: C.text, fontSize: 14.5, outline: 'none' }} />
              {searchInput && <button onClick={() => setSearchInput('')} aria-label="Clear search" style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', ...btn.icon, fontSize: 18 }}>×</button>}
            </div>

            {tab === 'actions' && <>
              <div style={{ width: 200 }}>
                <Select options={buyers.map(b => ({ value: b.name, label: b.name }))} value={actionAssignee ? { value: actionAssignee, label: actionAssignee } : null}
                  onChange={v => setActionAssignee(v?.value || '')} placeholder="Anyone" isClearable styles={selectStyles({ compact: true })} menuPortalTarget={document.body} />
              </div>
              {view === 'table' && (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: C.muted, fontSize: 14.5, cursor: 'pointer', userSelect: 'none' }}>
                  <input type="checkbox" checked={showDone} onChange={e => setShowDone(e.target.checked)} style={{ width: 16, height: 16, accentColor: C.accent }} />
                  Show done
                </label>
              )}
            </>}
            {tab === 'changes' && view === 'board' && (
              <div style={{ width: 190 }}>
                <Select options={BOARD_GROUPS.map(g => ({ value: g.key, label: `By ${g.label.toLowerCase()}` }))} value={{ value: boardGroup, label: `By ${(BOARD_GROUPS.find(g => g.key === boardGroup) || BOARD_GROUPS[0]).label.toLowerCase()}` }}
                  onChange={v => setBoardGroup(v.value)} isSearchable={false} styles={selectStyles({ compact: true })} menuPortalTarget={document.body} />
              </div>
            )}
            {tab === 'changes' && <>
            <Popover label={dateLabel} active={filters.preset !== 'all'} width={280}>
              {close => <>
                {DATE_PRESETS.map(p => (
                  <button key={p.key} onClick={() => { setPreset(p); close() }} style={menuItem(filters.preset === p.key)}>
                    {p.label}{filters.preset === p.key && <span>✓</span>}
                  </button>
                ))}
                <p style={{ ...sectionLabel, margin: '14px 0 8px' }}>Custom range</p>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input type="date" value={filters.date_from} aria-label="From date" onChange={e => setFilters(f => ({ ...f, preset: 'custom', date_from: e.target.value }))} style={dateInput} />
                  <input type="date" value={filters.date_to} aria-label="To date" onChange={e => setFilters(f => ({ ...f, preset: 'custom', date_to: e.target.value }))} style={dateInput} />
                </div>
              </>}
            </Popover>

            <Popover label={<>Filters{moreFilterCount ? <span style={{ background: C.accent, color: '#fff', borderRadius: 999, fontSize: 12, fontWeight: 700, minWidth: 20, height: 20, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '0 6px', boxSizing: 'border-box' }}>{moreFilterCount}</span> : null}</>}
              active={moreFilterCount > 0} align="right" width={320}>
              <p style={sectionLabel}>Campaign type</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 18 }}>
                {[{ value: '', short: 'All' }, ...CAMPAIGN_TYPES].map(t => {
                  const on = filters.campaign_type === t.value
                  const n = t.value ? stats?.byCampaignType?.[t.value] || 0 : null
                  return (
                    <button key={t.value || 'all'} onClick={() => setFilters(f => ({ ...f, campaign_type: t.value }))}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '7px 12px', borderRadius: 8, fontSize: 14, cursor: 'pointer', border: `1px solid ${on ? 'rgba(87,94,207,0.6)' : C.borderStrong}`, background: on ? C.accentSoft : 'transparent', color: on ? C.text : '#b3aea6' }}>
                      {t.color && <span style={{ width: 8, height: 8, borderRadius: '50%', background: t.color }} />}{t.short}
                      {n ? <span style={{ color: C.faint, fontSize: 12.5 }}>{n}</span> : null}
                    </button>
                  )
                })}
              </div>
              <p style={sectionLabel}>Level</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 18 }}>
                {[{ value: '', short: 'All' }, ...LEVELS].map(l => {
                  const on = filters.change_level === l.value
                  return (
                    <button key={l.value || 'all'} onClick={() => setFilters(f => ({ ...f, change_level: l.value }))}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '7px 12px', borderRadius: 8, fontSize: 14, cursor: 'pointer', border: `1px solid ${on ? 'rgba(87,94,207,0.6)' : C.borderStrong}`, background: on ? C.accentSoft : 'transparent', color: on ? C.text : '#b3aea6' }}>
                      {l.color && <span style={{ width: 8, height: 8, borderRadius: '50%', background: l.color }} />}{l.short}
                    </button>
                  )
                })}
              </div>
              <p style={sectionLabel}>What was changed</p>
              <div style={{ marginBottom: 18 }}>
                <Select options={typeOptions} value={filters.changes_made_to ? typeOptions.find(o => o.value === filters.changes_made_to) : null}
                  onChange={v => setFilters(f => ({ ...f, changes_made_to: v?.value || '' }))} formatOptionLabel={countLabel}
                  placeholder="Anything" isClearable styles={selectStyles()} menuPortalTarget={document.body} />
              </div>
              <p style={sectionLabel}>Team member</p>
              <Select options={buyerOptions} value={filters.media_buyer ? { value: filters.media_buyer, label: filters.media_buyer } : null}
                onChange={v => setFilters(f => ({ ...f, media_buyer: v?.value || '' }))} formatOptionLabel={countLabel}
                placeholder="Anyone" isClearable styles={selectStyles()} menuPortalTarget={document.body} />
            </Popover>
            </>}
            <div style={{ display: 'flex', gap: 6, marginLeft: 'auto' }}>
              {!narrow && (
                <button onClick={toggleSidebar} title={sidebarHidden ? 'Show the client list' : 'Hide the client list for a wider sheet'} aria-label={sidebarHidden ? 'Show clients' : 'Hide clients'}
                  style={{ ...btn.ghost, padding: '0 10px', height: 38, color: sidebarHidden ? C.accentText : C.muted, background: 'transparent', borderColor: C.border }}>
                  <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M4 5h16v14H4zM9 5v14" /></svg>
                </button>
              )}
              <div role="group" aria-label="View" style={{ display: 'flex', background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: 3 }}>
                {[{ key: 'table', label: 'Sheet', d: 'M4 5h16v14H4zM4 10h16M4 15h16M10 5v14' }, { key: 'board', label: 'Board', d: 'M4 4h5v16H4zM10.5 4h5v10h-5zM17 4h3v13h-3z' }].map(v => {
                  const on = view === v.key
                  return (
                    <button key={v.key} onClick={() => setView(v.key)} aria-pressed={on}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 7, border: 'none', borderRadius: 7, padding: '0 12px', height: 30, fontSize: 13.5, cursor: 'pointer', background: on ? 'rgba(255,255,255,0.09)' : 'transparent', color: on ? C.text : C.muted, fontWeight: on ? 600 : 500 }}>
                      <svg width="15" height="15" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d={v.d} /></svg>
                      {v.label}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Active filters */}
          {tab === 'changes' && (moreFilterCount > 0 || filters.preset === 'custom') && (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 12 }}>
              {filters.preset === 'custom' && <ActiveChip onRemove={() => setPreset(DATE_PRESETS[3])}>{dateLabel}</ActiveChip>}
              {filters.change_level && <ActiveChip onRemove={() => setFilters(f => ({ ...f, change_level: '' }))}>{levelMeta(filters.change_level).short} level</ActiveChip>}
              {filters.campaign_type && <ActiveChip onRemove={() => setFilters(f => ({ ...f, campaign_type: '' }))}>{campaignTypeMeta(filters.campaign_type).short}</ActiveChip>}
              {filters.changes_made_to && <ActiveChip onRemove={() => setFilters(f => ({ ...f, changes_made_to: '' }))}>{filters.changes_made_to}</ActiveChip>}
              {filters.media_buyer && <ActiveChip onRemove={() => setFilters(f => ({ ...f, media_buyer: '' }))}>{filters.media_buyer}</ActiveChip>}
              <button onClick={clearFilters} style={{ ...linkBtn, marginLeft: 4 }}>Clear all</button>
            </div>
          )}

          <div style={{ height: 18 }} />

          {tab === 'actions' ? (
            actionsLoading ? <Skeleton /> : scopedActions.length === 0 && view === 'board' ? (
              <Empty title={selection.type === 'all' ? 'No action items yet' : `No action items for ${heading.title}`}
                text="When a client asks for something, add it here. Mark it done when it’s implemented and it goes into the change log."
                action={<button onClick={openNew} style={btn.primary}>+ Add action item</button>} />
            ) : view === 'board' ? (
              <ActionBoard items={visibleActions} showAccount={selection.type !== 'account'}
                onOpen={it => setActionDrawer({ mode: 'edit', item: it })} onMove={moveAction} onComplete={it => toggleActionDone(it, true)} />
            ) : (
              <ActionSheet items={showDone ? visibleActions : visibleActions.filter(i => i.status !== 'done')}
                accounts={accounts} buyers={buyers} me={myBuyer} scopeAccount={selection.type === 'account' ? selection.id : null}
                onUpdate={patchAction} onCreate={createActionRow} onToggleDone={toggleActionDone}
                onExpand={it => setActionDrawer({ mode: 'edit', item: it })} />
            )
          ) : loading ? <Skeleton /> : entries.length === 0 && (activeFilterCount || view === 'board') ? (
            <Empty
              title={activeFilterCount ? 'No changes match these filters' : selection.type === 'all' ? 'No changes logged yet' : `Nothing logged for ${heading.title} yet`}
              text={activeFilterCount ? 'Try a wider date range or clear the filters.' : 'Every budget, audience or creative tweak you log shows up here.'}
              action={activeFilterCount ? <button onClick={clearFilters} style={btn.ghost}>Clear filters</button> : <button onClick={openNew} style={btn.primary}>+ Log a change</button>} />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {view === 'board'
                ? <ChangeBoard entries={entries} buyers={buyers} groupBy={boardGroup} showAccount={selection.type !== 'account'} onOpen={en => setDrawer({ mode: 'edit', entry: en })} />
                : <ChangeSheet entries={entries} accounts={accounts} buyers={buyers} me={myBuyer} scopeAccount={selection.type === 'account' ? selection.id : null}
                    onUpdate={patchChange} onCreate={createChangeRow} onExpand={en => setDrawer({ mode: 'edit', entry: en })} />}
              {entries.length < total && (
                <button onClick={() => load(page + 1)} disabled={loadingMore} style={{ ...btn.ghost, alignSelf: 'center', padding: '10px 22px' }}>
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
          actionItem={drawer.actionItem}
          onDelete={setDeleteTarget}
          directory={directory}
          buyers={buyers}
          defaultFolderId={selection.type === 'folder' ? selection.id : null}
          onClose={() => setDrawer(null)}
          onSaved={onSaved}
        />
      )}

      {actionDrawer && (
        <ActionDrawer
          key={actionDrawer.item?.id || 'new'}
          mode={actionDrawer.mode}
          item={actionDrawer.item}
          seed={actionDrawer.seed}
          directory={directory}
          buyers={buyers}
          defaultFolderId={selection.type === 'folder' ? selection.id : null}
          onClose={() => setActionDrawer(null)}
          onSaved={saved => upsertAction(saved)}
          onDeleted={it => setActions(prev => prev.filter(i => i.id !== it.id))}
          onComplete={completeAction}
        />
      )}

      {deleteTarget && (
        <Modal title="Delete this change?" subtitle={`${deleteTarget.ad_account || 'No account'} · ${fmtDate(deleteTarget.date)}`} onClose={() => setDeleteTarget(null)} width={400}
          footer={<>
            <button onClick={() => setDeleteTarget(null)} style={btn.ghost}>Cancel</button>
            <button onClick={confirmDelete} style={{ ...btn.danger, background: C.danger, color: '#fff' }}>Delete permanently</button>
          </>}>
          <p style={{ color: C.muted, fontSize: 14.5, margin: 0, lineHeight: 1.55 }}>“{(deleteTarget.what_changed || '').slice(0, 140)}{(deleteTarget.what_changed || '').length > 140 ? '…' : ''}”</p>
          <p style={{ color: C.muted, fontSize: 14, margin: '12px 0 0' }}>This can’t be undone.</p>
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

function Skeleton() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {[0, 1, 2, 3].map(i => <div key={i} style={{ height: 56, borderRadius: 10, background: C.card, border: `1px solid ${C.border}`, opacity: 1 - i * 0.2 }} />)}
    </div>
  )
}

function Empty({ title, text, action }) {
  return (
    <div style={{ textAlign: 'center', padding: '64px 24px', border: `1px dashed ${C.borderStrong}`, borderRadius: 14 }}>
      <p style={{ color: C.text, fontWeight: 600, fontSize: 17, margin: '0 0 6px' }}>{title}</p>
      <p style={{ color: C.muted, fontSize: 15, margin: action ? '0 auto 20px' : '0 auto', maxWidth: 460, lineHeight: 1.5 }}>{text}</p>
      {action}
    </div>
  )
}

const dateInput = { flex: 1, minWidth: 0, background: C.raised, border: `1px solid ${C.borderStrong}`, borderRadius: 8, padding: '8px 8px', color: C.text, fontSize: 13.5, outline: 'none', colorScheme: 'dark' }
const linkBtn = { border: 'none', background: 'none', padding: 0, color: C.accentText, cursor: 'pointer', fontSize: 'inherit', fontFamily: 'inherit' }
const menuItem = (on) => ({ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: 'none', borderRadius: 8, padding: '9px 10px', fontSize: 14.5, cursor: 'pointer', textAlign: 'left', background: on ? 'rgba(255,255,255,0.06)' : 'transparent', color: on ? C.text : '#b3aea6', fontWeight: on ? 600 : 400 })
