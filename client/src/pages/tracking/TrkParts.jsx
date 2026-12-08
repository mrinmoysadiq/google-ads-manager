import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { ModuleNav, MarkTile } from '../../components/ModuleChrome'
import toast from 'react-hot-toast'
import { isAdmin } from '../../utils/auth'
import { trkApi } from './trkApi'
import { C, btn, card, platformMeta, shotSrc, timeOf, shortDate, compressImage, imageFilesFrom, PHONE_SLOTS, phoneKey } from './trkUi'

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

// Thin line icons — used instead of emoji / heavy glyphs.
const ICONS = {
  check: <path d="M5 12.5l4.2 4.2L19 7" />,
  x: <path d="M7 7l10 10M17 7L7 17" />,
  bolt: <path d="M13 3L5 13.5h6L10 21l8-10.5h-6L13 3z" />,
  camera: <><path d="M4 8h3l2-3h6l2 3h3a1 1 0 011 1v9a1 1 0 01-1 1H4a1 1 0 01-1-1V9a1 1 0 011-1z" /><circle cx="12" cy="13" r="3.5" /></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  external: <path d="M14 5h5v5M19 5l-8 8M18 14v4a1 1 0 01-1 1H6a1 1 0 01-1-1V7a1 1 0 011-1h4" />,
  alert: <><path d="M12 8v5" /><path d="M12 16.5v.01" /><circle cx="12" cy="12" r="9" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7.5V12l3 2" /></>,
}
export function Icon({ name, size = 14, color = 'currentColor', stroke = 1.8, style }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ flexShrink: 0, ...style }}>
      {ICONS[name]}
    </svg>
  )
}

// Quiet platform label: a small coloured dot and muted text on a hairline.
export function PlatformTag({ platform, small }) {
  const p = platformMeta(platform)
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: small ? '2px 8px' : '3px 9px', borderRadius: 6, fontSize: small ? 10.5 : 11, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#a7a29a', background: 'rgba(255,255,255,0.025)', border: `1px solid ${C.hair}`, whiteSpace: 'nowrap' }}>
      <span style={{ width: 5, height: 5, borderRadius: '50%', background: p.color, flexShrink: 0 }} />
      {p.short}
    </span>
  )
}

export function Dot({ color, size = 9, ring }) {
  return <span style={{ width: size, height: size, borderRadius: '50%', background: ring ? 'transparent' : color, border: ring ? `2px solid ${color}` : 'none', display: 'inline-block', flexShrink: 0, boxSizing: 'border-box' }} />
}

export function Empty({ title, children, action }) {
  return (
    <div style={{ ...card, textAlign: 'center', padding: '64px 24px' }}>
      <div style={{ color: C.text, fontSize: 17, fontWeight: 600, letterSpacing: '-0.01em' }}>{title}</div>
      {children && <div style={{ color: C.muted, fontSize: 14, marginTop: 6, maxWidth: 460, marginInline: 'auto', lineHeight: 1.5 }}>{children}</div>}
      {action && <div style={{ marginTop: 16 }}>{action}</div>}
    </div>
  )
}

export function Loading() {
  return <div style={{ color: C.faint, fontSize: 13, letterSpacing: '0.04em', padding: '56px 0', textAlign: 'center' }}>Loading…</div>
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
          const ring = s.kind === 'fix' ? C.workingLine : s.status === 'broken' ? C.brokenLine : C.borderStrong
          return (
            <div key={s.id || i} style={{ position: 'relative' }}>
              <button type="button" onClick={() => setOpen(i)} title={src ? 'Open screenshot' : 'Screenshot expired'}
                style={{ width: size * 1.45, height: size, padding: 0, borderRadius: 8, overflow: 'hidden', border: `1px solid ${ring}`, background: '#141416', cursor: 'zoom-in', display: 'block', boxShadow: '0 1px 2px rgba(0,0,0,0.4), 0 6px 16px -8px rgba(0,0,0,0.6)' }}>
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
          border: `1px dashed ${over ? C.brand : listening ? C.brandLine : 'rgba(255,255,255,0.14)'}`,
          background: over ? C.brandSoft : listening ? C.brandFaint : 'rgba(255,255,255,0.015)',
          borderRadius: 10, padding: compact ? '9px 12px' : '14px 16px', cursor: 'pointer', textAlign: 'center',
          color: C.muted, fontSize: 13.5, transition: 'border-color .15s, background .15s',
        }}>
        {busy ? 'Adding…' : (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Icon name="camera" size={15} color={listening ? C.brand : C.muted} />
            <span style={{ color: C.text, fontWeight: 500 }}>{label || 'Screenshot'}</span>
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
  return <kbd style={{ fontFamily: 'inherit', fontSize: 11, padding: '1px 6px', borderRadius: 5, border: `1px solid ${C.borderStrong}`, borderBottomWidth: 2, background: 'rgba(255,255,255,0.04)', color: C.muted, letterSpacing: '0.02em' }}>{children}</kbd>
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
        <Icon name="check" size={13} color={C.working} stroke={2.2} />
        Informed · {shortDate(issue.informed_at.slice(0, 10))} {timeOf(issue.informed_at)}
        {!compact && <button type="button" onClick={() => mark(false)} disabled={saving} style={{ ...linkBtn, marginLeft: 4 }}>Undo</button>}
      </div>
    )
  }
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', borderRadius: 10, border: `1px solid ${C.brokenLine}`, background: C.brokenSoft, boxShadow: `inset 2px 0 0 ${C.broken}`, padding: compact ? '10px 12px 10px 14px' : '12px 14px 12px 16px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
        <Icon name="alert" size={15} color={C.broken} />
        <span style={{ color: C.text, fontWeight: 600, fontSize: 13.5 }}>Inform {informName} on ClickUp</span>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" onClick={copy} style={{ ...btn.ghost, padding: '6px 12px', fontSize: 13 }}>Copy message</button>
        <button type="button" onClick={() => mark(true)} disabled={saving} style={{ ...btn.ghost, padding: '6px 12px', fontSize: 13, color: C.brokenText, borderColor: C.brokenLine }}>
          {saving ? 'Saving…' : "I've informed"}
        </button>
      </div>
    </div>
  )
}

export const linkBtn = { background: 'none', border: 'none', padding: 0, color: C.muted, fontSize: 12.5, cursor: 'pointer', fontWeight: 500, letterSpacing: '0.01em', textDecoration: 'underline', textDecorationColor: 'rgba(255,255,255,0.18)', textUnderlineOffset: 3 }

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
            <Icon name={ok ? 'check' : 'x'} size={14} color={ok ? C.working : C.broken} stroke={2.2} style={{ width: 18 }} />
            <span style={{ width: 170, color: C.muted, fontSize: 13 }}>{s.label}</span>
            <span style={{ minWidth: 130, color: ok ? C.text : C.brokenText, fontSize: 14, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{numbers[s.key] || '—'}</span>
            {own.length > 0 && <Thumbs shots={own} size={36} />}
          </div>
        )
      })}
      {shots.some(x => !x.slot) && <Thumbs shots={shots.filter(x => !x.slot)} size={36} />}
    </div>
  )
}
