/**
 * The public site (landing, online booking, patient links) and the
 * management app can live on different hosts, e.g. gensmile.online and
 * admin.gensmile.online. Both serve this same build; VITE_ADMIN_URL (set at
 * build time) names the management host. Unset: one host for everything.
 */
const origin = (value: string | undefined): string => {
  const v = value?.trim();
  if (!v) return '';
  try {
    return new URL(v).origin;
  } catch {
    return '';
  }
};

export const ADMIN_ORIGIN = origin(import.meta.env.VITE_ADMIN_URL);
export const SITE_ORIGIN = origin(import.meta.env.VITE_SITE_URL);

const here = (): string => (typeof window === 'undefined' ? '' : window.location.origin);

/** This page is served from the management host (split setup only). */
export function isAdminHost(): boolean {
  return !!ADMIN_ORIGIN && here() === ADMIN_ORIGIN && ADMIN_ORIGIN !== SITE_ORIGIN;
}

/** Where a staff screen lives: the management host when we are elsewhere. */
export function staffHref(path: string): string {
  return ADMIN_ORIGIN && here() !== ADMIN_ORIGIN ? ADMIN_ORIGIN + path : path;
}

/** Where a patient page lives: the public site when we are on the management host. */
export function publicHref(path: string): string {
  return isAdminHost() && SITE_ORIGIN ? SITE_ORIGIN + path : path;
}
