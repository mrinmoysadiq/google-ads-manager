import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { useColumnDrag } from '../../../hooks/useColumnDrag'
import { C } from './fbUi'
import { fmtDate } from '../../../utils/dates'
import NameCombo from './NameCombo'
import DateInput from '../../../components/DateInput'

/*
  Spreadsheet-style grid.
  columns: [{ key, label, width, type: 'text' | 'longtext' | 'date' | 'select' | 'check' | 'combo', options?: [{value,label,color}],
              render?: row => node, editable?: bool (default true), sticky?: bool, placeholder?,
              suggest?: row => [{ value, hint? }], onForget?: (row, value) => void   ← 'combo': free text with a pick list }]
  rows: objects with `id`. A row with `__draft: true` is the "new row" line.
  groupBy?: row => { key, label, sub? } — section rows (e.g. one per day) while no column sort is on.
  onChange(row, key, value)  — commit one cell
  onExpand(row)              — open the full record
  onResize?(key, width)      — drag a header's right edge to resize; called once on release
  onReorder?(keys)           — drag a header onto another to move the column; gets the new key order (lead columns stay put)
  onAddColumn?()             — shows a "+" header cell at the end
  numeric: true on a column  — only numbers are accepted
  Keys: arrows / Tab move · Enter or typing edits · Enter commits (Shift+Enter = new line) · Esc cancels · Delete clears ·
        Space toggles a tick box · ⌘C / ⌘V copy and paste a cell.
*/

const LINE = 'rgba(255,255,255,0.075)'
const GUTTER = 44
const BG = '#191919'
const HEAD_BG = '#191919'
const HOVER = '#202020'
const EDIT_BG = '#252525'
const DRAFT_BG = '#191919'
const WRAP = new Set(['longtext', 'text', 'combo'])

const textOf = (col, row) => {
  const v = row[col.key]
  if (v == null || v === '') return ''
  if (col.type === 'date') return fmtDate(v)
  if (col.type === 'select') return col.options?.find(o => o.value === v)?.label ?? String(v)
  if (col.type === 'check') return v ? 'TRUE' : 'FALSE'
  return String(v)
}

const clamp = n => ({ display: '-webkit-box', WebkitLineClamp: n, WebkitBoxOrient: 'vertical', overflow: 'hidden' })

function Check({ on, onToggle }) {
  return (
    <button type="button" onClick={e => { e.stopPropagation(); onToggle() }} aria-pressed={!!on} aria-label={on ? 'Done' : 'Mark done'}
      style={{ width: 20, height: 20, borderRadius: 6, padding: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', transition: 'all .12s',
        border: `1.5px solid ${on ? '#529e72' : 'rgba(255,255,255,0.168)'}`, background: on ? '#529e72' : 'transparent', color: '#ffffff' }}>
      {on && <svg width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3.5}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>}
    </button>
  )
}

function Editor({ col, row, initial, onCommit, onCancel }) {
  const [val, setVal] = useState(initial ?? '')
  const ref = useRef(null)
  const done = useRef(false)
  const finish = (v, dir) => { if (done.current) return; done.current = true; onCommit(v, dir) }
  const cancel = () => { done.current = true; onCancel() }
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.focus()
    if (el.tagName === 'TEXTAREA') { el.setSelectionRange(el.value.length, el.value.length); autosize(el) }
    if (col.type === 'select' || col.type === 'date') { try { el.showPicker?.() } catch { /* not supported */ } }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const autosize = el => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px' }
  const common = {
    ref,
    onBlur: () => finish(val, null),
    onKeyDown: e => {
      e.stopPropagation()
      if (e.key === 'Escape') { e.preventDefault(); cancel() }
      else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); finish(val, 'down') }
      else if (e.key === 'Tab') { e.preventDefault(); finish(val, e.shiftKey ? 'left' : 'right') }
    },
    style: { width: '100%', boxSizing: 'border-box', background: 'transparent', color: C.text, border: 'none', outline: 'none', font: 'inherit', fontSize: 14, lineHeight: 1.5, padding: 0, colorScheme: 'dark' },
  }
  if (col.type === 'combo') {
    return <NameCombo inputRef={ref} value={val} onChange={setVal} options={col.suggest?.(row) || []} defaultOpen
      onPick={v => { setVal(v); finish(v, 'down') }} onForget={col.onForget ? v => col.onForget(row, v) : undefined}
      emptyLabel={col.emptyLabel?.(row)} onKeyDown={common.onKeyDown} onBlur={common.onBlur} style={common.style} />
  }
  if (col.type === 'select') {
    return (
      <select {...common} value={val} onChange={e => { setVal(e.target.value); finish(e.target.value, null) }} style={{ ...common.style, background: EDIT_BG, padding: '2px 0', cursor: 'pointer' }}>
        <option value="">—</option>
        {col.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    )
  }
  if (col.type === 'date') return <DateInput {...common} autoOpen placeholder="" value={val} onChange={e => { setVal(e.target.value); finish(e.target.value, null) }} />
  return <textarea {...common} rows={1} value={val} onChange={e => { setVal(e.target.value); autosize(e.target) }} style={{ ...common.style, resize: 'none', overflow: 'hidden', display: 'block' }} />
}

export default function SheetGrid({ columns: columnsIn, rows, onChange, onExpand, onResize, onReorder, onAddColumn, rowStyle, groupBy, maxHeight = 'calc(100vh - 330px)', emptyHint }) {
  const [liveW, setLiveW] = useState({}) // widths while a header edge is being dragged
  const columns = useMemo(() => columnsIn.map(c => liveW[c.key] ? { ...c, width: liveW[c.key] } : c), [columnsIn, liveW])
  const [sel, setSel] = useState(null) // { id, key }
  const [edit, setEdit] = useState(null) // { id, key, initial }
  const [sort, setSort] = useState(null) // { key, dir }
  const [hoverRow, setHoverRow] = useState(null)
  const wrapRef = useRef(null)

  const view = useMemo(() => {
    if (!sort) return rows
    const col = columns.find(c => c.key === sort.key)
    const drafts = rows.filter(r => r.__draft)
    const rest = rows.filter(r => !r.__draft).slice().sort((a, b) => {
      const x = col.type === 'select' ? (col.options.findIndex(o => o.value === a[col.key])) : (a[col.key] ?? '')
      const y = col.type === 'select' ? (col.options.findIndex(o => o.value === b[col.key])) : (b[col.key] ?? '')
      if (x === y) return 0
      if (x === '' || x === -1) return 1
      if (y === '' || y === -1) return -1
      return (x > y ? 1 : -1) * (sort.dir === 'asc' ? 1 : -1)
    })
    return [...drafts, ...rest]
  }, [rows, columns, sort])

  // Section headers (one per day, say) — only in the natural order.
  const groups = useMemo(() => {
    if (!groupBy || sort) return null
    const out = new Map()
    let prev = null
    view.forEach(r => {
      if (r.__draft) return
      const g = groupBy(r)
      if (!g) return
      if (g.key !== prev) { out.set(r.id, { ...g, count: 0 }); prev = g.key }
      ;[...out.values()].pop().count++
    })
    return out
  }, [groupBy, sort, view])

  const pos = useMemo(() => {
    if (!sel) return null
    const r = view.findIndex(x => x.id === sel.id)
    const c = columns.findIndex(x => x.key === sel.key)
    return r < 0 || c < 0 ? null : { r, c }
  }, [sel, view, columns])

  const canEdit = (col, row) => col.editable !== false && !(row.__locked && col.type !== 'check')

  function move(dr, dc) {
    if (!pos) { if (view[0]) setSel({ id: view[0].id, key: columns[0].key }); return }
    const r = Math.max(0, Math.min(view.length - 1, pos.r + dr))
    const c = Math.max(0, Math.min(columns.length - 1, pos.c + dc))
    setSel({ id: view[r].id, key: columns[c].key })
    requestAnimationFrame(() => wrapRef.current?.querySelector(`[data-cell="${view[r].id}:${columns[c].key}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }))
  }

  function startEdit(row, col, initial) {
    if (!canEdit(col, row)) return
    if (col.type === 'check') { onChange(row, col.key, !row[col.key]); return }
    setSel({ id: row.id, key: col.key })
    setEdit({ id: row.id, key: col.key, initial: initial !== undefined ? initial : (row[col.key] ?? '') })
  }

  function commit(row, col, val, dir) {
    if (dir) wrapRef.current?.focus({ preventScroll: true }) // keep the keyboard on the grid so the next keystroke isn't lost
    setEdit(null)
    const before = row[col.key] ?? ''
    const next = typeof val === 'string' && col.type !== 'longtext' ? val.trim() : val
    if (col.numeric && next !== '' && next != null && !Number.isFinite(Number(next))) return
    if (String(next ?? '') !== String(before)) onChange(row, col.key, next === '' ? null : next)
    if (dir === 'down') move(1, 0)
    else if (dir === 'right') move(0, 1)
    else if (dir === 'left') move(0, -1)
  }

  function onKeyDown(e) {
    if (edit) return
    const row = pos && view[pos.r]
    const col = pos && columns[pos.c]
    const meta = e.metaKey || e.ctrlKey
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1, 0) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1, 0) }
    else if (e.key === 'ArrowRight' || (e.key === 'Tab' && !e.shiftKey)) { e.preventDefault(); move(0, 1) }
    else if (e.key === 'ArrowLeft' || (e.key === 'Tab' && e.shiftKey)) { e.preventDefault(); move(0, -1) }
    else if (!row) return
    else if (e.key === 'Escape') setSel(null)
    else if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); e.shiftKey && onExpand ? onExpand(row) : startEdit(row, col) }
    else if (e.key === ' ' && col.type === 'check') { e.preventDefault(); startEdit(row, col) }
    else if ((e.key === 'Backspace' || e.key === 'Delete') && canEdit(col, row) && col.type !== 'check') { e.preventDefault(); if (row[col.key] != null && row[col.key] !== '') onChange(row, col.key, null) }
    else if (meta && e.key === 'c') { e.preventDefault(); navigator.clipboard?.writeText(textOf(col, row)).catch(() => {}) }
    else if (!meta && !e.altKey && e.key.length === 1 && WRAP.has(col.type)) { e.preventDefault(); startEdit(row, col, e.key) }
  }

  function onPaste(e) {
    if (edit || !pos) return
    const row = view[pos.r], col = columns[pos.c]
    if (!canEdit(col, row) || col.type === 'check') return
    let text = e.clipboardData.getData('text/plain')
    if (!text) return
    e.preventDefault()
    text = col.type === 'longtext' ? text.replace(/\s+$/, '') : text.trim()
    if (col.type === 'select') {
      const opt = col.options.find(o => o.label.toLowerCase() === text.toLowerCase() || o.value === text)
      if (!opt) return
      text = opt.value
    }
    if (col.type === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(text)) return
    if (col.numeric && !Number.isFinite(Number(text))) return
    onChange(row, col.key, text)
  }

  // Drop the selection when clicking outside the grid (a name pick list counts as inside).
  useEffect(() => {
    const onDown = e => { if (wrapRef.current && !wrapRef.current.contains(e.target) && !e.target.closest?.('[data-combo-list]')) setSel(null) }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])

  const stickyLeft = []
  let acc = GUTTER
  columns.forEach(c => { stickyLeft.push(c.sticky ? acc : null); if (c.sticky) acc += c.width })
  const lastSticky = columns.reduce((n, c, i) => c.sticky ? i : n, -1)
  const ADD_W = onAddColumn ? 48 : 0
  // Lead columns (tick boxes etc., keys starting with __) stay where they are.
  const fixedKeys = columns.filter(c => c.key.startsWith('__')).map(c => c.key)
  const movableKeys = columns.map(c => c.key).filter(k => !fixedKeys.includes(k))
  const colDrag = useColumnDrag({ keys: movableKeys, onMove: onReorder || (() => {}), fixed: fixedKeys, enabled: !!onReorder, color: C.accent })
  const totalWidth = GUTTER + columns.reduce((n, c) => n + c.width, 0) + ADD_W

  function startResize(e, col) {
    e.preventDefault(); e.stopPropagation()
    const x0 = e.clientX, w0 = col.width
    let w = w0
    const onMove = ev => { w = Math.max(70, Math.min(800, Math.round(w0 + ev.clientX - x0))); setLiveW(p => ({ ...p, [col.key]: w })) }
    const onUp = () => {
      window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp)
      document.body.style.cursor = ''
      if (w !== w0) onResize?.(col.key, w)
      setLiveW(p => { const n = { ...p }; delete n[col.key]; return n })
    }
    document.body.style.cursor = 'col-resize'
    window.addEventListener('mousemove', onMove); window.addEventListener('mouseup', onUp)
  }

  const headCell = (extra = {}) => ({
    position: 'sticky', top: 0, zIndex: 2, background: HEAD_BG, borderBottom: `1px solid ${LINE}`, padding: '0 14px', height: 40,
    textAlign: 'left', color: '#a6a5a1', fontSize: 13, fontWeight: 400,
    whiteSpace: 'nowrap', userSelect: 'none', boxSizing: 'border-box', ...extra,
  })
  const edgeShadow = i => i === lastSticky ? { boxShadow: '1px 0 0 rgba(255,255,255,0.095)' } : {}

  return (
    <div ref={wrapRef} tabIndex={0} onKeyDown={onKeyDown} onPaste={onPaste}
      style={{ border: `1px solid rgba(255,255,255,0.066)`, borderRadius: 8, overflow: 'auto', maxHeight, background: BG, outline: 'none',
        boxShadow: 'none' }}>
      <table style={{ borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed', width: totalWidth, minWidth: '100%' }}>
        <colgroup>
          <col style={{ width: GUTTER }} />
          {columns.map(c => <col key={c.key} style={{ width: c.width }} />)}
          {onAddColumn && <col style={{ width: ADD_W }} />}
        </colgroup>
        <thead>
          <tr>
            <th style={headCell({ left: 0, zIndex: 4, padding: 0 })} />
            {columns.map((c, i) => {
              const s = sort?.key === c.key ? sort.dir : null
              return (
                <th key={c.key} onClick={() => setSort(p => p?.key !== c.key ? { key: c.key, dir: 'asc' } : p.dir === 'asc' ? { key: c.key, dir: 'desc' } : null)}
                  {...colDrag.props(c.key)}
                  title={onReorder && !fixedKeys.includes(c.key) ? 'Click to sort · drag to move' : s ? 'Click to change the sort' : 'Click to sort'}
                  style={headCell({ cursor: 'pointer', ...(c.sticky ? { left: stickyLeft[i], zIndex: 3, ...edgeShadow(i) } : {}), color: s ? C.accentText : '#8b8a86', textAlign: c.type === 'check' ? 'center' : 'left', ...colDrag.style(c.key) })}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    {c.label}
                    {s && <svg width="10" height="10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3} style={{ transform: s === 'asc' ? 'rotate(180deg)' : 'none' }}><path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" /></svg>}
                  </span>
                  {onResize && c.type !== 'check' && (
                    <span className="sg-resize" onMouseDown={e => startResize(e, c)} onClick={e => e.stopPropagation()} title="Drag to resize"
                      style={{ position: 'absolute', top: 0, right: -3, width: 7, height: '100%', cursor: 'col-resize', zIndex: 5 }} />
                  )}
                </th>
              )
            })}
            {onAddColumn && (
              <th style={headCell({ padding: 0, textAlign: 'center' })}>
                <button onClick={onAddColumn} title="Add or arrange columns" aria-label="Add column"
                  style={{ width: 28, height: 26, borderRadius: 7, border: `1px solid ${C.borderStrong}`, background: 'transparent', color: C.muted, cursor: 'pointer', fontSize: 16, lineHeight: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>+</button>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {view.map((row, ri) => {
            const draft = row.__draft
            const extra = rowStyle?.(row) || {}
            const hovered = hoverRow === row.id
            const rowBg = draft ? DRAFT_BG : hovered ? HOVER : BG
            const group = groups?.get(row.id)
            return (
              <Fragment key={row.id}>
                {group && (
                  <tr>
                    <td colSpan={columns.length + 1 + (onAddColumn ? 1 : 0)} style={{ padding: 0, background: BG, borderBottom: `1px solid ${LINE}` }}>
                      <div style={{ position: 'sticky', left: 0, display: 'inline-flex', alignItems: 'baseline', gap: 10, padding: '16px 16px 8px 18px' }}>
                        <span style={{ color: C.text, fontSize: 13, fontWeight: 650, letterSpacing: '-0.005em' }}>{group.label}</span>
                        {group.sub && <span style={{ color: C.faint, fontSize: 13 }}>{group.sub}</span>}
                        <span style={{ color: '#8b8a86', fontSize: 13, background: 'rgba(255,255,255,0.047)', borderRadius: 999, padding: '1px 8px' }}>{group.count}</span>
                      </div>
                    </td>
                  </tr>
                )}
                <tr onMouseEnter={() => setHoverRow(row.id)} onMouseLeave={() => setHoverRow(h => h === row.id ? null : h)}>
                  <td style={{ position: 'sticky', left: 0, zIndex: 1, background: rowBg, borderBottom: `1px solid ${draft ? 'rgba(35,131,226,0.25)' : LINE}`, textAlign: 'center', verticalAlign: 'top', padding: '12px 0', color: C.faint, fontSize: 12.5,
                    ...(draft ? { boxShadow: `inset 2px 0 0 ${C.accent}` } : {}) }}>
                    {draft ? <span style={{ color: C.accentText, fontSize: 17, lineHeight: '20px' }}>+</span>
                      : hovered && onExpand
                        ? <button onClick={() => onExpand(row)} title="Open (⇧Enter)" aria-label="Open row"
                            style={{ border: `1px solid ${C.borderStrong}`, background: '#252525', color: C.text, borderRadius: 6, width: 26, height: 22, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                            <svg width="11" height="11" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.4}><path strokeLinecap="round" strokeLinejoin="round" d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" /></svg>
                          </button>
                        : <span style={{ lineHeight: '22px', fontVariantNumeric: 'tabular-nums' }}>{ri + (view[0]?.__draft ? 0 : 1)}</span>}
                  </td>
                  {columns.map((col, ci) => {
                    const isSel = sel?.id === row.id && sel?.key === col.key
                    const isEdit = edit?.id === row.id && edit?.key === col.key
                    const v = row[col.key]
                    const empty = v == null || v === ''
                    const full = textOf(col, row)
                    let content
                    if (isEdit) content = <Editor col={col} row={row} initial={edit.initial} onCommit={(val, dir) => commit(row, col, val, dir)} onCancel={() => { wrapRef.current?.focus({ preventScroll: true }); setEdit(null) }} />
                    else if (col.type === 'check') content = draft ? null : <Check on={v} onToggle={() => { setSel({ id: row.id, key: col.key }); onChange(row, col.key, !v) }} />
                    else if (col.render && !empty) content = col.render(row)
                    else if (empty) content = <span style={{ color: draft ? '#8b8a86' : 'transparent' }}>{draft ? (col.placeholder || '') : '·'}</span>
                    else if (WRAP.has(col.type) && !isSel) content = <span style={clamp(col.type === 'longtext' ? 2 : 3)}>{full}</span>
                    else content = full
                    return (
                      <td key={col.key} data-cell={`${row.id}:${col.key}`} title={!isEdit && WRAP.has(col.type) && full.length > 28 ? full : undefined}
                        onMouseDown={() => { if (!isEdit) setSel({ id: row.id, key: col.key }) }}
                        onDoubleClick={() => startEdit(row, col)}
                        onClick={() => { if (isSel && !isEdit && (col.type === 'select' || col.type === 'date' || col.type === 'combo' || draft)) startEdit(row, col) }}
                        style={{
                          ...(col.sticky ? { position: 'sticky', left: stickyLeft[ci], zIndex: 1, ...edgeShadow(ci) } : {}),
                          background: isEdit ? EDIT_BG : rowBg,
                          borderBottom: `1px solid ${draft ? 'rgba(35,131,226,0.25)' : LINE}`,
                          padding: '12px 14px', verticalAlign: 'top', fontSize: 14, lineHeight: 1.5, color: C.text,
                          whiteSpace: WRAP.has(col.type) ? 'pre-wrap' : 'nowrap', wordBreak: 'break-word', overflow: 'hidden', textOverflow: 'ellipsis',
                          cursor: canEdit(col, row) ? 'cell' : 'default', transition: 'background .08s',
                          ...(isSel ? { boxShadow: `inset 0 0 0 1.5px ${C.accent}, inset 0 0 0 4px rgba(35,131,226,0.15)` } : {}),
                          ...(col.type === 'check' ? { textAlign: 'center', paddingTop: 13 } : {}),
                          ...extra,
                        }}>
                        {content}
                      </td>
                    )
                  })}
                  {onAddColumn && <td style={{ background: rowBg, borderBottom: `1px solid ${LINE}` }} />}
                </tr>
              </Fragment>
            )
          })}
        </tbody>
      </table>
      {view.filter(r => !r.__draft).length === 0 && emptyHint && (
        <p style={{ color: C.muted, fontSize: 14, padding: '28px 18px', margin: 0, position: 'sticky', left: 0 }}>{emptyHint}</p>
      )}
    </div>
  )
}
