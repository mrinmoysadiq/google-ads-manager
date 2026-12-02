import { useEffect, useMemo, useRef, useState } from 'react'
import { C } from './fbUi'
import { fmtDate } from '../../../utils/dates'
import NameCombo from './NameCombo'

/*
  Spreadsheet-style grid.
  columns: [{ key, label, width, type: 'text' | 'longtext' | 'date' | 'select' | 'check' | 'combo', options?: [{value,label,color}],
              render?: row => node, editable?: bool (default true), sticky?: bool, placeholder?,
              suggest?: row => [{ value, hint? }], onForget?: (row, value) => void   ← 'combo': free text with a pick list }]
  rows: objects with `id`. A row with `__draft: true` is the "new row" line.
  onChange(row, key, value)  — commit one cell
  onExpand(row)              — open the full record
  Keys: arrows / Tab move · Enter or typing edits · Enter commits (Shift+Enter = new line) · Esc cancels · Delete clears ·
        Space toggles a tick box · ⌘C / ⌘V copy and paste a cell.
*/

const GRID = 'rgba(255,255,255,0.06)'
const VGRID = 'rgba(255,255,255,0.035)'
const GUTTER = 44
const BG = '#1c1c1c'
const HOVER = '#222'
const EDIT_BG = '#262626'

const TYPE_ICON = {
  text: 'M4 7V5h16v2M9 19h6M12 5v14',
  combo: 'M4 7V5h16v2M9 19h6M12 5v14',
  longtext: 'M4 6h16M4 12h16M4 18h10',
  select: 'M8 10l4 4 4-4',
  date: 'M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 011 1v13a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1z',
  check: 'M5 13l4 4L19 7',
}

const textOf = (col, row) => {
  const v = row[col.key]
  if (v == null || v === '') return ''
  if (col.type === 'date') return fmtDate(v)
  if (col.type === 'select') return col.options?.find(o => o.value === v)?.label ?? String(v)
  if (col.type === 'check') return v ? 'TRUE' : 'FALSE'
  return String(v)
}

function Check({ on, onToggle }) {
  return (
    <button type="button" onClick={e => { e.stopPropagation(); onToggle() }} aria-pressed={!!on} aria-label={on ? 'Done' : 'Mark done'}
      style={{ width: 20, height: 20, borderRadius: 5, padding: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        border: `2px solid ${on ? '#22c55e' : 'rgba(255,255,255,0.3)'}`, background: on ? '#22c55e' : 'transparent', color: '#0b0b0b' }}>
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
    style: { width: '100%', boxSizing: 'border-box', background: EDIT_BG, color: C.text, border: 'none', outline: 'none', font: 'inherit', fontSize: 14, lineHeight: 1.5, padding: 0, colorScheme: 'dark' },
  }
  if (col.type === 'combo') {
    return <NameCombo inputRef={ref} value={val} onChange={setVal} options={col.suggest?.(row) || []}
      onPick={v => { setVal(v); finish(v, 'down') }} onForget={col.onForget ? v => col.onForget(row, v) : undefined}
      onKeyDown={common.onKeyDown} onBlur={common.onBlur} style={common.style} />
  }
  if (col.type === 'select') {
    return (
      <select {...common} value={val} onChange={e => { setVal(e.target.value); finish(e.target.value, null) }} style={{ ...common.style, padding: '2px 0', cursor: 'pointer' }}>
        <option value="">—</option>
        {col.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    )
  }
  if (col.type === 'date') return <input type="date" {...common} value={val} onChange={e => setVal(e.target.value)} />
  return <textarea {...common} rows={1} value={val} onChange={e => { setVal(e.target.value); autosize(e.target) }} style={{ ...common.style, resize: 'none', overflow: 'hidden', display: 'block' }} />
}

export default function SheetGrid({ columns, rows, onChange, onExpand, rowStyle, maxHeight = 'calc(100vh - 300px)', emptyHint }) {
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

  const editableCols = columns
  const pos = useMemo(() => {
    if (!sel) return null
    const r = view.findIndex(x => x.id === sel.id)
    const c = editableCols.findIndex(x => x.key === sel.key)
    return r < 0 || c < 0 ? null : { r, c }
  }, [sel, view, editableCols])

  const canEdit = (col, row) => col.editable !== false && !(row.__locked && col.type !== 'check')

  function move(dr, dc) {
    if (!pos) { if (view[0]) setSel({ id: view[0].id, key: editableCols[0].key }); return }
    const r = Math.max(0, Math.min(view.length - 1, pos.r + dr))
    const c = Math.max(0, Math.min(editableCols.length - 1, pos.c + dc))
    setSel({ id: view[r].id, key: editableCols[c].key })
    requestAnimationFrame(() => wrapRef.current?.querySelector(`[data-cell="${view[r].id}:${editableCols[c].key}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }))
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
    if (String(next ?? '') !== String(before)) onChange(row, col.key, next === '' ? null : next)
    if (dir === 'down') move(1, 0)
    else if (dir === 'right') move(0, 1)
    else if (dir === 'left') move(0, -1)
  }

  function onKeyDown(e) {
    if (edit) return
    const row = pos && view[pos.r]
    const col = pos && editableCols[pos.c]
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
    else if (!meta && !e.altKey && e.key.length === 1 && (col.type === 'text' || col.type === 'longtext' || col.type === 'combo')) { e.preventDefault(); startEdit(row, col, e.key) }
  }

  function onPaste(e) {
    if (edit || !pos) return
    const row = view[pos.r], col = editableCols[pos.c]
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
    onChange(row, col.key, text)
  }

  // Close selection when clicking outside the grid
  useEffect(() => {
    const onDown = e => { if (wrapRef.current && !wrapRef.current.contains(e.target) && !e.target.closest?.('[data-combo-list]')) setSel(null) }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [])

  const stickyLeft = []
  let acc = GUTTER
  columns.forEach(c => { stickyLeft.push(c.sticky ? acc : null); if (c.sticky) acc += c.width })
  const totalWidth = GUTTER + columns.reduce((n, c) => n + c.width, 0)

  const headCell = (extra = {}) => ({ position: 'sticky', top: 0, zIndex: 2, background: '#202020', borderBottom: `1px solid ${C.borderStrong}`, borderRight: `1px solid ${VGRID}`, padding: '0 14px', height: 38, textAlign: 'left', color: C.muted, fontSize: 13, fontWeight: 500, whiteSpace: 'nowrap', userSelect: 'none', boxSizing: 'border-box', ...extra })

  return (
    <div ref={wrapRef} tabIndex={0} onKeyDown={onKeyDown} onPaste={onPaste}
      style={{ border: `1px solid ${C.border}`, borderRadius: 12, overflow: 'auto', maxHeight, background: BG, outline: 'none', boxShadow: '0 1px 0 rgba(255,255,255,0.03) inset, 0 8px 24px rgba(0,0,0,0.18)' }}>
      <table style={{ borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed', width: totalWidth, minWidth: '100%' }}>
        <colgroup>
          <col style={{ width: GUTTER }} />
          {columns.map(c => <col key={c.key} style={{ width: c.width }} />)}
        </colgroup>
        <thead>
          <tr>
            <th style={headCell({ left: 0, zIndex: 4, padding: 0 })} />
            {columns.map((c, i) => {
              const s = sort?.key === c.key ? sort.dir : null
              return (
                <th key={c.key} onClick={() => setSort(p => p?.key !== c.key ? { key: c.key, dir: 'asc' } : p.dir === 'asc' ? { key: c.key, dir: 'desc' } : null)}
                  title="Click to sort"
                  style={headCell({ cursor: 'pointer', ...(c.sticky ? { left: stickyLeft[i], zIndex: 3 } : {}), color: s ? C.text : C.muted })}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                    {TYPE_ICON[c.type] && c.type !== 'check' && <svg width="13" height="13" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} style={{ opacity: 0.55, flexShrink: 0 }}><path strokeLinecap="round" strokeLinejoin="round" d={TYPE_ICON[c.type]} /></svg>}
                    {c.label}
                    {s && <svg width="11" height="11" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} style={{ transform: s === 'asc' ? 'rotate(180deg)' : 'none' }}><path strokeLinecap="round" strokeLinejoin="round" d="M6 9l6 6 6-6" /></svg>}
                  </span>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {view.map((row, ri) => {
            const draft = row.__draft
            const extra = rowStyle?.(row) || {}
            const rowBg = hoverRow === row.id ? HOVER : BG
            return (
              <tr key={row.id} onMouseEnter={() => setHoverRow(row.id)} onMouseLeave={() => setHoverRow(h => h === row.id ? null : h)}>
                <td style={{ position: 'sticky', left: 0, zIndex: 1, background: draft ? '#1f1f26' : rowBg, borderBottom: `1px solid ${draft ? C.borderStrong : GRID}`, borderRight: `1px solid ${VGRID}`, textAlign: 'center', verticalAlign: 'top', padding: '10px 0', color: C.faint, fontSize: 12 }}>
                  {draft ? <span style={{ color: C.accentText, fontSize: 17, lineHeight: '20px' }}>+</span>
                    : hoverRow === row.id && onExpand
                      ? <button onClick={() => onExpand(row)} title="Open (⇧Enter)" aria-label="Open row"
                          style={{ border: 'none', background: 'rgba(255,255,255,0.08)', color: C.text, borderRadius: 5, width: 26, height: 22, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                          <svg width="12" height="12" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}><path strokeLinecap="round" strokeLinejoin="round" d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" /></svg>
                        </button>
                      : <span style={{ lineHeight: '22px' }}>{ri + (view[0]?.__draft ? 0 : 1)}</span>}
                </td>
                {columns.map((col, ci) => {
                  const isSel = sel?.id === row.id && sel?.key === col.key
                  const isEdit = edit?.id === row.id && edit?.key === col.key
                  const v = row[col.key]
                  const empty = v == null || v === ''
                  let content
                  if (isEdit) content = <Editor col={col} row={row} initial={edit.initial} onCommit={(val, dir) => commit(row, col, val, dir)} onCancel={() => { wrapRef.current?.focus({ preventScroll: true }); setEdit(null) }} />
                  else if (col.type === 'check') content = draft ? null : <Check on={v} onToggle={() => { setSel({ id: row.id, key: col.key }); onChange(row, col.key, !v) }} />
                  else if (col.render && !empty) content = col.render(row)
                  else if (empty) content = <span style={{ color: draft ? C.faint : 'transparent' }}>{draft ? (col.placeholder || '') : '·'}</span>
                  else if (col.type === 'longtext' && !isSel) content = <span style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{textOf(col, row)}</span>
                  else content = textOf(col, row)
                  return (
                    <td key={col.key} data-cell={`${row.id}:${col.key}`}
                      onMouseDown={() => { if (!isEdit) setSel({ id: row.id, key: col.key }) }}
                      onDoubleClick={() => startEdit(row, col)}
                      onClick={() => { if (isSel && !isEdit && (col.type === 'select' || col.type === 'date' || col.type === 'combo' || draft)) startEdit(row, col) }}
                      style={{
                        ...(col.sticky ? { position: 'sticky', left: stickyLeft[ci], zIndex: 1 } : {}),
                        background: isEdit ? EDIT_BG : draft ? '#1f1f26' : rowBg,
                        borderBottom: `1px solid ${draft ? C.borderStrong : GRID}`, borderRight: `1px solid ${VGRID}`,
                        padding: '10px 14px', verticalAlign: 'top', fontSize: 14, lineHeight: 1.5, color: C.text,
                        whiteSpace: col.type === 'longtext' ? 'pre-wrap' : 'nowrap', wordBreak: 'break-word', overflow: 'hidden', textOverflow: 'ellipsis',
                        boxShadow: isSel ? 'inset 0 0 0 2px #575ECF' : 'none', cursor: canEdit(col, row) ? 'cell' : 'default',
                        ...(col.type === 'check' ? { textAlign: 'center', paddingTop: 11 } : {}),
                        ...extra,
                      }}>
                      {content}
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
      {view.filter(r => !r.__draft).length === 0 && emptyHint && (
        <p style={{ color: C.muted, fontSize: 14.5, padding: '20px 16px', margin: 0, position: 'sticky', left: 0 }}>{emptyHint}</p>
      )}
    </div>
  )
}
