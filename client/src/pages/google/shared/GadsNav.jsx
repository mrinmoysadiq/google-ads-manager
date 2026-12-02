import { ModuleNav } from '../../../components/ModuleChrome'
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
    <span style={{ width: size, height: size, borderRadius: size * 0.3, background: 'linear-gradient(180deg,#ffffff,#e9edf3)', boxShadow: 'inset 0 -1px 0 rgba(0,0,0,0.08), 0 4px 14px -6px rgba(66,133,244,0.7)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      <svg viewBox="0 0 24 24" style={{ width: size * 0.66, height: size * 0.66 }}>
        <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.8z" />
        <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
        <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1z" />
        <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.8 3.6-4.9 6.7-4.9z" />
      </svg>
    </span>
  )
}

export { NAV_OFFSET } from '../../../components/ModuleChrome'

// Module-level tab bar shared by every Google Ads page. Sticks under the app navbar.
export default function GadsNav() {
  return <ModuleNav home="/google" title="Google Ads" color={C.google} tabs={TABS} mark={<GoogleMark size={26} />} />
}
