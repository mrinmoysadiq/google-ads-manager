import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { C } from './fbUi'
import { fbApi } from './fbApi'

/*
  Campaign / ad set / ad names saved per client account.
  useSavedNames() → { items(account), refresh(account), hide(account, kind, name) }
  items() returns [] until loaded and fetches on first use; components re-render when it arrives.
*/
export function useSavedNames() {
  const [cache, setCache] = useState({})
  const pending = useRef(new Set())

  const load = useCallback(account => {
    if (!account || pending.current.has(account)) return
    pending.current.add(account)
    fbApi.changeSuggestions(account)
      .then(s => setCache(c => ({ ...c, [account]: s.items || [] })))
      .catch(() => {})
      .finally(() => pending.current.delete(account))
  }, [])

  const items = useCallback(account => {
    if (!account) return []
    if (!(account in cache)) { Promise.resolve().then(() => load(account)); return [] }
    return cache[account]
  }, [cache, load])

  const refresh = useCallback(account => { if (account) load(account) }, [load])

  const hide = useCallback(async (account, kind, name) => {
    setCache(c => ({ ...c, [account]: (c[account] || []).filter(i => !(i.kind === kind && i.name === name)) }))
    try { await fbApi.hideSavedName({ ad_account: account, kind, name }) } catch { load(account) }
  }, [load])

  return { items, refresh, hide }
}

// Options for one field. Names used under the chosen parent (campaign for ad sets, ad set for ads) come first.
export function nameOptions(items, kind, parent) {
  const list = items.filter(i => i.kind === kind)
  if (!parent) return list.map(i => ({ value: i.name, hint: i.parent }))
  const under = list.filter(i => i.parent === parent)
  const rest = list.filter(i => i.parent !== parent)
  return [...under.map(i => ({ value: i.name })), ...rest.map(i => ({ value: i.name, hint: i.parent }))]
}

// The campaign an ad set was used under, or the ad set (and its campaign) an ad was used under.
export function parentsFor(items, key, value) {
  if (!value || key === 'campaign_name') return {}
  const hit = items.find(i => i.kind === NAME_KIND[key] && i.name === value)
  if (!hit?.parent) return {}
  if (key === 'ad_set_name') return { campaign_name: hit.parent }
  const set = items.find(i => i.kind === 'ad_set' && i.name === hit.parent)
  return { ad_set_name: hit.parent, ...(set?.parent ? { campaign_name: set.parent } : {}) }
}

export const NAME_KIND = { campaign_name: 'campaign', ad_set_name: 'ad_set', ad_name: 'ad' }
export const PARENT_OF = { campaign_name: null, ad_set_name: 'campaign_name', ad_name: 'ad_set_name' }

/*
  Text input with a pick list of saved names. Typing filters the list; ↑ ↓ choose, Enter picks, Esc closes the list.
  Anything typed that isn't on the list is fine — it gets saved when the change is.
*/
export default function NameCombo({ value, onChange, options = [], onPick, onForget, onKeyDown, onBlur, onFocus, inputRef, style, placeholder, autoFocus, emptyLabel, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen)
  const [typed, setTyped] = useState(false)
  const [active, setActive] = useState(-1)
  const [rect, setRect] = useState(null)
  const localRef = useRef(null)
  const listRef = useRef(null)
  const el = () => localRef.current

  const q = typed ? (value || '').trim().toLowerCase() : ''
  const shown = q ? options.filter(o => o.value.toLowerCase().includes(q)) : options
  const exact = options.some(o => o.value.toLowerCase() === (value || '').trim().toLowerCase())
  const showNew = typed && !!(value || '').trim() && !exact

  const place = useCallback(() => { if (el()) setRect(el().getBoundingClientRect()) }, [])
  useLayoutEffect(() => { if (open) place() }, [open, place, value])
  useEffect(() => {
    if (!open) return
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => { window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place) }
  }, [open, place])
  useEffect(() => { listRef.current?.querySelector('[data-active="1"]')?.scrollIntoView({ block: 'nearest' }) }, [active])

  function pick(v) { setOpen(false); setTyped(false); setActive(-1); onPick ? onPick(v) : onChange(v) }

  function keyDown(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault(); e.stopPropagation()
      if (!open) { setOpen(true); setActive(0); return }
      setActive(a => Math.min(shown.length - 1, a + 1))
    } else if (e.key === 'ArrowUp' && open) {
      e.preventDefault(); e.stopPropagation()
      setActive(a => Math.max(-1, a - 1))
    } else if (e.key === 'Enter' && !e.shiftKey && open && active >= 0 && shown[active]) {
      e.preventDefault(); e.stopPropagation()
      pick(shown[active].value)
    } else if (e.key === 'Escape' && open && (shown.length || showNew)) {
      e.preventDefault(); e.stopPropagation()
      setOpen(false)
    } else onKeyDown?.(e)
  }

  const setRefs = node => { localRef.current = node; if (typeof inputRef === 'function') inputRef(node); else if (inputRef) inputRef.current = node }
  const visible = open && rect && (shown.length > 0 || showNew || (!options.length && emptyLabel))

  return (
    <>
      <input ref={setRefs} value={value || ''} autoFocus={autoFocus} placeholder={placeholder} autoComplete="off" spellCheck={false}
        onChange={e => { onChange(e.target.value); setTyped(true); setOpen(true); setActive(-1) }}
        onFocus={e => { setOpen(true); onFocus?.(e) }}
        onClick={() => setOpen(true)}
        onBlur={e => { setOpen(false); setTyped(false); setActive(-1); onBlur?.(e) }}
        onKeyDown={keyDown} style={style} role="combobox" aria-expanded={!!visible} aria-autocomplete="list" />
      {visible && createPortal(
        <div ref={listRef} data-combo-list="1" role="listbox" onMouseDown={e => e.preventDefault()}
          style={{ position: 'fixed', top: Math.min(rect.bottom + 6, window.innerHeight - 120), left: Math.min(rect.left, window.innerWidth - 300), width: Math.max(rect.width, 280), maxHeight: 280, overflowY: 'auto',
            background: '#f7f7f5', border: `1px solid ${C.borderStrong}`, borderRadius: 10, boxShadow: '0 18px 44px rgba(15,15,15,0.11)', padding: 4, zIndex: 1400,
            // With nothing to pick, the list is only a hint — let clicks reach the field underneath.
            pointerEvents: shown.length ? 'auto' : 'none' }}>
          {shown.map((o, i) => (
            <div key={o.value} role="option" aria-selected={i === active} data-active={i === active ? '1' : undefined}
              onMouseEnter={() => setActive(i)} onClick={() => pick(o.value)}
              style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 7, cursor: 'pointer', background: i === active ? 'rgba(55,53,47,0.063)' : 'transparent' }}>
              <span style={{ flex: 1, minWidth: 0, color: C.text, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.value}</span>
              {o.hint && <span style={{ color: C.faint, fontSize: 12.5, maxWidth: '45%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.hint}</span>}
              {onForget && i === active && (
                <button type="button" title="Remove from this list" aria-label={`Remove ${o.value} from the list`}
                  onClick={e => { e.stopPropagation(); onForget(o.value) }}
                  style={{ border: 'none', background: 'none', color: C.muted, cursor: 'pointer', padding: '0 2px', fontSize: 16, lineHeight: 1 }}>×</button>
              )}
            </div>
          ))}
          {showNew && (
            <div style={{ padding: '8px 10px', color: C.muted, fontSize: 13, borderTop: shown.length ? `1px solid ${C.border}` : 'none', marginTop: shown.length ? 4 : 0 }}>
              New name — <span style={{ color: C.accentText }}>saved for next time</span>
            </div>
          )}
          {!options.length && !showNew && emptyLabel && <div style={{ padding: '8px 10px', color: C.muted, fontSize: 13 }}>{emptyLabel}</div>}
        </div>,
        document.body,
      )}
    </>
  )
}
