const API_PREFIX = "/api/v1";

/**
 * Accepts either the API root or the fully-qualified versioned API URL.
 * This prevents a missing /api/v1 suffix from silently sending every feature
 * request to a non-existent route.
 */
export function normalizeApiBaseUrl(configuredUrl: string | undefined, fallbackUrl: string): string {
  const source = configuredUrl?.trim() || fallbackUrl;
  const normalized = source.replace(/\/+$/, "");

  if (!/^https?:\/\//i.test(normalized)) {
    throw new Error("EXPO_PUBLIC_API_URL deve começar com http:// ou https://.");
  }

  return normalized.toLowerCase().endsWith(API_PREFIX)
    ? normalized
    : normalized + API_PREFIX;
}
