import { ingestUserActiveSources, type IngestResult } from '../../pipeline/ingest';

export interface PerSourceResult {
  sourceId: string;
  title: string;
  fetched: number;
  added: number;
  error?: string;
}

export interface RefreshResult {
  fetched: number;
  added: number;
  perSource: PerSourceResult[];
}

/**
 * On-demand refresh for the authenticated user's active sources. Runs the ingest
 * pipeline with bounded concurrency; per-source errors are isolated inside
 * ingestSource so a single failing feed never fails the whole request. Returns
 * aggregate + per-source counts so the UI can report what changed.
 */
export async function refreshUser(userId: string): Promise<RefreshResult> {
  const results = await ingestUserActiveSources(userId, { concurrency: 4 });

  const perSource: PerSourceResult[] = results.map((r: IngestResult) => ({
    sourceId: r.sourceId,
    title: r.title,
    fetched: r.fetched,
    added: r.added,
    ...(r.error ? { error: r.error } : {}),
  }));

  return {
    fetched: perSource.reduce((sum, r) => sum + r.fetched, 0),
    added: perSource.reduce((sum, r) => sum + r.added, 0),
    perSource,
  };
}
