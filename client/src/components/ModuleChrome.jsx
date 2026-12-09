import { Link, useLocation } from 'react-router-dom'

// Shared chrome for the Meta Ads, Google Ads and Tracking modules, in a Notion-like light style:
// a flat tab bar that sticks under the app navbar, serif page titles and quiet list-style tiles.

const T = {
  text: '#e3e2e0',
  muted: '#a6a5a1',
  faint: '#8b8a86',
  border: 'rgba(255,255,255,0.095)',
  hover: 'rgba(255,255,255,0.063)',
  serif: 'Lyon-Text, Georgia, ui-serif, "Times New Roman", serif',
}

// tabs: [{ to, label, exact, also: [paths], badge }]
export function ModuleNav({ home, mark, title, tabs }) {
  const { pathname } = useLocation()
  const isActive = t => (t.exact ? pathname === t.to : pathname.startsWith(t.to)) || (t.also || []).some(p => pathname.startsWith(p))
  return (
    <div style={{ position: 'sticky', top: 64, zIndex: 40, height: 46, boxSizing: 'border-box', background: 'rgba(25,25,25,0.9)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)', borderBottom: `1px solid ${T.border}` }}>
      <div style={{ maxWidth: 1400, margin: '0 auto', padding: '0 20px', height: '100%', display: 'flex', alignItems: 'center', gap: 2, overflowX: 'auto', scrollbarWidth: 'none' }}>
        <Link to={home} className="mc-tab" style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 8px', marginRight: 10, borderRadius: 6, textDecoration: 'none', flexShrink: 0 }}>
          {mark}
          <span style={{ color: T.text, fontWeight: 600, fontSize: 14 }}>{title}</span>
        </Link>
        <span aria-hidden style={{ width: 1, height: 18, background: T.border, marginRight: 8, flexShrink: 0 }} />
        {tabs.map(t => {
          const active = isActive(t)
          return (
            <Link key={t.to} to={t.to} aria-current={active ? 'page' : undefined}
              style={{ position: 'relative', height: '100%', display: 'flex', alignItems: 'center', textDecoration: 'none', flexShrink: 0 }}>
              <span className="mc-tab" style={{
                display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 8px', borderRadius: 6,
                fontSize: 14, fontWeight: active ? 500 : 400, color: active ? T.text : T.muted, whiteSpace: 'nowrap',
              }}>
                {t.label}
                {t.badge ? (
                  <span style={{ minWidth: 16, height: 16, padding: '0 4px', borderRadius: 8, background: '#6e3630', color: '#e8e7e4', fontSize: 12, fontWeight: 600, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{t.badge}</span>
                ) : null}
              </span>
              {active && <span style={{ position: 'absolute', left: 8, right: 8, bottom: -1, height: 2, background: T.text }} />}
            </Link>
          )
        })}
      </div>
    </div>
  )
}

export const NAV_OFFSET = 110 // app navbar (64) + module bar (46)

// Small square holding a module's logo / icon.
export function MarkTile({ color, size = 22, children, solid }) {
  return (
    <span style={{
      width: size, height: size, borderRadius: 4, flexShrink: 0,
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      background: solid || `color-mix(in srgb, ${color} 18%, #202020)`,
    }}>{children}</span>
  )
}

// Page title block: small breadcrumb-like eyebrow, serif title, optional subtitle, actions on the right.
export function PageHeader({ eyebrow, title, subtitle, actions }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 20 }}>
      <div style={{ minWidth: 0 }}>
        {eyebrow && <div style={{ color: T.faint, fontSize: 13, marginBottom: 6 }}>{eyebrow}</div>}
        <h1 style={{ margin: 0, color: T.text, fontFamily: T.serif, fontSize: 32, fontWeight: 700, letterSpacing: '-0.01em', lineHeight: 1.2 }}>{title}</h1>
        {subtitle && <p style={{ margin: '6px 0 0', color: T.muted, fontSize: 14.5, lineHeight: 1.5 }}>{subtitle}</p>}
      </div>
      {actions}
    </div>
  )
}

// Module home: page icon + big serif title, like a Notion page.
export function HubHero({ mark, title, subtitle, children }) {
  return (
    <div style={{ marginBottom: 28 }}>
      <div style={{ marginBottom: 12 }}>{mark}</div>
      <h1 style={{ margin: 0, color: T.text, fontFamily: T.serif, fontSize: 40, fontWeight: 700, letterSpacing: '-0.01em', lineHeight: 1.2 }}>{title}</h1>
      {subtitle && <p style={{ margin: '10px 0 0', color: T.muted, fontSize: 16, lineHeight: 1.55, maxWidth: 600 }}>{subtitle}</p>}
      {children}
    </div>
  )
}

// Row-like tile on a module home page.
export function HubCard({ to, color, icon, label, desc, stat }) {
  return (
    <Link to={to} className="pm-lift"
      style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px', borderRadius: 8, textDecoration: 'none', background: '#202020', border: `1px solid ${T.border}` }}>
      <span style={{ width: 36, height: 36, borderRadius: 6, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: `color-mix(in srgb, ${color} 18%, #202020)` }}>{icon}</span>
      <span style={{ minWidth: 0, flex: 1 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 8, color: T.text, fontWeight: 500, fontSize: 15 }}>
          {label}
          {stat && <span style={{ color: T.muted, fontSize: 13, fontWeight: 400, padding: '0 6px', height: 20, lineHeight: '20px', borderRadius: 3, background: 'rgba(255,255,255,0.063)' }}>{stat}</span>}
        </span>
        {desc && <span style={{ display: 'block', marginTop: 2, color: T.muted, fontSize: 13.5, lineHeight: 1.45 }}>{desc}</span>}
      </span>
      <svg className="pm-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={T.faint} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
        <path d="M5 12h14M13 6l6 6-6 6" />
      </svg>
    </Link>
  )
}
