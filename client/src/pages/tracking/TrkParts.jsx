import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { ModuleNav, MarkTile } from '../../components/ModuleChrome'
import toast from 'react-hot-toast'
import { isAdmin } from '../../utils/auth'
import { trkApi } from './trkApi'
import { C, btn, platformMeta, shotSrc, timeOf, shortDate, compressImage, imageFilesFrom, PHONE_SLOTS, phoneKey } from './trkUi'

// ─── module tab bar ──────────────────────────────────────────────────────────

const TABS = [
  { to: '/tracking', label: 'Daily check', exact: true },
  { to: '/tracking/overview', label: 'Overview' },
  { to: '/tracking/history', label: 'History' },
  { to: '/tracking/issues', label: 'Issues', badge: true },
  { to: '/tracking/settings', label: 'Settings', admin: true },
]

export function TrackingMark({ size = 22 }) {
  return (
    <MarkTile color={C.brand} size={size}>
      <svg viewBox="0 0 24 24" style={{ width: size * 0.62, height: size * 0.62 }} fill="none" stroke={C.brand} strokeWidth={2.2} strokeLinecap="round">
        <circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /><path d="M12 1v4M12 19v4M1 12h4M19 12h4" />
      </svg>
    </MarkTile>
  )
}

// `openIssues` lets a page that already knows the count keep the badge in sync.
export function TrkNav({ openIssues }) {
  const { pathname } = useLocation()
  const [count, setCount] = useState(null)
  useEffect(() => {
    if (openIssues !== undefined) return
    trkApi.issues('open').then(r => setCount(r.length)).catch(() => {})
  }, [pathname, openIssues])
  const n = openIssues !== undefined ? openIssues : count
  const admin = isAdmin()
  const tabs = TABS.filter(t => !t.admin || admin).map(t => ({ ...t, badge: t.badge && n > 0 ? n : null }))
  return <ModuleNav home="/tracking" title="Tracking" color={C.brand} tabs={tabs} mark={<TrackingMark size={26} />} />
}

export function Page({ children, openIssues, width = 1400 }) {
  return (
    <div style={{ minHeight: 'calc(100vh - 64px)' }}>
      <TrkNav openIssues={openIssues} />
      <div style={{ maxWidth: width, margin: '0 auto', padding: '24px 20px 60px' }}>{children}</div>
    </div>
  )
}

// ─── small bits ──────────────────────────────────────────────────────────────

export function PlatformTag({ platform, small }) {
  const p = platformMeta(platform)
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: small ? '1px 7px' : '2px 8px', borderRadius: 999, fontSize: small ? 11 : 12, fontWeight: 600, color: p.color, background: `${p.color}1f`, border: `1px solid ${p.color}40`, whiteSpace: 'nowrap' }}>
      {p.short}
    </span>
  )
}

export function Dot({ color, size = 9, ring }) {
  return <span style={{ width: size, height: size, borderRadius: '50%', background: ring ? 'transparent' : color, border: ring ? `2px solid ${color}` : 'none', display: 'inline-block', flexShrink: 0, boxSizing: 'border-box' }} />
}

export function Empty({ title, children, action }) {
  return (
    <div style={{ textAlign: 'center', padding: '56px 20px', border: `1px dashed ${C.borderStrong}`, borderRadius: 14, background: C.card }}>
      <div style={{ color: C.text, fontSize: 16, fontWeight: 600 }}>{title}</div>
      {children && <div style={{ color: C.muted, fontSize: 14, marginTop: 6, maxWidth: 460, marginInline: 'auto', lineHeight: 1.5 }}>{children}</div>}
      {action && <div style={{ marginTop: 16 }}>{action}</div>}
    </div>
  )
}

export function Loading() {
  return <div style={{ color: C.muted, fontSize: 14, padding: '40px 0', textAlign: 'center' }}>Loading…</div>
}

// ─── screenshots ─────────────────────────────────────────────────────────────

export function Lightbox({ shots, index, onClose }) {
  const [i, setI] = useState(index)
  useEffect(() => {
    const onKey = e => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose() }
      if (e.key === 'ArrowRight') setI(v => Math.min(shots.length - 1, v + 1))
      if (e.key === 'ArrowLeft') setI(v => Math.max(0, v - 1))
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [shots.length, onClose])
  const s = shots[i]
  if (!s) return null
  const src = s.data || shotSrc(s.url)
  return (
    <div onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.88)', zIndex: 2000, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '20px 60px' }}>
      <button onClick={onClose} aria-label="Close" style={{ position: 'absolute', top: 14, right: 16, ...btn.icon, width: 36, height: 36, color: '#fff' }}>
        <svg width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" d="M6 18L18 6M6 6l12 12" /></svg>
      </button>
      {src
        ? <img src={src} alt="" onMouseDown={e => e.stopPropagation()} style={{ maxWidth: '100%', maxHeight: 'calc(100vh - 110px)', borderRadius: 8, boxShadow: '0 20px 60px rgba(0,0,0,0.6)', background: '#111' }} />
        : <div style={{ color: C.muted }}>This screenshot has expired</div>}
      <div style={{ marginTop: 12, color: '#cfcac2', fontSize: 13, display: 'flex', gap: 14, alignItems: 'center' }}>
        {shots.length > 1 && <span>{i + 1} / {shots.length}</span>}
        {s.uploaded_by && <span>{s.uploaded_by}</span>}
        {s.created_at && <span>{shortDate(s.created_at.slice(0, 10))} · {timeOf(s.created_at)}</span>}
        {s.kind === 'fix' && <span style={{ color: C.working, fontWeight: 600 }}>Fix proof</span>}
        {s.status === 'broken' && <span style={{ color: C.broken, fontWeight: 600 }}>Broken</span>}
      </div>
      {shots.length > 1 && (
        <>
          <button aria-label="Previous" onClick={() => setI(v => Math.max(0, v - 1))} disabled={i === 0} style={{ ...navArrow, left: 12, opacity: i === 0 ? 0.3 : 1 }}>‹</button>
          <button aria-label="Next" onClick={() => setI(v => Math.min(shots.length - 1, v + 1))} disabled={i === shots.length - 1} style={{ ...navArrow, right: 12, opacity: i === shots.length - 1 ? 0.3 : 1 }}>›</button>
        </>
      )}
    </div>
  )
}
const navArrow = { position: 'absolute', top: '50%', transform: 'translateY(-50%)', width: 40, height: 56, borderRadius: 10, border: 'none', background: 'rgba(255,255,255,0.08)', color: '#fff', fontSize: 30, cursor: 'pointer' }

// Thumbnails of saved (url) or pending (data) screenshots. Click opens the lightbox.
export function Thumbs({ shots, size = 64, onRemove }) {
  const [open, setOpen] = useState(null)
  if (!shots?.length) return null
  return (
    <>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {shots.map((s, i) => {
          const src = s.data || shotSrc(s.url)
          const ring = s.kind === 'fix' ? C.working : s.status === 'broken' ? C.broken : C.borderStrong
          return (
            <div key={s.id || i} style={{ position: 'relative' }}>
              <button type="button" onClick={() => setOpen(i)} title={src ? 'Open screenshot' : 'Screenshot expired'}
                style={{ width: size * 1.45, height: size, padding: 0, borderRadius: 8, overflow: 'hidden', border: `1px solid ${ring}`, background: '#151515', cursor: 'zoom-in', display: 'block' }}>
                {src
                  ? <img src={src} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                  : <span style={{ color: C.faint, fontSize: 11 }}>expired</span>}
              </button>
              {onRemove && (
                <button type="button" aria-label="Remove screenshot" onClick={() => onRemove(s)}
                  style={{ position: 'absolute', top: -6, right: -6, width: 20, height: 20, borderRadius: '50%', border: `1px solid ${C.borderStrong}`, background: '#222226', color: C.text, fontSize: 13, lineHeight: '17px', cursor: 'pointer', padding: 0 }}>×</button>
              )}
            </div>
          )
        })}
      </div>
      {open !== null && <Lightbox shots={shots} index={open} onClose={() => setOpen(null)} />}
    </>
  )
}

// Drop zone for new screenshots. When `listening`, a ⌘V / Ctrl+V anywhere on the page lands here.
export function ShotDrop({ pending, onAdd, onRemove, listening, compact, label }) {
  const inputRef = useRef(null)
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState(false)

  const add = async files => {
    if (!files.length) return
    setBusy(true)
    try {
      const out = []
      for (const f of files) out.push(await compressImage(f))
      onAdd(out)
    } catch {
      toast.error("Couldn't read that image")
    } finally { setBusy(false) }
  }

  useEffect(() => {
    if (!listening) return
    const onPaste = e => {
      const files = imageFilesFrom(e.clipboardData)
      if (!files.length) return
      e.preventDefault()
      add(files)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }) // re-bind each render so `add` sees the latest onAdd

  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘V' : 'Ctrl+V'
  return (
    <div>
      <div title="Paste, drop or click to add a screenshot"
        onClick={() => inputRef.current?.click()}
        onDragOver={e => { e.preventDefault(); setOver(true) }}
        onDragLeave={() => setOver(false)}
        onDrop={e => { e.preventDefault(); setOver(false); add(imageFilesFrom(e.dataTransfer)) }}
        role="button" tabIndex={0}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click() } }}
        style={{
          border: `1.5px dashed ${over ? C.brand : listening ? 'rgba(101,219,56,0.45)' : C.borderStrong}`,
          background: over ? 'rgba(101,219,56,0.08)' : listening ? 'rgba(101,219,56,0.04)' : 'rgba(255,255,255,0.02)',
          borderRadius: 10, padding: compact ? '8px 12px' : '11px 14px', cursor: 'pointer', textAlign: 'center',
          color: C.muted, fontSize: 13.5, transition: 'border-color .15s, background .15s',
        }}>
        {busy ? 'Adding…' : (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M4 8h3l2-3h6l2 3h3a1 1 0 011 1v9a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1z" /><circle cx="12" cy="13" r="3.5" />
            </svg>
            <span style={{ color: C.text, fontWeight: 600 }}>{label || 'Screenshot'}</span>
            {listening && <Kbd>{mod}</Kbd>}
          </span>
        )}
        <input ref={inputRef} type="file" accept="image/*" multiple hidden
          onChange={e => { add([...e.target.files]); e.target.value = '' }} />
      </div>
      {pending.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <Thumbs shots={pending} size={56} onRemove={onRemove} />
        </div>
      )}
    </div>
  )
}

export function Kbd({ children }) {
  return <kbd style={{ fontFamily: 'inherit', fontSize: 11.5, padding: '1px 6px', borderRadius: 5, border: `1px solid ${C.borderStrong}`, background: 'rgba(255,255,255,0.06)', color: C.text }}>{children}</kbd>
}

// ─── "tell the manager now" box for a broken step ────────────────────────────

export function informMessage(issue, informName) {
  return [
    `🔴 Tracking broken — ${issue.client_name}`,
    `Step: ${issue.step_label} (${platformMeta(issue.step_platform).label})`,
    issue.note ? `What's wrong: ${issue.note}` : null,
    `Found: ${shortDate(issue.opened_date)}, ${timeOf(issue.opened_at)}`,
    issue.shots?.[0]?.url ? `Screenshot: ${shotSrc(issue.shots[0].url).startsWith('http') ? shotSrc(issue.shots[0].url) : window.location.origin + shotSrc(issue.shots[0].url)}` : null,
    informName ? `@${informName}` : null,
  ].filter(Boolean).join('\n')
}

export function InformBox({ issue, informName, onChange, compact }) {
  const [saving, setSaving] = useState(false)
  const copy = async () => {
    try { await navigator.clipboard.writeText(informMessage(issue, informName)); toast.success('Copied') }
    catch { toast.error("Couldn't copy — select the text manually") }
  }
  const mark = async (informed) => {
    setSaving(true)
    try { onChange(await trkApi.setInformed(issue.id, informed)) }
    catch { toast.error("Couldn't save") }
    finally { setSaving(false) }
  }
  if (issue.informed_at) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: C.muted, fontSize: 13 }}>
        <span style={{ color: C.working }}>✓</span>
        Informed · {shortDate(issue.informed_at.slice(0, 10))} {timeOf(issue.informed_at)}
        {!compact && <button type="button" onClick={() => mark(false)} disabled={saving} style={{ ...linkBtn, marginLeft: 4 }}>Undo</button>}
      </div>
    )
  }
  return (
    <div style={{ borderRadius: 10, border: '1px solid rgba(239,68,68,0.45)', background: 'rgba(239,68,68,0.10)', padding: compact ? '10px 12px' : '12px 14px' }}>
      <div style={{ color: '#fca5a5', fontWeight: 700, fontSize: 14 }}>Inform {informName} on ClickUp</div>
      <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
        <button type="button" onClick={copy} style={{ ...btn.ghost, padding: '7px 12px', fontSize: 13 }}>Copy message</button>
        <button type="button" onClick={() => mark(true)} disabled={saving} style={{ ...btn.danger, padding: '7px 12px', fontSize: 13 }}>
          {saving ? 'Saving…' : 'Informed'}
        </button>
      </div>
    </div>
  )
}

export const linkBtn = { background: 'none', border: 'none', padding: 0, color: C.accentText, fontSize: 13, cursor: 'pointer', fontWeight: 500 }

// Saved numbers with their screenshots, ✓ / ✕ against the landing page number.
export function NumbersTable({ numbers, shots = [] }) {
  const base = phoneKey(numbers.landing)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {PHONE_SLOTS.map(s => {
        const ok = phoneKey(numbers[s.key]) === base
        const own = shots.filter(x => x.slot === s.key)
        return (
          <div key={s.key} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ width: 18, color: ok ? C.working : '#f87171', fontWeight: 700 }}>{ok ? '✓' : '✕'}</span>
            <span style={{ width: 170, color: C.muted, fontSize: 13 }}>{s.label}</span>
            <span style={{ minWidth: 130, color: ok ? C.text : '#f87171', fontSize: 14, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{numbers[s.key] || '—'}</span>
            {own.length > 0 && <Thumbs shots={own} size={36} />}
          </div>
        )
      })}
      {shots.some(x => !x.slot) && <Thumbs shots={shots.filter(x => !x.slot)} size={36} />}
    </div>
  )
}
