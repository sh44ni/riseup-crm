/**
 * Canonical registry of public routes and pages for the CRM frontend.
 * Aligns with backend PUBLIC_BACKEND_ROUTES in backend/app/core/public_routes.py.
 */

const PUBLIC_EXACT_ROUTES = [
  '/',
  '/health',
  '/ready',
  '/favicon.ico',
  '/openapi.json',
  '/api/admin/auth/login',
  '/api/admin/auth',
  '/api/admin/auth/verify-otp',
  '/api/admin/auth/resend-otp',
] as const;

const PUBLIC_PREFIX_ROUTES = [
  '/docs',
  '/redoc',
  '/developer',
  '/developers',
  '/api/developer',
  '/api/public',
  '/api/cron',
  '/api/contact',
  '/api/estimate',
  '/api/estimator',
  '/api/financing',
  '/api/track',
  '/api/proposal',
  '/api/reviews',
  '/api/review',
  '/api/inspection',
  '/api/warranty',
  '/api/portal',
  '/api/contract',
  '/api/contract/sign',
  '/static',
] as const;

const PUBLIC_PAGES = [
  '/login',
  '/accept-invite',
  '/contract/sign',
  '/changelogs',
  '/sms-privacy-policy',
  '/internal-sms-privacy-policy',
  '/privacy-policy',
] as const;

const PUBLIC_ENDPOINTS = [
  '/auth/login',
  '/auth/me',
  '/admin/auth/login',
  '/admin/auth/me',
  '/admin/auth',
  '/admin/auth/verify-otp',
  '/admin/auth/resend-otp',
  '/public/invitations',
  '/public/contracts',
  '/contract/sign',
  '/contract/',
  '/inspection/',
  '/warranty/',
  '/review/',
] as const;

const EXTERNAL_PUBLIC_PAGES = [
  '/contract/sign',
  '/sign/contract',
  '/accept-invite',
  '/sms-privacy-policy',
  '/internal-sms-privacy-policy',
  '/privacy-policy',
] as const;

export function isOnPublicPage(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname;
  return PUBLIC_PAGES.some((p) => path === p || path.startsWith(`${p}/`));
}

export function isExternalPublicPage(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname;
  return EXTERNAL_PUBLIC_PAGES.some((p) => path === p || path.startsWith(`${p}/`));
}

export function isPublicEndpoint(path: string): boolean {
  return PUBLIC_ENDPOINTS.some((p) => path.includes(p));
}
