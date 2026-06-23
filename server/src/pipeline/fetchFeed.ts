import Parser from 'rss-parser';

const DEFAULT_TIMEOUT_MS = 10_000;

// Shared parser instance. rss-parser handles both RSS and Atom. The media:*
// fields are namespaced extras (how BBC and many feeds supply images) that
// rss-parser does not extract by default — declare them as custom item fields
// (kept as arrays, since feeds often provide several sizes).
const parser = new Parser<Record<string, unknown>, Record<string, unknown>>({
  timeout: DEFAULT_TIMEOUT_MS,
  customFields: {
    item: [
      ['media:content', 'media:content', { keepArray: true }],
      ['media:thumbnail', 'media:thumbnail', { keepArray: true }],
    ],
  },
});

export type ParsedFeed = Parser.Output<Record<string, unknown>>;

export class FeedFetchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FeedFetchError';
  }
}

/** Best-effort hostname extraction, used as a feed-title fallback. */
export function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

/**
 * Time-bounded fetch + parse of an RSS/Atom feed. Every outbound request is
 * aborted after `timeoutMs` so a hung feed can't hang the server. Throws
 * `FeedFetchError` on any unreachable / non-OK / unparseable response; callers
 * decide whether to surface a 400 (source create) or isolate it (ingest cycle).
 */
export async function fetchAndParseFeed(
  url: string,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<ParsedFeed> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let body: string;
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        // A browser-like UA + Accept reduces 4xx from feeds that block generic
        // bots (notably Reddit, which 429s non-browser agents).
        'user-agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
          '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      },
      redirect: 'follow',
    });
    if (!response.ok) {
      throw new FeedFetchError(`Feed responded with HTTP ${response.status}`);
    }
    body = await response.text();
  } catch (err) {
    if (err instanceof FeedFetchError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new FeedFetchError(`Feed request timed out after ${timeoutMs}ms`);
    }
    throw new FeedFetchError(
      err instanceof Error ? `Could not reach feed: ${err.message}` : 'Could not reach feed',
    );
  } finally {
    clearTimeout(timer);
  }

  try {
    return await parser.parseString(body);
  } catch {
    throw new FeedFetchError('Feed is not a valid RSS or Atom document');
  }
}
