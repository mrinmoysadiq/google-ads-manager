import { Link } from 'react-router-dom'
import FbNav from './shared/FbNav'

const CARDS = [
  {
    to: '/facebook/start',
    icon: (
      <svg viewBox="0 0 24 24" fill="white" style={{ width: 24, height: 24 }}>
        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
      </svg>
    ),
    iconBg: '#1877f2',
    accent: '#1877f2',
    accentAlpha: 'rgba(24,119,242,0.18)',
    label: 'Daily checklist',
    desc: 'Review each account: health, leads, issues and weak ads.',
  },
  {
    to: '/facebook/accounts',
    icon: (
      <svg fill="none" viewBox="0 0 24 24" stroke="#a78bfa" strokeWidth={1.8} style={{ width: 24, height: 24 }}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M3 14h18M10 4v16M6 4h12a2 2 0 012 2v12a2 2 0 01-2 2H6a2 2 0 01-2-2V6a2 2 0 012-2z" />
      </svg>
    ),
    iconBg: '#7c3aed',
    accent: '#a78bfa',
    accentAlpha: 'rgba(167,139,250,0.18)',
    label: 'Accounts',
    desc: 'All ad accounts, grouped into client folders.',
  },
  {
    to: '/facebook/audit-log',
    icon: (
      <svg fill="none" viewBox="0 0 24 24" stroke="#34d399" strokeWidth={1.8} style={{ width: 24, height: 24 }}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
      </svg>
    ),
    iconBg: '#059669',
    accent: '#34d399',
    accentAlpha: 'rgba(52,211,153,0.18)',
    label: 'Audit log',
    desc: 'See which days were audited and what was flagged.',
  },
  {
    to: '/facebook/changelog',
    icon: (
      <svg fill="none" viewBox="0 0 24 24" stroke="#fb923c" strokeWidth={1.8} style={{ width: 24, height: 24 }}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
      </svg>
    ),
    iconBg: '#c2410c',
    accent: '#fb923c',
    accentAlpha: 'rgba(251,146,60,0.18)',
    label: 'Change log',
    desc: 'Every change made to an account, and why.',
  },
]

export default function FbHome() {
  return (
    <div style={{ minHeight: '100vh', background: '#1b1b1b' }}>
      <FbNav />
      <div style={{ maxWidth: 760, margin: '0 auto', padding: '56px 20px' }}>
        <h1 style={{ margin: 0, color: '#d6d2ca', fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em' }}>Meta Ads</h1>
        <p style={{ margin: '8px 0 32px', color: '#8a8680', fontSize: 16 }}>Where do you want to start?</p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
          {CARDS.map(card => (
            <Link key={card.to} to={card.to}
              style={{ display: 'flex', alignItems: 'center', gap: 18, background: '#242424', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 14, padding: '22px 22px', textDecoration: 'none', transition: 'border-color .15s, background .15s' }}
              onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.18)'; e.currentTarget.style.background = '#282828' }}
              onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.08)'; e.currentTarget.style.background = '#242424' }}>
              <div style={{ width: 48, height: 48, borderRadius: 12, background: `${card.iconBg}22`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {card.icon}
              </div>
              <div style={{ minWidth: 0 }}>
                <p style={{ color: '#d6d2ca', fontWeight: 600, fontSize: 17, margin: '0 0 4px' }}>{card.label}</p>
                <p style={{ color: '#8a8680', fontSize: 14.5, lineHeight: 1.5, margin: 0 }}>{card.desc}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}
