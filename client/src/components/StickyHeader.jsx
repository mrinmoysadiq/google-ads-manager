import { fmtDate } from '../utils/dates'

export default function StickyHeader({ session }) {
  if (!session) return null

  return (
    <div className="bg-[#ffffff] px-4 py-2.5 sticky top-16 z-40" style={{ borderBottom: '1px solid rgba(55,53,47,0.072)' }}>
      <div className="max-w-4xl mx-auto">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
          <div className="flex items-center gap-1.5">
            <span className="text-[#787774] font-medium">Account:</span>
            <span className="text-[#37352f] font-semibold">{session.account_name}</span>
          </div>
          <div className="text-[#2383e2] hidden sm:block">·</div>
          <div className="flex items-center gap-1.5">
            <span className="text-[#787774] font-medium">Team Member:</span>
            <span className="text-[#37352f] font-semibold">{session.team_member}</span>
          </div>
          <div className="text-[#2383e2] hidden sm:block">·</div>
          <div className="flex items-center gap-1.5">
            <span className="text-[#787774] font-medium">Date:</span>
            <span className="text-[#37352f] font-semibold">{fmtDate(session.date)}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
