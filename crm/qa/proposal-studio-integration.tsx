// Development-only entry. The browser test redirects API calls to an isolated local PostgreSQL fixture.
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '../src/context/ThemeContext';
import { EstimateStudio } from '../src/components/estimates/EstimateStudio';
import { ComposedProposalPortal, type ComposedProposal } from '../../website/components/proposals/ComposedProposalPortal';
import { httpClient } from '../src/shared/api/client';
import '../src/index.css';

const query = new QueryClient({ defaultOptions: { queries: { retry: false } } });
function Harness() {
  const token = new URLSearchParams(location.search).get('customerToken');
  if (token) return <Customer token={token} />;
  return <EstimateStudio estimateId={null} onBack={() => { location.href = '/qa/proposal-studio-integration.html'; }} onSuccess={() => {}} />;
}
function Customer({ token }: { token: string }) {
  const [value, setValue] = useState<ComposedProposal | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    void httpClient.request<{ proposal: ComposedProposal }>(`/proposal/${token}`).then(result => { setValue(result.proposal); }).catch((cause: unknown) => { setError(String(cause)); });
  }, [token]);
  if (error) return <p role="alert">{error}</p>;
  return value ? <ComposedProposalPortal initial={value} token={token} /> : <p role="status">Opening customer estimate…</p>;
}
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={query}><ThemeProvider><BrowserRouter><Harness /></BrowserRouter></ThemeProvider></QueryClientProvider>);
