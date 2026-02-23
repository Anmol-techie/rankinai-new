'use client'

import { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface MatrixCell {
  rowKey: string
  colKey: string
  value: ReactNode
  className?: string
}

interface MatrixGridProps {
  rowHeaders: string[]
  colHeaders: string[]
  cells: MatrixCell[]
  renderCell?: (cell: MatrixCell) => ReactNode
  className?: string
}

export function MatrixGrid({
  rowHeaders,
  colHeaders,
  cells,
  renderCell,
  className,
}: MatrixGridProps) {
  const getCell = (rowKey: string, colKey: string) =>
    cells.find((c) => c.rowKey === rowKey && c.colKey === colKey)

  return (
    <div className={cn('overflow-x-auto rounded-xl border border-slate-200/60 bg-white/60 backdrop-blur-xl', className)}>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-100">
            <th className="px-3 py-2.5 text-left text-[11px] font-semibold text-slate-400" />
            {colHeaders.map((col) => (
              <th
                key={col}
                className="px-3 py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500"
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-50">
          {rowHeaders.map((row) => (
            <tr key={row}>
              <td className="px-3 py-2.5 text-xs font-semibold text-slate-700 whitespace-nowrap">
                {row}
              </td>
              {colHeaders.map((col) => {
                const cell = getCell(row, col)
                return (
                  <td
                    key={col}
                    className={cn('px-3 py-2.5 text-center', cell?.className)}
                  >
                    {cell ? (renderCell ? renderCell(cell) : cell.value) : (
                      <span className="text-slate-300">&mdash;</span>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
