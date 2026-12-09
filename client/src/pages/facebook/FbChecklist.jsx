import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import api from '../../utils/api'
import { fbState } from './fbState'
import { fmtDate } from '../../utils/dates'

// ─── Question definitions ─────────────────────────────────────────────────────
const QUESTIONS = [
  {
    text: 'Is the ad account active?',
    issueOnNo: true,
    verifyOnYes: true,
    issuePlaceholder: 'Describe why the account is inactive and what steps you took…',
  },
  {
    text: 'Are there any rejected ads?',
    issueOnYes: true,
    verifyOnNo: true,
    issuePlaceholder: 'Which ads were rejected and how did you resolve it?',
  },
  {
    text: 'Are leads syncing from Facebook to GHL correctly?',
    issueOnNo: true,
    verifyOnYes: true,
    issuePlaceholder: 'Describe the sync issue and resolution steps taken…',
  },
]

const CHECKLIST_COUNT = QUESTIONS.length   // 4
const TOTAL = CHECKLIST_COUNT + 2          // 6 — +performance, +flagged ads
const PERF_IDX = CHECKLIST_COUNT           // 4
const FLAGS_IDX = CHECKLIST_COUNT + 1      // 5

const ACTIONS = [
  'Paused Ad',
  'Reduced Budget',
  'Changed Creative',
  'Killed Campaign',
  'Moved to Different Ad Set',
  'Other',
]

// ─── Helpers ──────────────────────────────────────────────────────────────────
function dateRange(sessionDate, days) {
  const to = new Date(sessionDate)
  const from = new Date(sessionDate)
  from.setDate(from.getDate() - (days - 1))
  const fmt = d => d.toISOString().slice(0, 10)
  return { from: fmt(from), to: fmt(to) }
}

function isIssueAnswer(qIdx, answer) {
  const q = QUESTIONS[qIdx]
  if (q.issueOnYes && answer === 'yes') return true
  if (q.issueOnNo && answer === 'no') return true
  return false
}

function isChecklistComplete(idx) {
  const it = fbState.items[idx]
  if (!it.answer) return false
  if (it.hasIssue) return !!(it.issueText.trim() || it.issueImage)
  return !!(it.chatText.trim() || it.image)
}

function isPerfComplete() {
  if (fbState.campaignGroups.length > 0) {
    return fbState.campaignPerformance.length > 0 &&
      fbState.campaignPerformance.every(c => c.days7.leads.trim() && c.days7.cpl.trim() && c.days3.leads.trim() && c.days3.cpl.trim())
  }
  const { days7, days3 } = fbState.performanceData
  return !!(days7.leads.trim() && days7.cpl.trim() && days3.leads.trim() && days3.cpl.trim())
}

function isFlagsComplete() {
  if (!fbState.flaggedAdsAnswered) return false
  if (fbState.flaggedAdsAnswered === 'no') return !!(fbState.flaggedAdsNoVerification || '').trim()
  // yes — must have at least one fully-filled ad
  return fbState.flaggedAds.length > 0 &&
    fbState.flaggedAds.every(a => a.ad_name.trim() && a.campaign_name.trim() && a.action_taken)
}

function isComplete(idx) {
  if (idx < CHECKLIST_COUNT) return isChecklistComplete(idx)
  if (idx === PERF_IDX) return isPerfComplete()
  if (idx === FLAGS_IDX) return isFlagsComplete()
  return false
}

function getButtonStyle(qIdx, side, selectedAnswer) {
  const isSelected = selectedAnswer === side
  if (!isSelected) return { backgroundColor: 'transparent', color: '#a6a5a1', border: '1px solid rgba(255,255,255,0.095)' }
  const isBad = isIssueAnswer(qIdx, side)
  if (isBad) return { backgroundColor: '#df5452', color: '#fff', border: 'none' }
  return { backgroundColor: '#529e72', color: '#fff', border: 'none' }
}

function readFileAsBase64(file) {
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = (e) => resolve(e.target.result)
    reader.readAsDataURL(file)
  })
}

// ─── Performance Card (index 4) ───────────────────────────────────────────────
const numInput = "w-full bg-[#202020] border border-[rgba(255,255,255,0.137)] rounded-lg px-3 py-2.5 text-[#e3e2e0] text-[15px] placeholder-[#8b8a86] outline-none focus:border-[#2383e2] transition-colors"

function PerfInputPair({ label7, label3, val7, val3, onChange7, onChange3, targetCpl }) {
  const range7 = dateRange(fbState.date, 7)
  const range3 = dateRange(fbState.date, 3)
  const cplWarning7 = targetCpl && val7.cpl && parseFloat(val7.cpl) >= targetCpl * 2
  const cplWarning3 = targetCpl && val3.cpl && parseFloat(val3.cpl) >= targetCpl * 2
  return (
    <div className="rounded-lg border border-[rgba(255,255,255,0.096)] bg-[#252525] p-4 mb-3">
      {label7 && <p className="text-[15px] font-semibold text-[#e3e2e0] mb-3">{label7}</p>}
      <div className="mb-3">
        <div className="flex items-center justify-between mb-2">
          <p className="text-[13px] font-medium text-[#a6a5a1]">Last 7 Days</p>
          <span className="text-[13px] text-[#a6a5a1] bg-[#202020] rounded px-2 py-0.5">{range7.from} → {range7.to}</span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[13px] text-[#a6a5a1] mb-1">Leads</label>
            <input type="number" min="0" value={val7.leads} onChange={e => onChange7('leads', e.target.value)} placeholder="e.g. 24" className={numInput} />
          </div>
          <div>
            <label className="block text-[13px] text-[#a6a5a1] mb-1">
              CPL {targetCpl && <span className="ml-1 font-normal normal-case" style={{ color: '#8b8a86' }}>target: {targetCpl}</span>}
            </label>
            <input type="number" min="0" step="0.01" value={val7.cpl} onChange={e => onChange7('cpl', e.target.value)} placeholder="e.g. 85.00"
              className={numInput + (cplWarning7 ? ' border-[#df5452]/60' : '')} />
            {cplWarning7 && <p className="text-[13px] mt-1" style={{ color: '#df5452' }}>⚠ CPL ≥ 2× target</p>}
          </div>
        </div>
      </div>
      <div>
        <div className="flex items-center justify-between mb-2">
          <p className="text-[13px] font-medium text-[#a6a5a1]">Last 3 Days</p>
          <span className="text-[13px] text-[#a6a5a1] bg-[#202020] rounded px-2 py-0.5">{range3.from} → {range3.to}</span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[13px] text-[#a6a5a1] mb-1">Leads</label>
            <input type="number" min="0" value={val3.leads} onChange={e => onChange3('leads', e.target.value)} placeholder="e.g. 8" className={numInput} />
          </div>
          <div>
            <label className="block text-[13px] text-[#a6a5a1] mb-1">
              CPL {targetCpl && <span className="ml-1 font-normal normal-case" style={{ color: '#8b8a86' }}>target: {targetCpl}</span>}
            </label>
            <input type="number" min="0" step="0.01" value={val3.cpl} onChange={e => onChange3('cpl', e.target.value)} placeholder="e.g. 80.00"
              className={numInput + (cplWarning3 ? ' border-[#df5452]/60' : '')} />
            {cplWarning3 && <p className="text-[13px] mt-1" style={{ color: '#df5452' }}>⚠ CPL ≥ 2× target</p>}
          </div>
        </div>
      </div>
    </div>
  )
}

function PerformanceCard({ sessionDate, rerender }) {
  const groups = fbState.campaignGroups
  const isMulti = groups.length > 0
  const complete = isPerfComplete()

  // Single-campaign handlers
  const set7 = (field, val) => { fbState.performanceData.days7[field] = val; rerender() }
  const set3 = (field, val) => { fbState.performanceData.days3[field] = val; rerender() }

  // Multi-campaign handlers
  const setCamp7 = (i, field, val) => { fbState.campaignPerformance[i].days7[field] = val; rerender() }
  const setCamp3 = (i, field, val) => { fbState.campaignPerformance[i].days3[field] = val; rerender() }

  return (
    <div className="bg-[#202020] border border-[rgba(255,255,255,0.109)] rounded-lg p-6 mb-4">
      <div className="flex items-center gap-2 mb-1">
        <span className="text-lg">📊</span>
        <p className="text-lg font-semibold text-[#e3e2e0]">Performance Review</p>
      </div>
      <p className="text-[13px] text-[#a6a5a1] mb-5">
        {isMulti
          ? `Enter results per campaign group. ${groups.length} campaigns configured for this account.`
          : 'Enter the actual results from your ad account for the periods below.'}
      </p>

      {isMulti ? (
        fbState.campaignPerformance.map((c, i) => (
          <PerfInputPair
            key={c.id}
            label7={c.name}
            val7={c.days7}
            val3={c.days3}
            targetCpl={c.target_cpl}
            onChange7={(f, v) => setCamp7(i, f, v)}
            onChange3={(f, v) => setCamp3(i, f, v)}
          />
        ))
      ) : (
        <PerfInputPair
          val7={fbState.performanceData.days7}
          val3={fbState.performanceData.days3}
          onChange7={set7}
          onChange3={set3}
        />
      )}

      <div className="mt-3">
        {complete
          ? <span className="text-[13px] font-medium px-2 py-1 rounded-full bg-[#529e72]/15 text-[#529e72]">✓ Complete</span>
          : <span className="text-[13px] font-medium px-2 py-1 rounded-full bg-[#ca9849]/15 text-[#ca9849]">
              {isMulti ? `Fill in all fields for each campaign` : 'Fill in all 4 fields to continue'}
            </span>
        }
      </div>
    </div>
  )
}

// ─── Flagged Ads Card (index 5) ───────────────────────────────────────────────
function mkAd() { return { ad_name: '', campaign_name: '', action_taken: '', notes: '', screenshot: null } }

function FlaggedAdsCard({ rerender }) {
  const answered = fbState.flaggedAdsAnswered
  const ads = fbState.flaggedAds
  const [focusedAdIdx, setFocusedAdIdx] = useState(0)

  async function handlePasteForAd(e, idx) {
    const items = e.clipboardData?.items
    if (!items) return
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        e.preventDefault()
        const blob = item.getAsFile()
        const b64 = await readFileAsBase64(blob)
        fbState.flaggedAds[idx].screenshot = b64
        rerender()
        break
      }
    }
  }

  function setAnswer(val) {
    fbState.flaggedAdsAnswered = val
    if (val === 'no') { fbState.flaggedAds = []; fbState.flaggedAdsNoVerification = '' }
    if (val === 'yes') { fbState.flaggedAdsNoVerification = ''; if (fbState.flaggedAds.length === 0) fbState.flaggedAds = [mkAd()] }
    rerender()
  }

  function setAdField(idx, field, val) {
    fbState.flaggedAds[idx][field] = val
    rerender()
  }

  function addAd() { fbState.flaggedAds.push(mkAd()); setFocusedAdIdx(fbState.flaggedAds.length - 1); rerender() }
  function removeAd(idx) { fbState.flaggedAds.splice(idx, 1); rerender() }

  const complete = isFlagsComplete()

  return (
    <div className="bg-[#202020] border border-[rgba(255,255,255,0.109)] rounded-lg p-6 mb-4">
      <div className="flex items-center gap-2 mb-1">
        <span className="text-lg">⚠️</span>
        <p className="text-lg font-semibold text-[#e3e2e0]">Underperforming Ads</p>
      </div>
      <p className="text-[15px] text-[#a6a5a1] mb-6">
        Are there any ads with a <strong className="text-[#ca9849]">CPL of at least 2×</strong> the target and <strong className="text-[#ca9849]">spending of at least 2×</strong> the target CPL?
      </p>

      {/* Yes / No */}
      <div className="grid grid-cols-2 gap-3 mb-5">
        {['yes', 'no'].map(side => (
          <button key={side} onClick={() => setAnswer(side)}
            className="py-3 rounded-lg text-[15px] font-semibold capitalize transition-all"
            style={{
              backgroundColor: answered === side
                ? (side === 'yes' ? '#df5452' : '#529e72')
                : 'transparent',
              color: answered === side ? '#fff' : '#a6a5a1',
              border: answered === side ? 'none' : '1px solid rgba(255,255,255,0.095)',
            }}
          >{side === 'yes' ? 'Yes — log them' : 'No issues'}</button>
        ))}
      </div>

      {/* Ad entries */}
      {answered === 'yes' && (
        <div>
          {ads.map((ad, idx) => (
            <div key={idx} className="rounded-lg border border-[#df5452]/20 bg-[#252525] p-4 mb-3">
              <div className="flex items-center justify-between mb-3">
                <p className="text-[13px] font-semibold text-[#df5452]">Ad #{idx + 1}</p>
                {ads.length > 1 && (
                  <button onClick={() => removeAd(idx)} className="text-[13px] text-[#a6a5a1] hover:text-[#df5452] transition-colors">✕ Remove</button>
                )}
              </div>

              <div className="space-y-3" onClick={() => setFocusedAdIdx(idx)}>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[13px] font-medium text-[#a6a5a1] mb-1.5">Ad Name <span className="text-[#df5452]">*</span></label>
                    <input
                      value={ad.ad_name}
                      onChange={e => setAdField(idx, 'ad_name', e.target.value)}
                      placeholder="e.g. Summer Sale v2"
                      className="w-full bg-[#202020] border border-[rgba(255,255,255,0.137)] rounded-lg px-3 py-2.5 text-[#e3e2e0] text-[15px] placeholder-[#8b8a86] outline-none focus:border-[#2383e2] transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-[13px] font-medium text-[#a6a5a1] mb-1.5">Campaign Name <span className="text-[#df5452]">*</span></label>
                    <input
                      value={ad.campaign_name}
                      onChange={e => setAdField(idx, 'campaign_name', e.target.value)}
                      placeholder="e.g. Retargeting — June"
                      className="w-full bg-[#202020] border border-[rgba(255,255,255,0.137)] rounded-lg px-3 py-2.5 text-[#e3e2e0] text-[15px] placeholder-[#8b8a86] outline-none focus:border-[#2383e2] transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-[#a6a5a1] mb-1.5">Action Taken <span className="text-[#df5452]">*</span></label>
                  <div className="flex flex-wrap gap-2">
                    {ACTIONS.map(action => (
                      <button key={action} onClick={() => setAdField(idx, 'action_taken', action)}
                        className="text-[13px] font-medium rounded-lg px-3 py-2 transition-all"
                        style={{
                          background: ad.action_taken === action ? 'rgba(35,131,226,0.25)' : 'rgba(255,255,255,0.047)',
                          border: `1px solid ${ad.action_taken === action ? '#2383e2' : 'rgba(255,255,255,0.095)'}`,
                          color: ad.action_taken === action ? '#2383e2' : '#a6a5a1',
                        }}
                      >{action}</button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-[#a6a5a1] mb-1.5">Notes</label>
                  <textarea
                    value={ad.notes}
                    onChange={e => setAdField(idx, 'notes', e.target.value)}
                    placeholder="Any additional context — spend amount, time range, what you observed…"
                    rows={2}
                    className="w-full bg-[#202020] border border-[rgba(255,255,255,0.137)] rounded-lg px-3 py-2.5 text-[#e3e2e0] text-[15px] placeholder-[#8b8a86] outline-none focus:border-[#2383e2] transition-colors resize-none"
                  />
                </div>

                {/* Screenshot */}
                <div>
                  <label className="block text-[13px] font-medium text-[#a6a5a1] mb-1.5">Screenshot</label>
                  {ad.screenshot ? (
                    <div className="relative inline-block">
                      <img src={ad.screenshot} alt="Screenshot" className="max-h-32 rounded-lg border border-[#2f2f2f]" />
                      <button onClick={e => { e.stopPropagation(); setAdField(idx, 'screenshot', null) }}
                        className="absolute top-1 right-1 w-5 h-5 rounded-full flex items-center justify-center text-[13px]"
                        style={{ background: 'rgba(0,0,0,0.7)', color: '#fff' }}>×</button>
                    </div>
                  ) : (
                    <div
                      tabIndex={0}
                      onClick={() => setFocusedAdIdx(idx)}
                      onFocus={() => setFocusedAdIdx(idx)}
                      onPaste={e => handlePasteForAd(e, idx)}
                      className="flex flex-col items-center justify-center rounded-lg py-3 cursor-pointer transition-all outline-none"
                      style={{
                        border: `1px dashed ${focusedAdIdx === idx ? 'rgba(35,131,226,0.5)' : 'rgba(255,255,255,0.076)'}`,
                        background: focusedAdIdx === idx ? 'rgba(35,131,226,0.05)' : 'transparent',
                      }}
                    >
                      <span className="text-lg mb-0.5">📋</span>
                      <span className="text-[13px]" style={{ color: focusedAdIdx === idx ? '#2383e2' : '#8b8a86' }}>
                        {focusedAdIdx === idx ? 'Ready — ⌘V / Ctrl+V to paste' : 'Click here then ⌘V / Ctrl+V to paste'}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}

          <button onClick={addAd}
            className="w-full py-2.5 rounded-lg text-[15px] font-medium transition-all"
            style={{ background: 'rgba(223,84,82,0.08)', border: '1px dashed rgba(223,84,82,0.3)', color: '#df5452' }}
          >+ Log another ad</button>
        </div>
      )}

      {answered === 'no' && (
        <div className="rounded-lg border border-[#529e72]/30 bg-[#252525] p-4">
          <p className="text-[13px] font-semibold text-[#529e72] mb-3">✓ Verification <span className="text-[#df5452]">*</span></p>
          <textarea
            className="w-full bg-transparent text-[#e3e2e0] text-[15px] placeholder-[#8b8a86] resize-none outline-none min-h-[90px]"
            placeholder="Confirm you reviewed all active ads and none exceeded 2× target CPL and 2× target spend…"
            value={fbState.flaggedAdsNoVerification || ''}
            onChange={e => { fbState.flaggedAdsNoVerification = e.target.value; rerender() }}
          />
        </div>
      )}

      <div className="mt-3">
        {complete
          ? <span className="text-[13px] font-medium px-2 py-1 rounded-full bg-[#529e72]/15 text-[#529e72]">✓ Complete</span>
          : <span className="text-[13px] font-medium px-2 py-1 rounded-full bg-[#ca9849]/15 text-[#ca9849]">
              {!answered ? 'Answer Yes or No to continue' : 'Fill in all required fields for each flagged ad'}
            </span>
        }
      </div>
    </div>
  )
}

// ─── Main Checklist Component ─────────────────────────────────────────────────
export default function FbChecklist() {
  const navigate = useNavigate()
  const [, forceUpdate] = useState(0)
  const rerender = useCallback(() => forceUpdate(n => n + 1), [])
  const fileInputRef = useRef(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!fbState.buyer) navigate('/facebook/start', { replace: true })
  }, [navigate])

  const qi = fbState.currentQuestion

  // For checklist items only
  const q = qi < CHECKLIST_COUNT ? QUESTIONS[qi] : null
  const it = qi < CHECKLIST_COUNT ? fbState.items[qi] : null

  // Global paste listener (only active for checklist cards)
  useEffect(() => {
    if (qi >= CHECKLIST_COUNT) return
    const handler = async (e) => {
      const items = e.clipboardData?.items
      if (!items) return
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          e.preventDefault()
          const blob = item.getAsFile()
          const b64 = await readFileAsBase64(blob)
          if (fbState.items[qi].hasIssue) {
            fbState.items[qi].issueImage = b64
          } else {
            fbState.items[qi].image = b64
          }
          rerender()
          break
        }
      }
    }
    document.addEventListener('paste', handler)
    return () => document.removeEventListener('paste', handler)
  }, [qi, rerender])

  const handleAnswer = (ans) => {
    if (qi >= CHECKLIST_COUNT) return
    const item = fbState.items[qi]
    if (item.answer === ans) return
    if (ans === 'yes') { fbState.items[qi].issueText = ''; fbState.items[qi].issueImage = null }
    else { fbState.items[qi].chatText = ''; fbState.items[qi].image = null }
    fbState.items[qi].answer = ans
    fbState.items[qi].hasIssue = isIssueAnswer(qi, ans)
    rerender()
  }

  const handleFileAttach = async (e) => {
    const file = e.target.files?.[0]
    if (!file || !it) return
    const b64 = await readFileAsBase64(file)
    if (it.hasIssue) { fbState.items[qi].issueImage = b64 } else { fbState.items[qi].image = b64 }
    rerender()
    e.target.value = ''
  }

  const handlePrev = () => {
    if (qi > 0) { fbState.currentQuestion = qi - 1; rerender() }
  }

  const handleNext = () => {
    if (!isComplete(qi)) { toast.error('Please complete this card before proceeding'); return }
    if (qi < TOTAL - 1) { fbState.currentQuestion = qi + 1; rerender() }
  }

  const handleSubmit = async () => {
    // Validate all cards
    for (let i = 0; i < TOTAL; i++) {
      if (!isComplete(i)) {
        fbState.currentQuestion = i
        rerender()
        toast.error(i < CHECKLIST_COUNT ? `Question ${i + 1} is incomplete` : i === PERF_IDX ? 'Fill in the performance metrics' : 'Complete the underperforming ads card')
        return
      }
    }
    setSubmitting(true)
    try {
      const answers = QUESTIONS.map((q, i) => {
        const it = fbState.items[i]
        return {
          question: q.text,
          answer: it.answer,
          hasIssue: it.hasIssue,
          note: it.hasIssue ? it.issueText : it.chatText,
          image: it.hasIssue ? (it.issueImage || null) : (it.image || null),
        }
      })
      const issueCount = answers.filter(a => a.hasIssue).length

      // Build performance_data with date ranges
      const sessionDate = fbState.date
      const range7 = dateRange(sessionDate, 7)
      const range3 = dateRange(sessionDate, 3)
      let performance_data
      if (fbState.campaignGroups.length > 0) {
        performance_data = {
          type: 'multi',
          campaigns: fbState.campaignPerformance.map(c => ({
            id: c.id, name: c.name, target_cpl: c.target_cpl,
            days7: { ...c.days7, from: range7.from, to: range7.to },
            days3: { ...c.days3, from: range3.from, to: range3.to },
          })),
        }
      } else {
        const { days7, days3 } = fbState.performanceData
        performance_data = {
          days7: { leads: days7.leads, cpl: days7.cpl, from: range7.from, to: range7.to },
          days3: { leads: days3.leads, cpl: days3.cpl, from: range3.from, to: range3.to },
        }
      }

      const flagged_ads = fbState.flaggedAdsAnswered === 'yes' ? fbState.flaggedAds : []

      const payload = {
        date: sessionDate,
        media_buyer: fbState.buyer,
        ad_account: fbState.account,
        answers,
        issue_count: issueCount,
        performance_data,
        flagged_ads,
      }

      if (fbState.sessionId) {
        await api.patch(`/facebook/audit-sessions/${fbState.sessionId}`, payload)
        toast.success('Audit updated!')
      } else {
        const { data } = await api.post('/facebook/audit-sessions', payload)
        fbState.sessionId = data.id
        if (flagged_ads.length) toast.success(`Audit saved — ${flagged_ads.length} ad${flagged_ads.length > 1 ? 's' : ''} auto-logged to change log`)
        else toast.success('Audit saved!')
      }
      navigate('/facebook/complete')
    } catch (err) {
      console.error(err)
      toast.error('Failed to save audit. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const progress = Math.round(((qi + 1) / TOTAL) * 100)
  const completedCount = Array.from({ length: TOTAL }, (_, i) => i).filter(isComplete).length

  const activeImage = it ? (it.hasIssue ? it.issueImage : it.image) : null
  const removeImage = () => {
    if (!it) return
    if (it.hasIssue) { fbState.items[qi].issueImage = null } else { fbState.items[qi].image = null }
    rerender()
  }

  // Label for current card
  const cardLabel = qi < CHECKLIST_COUNT
    ? `Question ${qi + 1} of ${TOTAL}`
    : qi === PERF_IDX
      ? `Card 5 of ${TOTAL} — Performance`
      : `Card 6 of ${TOTAL} — Underperforming Ads`

  return (
    <div className="min-h-screen">
      <div className="max-w-2xl mx-auto px-4 py-8">

        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-1">
            <span className="text-[15px] text-[#a6a5a1]">{cardLabel} · {progress}%</span>
            <span className="text-[13px] text-[#a6a5a1]">{completedCount}/{TOTAL} complete</span>
          </div>
          <div className="w-full bg-[#252525] rounded-full h-2">
            <div className="h-2 rounded-full transition-all duration-300" style={{ width: `${progress}%`, backgroundColor: '#2383e2' }} />
          </div>
          <div className="mt-3 text-[13px] text-[#a6a5a1] flex items-center gap-2">
            <span>{fbState.buyer}</span>
            <span style={{ color: '#3d3d3d' }}>·</span>
            <span>{fbState.account}</span>
            <span style={{ color: '#3d3d3d' }}>·</span>
            <span>{fmtDate(fbState.date)}</span>
            {fbState.sessionId && (
              <span className="ml-1 px-1.5 py-0.5 rounded text-[13px] font-medium" style={{ backgroundColor: 'rgba(35,131,226,0.15)', color: '#2383e2' }}>editing</span>
            )}
          </div>
        </div>

        {/* Card content */}
        {qi === PERF_IDX ? (
          <PerformanceCard sessionDate={fbState.date} rerender={rerender} />
        ) : qi === FLAGS_IDX ? (
          <FlaggedAdsCard rerender={rerender} />
        ) : (
          /* Standard checklist card */
          <div className="bg-[#202020] border border-[rgba(255,255,255,0.109)] rounded-lg p-6 mb-4">
            <p className="text-lg font-semibold text-[#e3e2e0] mb-4">{q.text}</p>

            {qi === 2 && (
              <a href="https://developers.facebook.com/tools/lead-ads-testing" target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-2 mb-5 px-4 py-2.5 rounded-lg text-[15px] font-medium transition-all"
                style={{ background: 'rgba(24,119,242,0.12)', border: '1px solid rgba(24,119,242,0.3)', color: '#529cca', textDecoration: 'none' }}
                onMouseEnter={e => e.currentTarget.style.background = 'rgba(24,119,242,0.2)'}
                onMouseLeave={e => e.currentTarget.style.background = 'rgba(24,119,242,0.12)'}
              >
                <span>🧪</span>
                Test Lead Ads &amp; CRM Sync
                <span style={{ fontSize: 13, opacity: 0.6 }}>↗</span>
              </a>
            )}

            <div className="grid grid-cols-2 gap-3 mb-6">
              {['yes', 'no'].map(side => (
                <button key={side} onClick={() => handleAnswer(side)}
                  className="py-3 rounded-lg text-[15px] font-semibold capitalize transition-all"
                  style={getButtonStyle(qi, side, it.answer)}
                >{side === 'yes' ? 'Yes' : 'No'}</button>
              ))}
            </div>

            {it.answer && it.hasIssue && (
              <div className="rounded-lg border border-[#ca9849]/30 bg-[#252525] p-4">
                <p className="text-[13px] font-semibold text-[#ca9849] mb-3">⚠ Issue & Resolution <span className="text-[#df5452]">*</span></p>
                <textarea
                  className="w-full bg-transparent text-[#e3e2e0] text-[15px] placeholder-[#8b8a86] resize-none outline-none min-h-[90px]"
                  placeholder={q.issuePlaceholder || 'Describe the issue and resolution…'}
                  value={it.issueText}
                  onChange={e => { fbState.items[qi].issueText = e.target.value; rerender() }}
                />
                {it.issueImage && (
                  <div className="relative inline-block mt-2">
                    <img src={it.issueImage} alt="Issue" className="max-h-28 rounded-lg border border-[#2f2f2f]" />
                    <button onClick={removeImage} className="absolute top-1 right-1 bg-black/60 text-[#e3e2e0] rounded-full w-5 h-5 flex items-center justify-center text-[13px]">✕</button>
                  </div>
                )}
                <div className="flex items-center gap-3 mt-3 pt-3 border-t border-[rgba(255,255,255,0.082)]">
                  <button onClick={() => fileInputRef.current?.click()} className="text-[13px] text-[#a6a5a1] hover:text-[#e3e2e0] transition-colors">📎 Attach</button>
                  <span className="text-[13px] text-[#8b8a86]">or ⌘V / Ctrl+V to paste image</span>
                </div>
              </div>
            )}

            {it.answer && !it.hasIssue && (
              <div className="rounded-lg border border-[#529e72]/30 bg-[#252525] p-4">
                <p className="text-[13px] font-semibold text-[#529e72] mb-3">✓ Verification <span className="text-[#df5452]">*</span></p>
                <textarea
                  className="w-full bg-transparent text-[#e3e2e0] text-[15px] placeholder-[#8b8a86] resize-none outline-none min-h-[90px]"
                  placeholder="Describe what you verified…"
                  value={it.chatText}
                  onChange={e => { fbState.items[qi].chatText = e.target.value; rerender() }}
                />
                {it.image && (
                  <div className="relative inline-block mt-2">
                    <img src={it.image} alt="Verification" className="max-h-28 rounded-lg border border-[#2f2f2f]" />
                    <button onClick={removeImage} className="absolute top-1 right-1 bg-black/60 text-[#e3e2e0] rounded-full w-5 h-5 flex items-center justify-center text-[13px]">✕</button>
                  </div>
                )}
                <div className="flex items-center gap-3 mt-3 pt-3 border-t border-[rgba(255,255,255,0.082)]">
                  <button onClick={() => fileInputRef.current?.click()} className="text-[13px] text-[#a6a5a1] hover:text-[#e3e2e0] transition-colors">📎 Attach</button>
                  <span className="text-[13px] text-[#8b8a86]">or ⌘V / Ctrl+V to paste image</span>
                </div>
              </div>
            )}

            {it.answer && (
              <div className="mt-3">
                {isComplete(qi)
                  ? <span className="text-[13px] font-medium px-2 py-1 rounded-full bg-[#529e72]/15 text-[#529e72]">✓ Complete</span>
                  : <span className="text-[13px] font-medium px-2 py-1 rounded-full bg-[#ca9849]/15 text-[#ca9849]">⚠ Incomplete</span>
                }
              </div>
            )}
          </div>
        )}

        {/* Navigation */}
        <div className="flex items-center justify-between">
          {qi > 0 ? (
            <button onClick={handlePrev}
              className="px-5 py-2.5 rounded-lg text-[15px] font-medium transition-colors"
              style={{ backgroundColor: 'rgba(255,255,255,0.057)', color: '#a6a5a1', border: '1px solid rgba(255,255,255,0.076)' }}
            >← Prev</button>
          ) : <div />}

          {/* Dots */}
          <div className="flex gap-1.5">
            {Array.from({ length: TOTAL }, (_, i) => (
              <button key={i}
                onClick={() => { fbState.currentQuestion = i; rerender() }}
                className="rounded-full transition-all"
                style={{
                  width: i === qi ? '20px' : '8px',
                  height: '8px',
                  backgroundColor: isComplete(i) ? '#529e72' : i === qi ? '#2383e2' : 'rgba(255,255,255,0.142)',
                }}
              />
            ))}
          </div>

          {qi < TOTAL - 1 ? (
            <button onClick={handleNext}
              className="px-5 py-2.5 rounded-lg text-[15px] font-semibold text-[#e3e2e0] transition-colors"
              style={{ backgroundColor: '#2383e2' }}
              onMouseEnter={e => e.currentTarget.style.backgroundColor = '#2383e2'}
              onMouseLeave={e => e.currentTarget.style.backgroundColor = '#2383e2'}
            >Next →</button>
          ) : (
            <button onClick={handleSubmit} disabled={submitting}
              className="px-5 py-2.5 rounded-lg text-[15px] font-semibold text-[#e3e2e0] transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              style={{ backgroundColor: '#529e72' }}
              onMouseEnter={e => { if (!submitting) e.currentTarget.style.backgroundColor = '#529e72' }}
              onMouseLeave={e => e.currentTarget.style.backgroundColor = '#529e72'}
            >{submitting ? 'Saving…' : fbState.sessionId ? '✓ Update Audit' : '✓ Submit'}</button>
          )}
        </div>

        <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileAttach} />
      </div>
    </div>
  )
}
