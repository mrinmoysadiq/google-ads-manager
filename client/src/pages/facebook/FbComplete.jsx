import { useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { fbState, resetFbState } from './fbState'
import { fmtDate } from '../../utils/dates'

const QUESTIONS = [
  'Is the ad account active?',
  'Are there any rejected ads?',
  'Are leads syncing from Facebook to GHL correctly?',
]


export default function FbComplete() {
  const navigate = useNavigate()

  useEffect(() => {
    if (!fbState.buyer) navigate('/facebook', { replace: true })
  }, [navigate])

  const issueCount = fbState.items.filter(it => it.hasIssue).length
  const wasEditing = !!fbState.sessionId

  const handleAnotherAccount = () => {
    // Keep buyer + date, clear account + answers
    const buyer = fbState.buyer
    const date = fbState.date
    resetFbState()
    fbState.buyer = buyer
    fbState.date = date
    navigate('/facebook')
  }

  const handleEditThisAudit = () => {
    // sessionId and all answers stay in fbState — go back to checklist
    fbState.currentQuestion = 0
    navigate('/facebook/checklist')
  }

  const handleNewSession = () => {
    resetFbState()
    navigate('/facebook')
  }

  return (
    <div className="min-h-screen">
      <div className="flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">

          {/* Success icon */}
          <div className="flex justify-center mb-6">
            <div className="w-20 h-20 rounded-full flex items-center justify-center" style={{ backgroundColor: 'rgba(68,131,97,0.15)', border: '2px solid rgba(68,131,97,0.3)' }}>
              <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="#448361" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
          </div>

          <h1 className="text-2xl font-bold text-[#37352f] mb-6 text-center">
            {wasEditing ? 'Audit Updated!' : 'Audit Submitted!'}
          </h1>

          {/* Summary card */}
          <div className="bg-[#ffffff] border border-[rgba(55,53,47,0.104)] rounded-lg p-5 mb-6">
            <div className="space-y-2.5 mb-4">
              <div className="flex justify-between text-[15px]">
                <span className="text-[#787774]">Media Buyer</span>
                <span className="text-[#37352f] font-medium">{fbState.buyer}</span>
              </div>
              <div className="flex justify-between text-[15px]">
                <span className="text-[#787774]">Date</span>
                <span className="text-[#37352f] font-medium">{fmtDate(fbState.date)}</span>
              </div>
              <div className="flex justify-between text-[15px]">
                <span className="text-[#787774]">Ad Account</span>
                <span className="text-[#37352f] font-medium">{fbState.account}</span>
              </div>
              <div className="flex justify-between text-[15px] items-center pt-2.5 border-t border-[rgba(55,53,47,0.078)]">
                <span className="text-[#787774]">Issues flagged</span>
                {issueCount > 0 ? (
                  <span className="text-[15px] font-semibold px-2 py-0.5 rounded-full" style={{ backgroundColor: 'rgba(203,145,47,0.15)', color: '#cb912f' }}>
                    {issueCount} flagged
                  </span>
                ) : (
                  <span className="text-[15px] font-semibold px-2 py-0.5 rounded-full" style={{ backgroundColor: 'rgba(68,131,97,0.15)', color: '#448361' }}>
                    All clear ✓
                  </span>
                )}
              </div>
            </div>

            {/* Per-question summary */}
            <div className="space-y-1.5 pt-3 border-t border-[rgba(55,53,47,0.078)]">
              {QUESTIONS.map((q, i) => {
                const it = fbState.items[i]
                return (
                  <div key={i} className="flex items-start gap-2 text-[13px]">
                    <span className="mt-0.5 flex-shrink-0">
                      {it.hasIssue
                        ? <span style={{ color: '#cb912f' }}>⚠</span>
                        : <span style={{ color: '#448361' }}>✓</span>
                      }
                    </span>
                    <span style={{ color: it.hasIssue ? '#cb912f' : '#787774' }}>{q}</span>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col gap-3">
            <button onClick={handleEditThisAudit}
              className="w-full py-2.5 rounded-lg text-[15px] font-medium transition-all"
              style={{ backgroundColor: 'rgba(35,131,226,0.12)', color: '#2383e2', border: '1px solid rgba(35,131,226,0.3)' }}
              onMouseEnter={e => e.currentTarget.style.backgroundColor = 'rgba(35,131,226,0.2)'}
              onMouseLeave={e => e.currentTarget.style.backgroundColor = 'rgba(35,131,226,0.12)'}
            >
              ✏ Edit This Audit
            </button>

            <button onClick={handleAnotherAccount}
              className="w-full py-2.5 rounded-lg text-[15px] font-semibold text-[#37352f] transition-all"
              style={{ backgroundColor: '#448361' }}
              onMouseEnter={e => e.currentTarget.style.backgroundColor = '#448361'}
              onMouseLeave={e => e.currentTarget.style.backgroundColor = '#448361'}
            >
              + Audit Another Account
            </button>

            <div className="grid grid-cols-2 gap-3">
              <Link to="/facebook/audit-log"
                className="py-2.5 rounded-lg text-[15px] font-medium text-center transition-all"
                style={{ backgroundColor: 'rgba(55,53,47,0.054)', color: '#37352f', border: '1px solid rgba(55,53,47,0.072)' }}
                onMouseEnter={e => e.currentTarget.style.borderColor = 'rgba(55,53,47,0.16)'}
                onMouseLeave={e => e.currentTarget.style.borderColor = 'rgba(55,53,47,0.072)'}
              >
                View Audit Log
              </Link>
              <button onClick={handleNewSession}
                className="py-2.5 rounded-lg text-[15px] font-medium transition-all"
                style={{ backgroundColor: 'rgba(55,53,47,0.054)', color: '#787774', border: '1px solid rgba(55,53,47,0.072)' }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(55,53,47,0.16)'; e.currentTarget.style.color = '#37352f' }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(55,53,47,0.072)'; e.currentTarget.style.color = '#787774' }}
              >
                New Session
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
