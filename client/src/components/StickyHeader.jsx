import { fmtDate } from '../utils/dates'

export default function StickyHeader({ session }) {
  if (!session) return null

  return (
    <div className="bg-[#1b1b1f] px-4 py-2.5 sticky top-16 z-40" style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
      <div className="max-w-4xl mx-auto">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-sm">
          <div className="flex items-center gap-1.5">
            <span className="text-[#9a968f] font-medium">Account:</span>
            <span className="text-[#dcd8d1] font-semibold">{session.account_name}</span>
          </div>
          <div className="text-[#575ECF] hidden sm:block">·</div>
          <div className="flex items-center gap-1.5">
            <span className="text-[#9a968f] font-medium">Team Member:</span>
            <span className="text-[#dcd8d1] font-semibold">{session.team_member}</span>
          </div>
          <div className="text-[#575ECF] hidden sm:block">·</div>
          <div className="flex items-center gap-1.5">
            <span className="text-[#9a968f] font-medium">Date:</span>
            <span className="text-[#dcd8d1] font-semibold">{fmtDate(session.date)}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
