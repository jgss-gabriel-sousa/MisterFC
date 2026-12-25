import type { KeyboardEvent } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';

export type SortDirection = 'asc' | 'desc';

export interface SortableTableHeaderProps {
  label: string;
  isActive: boolean;
  direction: SortDirection;
  onSort: () => void;
  align?: 'left' | 'right';
  className?: string;
  testId?: string;
}

function handleHeaderKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
  const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
  if (!keys.includes(event.key)) return;

  const row = event.currentTarget.closest('tr');
  if (!row) return;

  const buttons = Array.from(
    row.querySelectorAll<HTMLButtonElement>('th button:not([disabled])'),
  );
  const currentIdx = buttons.indexOf(event.currentTarget);
  if (currentIdx === -1 || buttons.length === 0) return;

  let nextIdx = currentIdx;
  if (event.key === 'ArrowRight') {
    nextIdx = (currentIdx + 1) % buttons.length;
  } else if (event.key === 'ArrowLeft') {
    nextIdx = (currentIdx - 1 + buttons.length) % buttons.length;
  } else if (event.key === 'Home') {
    nextIdx = 0;
  } else if (event.key === 'End') {
    nextIdx = buttons.length - 1;
  }

  event.preventDefault();
  buttons[nextIdx]?.focus();
}

export function SortableTableHeader({
  label,
  isActive,
  direction,
  onSort,
  align = 'left',
  className = '',
  testId,
}: SortableTableHeaderProps) {
  const ariaSort = isActive ? (direction === 'asc' ? 'ascending' : 'descending') : 'none';
  const orderText = isActive
    ? direction === 'asc'
      ? 'crescente'
      : 'decrescente'
    : 'sem ordenação ativa';

  return (
    <th scope="col" aria-sort={ariaSort} className={className}>
      <button
        type="button"
        data-testid={testId}
        onClick={onSort}
        onKeyDown={handleHeaderKeyDown}
        aria-label={`Ordenar por ${label} (ordem atual: ${orderText})`}
        className={`inline-flex items-center gap-1 rounded px-0.5 py-0.5 font-semibold transition hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400 focus-visible:ring-2 focus-visible:ring-emerald-400/50 ${
          isActive ? 'text-emerald-300' : 'text-slate-400'
        } ${align === 'right' ? 'ml-auto' : ''}`}
      >
        <span>{label}</span>
        {isActive ? (
          direction === 'asc' ? (
            <ArrowUp className="h-3 w-3 shrink-0" aria-hidden="true" />
          ) : (
            <ArrowDown className="h-3 w-3 shrink-0" aria-hidden="true" />
          )
        ) : (
          <ArrowUpDown className="h-3 w-3 shrink-0 opacity-60" aria-hidden="true" />
        )}
      </button>
    </th>
  );
}
