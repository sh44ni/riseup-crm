import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MockAiEstimateStudio } from './MockAiEstimateStudio';
import { generateMockEstimate, mockTotal, renderMockEstimate } from './mockAiEstimate';
import { NewEstimateChooserModal } from '../NewEstimateChooserModal';
import { EXAMPLE_PROMPTS } from './MockAiBrief';

vi.mock('@/lib/sidebarPrefStore', () => ({ useSidebarPin: () => ({ isPinned: false }) }));
beforeEach(() =>
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  ),
);
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('AI estimate mock', () => {
  it('opens as a third estimate creation choice and leaves existing choices available', () => {
    const onClose = vi.fn();
    const onAiDesign = vi.fn();
    render(
      <NewEstimateChooserModal
        isOpen
        onClose={onClose}
        onAiDesign={onAiDesign}
        onBuildStudio={vi.fn()}
        onUploadAndSend={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: /Build in Estimate Studio/ })).toBeVisible();
    expect(screen.getByRole('button', { name: /Upload & Send Existing PDF/ })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /AI Template Design/ }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(onAiDesign).toHaveBeenCalledOnce();
  });

  it('simulates generation, updates editable pricing and preview, and closes without API writes', () => {
    vi.useFakeTimers();
    const request = vi.spyOn(globalThis, 'fetch');
    const onClose = vi.fn();
    const view = render(<MockAiEstimateStudio onClose={onClose} />);
    expect(screen.getByRole('button', { name: 'Generate mock' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Gutters & fascia' }));
    fireEvent.change(screen.getByLabelText(/Client name/), { target: { value: 'Demo Owner' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate mock' }));
    expect(screen.getByText('Simulated generation')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Generating mock…' })).toBeDisabled();
    act(() => vi.advanceTimersByTime(1800));
    expect(screen.getByLabelText('Proposal title')).toHaveValue('Gutter & fascia proposal');
    expect(screen.getByLabelText('Client name')).toHaveValue('Demo Owner');
    expect(screen.getByLabelText('Sample total')).toHaveTextContent('$3,700.00');
    fireEvent.change(screen.getAllByLabelText('Quantity')[0], { target: { value: '2' } });
    expect(screen.getByLabelText('Sample total')).toHaveTextContent('$4,150.00');
    const preview = screen.getByTitle('Estimate PDF Preview');
    expect(preview.getAttribute('srcdoc')).toContain('$4,150.00');
    expect(preview.getAttribute('srcdoc')).toContain('Demo Owner');
    fireEvent.change(screen.getByLabelText('Preview page'), { target: { value: '2' } });
    expect(preview.getAttribute('srcdoc')).toContain('Scope & project photos');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(
      (screen.getByLabelText(/Describe your estimate/) as HTMLTextAreaElement).value,
    ).toContain('gutter and fascia');
    fireEvent.change(screen.getByLabelText('Wizard step'), { target: { value: '1' } });
    expect(screen.getByLabelText('Sample total')).toHaveTextContent('$4,150.00');
    fireEvent.click(screen.getByRole('button', { name: 'Close demo' }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(request).not.toHaveBeenCalled();
    view.unmount();
    request.mockRestore();
  });

  it('cleans up local photo URLs and rejects unsupported photo files', () => {
    const createUrl = vi.fn(() => 'blob:demo-photo');
    const revokeUrl = vi.fn();
    vi.stubGlobal(
      'URL',
      class extends URL {
        static createObjectURL = createUrl;
        static revokeObjectURL = revokeUrl;
      },
    );
    const view = render(<MockAiEstimateStudio onClose={vi.fn()} />);
    const upload = screen.getByLabelText('Upload project photos');
    fireEvent.change(upload, {
      target: {
        files: [
          new File(['photo'], 'roof.jpg', { type: 'image/jpeg' }),
          new File(['text'], 'notes.txt', { type: 'text/plain' }),
        ],
      },
    });
    expect(screen.getByAltText('roof.jpg')).toBeVisible();
    expect(screen.getByRole('alert')).toHaveTextContent('notes.txt: use JPG, PNG, or WebP');
    expect(createUrl).toHaveBeenCalledOnce();
    view.unmount();
    expect(revokeUrl).toHaveBeenCalledWith('blob:demo-photo');
    vi.unstubAllGlobals();
  });

  it('escapes prompt and customer text and honors an explicit design override', () => {
    const estimate = generateMockEstimate({
      prompt: '<script>alert(1)</script> repair solar panels',
      design: 'conversion',
      client: '<img src=x onerror=alert(1)>',
      address: 'Demo property',
    });
    expect(estimate.title).toBe('Roof conversion proposal');
    expect(mockTotal(estimate)).toBe(16500);
    const html = renderMockEstimate(estimate, [], 1);
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('MOCK · NOT FOR CLIENT DELIVERY');
  });

  it('chooses repair for tile replacement and weatherproofing rather than a full roof conversion', () => {
    const estimate = generateMockEstimate({
      prompt: EXAMPLE_PROMPTS[0].prompt,
      design: 'auto',
      client: '',
      address: '',
    });
    expect(estimate.title).toBe('Roof repair proposal');
    expect(mockTotal(estimate)).toBe(2650);
  });
});
