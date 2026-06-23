import cron, { type ScheduledTask } from 'node-cron';
import { prisma } from '../db/prisma';
import { env } from '../config/env';
import { ingestSource, mapWithConcurrency, type IngestResult } from '../pipeline/ingest';

const FETCH_CONCURRENCY = 4;

/**
 * Run one full fetch cycle: ingest every active source across ALL users with
 * bounded concurrency. Per-source errors are isolated inside ingestSource, so a
 * single failing feed never stops the rest or crashes the process. Exported so
 * the scheduler is unit-testable without real timers.
 */
export async function runFetchCycle(): Promise<IngestResult[]> {
  const sources = await prisma.source.findMany({ where: { isActive: true } });
  const results = await mapWithConcurrency(sources, FETCH_CONCURRENCY, ingestSource);

  for (const r of results) {
    if (r.error) {
      console.warn(`[scheduler] source ${r.sourceId} (${r.title}) failed: ${r.error}`);
    } else {
      console.log(`[scheduler] source ${r.sourceId} (${r.title}): +${r.added}/${r.fetched}`);
    }
  }
  return results;
}

/**
 * Start the background fetch scheduler on an interval derived from
 * FETCH_INTERVAL_MINUTES. Returns the node-cron task so callers can stop it.
 * Cycle errors are swallowed/logged so the timer keeps firing.
 */
export function startScheduler(): ScheduledTask {
  const minutes = Math.max(1, Math.floor(env.fetchIntervalMinutes));
  const expression = `*/${minutes} * * * *`;

  console.log(`[scheduler] starting; fetch cycle every ${minutes} minute(s)`);
  const task = cron.schedule(expression, () => {
    void runFetchCycle().catch((err) => {
      console.error('[scheduler] fetch cycle crashed', err);
    });
  });
  return task;
}
