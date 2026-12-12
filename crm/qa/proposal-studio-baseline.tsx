// Development-only discovery entry. Not imported by the application or production build.
import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../src/context/AuthContext';
import { CompanyProvider } from '../src/context/CompanyContext';
import { ThemeProvider } from '../src/context/ThemeContext';
import { ToastProvider } from '../src/context/ToastContext';
import { EstimatesPage } from '../src/pages/EstimatesPage';
import { api } from '../src/lib/api';
import { httpClient } from '../src/shared/api/client';
import catalog from './proposal-studio-catalog.json';
import '../src/index.css';

// This entry never delegates to the real API. Unexpected reads and all writes fail.
async function fixtureRequest<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  if ((options.method ?? 'GET').toUpperCase() !== 'GET') {
    throw new Error('Discovery fixtures do not allow writes.');
  }
  let value: unknown;
  if (endpoint.startsWith('/admin/estimates?') || endpoint === '/admin/estimates') {
    value = {
      estimates: [{
        id: 900001,
        estimate_number: 'QA-DISCOVERY-001',
        customer_name: 'Example Customer',
        customer_address: 'Example property — synthetic fixture',
        status: 'draft',
        template_key: 'two_options_estimate',
        total: 6500,
        created_at: '2026-11-29T00:00:00Z',
      }],
      summary: { totalCount: 1, pipelineValue: 6500, acceptedCount: 0, acceptedValue: 0 },
    };
  } else if (endpoint === '/admin/estimate-templates') {
    value = { templates: catalog };
  } else if (endpoint === '/admin/settings') {
    value = {};
  } else if (endpoint.includes('customizations')) {
    value = { success: true, data: {} };
  } else {
    throw new Error(`No discovery fixture for ${endpoint}`);
  }
  return structuredClone(value) as T;
}
api.request = fixtureRequest;
httpClient.request = fixtureRequest;
httpClient.getBlob = async () => { throw new Error('Discovery fixtures do not allow exports.'); };

const realFetch = window.fetch.bind(window);
window.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input), location.href);
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/static/uploads/')) {
    return Promise.reject(new Error('Discovery fixtures do not access backend resources.'));
  }
  return realFetch(input, init);
};

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={client}>
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider initialUser={{ id: 900001, name: 'Discovery Reviewer', email: 'qa@example.invalid', role: 'owner' }}>
          <CompanyProvider>
            <MemoryRouter initialEntries={['/estimates']}>
              <div className="light-glass-canvas text-slate-800" style={{ minHeight: '100vh' }}>
              <aside className="relative px-6 py-2 text-xs bg-amber-50 text-amber-900 border-b border-amber-200">
                Discovery baseline · synthetic fixtures · isolated Estimates page · backend writes disabled
              </aside>
              <main className="relative p-4 lg:p-6"><EstimatesPage /></main>
              </div>
            </MemoryRouter>
          </CompanyProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  </QueryClientProvider>,
);
