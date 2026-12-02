import { Link, useLocation } from 'react-router-dom'
import { C } from './gUi'

// Pages of the Google Ads module. `also` = other paths that belong to a tab (the checklist flow).
const TABS = [
  { to: '/google', label: 'Overview', exact: true },
  { to: '/google/audit', label: 'Daily checklist', exact: true, also: ['/checklist', '/complete'] },
  { to: '/google/actions', label: 'Action items' },
  { to: '/google/changelog', label: 'Change log' },
  { to: '/google/audit-history', label: 'Audit history' },
  { to: '/google/admin', label: 'Settings' },
]

// The four Google colours as a small mark.
export function GoogleMark({ size = 22 }) {
  return (
    <span style={{ width: size, height: size, borderRadius: size * 0.3, background: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      <svg viewBox="0 0 24 24" style={{ width: size * 0.66, height: size * 0.66 }}>
        <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.8z" />
        <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
        <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1z" />
        <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.8 3.6-4.9 6.7-4.9z" />
      </svg>
    </span>
  )
}

// Height of the sticky bars above page content: app navbar (64) + this bar (46)
export const NAV_OFFSET = 110

// Module-level tab bar shared by every Google Ads page. Sticks under the app navbar.
export default function GadsNav() {
  const { pathname } = useLocation()
  const isActive = t => (t.exact ? pathname === t.to : pathname.startsWith(t.to)) || (t.also || []).some(p => pathname.startsWith(p))

  return (
    <div style={{ background: '#1e1e1e', borderBottom: `1px solid ${C.border}`, position: 'sticky', top: 64, zIndex: 40, height: 46, boxSizing: 'border-box' }}>
      <div style={{ maxWidth: 1400, margin: '0 auto', padding: '0 20px', height: '100%', display: 'flex', alignItems: 'center', gap: 4, overflowX: 'auto' }}>
        <Link to="/google" style={{ display: 'flex', alignItems: 'center', gap: 8, paddingRight: 14, marginRight: 6, borderRight: `1px solid ${C.border}`, textDecoration: 'none', flexShrink: 0 }}>
          <GoogleMark />
          <span style={{ color: C.text, fontWeight: 700, fontSize: 15 }}>Google Ads</span>
        </Link>
        {TABS.map(t => {
          const active = isActive(t)
          return (
            <Link key={t.to} to={t.to}
              style={{ padding: '0 12px', height: '100%', display: 'flex', alignItems: 'center', boxSizing: 'border-box', fontSize: 14.5, fontWeight: active ? 600 : 500, color: active ? C.text : C.muted, textDecoration: 'none', borderBottom: `2px solid ${active ? C.google : 'transparent'}`, whiteSpace: 'nowrap', flexShrink: 0 }}
              onMouseEnter={e => { if (!active) e.currentTarget.style.color = C.text }}
              onMouseLeave={e => { if (!active) e.currentTarget.style.color = C.muted }}>
              {t.label}
            </Link>
          )
        })}
      </div>
    </div>
  )
}
