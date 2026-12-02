import { useEffect, useState } from 'react'
import FbNav, { MetaMark } from './shared/FbNav'
import { fbApi } from './shared/fbApi'
import { HubHero, HubCard } from '../../components/ModuleChrome'
import { daysAgoLocal, todayLocal } from '../../utils/dates'

const CARDS = [
  {
    to: '/facebook/start',
    icon: (
      <svg viewBox="0 0 24 24" fill="white" style={{ width: 22, height: 22 }}>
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
      <svg fill="none" viewBox="0 0 24 24" stroke="#a78bfa" strokeWidth={1.8} style={{ width: 22, height: 22 }}>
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
      <svg fill="none" viewBox="0 0 24 24" stroke="#34d399" strokeWidth={1.8} style={{ width: 22, height: 22 }}>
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
      <svg fill="none" viewBox="0 0 24 24" stroke="#fb923c" strokeWidth={1.8} style={{ width: 22, height: 22 }}>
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

const ACTIONS_CARD = {
  to: '/facebook/actions', stat: 'open', accent: '#fbbf24', label: 'Action items', desc: 'Client requests, from asked to done — and logged.',
  icon: <svg fill="none" viewBox="0 0 24 24" stroke="#fbbf24" strokeWidth={1.9} style={{ width: 22, height: 22 }}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4M7 4h10a3 3 0 013 3v10a3 3 0 01-3 3H7a3 3 0 01-3-3V7a3 3 0 013-3z" /></svg>,
}
const SETTINGS_CARD = {
  to: '/facebook/admin', accent: '#a8a29e', label: 'Settings', desc: 'Media buyers, checklist and module settings.',
  icon: <svg fill="none" viewBox="0 0 24 24" stroke="#cbc6bf" strokeWidth={1.8} style={{ width: 22, height: 22 }}><path strokeLinecap="round" strokeLinejoin="round" d="M10.3 4.3c.4-1.7 2.9-1.7 3.4 0a1.7 1.7 0 002.6 1.1c1.5-.9 3.3.8 2.4 2.4a1.7 1.7 0 001 2.5c1.8.4 1.8 2.9 0 3.4a1.7 1.7 0 00-1 2.5c.9 1.5-.9 3.3-2.4 2.4a1.7 1.7 0 00-2.6 1c-.4 1.8-2.9 1.8-3.4 0a1.7 1.7 0 00-2.5-1c-1.5.9-3.3-.9-2.4-2.4a1.7 1.7 0 00-1-2.5c-1.8-.5-1.8-3 0-3.4a1.7 1.7 0 001-2.5c-.9-1.6.9-3.3 2.4-2.4 1 .6 2.3.1 2.5-1.1zM15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>,
}

export default function FbHome() {
  const [stats, setStats] = useState({})
  useEffect(() => {
    Promise.all([
      fbApi.changeStats({ date_from: daysAgoLocal(6), date_to: todayLocal() }).catch(() => null),
      fbApi.actions().catch(() => null),
    ]).then(([week, actions]) => setStats({
      week: week ? `${week.total} this week` : null,
      open: actions ? `${actions.filter(a => a.status !== 'done').length} open` : null,
    }))
  }, [])

  const cards = [CARDS[0], ACTIONS_CARD, { ...CARDS[3], stat: 'week' }, CARDS[1], CARDS[2], SETTINGS_CARD]
  return (
    <div style={{ minHeight: '100vh' }}>
      <FbNav />
      <div style={{ maxWidth: 880, margin: '0 auto', padding: '52px 20px 80px' }}>
        <HubHero title="Meta Ads" color="#1877f2" mark={<MetaMark size={56} />}
          subtitle="Daily account checks, client requests and a record of every change — all in one place." />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
          {cards.map((card, i) => (
            <HubCard key={card.to} index={i} to={card.to} color={card.accent} label={card.label} desc={card.desc}
              stat={card.stat ? stats[card.stat] : null}
              icon={card.to === '/facebook/start'
                ? <svg viewBox="0 0 24 24" fill="#4d9bff" style={{ width: 22, height: 22 }}><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" /></svg>
                : card.icon} />
          ))}
        </div>
      </div>
    </div>
  )
}
