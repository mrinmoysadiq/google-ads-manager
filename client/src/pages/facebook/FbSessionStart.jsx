import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import Select from 'react-select'
import toast from 'react-hot-toast'
import api from '../../utils/api'
import { fbState, resetFbState, mkCampaignPerf } from './fbState'
import { getUser, isAdmin } from '../../utils/auth'
import { todayLocal } from '../../utils/dates'
import FbNav from './shared/FbNav'
import AccountSelect from './shared/AccountSelect'
import DateInput from '../../components/DateInput'

const selectStyles = {
  control: (base, { isFocused }) => ({
    ...base, backgroundColor: '#222226',
    borderColor: isFocused ? '#575ECF' : 'rgba(255,255,255,0.1)',
    boxShadow: 'none', minHeight: '44px', fontSize: '14px',
    '&:hover': { borderColor: '#575ECF' },
  }),
  menu: (base) => ({ ...base, backgroundColor: '#222226', border: '1px solid rgba(255,255,255,0.12)', zIndex: 100 }),
  option: (base, { isSelected, isFocused }) => ({
    ...base,
    backgroundColor: isSelected ? '#575ECF' : isFocused ? 'rgba(87,94,207,0.15)' : 'transparent',
    color: '#dcd8d1', cursor: 'pointer',
  }),
  singleValue: (base) => ({ ...base, color: '#dcd8d1' }),
  placeholder: (base) => ({ ...base, color: '#9a968f' }),
  input: (base) => ({ ...base, color: '#dcd8d1' }),
  indicatorSeparator: () => ({ display: 'none' }),
}

const inputClass = 'w-full rounded-lg px-4 py-3 text-[15px] focus:outline-none bg-[#222226] border border-white/10 text-[#dcd8d1] focus:border-[#575ECF] transition-colors'

export default function FbSessionStart() {
  const navigate = useNavigate()
  const today = todayLocal()

  const [buyers, setBuyers] = useState([])
  const [accounts, setAccounts] = useState([])
  const [folders, setFolders] = useState([])
  const [loading, setLoading] = useState(true)

  const [buyer, setBuyer] = useState(fbState.buyer ? { value: fbState.buyer, label: fbState.buyer } : null)
  const [date, setDate] = useState(fbState.date || today)
  const [account, setAccount] = useState(fbState.account ? { value: fbState.account, label: fbState.account } : null)

  useEffect(() => {
    const appUser = getUser()
    Promise.all([
      api.get('/facebook/media-buyers'),
      api.get('/facebook/ad-accounts', { params: isAdmin() ? {} : { my_only: '1' } }),
      api.get('/facebook/folders'),
    ]).then(async ([b, a, f]) => {
      setBuyers(b.data)
      setAccounts(a.data)
      setFolders(f.data || [])
      // Pre-fill from logged-in user — auto-create if not in list yet
      if (appUser && !fbState.buyer) {
        const match = b.data.find(m => m.name.toLowerCase() === appUser.name.toLowerCase())
        if (match) {
          setBuyer({ value: match.name, label: match.name })
        } else {
          try {
            const { data: created } = await api.post('/facebook/media-buyers', { name: appUser.name })
            setBuyers(prev => [...prev, created])
            setBuyer({ value: created.name, label: created.name })
          } catch { /* ignore */ }
        }
      }
    }).catch(() => toast.error('Failed to load data'))
    .finally(() => setLoading(false))
  }, [])

  const buyerOptions = buyers.map(b => ({ value: b.name, label: b.name }))

  const canStart = buyer && date && account

  const handleStart = async () => {
    if (!canStart) return
    // Fetch campaign groups before resetting state
    let groups = []
    try {
      const { data } = await api.get('/facebook/campaign-groups', { params: { account_name: account.value } })
      groups = data || []
    } catch { /* no groups is fine */ }
    resetFbState()
    fbState.buyer = buyer.value
    fbState.date = date
    fbState.account = account.value
    fbState.currentQuestion = 0
    fbState.campaignGroups = groups
    fbState.campaignPerformance = groups.length > 0 ? mkCampaignPerf(groups) : []
    navigate('/facebook/checklist')
  }

  return (
    <div className="min-h-screen">
      <FbNav />
      <div className="flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          {/* Card */}
          <div className="bg-[#1b1b1f] border border-white/[0.08] rounded-xl p-8">
            <h1 className="text-[28px] font-bold text-[#ece9e3] tracking-tight mb-1">Start daily checklist</h1>
            <p className="text-[#9a968f] text-[15px] mb-8">Pick who, when and which account.</p>

            {loading ? (
              <div className="flex justify-center py-8">
                <svg className="animate-spin h-6 w-6 text-[#575ECF]" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/>
                </svg>
              </div>
            ) : (
              <div className="space-y-5">
                <div>
                  <label className="block text-[13px] font-medium text-[#9a968f] mb-2">Media Buyer</label>
                  <Select
                    styles={selectStyles}
                    options={buyerOptions}
                    value={buyer}
                    onChange={setBuyer}
                    placeholder="Select media buyer…"
                    isClearable
                    isDisabled
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-[#9a968f] mb-2">Date</label>
                  <DateInput
                    className={inputClass}
                    value={date}
                    onChange={e => setDate(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-[#9a968f] mb-2">Ad Account</label>
                  <AccountSelect
                    value={account?.value || null}
                    onChange={name => setAccount(name ? { value: name, label: name } : null)}
                    accounts={accounts}
                    folders={folders}
                    onAccountCreated={acct => setAccounts(prev => [...prev, acct].sort((x, y) => x.name.localeCompare(y.name)))}
                    onFolderCreated={f => setFolders(prev => [...prev, f])}
                    placeholder="Select or add an ad account…"
                  />
                  <p className="text-[12.5px] text-[#6a665f] mt-1.5">Not listed? Type its name to add it.</p>
                </div>
                <button
                  onClick={handleStart}
                  disabled={!canStart}
                  className="w-full py-3 rounded-lg text-[15px] font-semibold text-white transition-all mt-2 disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{ backgroundColor: canStart ? '#575ECF' : '#575ECF' }}
                  onMouseEnter={e => { if (canStart) e.currentTarget.style.backgroundColor = '#6B72D8' }}
                  onMouseLeave={e => { e.currentTarget.style.backgroundColor = '#575ECF' }}
                >
                  Start Checklist →
                </button>
              </div>
            )}
          </div>

          <div className="mt-4 text-center">
            <Link to="/facebook" className="text-[13px] text-[#9a968f] hover:text-[#dcd8d1] transition-colors">← Back to Facebook & Meta Ads</Link>
          </div>
        </div>
      </div>
    </div>
  )
}
