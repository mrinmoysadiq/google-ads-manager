import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import api from '../../../utils/api'
import { fmtDate } from '../../../utils/dates'

/*
  Column layout for the change-log / action-item sheets and their drawers (Meta + Google).
  Server: /api/sheet-columns — one shared layout per module ('meta' | 'google') + sheet ('changes' | 'actions').
  Each column: { id, key, label, type ('builtin' | text | longtext | number | date | select | check), options, width,
                 hidden (sheet), hidden_form (drawer), is_builtin, locked }.
  Custom values live in row.custom_fields (JSON) under the column key (cf_<n>).
*/

export const CUSTOM_TYPES = [
  { value: 'text', label: 'Text' },
  { value: 'longtext', label: 'Long text' },
  { value: 'number', label: 'Number' },
  { value: 'date', label: 'Date' },
  { value: 'select', label: 'Dropdown' },
  { value: 'check', label: 'Checkbox' },
]

// One cache per sheet, shared by the sheet, the drawer and the manager so they stay in step.
const stores = new Map()
function storeFor(module, sheet) {
  const id = `${module}:${sheet}`
  if (!stores.has(id)) stores.set(id, { cols: null, listeners: new Set(), pending: null })
  return stores.get(id)
}
function publish(store, cols) { store.cols = cols; store.listeners.forEach(fn => fn(cols)) }

export function useSheetColumns(module, sheet) {
  const store = storeFor(module, sheet)
  const [cols, setCols] = useState(store.cols)

  useEffect(() => {
    store.listeners.add(setCols)
    if (!store.cols && !store.pending) {
      store.pending = api.get('/sheet-columns', { params: { module, sheet } })
        .then(r => publish(store, r.data))
        .catch(() => { /* sheet falls back to the default columns */ })
        .finally(() => { store.pending = null })
    }
    if (store.cols) setCols(store.cols)
    return () => { store.listeners.delete(setCols) }
  }, [store, module, sheet])

  const run = useCallback(async (req, optimistic) => {
    const before = store.cols
    if (optimistic && before) publish(store, optimistic(before))
    try { publish(store, (await req()).data) }
    catch (err) {
      if (before) publish(store, before)
      toast.error(err?.response?.data?.error || 'Could not save the column')
      throw err
    }
  }, [store])

  const update = useCallback((id, patch) => run(
    () => api.patch(`/sheet-columns/${id}`, patch),
    list => list.map(c => c.id === id ? { ...c, ...patch } : c),
  ), [run])
  const add = useCallback(data => run(() => api.post('/sheet-columns', { module, sheet, ...data })), [run, module, sheet])
  const remove = useCallback(id => run(() => api.delete(`/sheet-columns/${id}`), list => list.filter(c => c.id !== id)), [run])
  const reorder = useCallback(ids => run(
    () => api.post('/sheet-columns/reorder', { module, sheet, ids }),
    list => ids.map(id => list.find(c => c.id === id)).filter(Boolean),
  ), [run, module, sheet])
  const resize = useCallback((key, width) => {
    const col = store.cols?.find(c => c.key === key)
    if (col) update(col.id, { width }).catch(() => {})
  }, [store, update])

  // Move columns by key, as dragged in the sheet: only the visible ones are passed, hidden ones keep their slots.
  const reorderKeys = useCallback(keys => {
    const list = store.cols
    if (!list) return
    const pos = new Map(keys.map((k, i) => [k, i]))
    const shown = list.filter(c => pos.has(c.key)).sort((a, b) => pos.get(a.key) - pos.get(b.key))
    let n = 0
    reorder(list.map(c => (pos.has(c.key) ? shown[n++] : c).id)).catch(() => {})
  }, [store, reorder])

  return { cols, update, add, remove, reorder, reorderKeys, resize }
}

// ── values ──────────────────────────────────────────────────────────────────
export function customOf(row) {
  const v = row?.custom_fields
  if (!v) return {}
  if (typeof v === 'object') return v
  try { return JSON.parse(v) || {} } catch { return {} }
}
// Rows with their custom values flattened in, so the grid can read row[cf_n].
export const withCustom = rows => rows.map(r => r.custom_fields ? { ...r, ...customOf(r) } : r)
// Patch for one custom cell (keeps the other custom values for the optimistic update).
export const customPatch = (row, key, value) => ({ custom_fields: { ...customOf(row), [key]: value } })

// ── sheet columns ───────────────────────────────────────────────────────────
const DEFAULT_W = { text: 180, longtext: 260, number: 120, date: 130, select: 170, check: 100 }
const HUES = ['#529cca', '#529cca', '#529e72', '#ca9849', '#d15796', '#9d68d3', '#529e72', '#c77d48']
const hue = (s = '') => HUES[[...s].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) >>> 0, 7) % HUES.length]

export function OptionTag({ value }) {
  const c = hue(value)
  return (
    <span style={tagStyle(c, { maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' })}>{value}</span>
  )
}

function customSheetCol(col) {
  const base = { key: col.key, label: col.label, width: col.width || DEFAULT_W[col.type] || 180, custom: true }
  switch (col.type) {
    case 'number': return { ...base, type: 'text', numeric: true, render: r => <span style={{ fontVariantNumeric: 'tabular-nums' }}>{r[col.key]}</span> }
    case 'date': return { ...base, type: 'date', render: r => <span style={{ color: '#a6a5a1' }}>{fmtDate(r[col.key])}</span> }
    case 'select': return { ...base, type: 'select', options: (col.options || []).map(v => ({ value: v, label: v })), render: r => <OptionTag value={r[col.key]} /> }
    case 'check': return { ...base, type: 'check' }
    case 'longtext': return { ...base, type: 'longtext' }
    default: return { ...base, type: 'text' }
  }
}

/*
  Grid columns from the saved layout. `defs` are the built-in column definitions (render, type…) keyed by `key`;
  a def with `defaultHidden` is left out until the layout loads. `lead` columns (e.g. the done tick) always come first.
  The first laid-out column is pinned.
*/
export function layoutColumns(defs, cols, lead = []) {
  let out
  if (!cols) out = defs.filter(d => !d.defaultHidden)
  else {
    const byKey = Object.fromEntries(defs.map(d => [d.key, d]))
    out = []
    cols.forEach(c => {
      if (c.hidden) return
      if (c.is_builtin) {
        const d = byKey[c.key]
        if (d) out.push({ ...d, label: c.label || d.label, width: c.width || d.width })
      } else out.push(customSheetCol(c))
    })
  }
  out = out.map((c, i) => ({ ...c, sticky: i === 0 }))
  return [...lead, ...out]
}

// ── forms ───────────────────────────────────────────────────────────────────
// Helpers for a drawer: label(key, fallback), shows(key), and the custom columns to render.
// `defaultHidden`: keys hidden in the form until the layout has loaded.
export function formLayout(cols, defaultHidden = []) {
  const byKey = Object.fromEntries((cols || []).map(c => [c.key, c]))
  return {
    // A drawer keeps its own wording for a built-in field until someone renames the column.
    label: (key, fallback) => { const c = byKey[key]; return c && c.label !== c.default_label ? c.label : fallback },
    shows: key => byKey[key] ? (!byKey[key].hidden_form || byKey[key].locked) : !defaultHidden.includes(key),
    custom: (cols || []).filter(c => !c.is_builtin && !c.hidden_form),
  }
}
