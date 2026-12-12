// Development entry only. Synthetic loopback API; never the CRM database or model.
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '../src/context/ThemeContext';
import { ProposalStudio } from '../src/components/estimates/proposal-studio/ProposalStudio';
import { createStudioTransport } from '../src/components/estimates/proposal-studio/studioTransport';
import type { StudioSnapshot } from '../src/components/estimates/proposal-studio/studio.types';
import { httpClient } from '../src/shared/api/client';
import '../src/index.css';

const base = 'http://127.0.0.1:8017/api/proposal-studio';
const transport = createStudioTransport(base);
function Harness() {
  const [initial, setInitial] = useState<StudioSnapshot | null>(null);
  const [error, setError] = useState('');
  const [closed, setClosed] = useState(false);
  useEffect(() => { void httpClient.request<StudioSnapshot>(`${base}/fixture`).then(setInitial).catch(() => { setError('Start scripts/serve_proposal_studio_qa.py on loopback port 8017.'); }); }, []);
  if (error) return <p role="alert">{error}</p>;
  if (closed) return <div style={{ padding: 40 }}>Synthetic review closed. <button onClick={() => { setClosed(false); }}>Reopen studio</button></div>;
  return initial ? <ProposalStudio initial={initial} transport={transport} canApproveCompany onClose={() => { setClosed(true); }} /> : <p role="status">Loading synthetic proposal…</p>;
}
createRoot(document.getElementById('root')!).render(<ThemeProvider><Harness /></ThemeProvider>);
