import { useEffect, useState } from 'react'
import GadsNav, { GoogleMark } from './shared/GadsNav'
import { HubHero, HubCard } from '../../components/ModuleChrome'
import { gApi } from './shared/gApi'
import { C } from './shared/gUi'
import { daysAgoLocal, todayLocal } from '../../utils/dates'

const icon = (d, stroke) => (
  <svg fill="none" viewBox="0 0 24 24" stroke={stroke} strokeWidth={1.8} style={{ width: 22, height: 22 }}>
    <path strokeLinecap="round" strokeLinejoin="round" d={d} />
  </svg>
)

const CARDS = [
  { to: '/google/audit', color: '#4285F4', label: 'Daily checklist', desc: 'Work through an account’s audit, slide by slide.',
    d: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4' },
  { to: '/google/actions', color: '#FBBC05', label: 'Action items', desc: 'Client requests, from asked to done — and logged.', stat: 'open',
    d: 'M5 13l4 4L19 7' },
  { to: '/google/changelog', color: '#34A853', label: 'Change log', desc: 'Every budget, bid, keyword and asset change, and why.', stat: 'week',
    d: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z' },
  { to: '/google/audit-history', color: '#EA4335', label: 'Audit history', desc: 'Changes recorded during past checklist sessions.',
    d: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' },
  { to: '/google/admin', color: '#a8a29e', label: 'Settings', desc: 'Client accounts and team members.',
    d: 'M10.3 4.3c.4-1.7 2.9-1.7 3.4 0a1.7 1.7 0 002.6 1.1c1.5-.9 3.3.8 2.4 2.4a1.7 1.7 0 001 2.5c1.8.4 1.8 2.9 0 3.4a1.7 1.7 0 00-1 2.5c.9 1.5-.9 3.3-2.4 2.4a1.7 1.7 0 00-2.6 1c-.4 1.8-2.9 1.8-3.4 0a1.7 1.7 0 00-2.5-1c-1.5.9-3.3-.9-2.4-2.4a1.7 1.7 0 00-1-2.5c-1.8-.5-1.8-3 0-3.4a1.7 1.7 0 001-2.5c-.9-1.6.9-3.3 2.4-2.4 1 .6 2.3.1 2.5-1.1zM15 12a3 3 0 11-6 0 3 3 0 016 0z' },
]

export default function GadsHome() {
  const [stats, setStats] = useState({})

  useEffect(() => {
    Promise.all([
      gApi.changeStats({ date_from: daysAgoLocal(6), date_to: todayLocal() }).catch(() => null),
      gApi.actions().catch(() => null),
    ]).then(([week, actions]) => setStats({
      week: week ? `${week.total} this week` : null,
      open: actions ? `${actions.filter(a => a.status !== 'done').length} open` : null,
    }))
  }, [])

  return (
    <div style={{ minHeight: '100vh' }}>
      <GadsNav />
      <div style={{ maxWidth: 880, margin: '0 auto', padding: '52px 20px 80px' }}>
        <HubHero title="Google Ads" color={C.google} mark={<GoogleMark size={56} />}
          subtitle="Daily account audits, client requests and every budget, bid, keyword and asset change — with the why." />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
          {CARDS.map((card, i) => (
            <HubCard key={card.to} index={i} to={card.to} color={card.color} label={card.label} desc={card.desc}
              stat={card.stat ? stats[card.stat] : null} icon={icon(card.d, card.color)} />
          ))}
        </div>
      </div>
    </div>
  )
}
