/** Keep session recovery on the requested CRM page, without allowing external redirects. */
export function safeReturnPath(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\') ||
    [...value].some((character) => character.charCodeAt(0) <= 32) ||
    value.split(/[?#]/)[0] === '/login'
  )
    return '/';
  return value;
}

export function loginRedirect(pathname: string, search = '', hash = ''): string {
  return `/login?returnTo=${encodeURIComponent(safeReturnPath(`${pathname}${search}${hash}`))}`;
}
