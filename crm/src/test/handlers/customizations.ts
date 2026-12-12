import { http, HttpResponse } from 'msw';

/**
 * Default per-user customization handlers so tests with `onUnhandledRequest: 'error'`
 * never fail when components or hooks read or persist `/admin/me/customizations`.
 */
export const customizationHandlers = [
  http.get('*/api/admin/me/customizations', () =>
    HttpResponse.json({
      success: true,
      data: {},
    })
  ),

  http.put('*/api/admin/me/customizations/:slotKey', () =>
    HttpResponse.json({
      success: true,
      data: {},
    })
  ),

  http.delete('*/api/admin/me/customizations/:slotKey', () =>
    HttpResponse.json({
      success: true,
      data: {},
    })
  ),
];
