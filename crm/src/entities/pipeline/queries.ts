import { useState, useEffect, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/queryKeys';
import { fetchPipelineDeals, fetchPipelineForDashboard, fetchPipelineAnalytics, type PipelineSummary } from '@/api/pipelineApi';
import type { ColumnData, DealCard } from '@/components/pipeline/pipelineTypes';

type PipelineKanbanData = Awaited<ReturnType<typeof fetchPipelineForDashboard>>;

export function usePipelineDealsQuery(options?: { enabled?: boolean; refetchInterval?: number }) {
  return useQuery({
    queryKey: queryKeys.pipeline.deals(),
    queryFn: () => fetchPipelineDeals(),
    staleTime: 15_000,
    refetchInterval: options?.refetchInterval ?? 15_000,
    enabled: options?.enabled,
  });
}

function usePipelineDashboardQuery(options?: { enabled?: boolean; refetchInterval?: number }) {
  return useQuery({
    queryKey: queryKeys.pipeline.kanban(),
    queryFn: () => fetchPipelineForDashboard(),
    staleTime: 15_000,
    refetchInterval: options?.refetchInterval ?? 15_000,
    enabled: options?.enabled,
  });
}

export function usePipelineAnalyticsQuery() {
  return useQuery({
    queryKey: queryKeys.pipeline.analytics(),
    queryFn: () => fetchPipelineAnalytics(),
    staleTime: 60_000,
  });
}

export function usePipelineKanban() {
  const { data, isLoading, refetch } = usePipelineDashboardQuery();

  const [columns, setColumns] = useState<ColumnData[]>([]);
  const [summary, setSummary] = useState<PipelineSummary | null>(null);

  useEffect(() => {
    if (data?.columns && data.columns.length > 0) {
      setColumns(data.columns);
    }
    if (data?.summary) {
      setSummary(data.summary);
    }
  }, [data]);

  const moveCardOptimistically = useCallback((cardId: string, fromColId: string, toColId: string) => {
    if (fromColId === toColId) return;
    setColumns((prevCols) => {
      let movedCard: DealCard | null = null;
      const nextCols = prevCols.map((col) => {
        if (col.id === fromColId) {
          const card = col.cards.find((c) => c.id === cardId);
          if (card) movedCard = card;
          const filteredCards = col.cards.filter((c) => c.id !== cardId);
          return { ...col, cards: filteredCards, count: filteredCards.length };
        }
        return col;
      });
      if (!movedCard) return prevCols;
      return nextCols.map((col) => {
        if (col.id === toColId) {
          const newCards = [movedCard!, ...col.cards];
          return { ...col, cards: newCards, count: newCards.length };
        }
        return col;
      });
    });
  }, []);

  const refresh = useCallback(async (_isSilent?: boolean) => {
    await refetch();
  }, [refetch]);

  return {
    columns,
    setColumns,
    summary,
    isLoading,
    refetch,
    refresh,
    moveCardOptimistically,
  };
}
