import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useStudioDocument } from '../useStudioDocument';
import { useStudioAssistant } from '../useStudioAssistant';
import { parseMoney, scopeLines } from '../editorValues';
import { snapshot, transport } from './studioFixture';
import type { AiReceipt, StudioSnapshot } from '../studio.types';
import { ApiError } from '../../../../shared/api/errors';

afterEach(() => {
  vi.useRealTimers();
});

it('retries a rejected stale turn against the latest saved revision', async () => {
  const api = transport();
  let current = snapshot();
  const fresh = { ...current, document: { ...current.document, revision: 2 } };
  vi.mocked(api.load).mockResolvedValue(fresh);
  vi.mocked(api.pollAi).mockRejectedValue(
    new ApiError({ status: 404, message: 'No reserved turn' }),
  );
  vi.mocked(api.runAi)
    .mockRejectedValueOnce(new ApiError({ status: 409, message: 'Draft changed' }))
    .mockImplementationOnce((_id, request) =>
      Promise.resolve({
        turnId: request.turnId,
        status: 'completed',
        revision: 2,
        reply: 'I updated the cover.',
        questions: [],
        events: [],
        errorCode: null,
      }),
    );
  const { result } = renderHook(() =>
    useStudioAssistant({
      id: current.document.id,
      transport: api,
      selection: { kind: 'project' },
      save: () => Promise.resolve(current),
      adopt: (value) => {
        current = value;
      },
    }),
  );
  await act(async () => {
    await result.current.send('Update the cover');
  });
  expect(result.current.error).toBe('Draft changed');
  await act(async () => {
    await result.current.retry();
  });
  const requests = vi.mocked(api.runAi).mock.calls.map(([, request]) => request);
  expect(requests).toHaveLength(2);
  expect(requests[1].expectedRevision).toBe(2);
  expect(requests[1].turnId).not.toBe(requests[0].turnId);
});

describe('manual recovery', () => {
  it('undoes saved and assistant changes using the latest expected revision', async () => {
    const initial = snapshot();
    const api = transport();
    vi.mocked(api.save).mockImplementation((document) =>
      Promise.resolve({ ...initial, document: { ...document, revision: document.revision + 1 } }),
    );
    const { result } = renderHook(() => useStudioDocument(initial, api));
    act(() => {
      result.current.edit((draft) => {
        draft.title = 'Saved manual title';
      });
    });
    await act(async () => {
      await result.current.save();
    });
    act(() => {
      result.current.undo();
    });
    expect(result.current.draft.title).toBe(initial.document.title);
    expect(result.current.draft.revision).toBe(2);
    await act(async () => {
      await result.current.save();
    });
    expect(vi.mocked(api.save).mock.calls.at(-1)?.[0].revision).toBe(2);
    act(() => {
      result.current.adopt({
        ...initial,
        document: { ...result.current.draft, title: 'Assistant change', revision: 4 },
      });
    });
    act(() => {
      result.current.undo();
    });
    expect(result.current.draft.title).toBe(initial.document.title);
    expect(result.current.draft.revision).toBe(4);
  });
  it('retains a stale draft and its undo history after a rejected save', async () => {
    const initial = snapshot();
    const api = transport();
    vi.mocked(api.save).mockRejectedValue(new Error('Newer revision exists'));
    const { result } = renderHook(() => useStudioDocument(initial, api));
    act(() => {
      result.current.edit((draft) => {
        draft.title = 'My unsaved work';
      });
    });
    await act(async () => {
      await result.current.save();
    });
    expect(result.current.error).toContain('Newer revision');
    expect(result.current.draft.title).toBe('My unsaved work');
    expect(result.current.dirty).toBe(true);
    act(() => {
      result.current.undo();
    });
    expect(result.current.draft).toEqual(initial.document);
    act(() => {
      result.current.redo();
    });
    expect(result.current.draft.title).toBe('My unsaved work');
  });
  it('allows only one save in flight and uses the new revision after adopting it', async () => {
    const initial = snapshot();
    const api = transport();
    let finish!: (value: StudioSnapshot) => void;
    vi.mocked(api.save).mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const { result } = renderHook(() => useStudioDocument(initial, api));
    act(() => {
      result.current.edit((draft) => {
        draft.title = 'Saved title';
      });
    });
    let pending!: Promise<StudioSnapshot | null>;
    act(() => {
      pending = result.current.save();
    });
    await act(async () => {
      expect(await result.current.save()).toBeNull();
      result.current.edit((draft) => {
        draft.title = 'Must not overwrite pending save';
      });
      finish({ ...initial, document: { ...result.current.draft, revision: 2 } });
      await pending;
    });
    expect(result.current.draft.title).toBe('Saved title');
    expect(result.current.draft.revision).toBe(2);
    await act(async () => {
      await result.current.save();
    });
    expect(api.save).toHaveBeenCalledTimes(1);
  });
});

it('deduplicates concurrent polling and request completion without adopting twice', async () => {
  vi.useFakeTimers();
  const api = transport();
  const initial = snapshot();
  const adopt = vi.fn();
  let finish!: (value: AiReceipt) => void;
  let requestId = '';
  vi.mocked(api.runAi).mockImplementation((_id, request) => {
    requestId = request.turnId;
    return new Promise((resolve) => {
      finish = resolve;
    });
  });
  const terminal = (): AiReceipt => ({
    turnId: requestId,
    status: 'completed',
    revision: 2,
    reply: 'Requested change completed',
    questions: [],
    events: [],
    errorCode: null,
  });
  vi.mocked(api.pollAi).mockImplementation(() => Promise.resolve(terminal()));
  vi.mocked(api.load).mockResolvedValue({
    ...initial,
    document: { ...initial.document, revision: 2 },
  });
  const { result } = renderHook(() =>
    useStudioAssistant({
      id: initial.document.id,
      transport: api,
      selection: { kind: 'project' },
      save: () => Promise.resolve(initial),
      adopt,
    }),
  );
  let pending!: Promise<boolean>;
  await act(async () => {
    pending = result.current.send('Change the repair price to $750');
    await Promise.resolve();
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1500);
  });
  await act(async () => {
    finish(terminal());
    await pending;
  });
  expect(api.load).toHaveBeenCalledTimes(1);
  expect(adopt).toHaveBeenCalledTimes(1);
  expect(result.current.messages.filter((message) => message.role === 'assistant')).toHaveLength(1);
  expect(result.current.working).toBe(false);
});

it('keeps unknown prices distinct from zero and preserves item IDs across inserted lines', () => {
  expect(parseMoney('')).toBeNull();
  expect(parseMoney('0')).toBe(0);
  expect(parseMoney('$1,234.56')).toBe(123456);
  expect(() => parseMoney('1.234')).toThrow();
  expect(() => parseMoney('-10')).toThrow();
  const previous = [
    { id: 'one', text: 'First unchanged step' },
    { id: 'two', text: 'Second unchanged step' },
  ];
  const result = scopeLines(
    'New first step\nFirst unchanged step\nSecond unchanged step',
    previous,
  );
  expect(result.slice(1)).toEqual(previous);
  expect(new Set(result.map((item) => item.id)).size).toBe(3);
});

it('allows the next request after polling finishes and ignores an older delayed response', async () => {
  vi.useFakeTimers();
  const api = transport();
  const initial = snapshot();
  const adopt = vi.fn();
  const requests: string[] = [];
  let finishOld!: (value: AiReceipt) => void;
  const receipt = (turnId: string, status: AiReceipt['status']): AiReceipt => ({
    turnId,
    status,
    revision: status === 'completed' ? 2 : null,
    reply: status === 'completed' ? 'Done' : '',
    questions: [],
    events: [],
    errorCode: null,
  });
  vi.mocked(api.runAi).mockImplementation((_id, request) => {
    requests.push(request.turnId);
    return requests.length === 1
      ? new Promise((resolve) => {
          finishOld = resolve;
        })
      : Promise.resolve(receipt(request.turnId, 'pending'));
  });
  vi.mocked(api.pollAi).mockImplementation((_id, token) =>
    Promise.resolve(receipt(token, token === requests[0] ? 'completed' : 'pending')),
  );
  vi.mocked(api.load).mockResolvedValue({
    ...initial,
    document: { ...initial.document, revision: 2 },
  });
  const { result } = renderHook(() =>
    useStudioAssistant({
      id: initial.document.id,
      transport: api,
      selection: { kind: 'project' },
      save: () => Promise.resolve(initial),
      adopt,
    }),
  );
  await act(async () => {
    expect(await result.current.send('First request')).toBe(true);
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1500);
  });
  expect(result.current.working).toBe(false);
  await act(async () => {
    expect(await result.current.send('Second request')).toBe(true);
  });
  expect(api.runAi).toHaveBeenCalledTimes(2);
  await act(async () => {
    finishOld(receipt(requests[0], 'completed'));
    await Promise.resolve();
  });
  expect(result.current.working).toBe(true);
  expect(result.current.receipt?.turnId).toBe(requests[1]);
  expect(adopt).toHaveBeenCalledTimes(1);
});

it('resumes a persisted pending turn after reload without submitting another model request', async () => {
  vi.useFakeTimers();
  const api = transport();
  const initial = snapshot();
  const adopt = vi.fn();
  const token = crypto.randomUUID();
  const receipt: AiReceipt = {
    turnId: token,
    status: 'pending',
    revision: null,
    reply: '',
    questions: [],
    events: [],
    errorCode: null,
  };
  vi.mocked(api.pollAi).mockResolvedValue({
    ...receipt,
    status: 'completed',
    revision: 2,
    reply: 'Recovered completed request.',
  });
  vi.mocked(api.load).mockResolvedValue({
    ...initial,
    document: { ...initial.document, revision: 2 },
  });
  const { result } = renderHook(() =>
    useStudioAssistant({
      id: initial.document.id,
      transport: api,
      selection: { kind: 'project' },
      save: () => Promise.resolve(initial),
      adopt,
      initialMessages: [{ id: token, role: 'user', text: 'Saved request' }],
      resume: {
        request: {
          turnId: token,
          message: 'Saved request',
          expectedRevision: 1,
          targetPageId: null,
          targetServiceId: null,
        },
        receipt,
      },
    }),
  );
  expect(result.current.working).toBe(true);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1500);
  });
  expect(result.current.working).toBe(false);
  expect(api.runAi).not.toHaveBeenCalled();
  expect(adopt).toHaveBeenCalledTimes(1);
  expect(result.current.messages.map((message) => message.text)).toEqual([
    'Saved request',
    'Recovered completed request.',
  ]);
});
