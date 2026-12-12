import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EstimatePreviewFrame } from './EstimatePreviewFrame';

describe.each([2, 5])('Shared preview with %i pages', (pageCount) => {
  it('supports page navigation and fit/zoom controls for either wizard', () => {
    const change = vi.fn();
    render(
      <EstimatePreviewFrame
        html="<p>Preview</p>"
        page={1}
        pageCount={pageCount}
        width={816}
        height={1056}
        onPageChange={change}
      />,
    );
    expect(screen.getByRole('button', { name: 'Previous preview page' })).toBeDisabled();
    fireEvent.change(screen.getByRole('combobox', { name: 'Preview page' }), {
      target: { value: String(pageCount) },
    });
    expect(change).toHaveBeenCalledWith(pageCount);
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in preview' }));
    expect(screen.getByText('60%')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Fit preview to panel' }));
    expect(screen.getByText('50%')).toBeVisible();
  });
});

it('keeps a preview visible and offers retry when an update fails', () => {
  const retry = vi.fn();
  render(
    <EstimatePreviewFrame
      html="<p>Previous preview</p>"
      page={1}
      pageCount={3}
      width={816}
      height={1056}
      onPageChange={vi.fn()}
      error="Preview update failed"
      onRetry={retry}
    />,
  );
  expect(screen.getByRole('alert')).toHaveTextContent('Preview update failed');
  expect(screen.getByTitle('Estimate PDF Preview')).toHaveAttribute(
    'srcdoc',
    '<p>Previous preview</p>',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Retry preview' }));
  expect(retry).toHaveBeenCalledOnce();
});
