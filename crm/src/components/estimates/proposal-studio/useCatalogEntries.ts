import { useCallback, useEffect, useState } from 'react';
import type { CatalogEntry, CatalogKind } from './catalog.types';
import type { StudioTransport } from './studio.types';
import { useIsMounted } from './useIsMounted';

export function useCatalogEntries(
  kind: CatalogKind,
  transport: StudioTransport,
  includeDrafts = false,
) {
  const [entries, setEntries] = useState<CatalogEntry[]>([]);
  const [error, setError] = useState('');
  const alive = useIsMounted();
  const refresh = useCallback(async () => {
    try {
      const items = await transport.catalog(kind, includeDrafts);
      if (alive()) {
        setEntries(items);
        setError('');
      }
    } catch {
      if (alive())
        setError('The company library is unavailable. Manual editing remains available.');
    }
  }, [kind, transport, includeDrafts, alive]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  return { entries, error, refresh };
}
