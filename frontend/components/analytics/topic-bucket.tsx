'use client'

export function TopicBucket({
  title,
  tone,
  items,
  badge,
}: {
  title: string
  tone: 'positive' | 'negative' | 'neutral'
  items: Array<{ topic: string; visibility: number; mentions: number }>
  badge: string
}) {
  const toneClasses = {
    positive: 'border-emerald-200 bg-emerald-50/70',
    negative: 'border-rose-200 bg-rose-50/70',
    neutral: 'border-slate-200 bg-slate-50',
  }

  const badgeClasses = {
    positive: 'bg-emerald-100 text-emerald-700',
    negative: 'bg-rose-100 text-rose-700',
    neutral: 'bg-slate-100 text-slate-600',
  }

  return (
    <div className={`rounded-xl border p-4 ${toneClasses[tone]}`}>
      <div className="text-sm font-semibold text-slate-900">{title}</div>
      <div className="mt-3 space-y-3">
        {items.length === 0 ? (
          <div className="text-xs text-slate-500">No topic data yet.</div>
        ) : (
          items.map(item => (
            <div key={item.topic} className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-slate-800">{item.topic}</div>
                <div className="text-xs text-slate-500">
                  {item.mentions} mentions | {item.visibility.toFixed(1)}% visibility
                </div>
              </div>
              <span className={`px-2 py-1 rounded-full text-xs ${badgeClasses[tone]}`}>
                {badge}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
