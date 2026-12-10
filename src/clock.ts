/**
 * The clock the island uses. In a dev build, a preview clock can stand in
 * for the real one. That branch is removed from the production bundle.
 */
export function now(): Date {
  if (import.meta.env.DEV) {
    try {
      const raw = sessionStorage.getItem("starborn.devNow");
      if (raw) {
        const date = new Date(raw);
        if (!Number.isNaN(date.getTime())) return date;
      }
    } catch {
      // Private mode can refuse session storage. The real clock still works.
    }
  }
  return new Date();
}
