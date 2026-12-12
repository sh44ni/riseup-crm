import { describe, expect, it } from 'vitest';
import { loginRedirect, safeReturnPath } from '../authRedirect';

describe('requested module survives authentication recovery', () => {
  it.each(['/marketing', '/analytics/activity', '/marketing/chats?conversation=abc'])(
    'preserves %s',
    (path) => {
      expect(
        safeReturnPath(new URLSearchParams(loginRedirect(path).split('?')[1]).get('returnTo')),
      ).toBe(path);
    },
  );
  it.each([
    'https://example.com',
    '//example.com',
    '/\\example.com',
    '/login',
    '/login?x=1',
    '/\nunsafe',
    null,
  ])('rejects unsafe return path %s', (value) => {
    expect(safeReturnPath(value)).toBe('/');
  });
});
