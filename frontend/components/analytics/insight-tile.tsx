'use client'

export function InsightTile({
  label,
  value,
  description,
  tone = 'neutral',
}: {
  label: string
  value: string
  description: string
  tone?: 'positive' | 'negative' | 'neutral'
}) {
  const toneClasses = {
    positive: 'border-emerald-200 bg-emerald-50/70 text-emerald-700',
    negative: 'border-rose-200 bg-rose-50/70 text-rose-700',
    neutral: 'border-slate-200 bg-slate-50 text-slate-600',
  }

  return (
    <div className={`rounded-xl border px-4 py-3 ${toneClasses[tone]}`}>
      <div className="text-xs uppercase tracking-wide text-slate-500">{label}</div>
      <div className="text-lg font-semibold mt-2 text-slate-900">{value}</div>
      <div className="text-xs text-slate-500 mt-1">{description}</div>
    </div>
  )
}
