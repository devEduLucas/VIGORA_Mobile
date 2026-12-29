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

type EmailVerificationRequiredListener = (email?: string) => void;

const emailVerificationListeners = new Set<EmailVerificationRequiredListener>();

/** Notify navigation that a protected resource requires verified e-mail ownership. */
export function onEmailVerificationRequired(
  listener: EmailVerificationRequiredListener,
): () => void {
  emailVerificationListeners.add(listener);
  return () => emailVerificationListeners.delete(listener);
}

export function notifyEmailVerificationRequired(email?: string): void {
  for (const listener of [...emailVerificationListeners]) {
    try {
      listener(email);
    } catch {
      // Navigation must not break the API error path.
    }
  }
}
