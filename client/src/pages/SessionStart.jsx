import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import Select from 'react-select'
import toast from 'react-hot-toast'
import { getAccounts, getTeamMembers, createSession, createTeamMember } from '../utils/api'
import { getUser } from '../utils/auth'
import DateInput from '../components/DateInput'

const today = () => {
  const d = new Date()
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

export default function SessionStart() {
  const navigate = useNavigate()
  const [accounts, setAccounts] = useState([])
  const [teamMembers, setTeamMembers] = useState([])
  const [selectedMember, setSelectedMember] = useState(null)
  const [selectedAccount, setSelectedAccount] = useState(null)
  const [date, setDate] = useState(today())
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const appUser = getUser()
    Promise.all([getAccounts(), getTeamMembers()])
      .then(async ([accts, members]) => {
        const activeMembers = members.filter(m => m.active).map(m => ({ value: m.name, label: m.name }))
        setAccounts(accts.filter(a => a.active).map(a => ({ value: a.name, label: a.name })))
        setTeamMembers(activeMembers)
        // Pre-fill from logged-in user — auto-create if not in list yet
        if (appUser) {
          const match = activeMembers.find(m => m.label.toLowerCase() === appUser.name.toLowerCase())
          if (match) {
            setSelectedMember(match)
          } else {
            try {
              const created = await createTeamMember(appUser.name)
              const newOpt = { value: created.name, label: created.name }
              setTeamMembers(prev => [...prev, newOpt])
              setSelectedMember(newOpt)
            } catch { /* ignore — user can still proceed manually */ }
          }
        }
        setLoading(false)
      })
      .catch(err => {
        console.error(err)
        toast.error('Failed to load data. Is the server running?')
        setLoading(false)
      })
  }, [])

  const canSubmit = selectedMember && selectedAccount && date && !submitting

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!canSubmit) return

    setSubmitting(true)
    try {
      const session = await createSession({
        team_member: selectedMember.value,
        account_name: selectedAccount.value,
        date,
      })
      toast.success('Session started!')
      navigate(`/checklist/${session.id}`)
    } catch (err) {
      console.error(err)
      toast.error('Failed to create session')
      setSubmitting(false)
    }
  }

  const selectStyles = {
    control: (base, state) => ({
      ...base,
      backgroundColor: '#202020',
      borderColor: state.isFocused ? 'rgba(35,131,226,0.6)' : 'rgba(255,255,255,0.168)',
      boxShadow: state.isFocused ? '0 0 0 1px #2383e2' : 'none',
      '&:hover': { borderColor: '#2383e2' },
      borderRadius: '8px',
      minHeight: '42px',
      fontSize: '14px',
      color: '#e3e2e0',
    }),
    menu: (base) => ({ ...base, backgroundColor: '#252525', border: 'none', boxShadow: 'rgba(0,0,0,0.125) 0 0 0 1px, rgba(0,0,0,0.25) 0 3px 6px, rgba(0,0,0,0.5) 0 9px 24px' }),
    option: (base, state) => ({
      ...base,
      backgroundColor: state.isSelected ? 'rgba(35,131,226,0.1)' : state.isFocused ? 'rgba(255,255,255,0.063)' : 'transparent',
      color: '#e3e2e0',
      fontSize: '14px',
    }),
    singleValue: (base) => ({ ...base, color: '#e3e2e0' }),
    placeholder: (base) => ({ ...base, color: '#a6a5a1' }),
    input: (base) => ({ ...base, color: '#e3e2e0' }),
    multiValue: (base) => ({ ...base, backgroundColor: 'rgba(35,131,226,0.13)' }),
    multiValueLabel: (base) => ({ ...base, color: '#e3e2e0' }),
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        {/* Header */}
        <h1 className="text-[28px] font-bold text-[#e3e2e0] tracking-tight mb-7 text-center">Start daily checklist</h1>

        {/* Card */}
        <div className="rounded-lg p-8" style={{ backgroundColor: '#202020', border: '1px solid rgba(255,255,255,0.076)' }}>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <svg className="w-8 h-8 animate-spin" fill="none" viewBox="0 0 24 24" style={{ color: '#2383e2' }}>
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Your Name */}
              <div>
                <label className="block text-sm font-semibold text-[#a6a5a1] mb-2">
                  Your Name <span className="text-[#df5452]">*</span>
                </label>
                <Select
                  options={teamMembers}
                  value={selectedMember}
                  onChange={setSelectedMember}
                  placeholder="Select team member..."
                  styles={selectStyles}
                  isSearchable
                  classNamePrefix="react-select"
                />
              </div>

              {/* Date */}
              <div>
                <label className="block text-sm font-semibold text-[#a6a5a1] mb-2">
                  Date <span className="text-[#df5452]">*</span>
                </label>
                <DateInput
                  value={date}
                  onChange={e => setDate(e.target.value)}
                  className="w-full rounded-lg px-3 py-2.5 text-sm focus:outline-none transition-colors text-[#e3e2e0]"
                  style={{
                    backgroundColor: '#252525',
                    border: '1px solid rgba(255,255,255,0.113)',
                  }}
                  onFocus={e => e.target.style.borderColor = '#2383e2'}
                  onBlur={e => e.target.style.borderColor = 'rgba(255,255,255,0.113)'}
                />
              </div>

              {/* Ad Account */}
              <div>
                <label className="block text-sm font-semibold text-[#a6a5a1] mb-2">
                  Ad Account <span className="text-[#df5452]">*</span>
                </label>
                <Select
                  options={accounts}
                  value={selectedAccount}
                  onChange={setSelectedAccount}
                  placeholder="Search and select account..."
                  styles={selectStyles}
                  isSearchable
                  classNamePrefix="react-select"
                />
              </div>

              {/* Submit */}
              <button
                type="submit"
                disabled={!canSubmit}
                className={`w-full py-3 px-6 rounded-lg font-semibold text-sm transition-all ${
                  canSubmit
                    ? 'text-[#e3e2e0] hover:-translate-y-0.5'
                    : 'cursor-not-allowed'
                }`}
                style={canSubmit
                  ? { backgroundColor: '#2383e2' }
                  : { backgroundColor: '#2f2f2f', color: '#8b8a86' }
                }
                onMouseEnter={e => { if (canSubmit) e.currentTarget.style.backgroundColor = '#2383e2' }}
                onMouseLeave={e => { if (canSubmit) e.currentTarget.style.backgroundColor = '#2383e2' }}
              >
                {submitting ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Starting...
                  </span>
                ) : (
                  'Start Checklist →'
                )}
              </button>
            </form>
          )}
        </div>

        {/* Footer links */}
        <div className="text-center mt-6 flex justify-center gap-6 text-sm text-[#a6a5a1]">
          <a href="/google/changelog" className="transition-colors hover:text-[#2383e2]">View Change Log</a>
          <a href="/google/admin" className="transition-colors hover:text-[#2383e2]">Admin Panel</a>
        </div>
      </div>
    </div>
  )
}
