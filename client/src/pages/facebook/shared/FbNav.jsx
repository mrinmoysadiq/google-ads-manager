import { Link, useLocation } from 'react-router-dom'
import { C } from './fbUi'

const TABS = [
  { to: '/facebook', label: 'Overview', exact: true },
  { to: '/facebook/start', label: 'Daily checklist' },
  { to: '/facebook/accounts', label: 'Accounts' },
  { to: '/facebook/audit-log', label: 'Audit log' },
  { to: '/facebook/actions', label: 'Action items' },
  { to: '/facebook/changelog', label: 'Change log' },
  { to: '/facebook/admin', label: 'Settings' },
]

export function MetaMark({ size = 22 }) {
  return (
    <span style={{ width: size, height: size, borderRadius: size * 0.3, background: C.meta, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      <svg viewBox="0 0 24 24" fill="white" style={{ width: size * 0.62, height: size * 0.62 }}>
        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
      </svg>
    </span>
  )
}

// Height of the sticky bars above page content: app navbar (64) + this bar (46)
export const NAV_OFFSET = 110

// Module-level tab bar shared by every Meta Ads page. Sticks under the app navbar.
export default function FbNav() {
  const { pathname } = useLocation()
  const isActive = t => t.exact ? pathname === t.to : pathname.startsWith(t.to)

  return (
    <div style={{ background: '#1e1e1e', borderBottom: `1px solid ${C.border}`, position: 'sticky', top: 64, zIndex: 40, height: 46, boxSizing: 'border-box' }}>
      <div style={{ maxWidth: 1400, margin: '0 auto', padding: '0 20px', height: '100%', display: 'flex', alignItems: 'center', gap: 4, overflowX: 'auto' }}>
        <Link to="/facebook" style={{ display: 'flex', alignItems: 'center', gap: 8, paddingRight: 14, marginRight: 6, borderRight: `1px solid ${C.border}`, textDecoration: 'none', flexShrink: 0 }}>
          <MetaMark />
          <span style={{ color: C.text, fontWeight: 700, fontSize: 15 }}>Meta Ads</span>
        </Link>
        {TABS.map(t => {
          const active = isActive(t)
          return (
            <Link key={t.to} to={t.to}
              style={{ padding: '0 12px', height: '100%', display: 'flex', alignItems: 'center', boxSizing: 'border-box', fontSize: 14.5, fontWeight: active ? 600 : 500, color: active ? C.text : C.muted, textDecoration: 'none', borderBottom: `2px solid ${active ? C.meta : 'transparent'}`, whiteSpace: 'nowrap', flexShrink: 0 }}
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
