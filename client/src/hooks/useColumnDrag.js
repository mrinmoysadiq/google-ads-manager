import { useCallback, useRef, useState } from 'react'

// Drag a table header onto another to move that column. Shared by every module's tables.
//
//   const drag = useColumnDrag({ keys, onMove, fixed, color })
//   <th {...drag.props(col.key)} style={{ ...myStyle, ...drag.style(col.key) }}>
//
// keys   — the column keys in their current order
// onMove — called with the new key order after a drop
// fixed  — keys that can't be dragged or dropped on (row numbers, tick boxes, …)
// color  — the drop marker colour
export function moveKey(keys, from, to, after) {
  if (from === to) return keys
  const rest = keys.filter(k => k !== from)
  const at = rest.indexOf(to)
  if (at < 0) return keys
  rest.splice(after ? at + 1 : at, 0, from)
  return rest
}

export function useColumnDrag({ keys, onMove, fixed = [], color = '#2383e2', enabled = true }) {
  const [drag, setDrag] = useState(null) // { key, over: { key, after } | null }
  const latest = useRef()
  latest.current = { keys, onMove }
  const justDragged = useRef(false)
  const can = k => enabled && !fixed.includes(k)

  // Pointer events rather than HTML drag-and-drop: works with mouse, trackpad and touch, and a plain click still sorts.
  function start(key, e) {
    if (e.button !== 0 || !can(key)) return
    if (e.target.closest('.sg-resize, button, input, select, textarea, a')) return
    const row = e.currentTarget.closest('tr')
    const x0 = e.clientX, y0 = e.clientY
    let active = false, over = null
    const move = ev => {
      if (!active) {
        if (Math.abs(ev.clientX - x0) < 5 && Math.abs(ev.clientY - y0) < 5) return
        active = true
        document.body.style.cursor = 'grabbing'
        document.body.style.userSelect = 'none'
      }
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-col-key]')
      over = null
      if (el && row?.contains(el)) {
        const k = el.getAttribute('data-col-key')
        if (k !== key && can(k)) {
          const r = el.getBoundingClientRect()
          over = { key: k, after: ev.clientX > r.left + r.width / 2 }
        }
      }
      setDrag({ key, over })
    }
    const finish = drop => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
      if (active) {
        // Swallow the click that follows the drag so it doesn't also sort the column.
        justDragged.current = true
        setTimeout(() => { justDragged.current = false }, 0)
        if (drop && over) {
          const { keys: ks, onMove: done } = latest.current
          const next = moveKey(ks, key, over.key, over.after)
          if (next.join('|') !== ks.join('|')) done(next)
        }
      }
      setDrag(null)
    }
    const onUp = () => finish(true)
    const onCancel = () => finish(false)
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
  }

  const props = key => {
    if (!can(key)) return {}
    return {
      'data-col-key': key,
      onPointerDown: e => start(key, e),
      onClickCapture: e => { if (justDragged.current) { e.stopPropagation(); e.preventDefault() } },
    }
  }

  const style = key => {
    if (!can(key)) return {}
    const s = { cursor: drag ? 'grabbing' : 'grab', touchAction: 'pan-y' }
    if (drag?.key === key) s.opacity = 0.45
    if (drag?.over?.key === key) s.boxShadow = `inset ${drag.over.after ? -3 : 3}px 0 0 ${color}`
    return s
  }

  return { props, style, dragging: !!drag }
}

// A column order kept per person in this browser (for tables without a shared layout).
// Returns the columns sorted by the saved order (new columns keep their default spot) and a setter.
export function useStoredColumnOrder(storageKey, columns) {
  const [saved, setSaved] = useState(() => {
    try { return JSON.parse(localStorage.getItem(storageKey)) || null } catch { return null }
  })
  const ordered = orderColumns(columns, saved)
  const setOrder = useCallback(keys => {
    setSaved(keys)
    try { localStorage.setItem(storageKey, JSON.stringify(keys)) } catch { /* private mode */ }
  }, [storageKey])
  const reset = useCallback(() => {
    setSaved(null)
    try { localStorage.removeItem(storageKey) } catch { /* private mode */ }
  }, [storageKey])
  return [ordered, setOrder, { customised: !!saved, reset }]
}

export function orderColumns(columns, saved) {
  if (!saved?.length) return columns
  const pos = new Map(saved.map((k, i) => [k, i]))
  const known = columns.filter(c => pos.has(c.key)).sort((a, b) => pos.get(a.key) - pos.get(b.key))
  // Columns the saved order doesn't know yet go back in after the column they follow by default.
  const out = [...known]
  columns.forEach((c, i) => {
    if (pos.has(c.key)) return
    const prev = columns.slice(0, i).reverse().find(p => out.includes(p))
    out.splice(prev ? out.indexOf(prev) + 1 : 0, 0, c)
  })
  return out
}
