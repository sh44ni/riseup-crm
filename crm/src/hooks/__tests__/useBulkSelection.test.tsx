import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { useBulkSelection } from '../useBulkSelection';

interface TestTask {
  id: string;
  title: string;
  deletable: boolean;
}

function BulkSelectionHarness({ items }: { items: TestTask[] }) {
  const {
    selectedIds,
    selectedCount,
    totalSelectableCount,
    isAllSelected,
    isPartiallySelected,
    isSelected,
    toggleOne,
    toggleAll,
    clearSelection,
  } = useBulkSelection({
    items,
    getId: (t) => t.id,
    canSelect: (t) => t.deletable,
  });

  return (
    <div>
      <span data-testid="selected-count">{selectedCount}</span>
      <span data-testid="selectable-count">{totalSelectableCount}</span>
      <span data-testid="selected-ids">{selectedIds.join(',')}</span>
      <span data-testid="all-selected">{String(isAllSelected)}</span>
      <span data-testid="partial-selected">{String(isPartiallySelected)}</span>

      <button type="button" onClick={toggleAll}>
        Toggle All
      </button>
      <button type="button" onClick={clearSelection}>
        Clear
      </button>

      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          data-testid={`toggle-${item.id}`}
          data-selected={String(isSelected(item.id))}
          onClick={() => {
            toggleOne(item.id);
          }}
        >
          {item.title}
        </button>
      ))}
    </div>
  );
}

describe('useBulkSelection', () => {
  const baseItems: TestTask[] = [
    { id: 't1', title: 'Task 1', deletable: true },
    { id: 't2', title: 'Task 2 (Locked)', deletable: false },
    { id: 't3', title: 'Task 3', deletable: true },
    { id: 't4', title: 'Task 4', deletable: true },
  ];

  it('respects scoped canSelect and tracks partial vs full Select All states', () => {
    render(<BulkSelectionHarness items={baseItems} />);

    expect(screen.getByTestId('selectable-count').textContent).toBe('3');
    expect(screen.getByTestId('selected-count').textContent).toBe('0');
    expect(screen.getByTestId('all-selected').textContent).toBe('false');
    expect(screen.getByTestId('partial-selected').textContent).toBe('false');

    // Attempting to select a non-deletable item is ignored
    fireEvent.click(screen.getByTestId('toggle-t2'));
    expect(screen.getByTestId('selected-count').textContent).toBe('0');
    expect(screen.getByTestId('toggle-t2').getAttribute('data-selected')).toBe('false');

    // Selecting one item yields indeterminate/partial state
    fireEvent.click(screen.getByTestId('toggle-t1'));
    expect(screen.getByTestId('selected-count').textContent).toBe('1');
    expect(screen.getByTestId('selected-ids').textContent).toBe('t1');
    expect(screen.getByTestId('all-selected').textContent).toBe('false');
    expect(screen.getByTestId('partial-selected').textContent).toBe('true');

    // Toggle All selects all 3 selectable items
    fireEvent.click(screen.getByText('Toggle All'));
    expect(screen.getByTestId('selected-count').textContent).toBe('3');
    expect(screen.getByTestId('selected-ids').textContent).toBe('t1,t3,t4');
    expect(screen.getByTestId('all-selected').textContent).toBe('true');
    expect(screen.getByTestId('partial-selected').textContent).toBe('false');

    // Toggle All again clears selection
    fireEvent.click(screen.getByText('Toggle All'));
    expect(screen.getByTestId('selected-count').textContent).toBe('0');
    expect(screen.getByTestId('all-selected').textContent).toBe('false');
    expect(screen.getByTestId('partial-selected').textContent).toBe('false');
  });

  it('auto-prunes stale selected IDs when filtered items change', () => {
    const { rerender } = render(<BulkSelectionHarness items={baseItems} />);

    fireEvent.click(screen.getByTestId('toggle-t1'));
    fireEvent.click(screen.getByTestId('toggle-t3'));
    expect(screen.getByTestId('selected-ids').textContent).toBe('t1,t3');

    // Filter out t3
    rerender(
      <BulkSelectionHarness
        items={[
          { id: 't1', title: 'Task 1', deletable: true },
          { id: 't4', title: 'Task 4', deletable: true },
        ]}
      />
    );

    expect(screen.getByTestId('selected-count').textContent).toBe('1');
    expect(screen.getByTestId('selected-ids').textContent).toBe('t1');
    expect(screen.getByTestId('partial-selected').textContent).toBe('true');

    // Re-adding t3 does not resurrect stale selection
    rerender(<BulkSelectionHarness items={baseItems} />);
    expect(screen.getByTestId('selected-ids').textContent).toBe('t1');

    // Clear resets all
    fireEvent.click(screen.getByText('Clear'));
    expect(screen.getByTestId('selected-count').textContent).toBe('0');
  });
});
