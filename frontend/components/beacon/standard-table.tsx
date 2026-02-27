'use client'

import { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface ColumnDef<T> {
  key: string
  header: string | (() => ReactNode)
  render: (row: T, index: number) => ReactNode
  className?: string
  headerClassName?: string
}

interface StandardTableProps<T> {
  columns: ColumnDef<T>[]
  data: T[]
  keyExtractor: (row: T, index: number) => string
  onRowClick?: (row: T) => void
  emptyMessage?: string
  className?: string
}

export function StandardTable<T>({
  columns,
  data,
  keyExtractor,
  onRowClick,
  emptyMessage = 'No data available',
  className,
}: StandardTableProps<T>) {
  return (
    <div className={cn(
      'overflow-x-auto rounded-2xl border border-slate-200/50 bg-white/70 backdrop-blur-xl',
      'shadow-sm shadow-slate-100/50',
      className
    )}>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-100/80">
            {columns.map((col) => (
              <th
                key={col.key}
                className={cn(
                  'px-4 py-3.5 text-left text-[10px] font-bold uppercase tracking-widest text-slate-400',
                  col.headerClassName
                )}
              >
                {typeof col.header === 'function' ? col.header() : col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-50/80">
          {data.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-12 text-center text-sm text-slate-400">
                {emptyMessage}
              </td>
            </tr>
          ) : (
            data.map((row, i) => (
              <tr
                key={keyExtractor(row, i)}
                id={`prompt-row-${keyExtractor(row, i)}`}
                onClick={() => onRowClick?.(row)}
                className={cn(
                  'transition-all duration-300 group/row',
                  onRowClick
                    ? 'cursor-pointer hover:bg-slate-50/60 hover:shadow-[inset_3px_0_0_theme(colors.indigo.400)]'
                    : ''
                )}
              >
                {columns.map((col) => (
                  <td key={col.key} className={cn('px-4 py-3.5', col.className)}>
                    {col.render(row, i)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}
