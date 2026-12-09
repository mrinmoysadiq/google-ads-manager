const STEPS = [
  { number: 1, title: 'Daily Performance' },
  { number: 2, title: 'Search Terms' },
  { number: 3, title: 'Assets & Landing Pages' },
]

export default function ProgressBar({ currentStep, totalSteps = 3 }) {
  return (
    <div className="bg-[#202020] px-4 py-4" style={{ borderBottom: '1px solid rgba(255,255,255,0.076)' }}>
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between">
          {STEPS.map((step, index) => {
            const isCompleted = step.number < currentStep
            const isCurrent = step.number === currentStep
            const isUpcoming = step.number > currentStep

            return (
              <div key={step.number} className="flex items-center flex-1">
                {/* Step circle + label */}
                <div className="flex flex-col items-center">
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center font-semibold text-sm border transition-all ${
                      isCompleted
                        ? 'bg-[#2383e2] border-[#2383e2] text-white'
                        : isCurrent
                        ? 'bg-[#2383e2] border-[#2383e2] text-white'
                        : 'bg-[#2f2f2f] border-[#2f2f2f] text-[#a6a5a1]'
                    }`}
                    style={isCurrent ? { boxShadow: '0 0 0 3px rgba(35,131,226,0.15)' } : {}}
                  >
                    {isCompleted ? (
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
                      </svg>
                    ) : (
                      step.number
                    )}
                  </div>
                  <span
                    className={`mt-1.5 text-xs font-medium text-center max-w-[90px] leading-tight ${
                      isCompleted
                        ? 'text-[#2383e2]'
                        : isCurrent
                        ? 'text-[#e3e2e0]'
                        : 'text-[#a6a5a1]'
                    }`}
                  >
                    {step.title}
                  </span>
                </div>

                {/* Connector line (not after last step) */}
                {index < STEPS.length - 1 && (
                  <div className="flex-1 h-0.5 mx-3 mt-[-18px]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ backgroundColor: step.number < currentStep ? '#2383e2' : '#2f2f2f' }}
                    />
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
