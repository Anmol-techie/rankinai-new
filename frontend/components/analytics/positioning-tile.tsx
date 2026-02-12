'use client'

export function PositioningTile({
  label,
  value,
  description,
}: {
  label: string
  value: string
  description: string
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
      <div className="text-xs uppercase tracking-[0.2em] text-slate-400">{label}</div>
      <div className="text-sm font-semibold text-slate-900 mt-2">{value}</div>
      <div className="text-xs text-slate-500 mt-1">{description}</div>
    </div>
  )
}
