/**
 * After a deploy the built files get new names, so a tab opened before it asks
 * for files that no longer exist ("Failed to fetch dynamically imported
 * module"). Reloading picks up the new version; once per 30 seconds, so a real
 * outage does not turn into a reload loop.
 *
 * A dropped connection fails the same way, and reloading then replaced the app
 * with the browser's "no internet" page. So the site must answer first.
 */
const KEY = 'gensmile.staleChunkReloadAt';
const WINDOW_MS = 30_000;
const RETRY_MS = 2_000;

export function isStaleChunkError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(
    message,
  );
}

/** Reloads the page unless it already did so in the last 30 s; true when it reloads. */
function reloadForNewVersion(): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0);
    if (Date.now() - last < WINDOW_MS) return false;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch {
    // Storage blocked: reload anyway, the browser cache makes a loop unlikely.
  }
  window.location.reload();
  return true;
}

async function siteAnswers(): Promise<boolean> {
  try {
    return (await fetch('/', { method: 'HEAD', cache: 'no-store' })).ok;
  } catch {
    return false;
  }
}

/**
 * For a page that could not be opened: reloads as soon as the site answers.
 * `onState` says what to show meanwhile; returns the clean-up.
 */
export function recoverPage(onState: (state: 'reloading' | 'offline' | 'failed') => void): () => void {
  let stopped = false;
  let wasOffline = false;
  let timer: number | undefined;
  const attempt = async () => {
    const answers = await siteAnswers();
    if (stopped) return;
    if (!answers) {
      wasOffline = true;
      onState('offline');
      timer = window.setTimeout(() => void attempt(), RETRY_MS);
    } else if (wasOffline) {
      onState('reloading');
      window.location.reload();
    } else {
      onState(reloadForNewVersion() ? 'reloading' : 'failed');
    }
  };
  void attempt();
  return () => {
    stopped = true;
    window.clearTimeout(timer);
  };
}

let preloading = false;

/** Vite reports a failed lazy import here, also outside a page (e.g. the PDF code). */
export function installStaleChunkReload(): void {
  window.addEventListener('vite:preloadError', () => {
    if (preloading) return;
    void siteAnswers().then(answers => {
      if (answers) reloadForNewVersion();
    });
  });
}

/**
 * Fetches pages ahead of use, one at a time, so opening them needs no network.
 * A failure is left for the moment the page is really opened.
 */
export async function preloadPages(loaders: Array<() => Promise<unknown>>): Promise<void> {
  preloading = true;
  try {
    for (const load of loaders) await load().catch(() => undefined);
  } finally {
    preloading = false;
  }
}
