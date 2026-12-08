import { fmtDate } from '../utils/dates'
import { useState, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { getSession, getSlideResponses } from '../utils/api'
import { generateSessionPDF } from '../utils/pdfGenerator'

const SECTIONS = [
  'Daily Performance',
  'Search Terms',
  'Assets & Landing Pages',
]

export default function SessionComplete() {
  const { sessionId } = useParams()
  const navigate = useNavigate()
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)
  const [pdfStatus, setPdfStatus] = useState('pending') // 'pending' | 'generating' | 'done' | 'error'

  useEffect(() => {
    getSession(sessionId)
      .then(sess => {
        setSession(sess)
        setLoading(false)
      })
      .catch(err => {
        console.error(err)
        setLoading(false)
      })
  }, [sessionId])

  // Auto-generate PDF once session is loaded
  useEffect(() => {
    if (!session) return
    if (pdfStatus !== 'pending') return

    setPdfStatus('generating')

    getSlideResponses(parseInt(sessionId))
      .then(grouped => {
        // Server returns object grouped by slide_number: { 1: [...], 2: [...], 3: [...] }
        // Build a map: slideResponsesMap[slideNumber][fieldKey] = fieldValue
        const map = {}
        Object.entries(grouped).forEach(([slideNum, rows]) => {
          const num = parseInt(slideNum)
          if (!map[num]) map[num] = {}
          rows.forEach(r => { map[num][r.field_key] = r.field_value || '' })
        })
        generateSessionPDF(session, map)
        setPdfStatus('done')
      })
      .catch(err => {
        console.error('PDF generation failed:', err)
        setPdfStatus('error')
      })
  }, [session])

  const handleDownloadAgain = () => {
    if (!session) return
    setPdfStatus('generating')
    getSlideResponses(parseInt(sessionId))
      .then(grouped => {
        const map = {}
        Object.entries(grouped).forEach(([slideNum, rows]) => {
          const num = parseInt(slideNum)
          if (!map[num]) map[num] = {}
          rows.forEach(r => { map[num][r.field_key] = r.field_value || '' })
        })
        generateSessionPDF(session, map)
        setPdfStatus('done')
      })
      .catch(err => {
        console.error('PDF generation failed:', err)
        setPdfStatus('error')
      })
  }

  const formatDate = fmtDate

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <svg className="w-10 h-10 animate-spin" fill="none" viewBox="0 0 24 24" style={{ color: '#2383e2' }}>
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg">
        {/* Success Icon */}
        <div className="text-center mb-8">
          <div className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-5" style={{ backgroundColor: 'rgba(68,131,97,0.1)', border: '2px solid rgba(68,131,97,0.3)' }}>
            <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" style={{ color: '#448361' }}>
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h1 className="text-3xl font-bold text-[#37352f]">Session Complete!</h1>
        </div>

        {/* PDF Status */}
        <div className="rounded-lg p-4 mb-4 flex items-center gap-3" style={{ backgroundColor: '#ffffff', border: '1px solid rgba(55,53,47,0.072)' }}>
          {pdfStatus === 'generating' && (
            <>
              <svg className="w-5 h-5 animate-spin flex-shrink-0" fill="none" viewBox="0 0 24 24" style={{ color: '#2383e2' }}>
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              <span className="text-sm text-[#37352f]">Downloading PDF report...</span>
            </>
          )}
          {pdfStatus === 'done' && (
            <>
              <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" style={{ color: '#448361' }}>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
              </svg>
              <span className="text-sm text-[#37352f]">PDF Downloaded</span>
              <button
                onClick={handleDownloadAgain}
                className="ml-auto text-xs font-medium transition-colors"
                style={{ color: '#2383e2' }}
                onMouseEnter={e => e.currentTarget.style.color = '#2383e2'}
                onMouseLeave={e => e.currentTarget.style.color = '#2383e2'}
              >
                Download Again
              </button>
            </>
          )}
          {pdfStatus === 'error' && (
            <>
              <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" style={{ color: '#d44c47' }}>
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
              <span className="text-sm" style={{ color: '#d44c47' }}>PDF generation failed</span>
              <button
                onClick={handleDownloadAgain}
                className="ml-auto text-xs font-medium transition-colors"
                style={{ color: '#2383e2' }}
                onMouseEnter={e => e.currentTarget.style.color = '#2383e2'}
                onMouseLeave={e => e.currentTarget.style.color = '#2383e2'}
              >
                Try Again
              </button>
            </>
          )}
          {pdfStatus === 'pending' && (
            <span className="text-sm text-[#5f5e5b]">Preparing PDF report...</span>
          )}
        </div>

        {/* Summary Card */}
        <div className="rounded-lg p-8 mb-6" style={{ backgroundColor: '#ffffff', border: '1px solid rgba(55,53,47,0.072)' }}>
          <h2 className="text-lg font-semibold text-[#37352f] mb-5 pb-4" style={{ borderBottom: '1px solid rgba(55,53,47,0.072)' }}>
            Session Summary
          </h2>

          {session && (
            <div className="space-y-3 mb-6">
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#5f5e5b]">Account</span>
                <span className="font-semibold text-[#37352f]">{session.account_name}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#5f5e5b]">Team Member</span>
                <span className="font-semibold text-[#37352f]">{session.team_member}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#5f5e5b]">Date</span>
                <span className="font-semibold text-[#37352f]">{formatDate(session.date)}</span>
              </div>
            </div>
          )}

          <div className="pt-5" style={{ borderTop: '1px solid rgba(55,53,47,0.072)' }}>
            <p className="text-xs font-semibold text-[#5f5e5b] mb-3">
              Sections Completed
            </p>
            <div className="space-y-2">
              {SECTIONS.map(section => (
                <div key={section} className="flex items-center gap-3">
                  <div className="w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0" style={{ backgroundColor: 'rgba(68,131,97,0.1)' }}>
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" style={{ color: '#448361' }}>
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <span className="text-sm text-[#5f5e5b]">{section}</span>
                  <span className="ml-auto text-xs font-medium" style={{ color: '#448361' }}>Complete</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row gap-3">
          <Link
            to="/google/audit-history"
            className="flex-1 py-3 px-6 text-[#37352f] rounded-lg font-semibold text-sm text-center transition-all"
            style={{ backgroundColor: '#2383e2' }}
            onMouseEnter={e => e.currentTarget.style.backgroundColor = '#2383e2'}
            onMouseLeave={e => e.currentTarget.style.backgroundColor = '#2383e2'}
          >
            View Change Log
          </Link>
          <Link
            to="/google/audit"
            className="flex-1 py-3 px-6 rounded-lg font-semibold text-sm text-center transition-all text-[#37352f]"
            style={{ backgroundColor: '#f7f7f5', border: '1px solid rgba(55,53,47,0.09)' }}
            onMouseEnter={e => e.currentTarget.style.borderColor = '#2383e2'}
            onMouseLeave={e => e.currentTarget.style.borderColor = 'rgba(55,53,47,0.09)'}
          >
            Start New Session
          </Link>
        </div>
      </div>
    </div>
  )
}
