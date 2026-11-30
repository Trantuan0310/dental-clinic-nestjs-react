/**
 * After a deploy the built files get new names, so a tab opened before it asks
 * for files that no longer exist ("Failed to fetch dynamically imported
 * module"). Reloading picks up the new version; once per 30 seconds, so a real
 * outage does not turn into a reload loop.
 */
const KEY = 'gensmile.staleChunkReloadAt';
const WINDOW_MS = 30_000;

export function isStaleChunkError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(
    message,
  );
}

/** Reloads the page unless it already did so in the last 30 s; true when it reloads. */
export function reloadForNewVersion(): boolean {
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

/** Vite reports a failed lazy import here before the router sees it. */
export function installStaleChunkReload(): void {
  window.addEventListener('vite:preloadError', event => {
    if (reloadForNewVersion()) event.preventDefault();
  });
}
