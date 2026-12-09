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
            <div className="w-20 h-20 rounded-full flex items-center justify-center" style={{ backgroundColor: 'rgba(82,158,114,0.15)', border: '2px solid rgba(82,158,114,0.3)' }}>
              <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="#529e72" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
          </div>

          <h1 className="text-2xl font-bold text-[#e3e2e0] mb-6 text-center">
            {wasEditing ? 'Audit Updated!' : 'Audit Submitted!'}
          </h1>

          {/* Summary card */}
          <div className="bg-[#202020] border border-[rgba(255,255,255,0.109)] rounded-lg p-5 mb-6">
            <div className="space-y-2.5 mb-4">
              <div className="flex justify-between text-[15px]">
                <span className="text-[#a6a5a1]">Media Buyer</span>
                <span className="text-[#e3e2e0] font-medium">{fbState.buyer}</span>
              </div>
              <div className="flex justify-between text-[15px]">
                <span className="text-[#a6a5a1]">Date</span>
                <span className="text-[#e3e2e0] font-medium">{fmtDate(fbState.date)}</span>
              </div>
              <div className="flex justify-between text-[15px]">
                <span className="text-[#a6a5a1]">Ad Account</span>
                <span className="text-[#e3e2e0] font-medium">{fbState.account}</span>
              </div>
              <div className="flex justify-between text-[15px] items-center pt-2.5 border-t border-[rgba(255,255,255,0.082)]">
                <span className="text-[#a6a5a1]">Issues flagged</span>
                {issueCount > 0 ? (
                  <span className="text-[15px] font-semibold px-2 py-0.5 rounded-full" style={{ backgroundColor: 'rgba(202,152,73,0.15)', color: '#ca9849' }}>
                    {issueCount} flagged
                  </span>
                ) : (
                  <span className="text-[15px] font-semibold px-2 py-0.5 rounded-full" style={{ backgroundColor: 'rgba(82,158,114,0.15)', color: '#529e72' }}>
                    All clear ✓
                  </span>
                )}
              </div>
            </div>

            {/* Per-question summary */}
            <div className="space-y-1.5 pt-3 border-t border-[rgba(255,255,255,0.082)]">
              {QUESTIONS.map((q, i) => {
                const it = fbState.items[i]
                return (
                  <div key={i} className="flex items-start gap-2 text-[13px]">
                    <span className="mt-0.5 flex-shrink-0">
                      {it.hasIssue
                        ? <span style={{ color: '#ca9849' }}>⚠</span>
                        : <span style={{ color: '#529e72' }}>✓</span>
                      }
                    </span>
                    <span style={{ color: it.hasIssue ? '#ca9849' : '#a6a5a1' }}>{q}</span>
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
              className="w-full py-2.5 rounded-lg text-[15px] font-semibold text-[#e3e2e0] transition-all"
              style={{ backgroundColor: '#529e72' }}
              onMouseEnter={e => e.currentTarget.style.backgroundColor = '#529e72'}
              onMouseLeave={e => e.currentTarget.style.backgroundColor = '#529e72'}
            >
              + Audit Another Account
            </button>

            <div className="grid grid-cols-2 gap-3">
              <Link to="/facebook/audit-log"
                className="py-2.5 rounded-lg text-[15px] font-medium text-center transition-all"
                style={{ backgroundColor: 'rgba(255,255,255,0.057)', color: '#e3e2e0', border: '1px solid rgba(255,255,255,0.076)' }}
                onMouseEnter={e => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.168)'}
                onMouseLeave={e => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.076)'}
              >
                View Audit Log
              </Link>
              <button onClick={handleNewSession}
                className="py-2.5 rounded-lg text-[15px] font-medium transition-all"
                style={{ backgroundColor: 'rgba(255,255,255,0.057)', color: '#a6a5a1', border: '1px solid rgba(255,255,255,0.076)' }}
                onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.168)'; e.currentTarget.style.color = '#e3e2e0' }}
                onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(255,255,255,0.076)'; e.currentTarget.style.color = '#a6a5a1' }}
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
