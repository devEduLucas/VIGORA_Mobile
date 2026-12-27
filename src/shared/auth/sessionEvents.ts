type SessionExpiredListener = () => void;

const listeners = new Set<SessionExpiredListener>();

/** Subscribe to definitive session invalidation without coupling auth to navigation. */
export function onSessionExpired(listener: SessionExpiredListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notifySessionExpired(): void {
  for (const listener of [...listeners]) {
    try {
      listener();
    } catch {
      // A navigation listener must never break credential cleanup.
    }
  }
}
