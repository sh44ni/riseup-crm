import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ProposalStudio } from '../ProposalStudio';
import { useStudioController } from '../useStudioController';
import { useSavedEstimateBrief } from '../useSavedEstimateBrief';
import { snapshot, transport } from './studioFixture';
import type { ProposalDocument } from '../document.types';
import type { StudioSnapshot } from '../studio.types';

vi.mock('../PagePreview', () => ({
  PagePreview: () => <iframe title="Complete estimate preview" />,
}));
afterEach(() => {
  sessionStorage.clear();
});

function preparation(): StudioSnapshot {
  const value = snapshot();
  value.guidance = {
    version: 0,
    stage: 'preparation',
    brief: '',
    answers: [],
    referenceSources: [],
    missingQuestions: [],
    activePageId: null,
    proposedPageId: null,
    proposalReason: '',
    pageReviews: {},
    reviews: {},
  };
  return value;
}

it('saves all ingredients before generating and opens preview only after a completed first draft', async () => {
  const initial = preparation(),
    api = transport();
  let latest = initial;
  api.saveBrief = vi.fn().mockImplementation((_document: ProposalDocument, brief: string) => {
    latest = { ...initial, guidance: { ...initial.guidance!, brief, version: 1 } };
    return Promise.resolve(latest);
  });
  vi.mocked(api.runAi).mockImplementation((_id, request) => {
    expect(latest.guidance?.brief).toBe('Repair flashing for $750. Use my map.');
    expect(request.guidedVersion).toBe(1);
    expect(request.mode).toBe('generate');
    latest = { ...latest, guidance: { ...latest.guidance!, stage: 'review', version: 2 } };
    return Promise.resolve({
      turnId: request.turnId,
      status: 'completed',
      revision: 2,
      reply: 'Complete draft prepared.',
      questions: [],
      events: [],
      errorCode: null,
    });
  });
  vi.mocked(api.load).mockImplementation(() => Promise.resolve(latest));
  render(
    <ProposalStudio
      initial={initial}
      transport={api}
      canApproveCompany={false}
      onClose={vi.fn()}
    />,
  );
  expect(screen.queryByTitle('Complete estimate preview')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Job brief & instructions'), {
    target: { value: 'Repair flashing for $750. Use my map.' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Create first draft' }));
  await screen.findByTitle('Complete estimate preview');
  expect(api.saveBrief).toHaveBeenCalledTimes(1);
  expect(api.runAi).toHaveBeenCalledTimes(1);
});

it('checking asks questions without exposing a cover and uploads do not start AI', async () => {
  const initial = preparation(),
    api = transport();
  vi.mocked(api.load).mockResolvedValue(initial);
  api.attachReference = vi.fn().mockResolvedValue(initial);
  vi.mocked(api.runAi).mockImplementation((_id, request) =>
    Promise.resolve({
      turnId: request.turnId,
      status: 'completed',
      revision: 1,
      reply: 'What work should be included?',
      questions: [],
      events: [],
      errorCode: null,
    }),
  );
  render(
    <ProposalStudio
      initial={initial}
      transport={api}
      canApproveCompany={false}
      onClose={vi.fn()}
    />,
  );
  fireEvent.change(screen.getByLabelText('Upload references or job notes'), {
    target: { files: [new File(['Repair notes'], 'notes.txt', { type: 'text/plain' })] },
  });
  await waitFor(() => {
    expect(api.attachReference).toHaveBeenCalledTimes(1);
  });
  expect(api.runAi).not.toHaveBeenCalled();
  await waitFor(() => {
    expect(screen.getByRole('button', { name: 'Check what’s missing' })).toBeEnabled();
  });
  fireEvent.click(screen.getByRole('button', { name: 'Check what’s missing' }));
  await screen.findByText('What work should be included?');
  expect(vi.mocked(api.runAi).mock.calls[0][1].mode).toBe('prepare');
  expect(screen.queryByTitle('Complete estimate preview')).not.toBeInTheDocument();
});

it('serializes simultaneous saves and preserves instructions typed during a save', async () => {
  const initial = preparation(),
    api = transport();
  let release: (() => void) | undefined;
  api.saveBrief = vi
    .fn()
    .mockImplementation(async (_document: ProposalDocument, brief: string, version: number) => {
      if (version === 0)
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      return { ...initial, guidance: { ...initial.guidance!, brief, version: version + 1 } };
    });
  const { result } = renderHook(() => {
    const controller = useStudioController({
      initial,
      transport: api,
      canApproveCompany: false,
      onClose: vi.fn(),
    });
    return useSavedEstimateBrief(controller, false);
  });
  act(() => {
    result.current.changeBrief('First instructions');
  });
  let first!: Promise<StudioSnapshot | null>, second!: Promise<StudioSnapshot | null>;
  await act(async () => {
    first = result.current.save();
    await Promise.resolve();
  });
  act(() => {
    result.current.changeBrief('Revised instructions');
  });
  await act(async () => {
    second = result.current.save();
    release?.();
    await Promise.all([first, second]);
  });
  expect(api.saveBrief).toHaveBeenCalledTimes(2);
  expect(vi.mocked(api.saveBrief).mock.calls.map(([, brief, version]) => [brief, version])).toEqual(
    [
      ['First instructions', 0],
      ['Revised instructions', 1],
    ],
  );
  expect(result.current.dirty).toBe(false);
  expect(sessionStorage.getItem(`estimate-brief:${initial.document.id}`)).toBeNull();
});

it('keeps an unsaved brief recoverable and blocks generation when saving fails', async () => {
  const initial = preparation(),
    api = transport();
  api.saveBrief = vi.fn().mockRejectedValue(new Error('Brief could not be saved.'));
  const view = render(
    <ProposalStudio
      initial={initial}
      transport={api}
      canApproveCompany={false}
      onClose={vi.fn()}
    />,
  );
  fireEvent.change(screen.getByLabelText('Job brief & instructions'), {
    target: { value: 'Keep these repair instructions.' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Create first draft' }));
  await screen.findByRole('alert');
  expect(api.runAi).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Job brief & instructions')).toHaveValue(
    'Keep these repair instructions.',
  );
  view.unmount();
  render(
    <ProposalStudio
      initial={initial}
      transport={api}
      canApproveCompany={false}
      onClose={vi.fn()}
    />,
  );
  expect(screen.getByLabelText('Job brief & instructions')).toHaveValue(
    'Keep these repair instructions.',
  );
});
