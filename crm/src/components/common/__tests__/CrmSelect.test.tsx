import React, { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CrmSelect, CrmSelectOptionItem } from '../CrmSelect';
import { matchesSearch } from '../matchesSearch';

const USERS: CrmSelectOptionItem[] = [
  { value: '1', label: 'Developer Admin (admin)', keywords: 'developer@riseuprac.com' },
  { value: '2', label: 'E2E Owner (owner)', keywords: 'e2e_owner@riseuprac.local' },
  { value: '3', label: 'Marc Sarellano (admin)', keywords: 'marc@riseuprac.com' },
  { value: '4', label: 'Sylvester (owner)', keywords: 'account@riseuprac.com' },
];

function Harness({ searchable = true, onChange }: { searchable?: boolean; onChange?: (v: string) => void }) {
  const [value, setValue] = useState('');
  return (
    <CrmSelect
      value={value}
      onChange={(v) => {
        setValue(v);
        onChange?.(v);
      }}
      options={USERS}
      placeholder="Pick a user"
      searchable={searchable}
      searchPlaceholder="Search users..."
    />
  );
}

describe('matchesSearch', () => {
  it('matches every whitespace-separated term, case-insensitively', () => {
    expect(matchesSearch('Marc Sarellano (admin) marc@riseuprac.com', 'MARC admin')).toBe(true);
    expect(matchesSearch('Marc Sarellano (admin)', 'marc owner')).toBe(false);
    expect(matchesSearch('anything', '   ')).toBe(true);
  });
});

describe('CrmSelect searchable', () => {
  it('does not render a search box unless searchable', async () => {
    render(<Harness searchable={false} />);
    await userEvent.click(screen.getByRole('button', { name: /pick a user/i }));
    expect(screen.queryByPlaceholderText('Search users...')).not.toBeInTheDocument();
    expect(screen.getAllByRole('option')).toHaveLength(4);
  });

  it('auto-focuses the search box and filters by label and hidden keywords', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: /pick a user/i }));

    const input = screen.getByPlaceholderText('Search users...');
    expect(input).toHaveFocus();

    await userEvent.type(input, 'owner');
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
      'E2E Owner (owner)',
      'Sylvester (owner)',
    ]);

    // Email lives only in `keywords`, but should still be matchable.
    await userEvent.clear(input);
    await userEvent.type(input, 'account@');
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Sylvester (owner)']);
  });

  it('shows an empty state when nothing matches', async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: /pick a user/i }));
    await userEvent.type(screen.getByPlaceholderText('Search users...'), 'zzz');
    expect(screen.queryAllByRole('option')).toHaveLength(0);
    expect(screen.getByText(/no matches/i)).toBeInTheDocument();
  });

  it('supports arrow keys + Enter and resets the query on reopen', async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: /pick a user/i }));

    const input = screen.getByPlaceholderText('Search users...');
    await userEvent.type(input, 'admin');
    await userEvent.keyboard('{ArrowDown}{Enter}');

    expect(onChange).toHaveBeenCalledWith('3');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /marc sarellano/i }));
    expect(screen.getByPlaceholderText('Search users...')).toHaveValue('');
    expect(screen.getAllByRole('option')).toHaveLength(4);
  });
});
