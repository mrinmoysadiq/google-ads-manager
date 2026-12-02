import { Link, useLocation } from 'react-router-dom'

// Shared chrome for the Meta Ads, Google Ads and Tracking modules: a glass tab bar that sticks
// under the app navbar, a soft module-coloured light at the top of the page, page headers and
// the tiles used on module home pages.

const T = {
  text: '#ece9e3',
  muted: '#9a968f',
  faint: '#6a665f',
  border: 'rgba(255,255,255,0.08)',
}

// tabs: [{ to, label, exact, also: [paths], badge }]
export function ModuleNav({ home, mark, title, tabs, color }) {
  const { pathname } = useLocation()
  const isActive = t => (t.exact ? pathname === t.to : pathname.startsWith(t.to)) || (t.also || []).some(p => pathname.startsWith(p))
  return (
    <>
      <div aria-hidden className="pm-ambient" style={{ '--glow': color }} />
      <div style={{
        position: 'sticky', top: 64, zIndex: 40, height: 50, boxSizing: 'border-box',
        background: 'rgba(19,19,21,0.72)', backdropFilter: 'blur(16px) saturate(150%)', WebkitBackdropFilter: 'blur(16px) saturate(150%)',
        borderBottom: `1px solid ${T.border}`, boxShadow: '0 1px 0 rgba(0,0,0,0.35)',
      }}>
        <div style={{ maxWidth: 1400, margin: '0 auto', padding: '0 20px', height: '100%', display: 'flex', alignItems: 'center', gap: 2, overflowX: 'auto', scrollbarWidth: 'none' }}>
          <Link to={home} style={{ display: 'flex', alignItems: 'center', gap: 10, paddingRight: 16, marginRight: 8, borderRight: `1px solid ${T.border}`, textDecoration: 'none', flexShrink: 0, height: 26 }}>
            {mark}
            <span style={{ color: T.text, fontWeight: 700, fontSize: 15, letterSpacing: '-0.01em' }}>{title}</span>
          </Link>
          {tabs.map(t => {
            const active = isActive(t)
            return (
              <Link key={t.to} to={t.to} aria-current={active ? 'page' : undefined}
                style={{ position: 'relative', height: '100%', display: 'flex', alignItems: 'center', padding: '0 2px', textDecoration: 'none', flexShrink: 0 }}>
                <span className="pm-tab" style={{
                  display: 'inline-flex', alignItems: 'center', gap: 7, padding: '6px 11px', borderRadius: 8,
                  fontSize: 14, fontWeight: active ? 600 : 500, color: active ? T.text : T.muted, whiteSpace: 'nowrap',
                  background: active ? 'rgba(255,255,255,0.06)' : 'transparent',
                  boxShadow: active ? 'inset 0 1px 0 rgba(255,255,255,0.05)' : 'none',
                }}>
                  {t.label}
                  {t.badge ? (
                    <span style={{ minWidth: 18, height: 18, padding: '0 5px', borderRadius: 9, background: 'linear-gradient(180deg,#f87171,#dc2626)', color: '#fff', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 8px -2px rgba(239,68,68,0.6)' }}>{t.badge}</span>
                  ) : null}
                </span>
                {active && <span style={{ position: 'absolute', left: 12, right: 12, bottom: -1, height: 2, borderRadius: 2, background: color, boxShadow: `0 0 12px ${color}` }} />}
              </Link>
            )
          })}
        </div>
      </div>
    </>
  )
}

export const NAV_OFFSET = 114 // app navbar (64) + module bar (50)

// Rounded tile holding a module's logo / icon.
export function MarkTile({ color, size = 26, children, solid }) {
  return (
    <span style={{
      width: size, height: size, borderRadius: size * 0.3, flexShrink: 0,
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      background: solid || `linear-gradient(145deg, color-mix(in srgb, ${color} 32%, transparent), color-mix(in srgb, ${color} 12%, transparent))`,
      border: `1px solid color-mix(in srgb, ${color} 40%, transparent)`,
      boxShadow: `inset 0 1px 0 rgba(255,255,255,0.12), 0 4px 14px -6px ${color}`,
    }}>{children}</span>
  )
}

// Page title block: eyebrow, title, optional subtitle, actions on the right.
export function PageHeader({ eyebrow, title, subtitle, actions, color }) {
  return (
    <div className="pm-enter" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 22 }}>
      <div style={{ minWidth: 0 }}>
        {eyebrow && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: T.muted, fontSize: 12, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            {color && <span style={{ width: 6, height: 6, borderRadius: '50%', background: color, boxShadow: `0 0 10px ${color}` }} />}
            {eyebrow}
          </div>
        )}
        <h1 style={{ margin: eyebrow ? '6px 0 0' : 0, color: T.text, fontSize: 28, fontWeight: 700, letterSpacing: '-0.025em', lineHeight: 1.15 }}>{title}</h1>
        {subtitle && <p style={{ margin: '6px 0 0', color: T.muted, fontSize: 15, lineHeight: 1.5 }}>{subtitle}</p>}
      </div>
      {actions}
    </div>
  )
}

// Module home: big hero with the module mark.
export function HubHero({ mark, title, subtitle, color, children }) {
  return (
    <div className="pm-enter" style={{ marginBottom: 30 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        {mark}
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: T.muted, fontSize: 12, fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: color, boxShadow: `0 0 10px ${color}` }} />Module
          </div>
          <h1 style={{ margin: '4px 0 0', color: T.text, fontSize: 34, fontWeight: 800, letterSpacing: '-0.035em', lineHeight: 1.1 }}>{title}</h1>
        </div>
      </div>
      {subtitle && <p style={{ margin: '14px 0 0', color: T.muted, fontSize: 16, lineHeight: 1.55, maxWidth: 560 }}>{subtitle}</p>}
      {children}
    </div>
  )
}

// Clickable tile on a module home page.
export function HubCard({ to, color, icon, label, desc, stat, index = 0 }) {
  return (
    <Link to={to} className="pm-lift pm-enter"
      style={{
        position: 'relative', overflow: 'hidden', display: 'flex', alignItems: 'flex-start', gap: 16, padding: '20px 20px 20px 18px', borderRadius: 16, textDecoration: 'none',
        background: 'linear-gradient(180deg, rgba(255,255,255,0.03) 0%, rgba(255,255,255,0.008) 100%), #1b1b1f',
        border: `1px solid ${T.border}`,
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.04), 0 1px 2px rgba(0,0,0,0.35), 0 12px 32px -16px rgba(0,0,0,0.7)',
        animationDelay: `${index * 40}ms`,
      }}>
      <span aria-hidden style={{ position: 'absolute', inset: 0, pointerEvents: 'none', background: `radial-gradient(260px 120px at 0% 0%, color-mix(in srgb, ${color} 10%, transparent), transparent 70%)` }} />
      <span style={{
        position: 'relative', width: 46, height: 46, borderRadius: 13, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: `linear-gradient(145deg, color-mix(in srgb, ${color} 26%, transparent), color-mix(in srgb, ${color} 8%, transparent))`,
        border: `1px solid color-mix(in srgb, ${color} 35%, transparent)`,
        boxShadow: `inset 0 1px 0 rgba(255,255,255,0.10), 0 8px 20px -10px ${color}`,
      }}>{icon}</span>
      <span style={{ position: 'relative', minWidth: 0, flex: 1 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 10, color: T.text, fontWeight: 650, fontSize: 16.5, letterSpacing: '-0.01em' }}>
          {label}
          {stat && <span style={{ color, fontSize: 12, fontWeight: 600, padding: '2px 8px', borderRadius: 999, background: `color-mix(in srgb, ${color} 14%, transparent)`, border: `1px solid color-mix(in srgb, ${color} 28%, transparent)` }}>{stat}</span>}
        </span>
        <span style={{ display: 'block', color: T.muted, fontSize: 14, lineHeight: 1.55, marginTop: 4 }}>{desc}</span>
      </span>
      <svg className="pm-arrow" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={T.muted} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ position: 'relative', alignSelf: 'center', flexShrink: 0 }}>
        <path d="M5 12h14M13 6l6 6-6 6" />
      </svg>
    </Link>
  )
}
