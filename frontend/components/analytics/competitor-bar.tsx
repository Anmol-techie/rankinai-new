'use client'

export function CompetitorBar({
  name,
  shareOfVoice,
  maxSOV,
  rank,
  mentions,
  firstPositions,
  presenceScore,
}: {
  name: string
  shareOfVoice: number
  maxSOV: number
  rank: number
  mentions: number
  firstPositions: number
  presenceScore?: number
}) {
  const barWidth = Math.max(5, (shareOfVoice / (maxSOV || 1)) * 100)

  return (
    <div className="group relative flex items-center gap-4 p-4 rounded-xl bg-slate-50/80 hover:bg-slate-100/80 transition-colors">
      <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-slate-200/80 text-sm font-bold text-slate-500">
        {rank}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-semibold text-slate-800">{name}</span>
          <span className="text-sm font-bold text-slate-900">{shareOfVoice.toFixed(1)}%</span>
        </div>
        <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-purple-500 transition-all duration-700"
            style={{ width: `${barWidth}%` }}
          />
        </div>
        <div className="flex items-center gap-4 mt-2 text-xs text-slate-500">
          <span>{mentions} mentions</span>
          <span>{firstPositions} first positions</span>
          {typeof presenceScore === 'number' && (
            <span className="px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-600 font-medium">{presenceScore} presence</span>
          )}
        </div>
      </div>
    </div>
  )
}
