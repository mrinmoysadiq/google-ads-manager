import { ModuleNav } from '../../../components/ModuleChrome'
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
    <span style={{ width: size, height: size, borderRadius: size * 0.3, background: 'linear-gradient(145deg, #3b8cff, #1466d8)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.25), 0 4px 14px -4px rgba(24,119,242,0.7)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
      <svg viewBox="0 0 24 24" fill="white" style={{ width: size * 0.62, height: size * 0.62 }}>
        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
      </svg>
    </span>
  )
}

export { NAV_OFFSET } from '../../../components/ModuleChrome'

// Module-level tab bar shared by every Meta Ads page. Sticks under the app navbar.
export default function FbNav() {
  return <ModuleNav home="/facebook" title="Meta Ads" color={C.meta} tabs={TABS} mark={<MetaMark size={26} />} />
}
