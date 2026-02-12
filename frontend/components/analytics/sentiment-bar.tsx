'use client'

export function SentimentBar({
  positive,
  neutral,
  negative,
  total,
}: {
  positive: number
  neutral: number
  negative: number
  total: number
}) {
  const safeTotal = total || 1
  const posPercent = (positive / safeTotal) * 100
  const neuPercent = (neutral / safeTotal) * 100
  const negPercent = (negative / safeTotal) * 100

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-full h-4 rounded-full bg-slate-100 overflow-hidden flex">
          <div className="h-full bg-emerald-500 transition-all" style={{ width: `${posPercent}%` }} />
          <div className="h-full bg-slate-300 transition-all" style={{ width: `${neuPercent}%` }} />
          <div className="h-full bg-rose-500 transition-all" style={{ width: `${negPercent}%` }} />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div className="text-center p-3 rounded-xl bg-emerald-50 border border-emerald-100">
          <p className="text-2xl font-bold text-emerald-700">{posPercent.toFixed(1)}%</p>
          <p className="text-xs text-emerald-600 mt-1">Positive</p>
        </div>
        <div className="text-center p-3 rounded-xl bg-slate-50 border border-slate-200">
          <p className="text-2xl font-bold text-slate-600">{neuPercent.toFixed(1)}%</p>
          <p className="text-xs text-slate-500 mt-1">Neutral</p>
        </div>
        <div className="text-center p-3 rounded-xl bg-rose-50 border border-rose-100">
          <p className="text-2xl font-bold text-rose-700">{negPercent.toFixed(1)}%</p>
          <p className="text-xs text-rose-600 mt-1">Negative</p>
        </div>
      </div>
    </div>
  )
}
