import { normalizeApiBaseUrl } from "./normalizeApiBaseUrl";
import { API_REQUEST_TIMEOUT_MS } from "./timeouts";

// Remote fallback keeps a physical Android device usable when no local .env
// is present. Set EXPO_PUBLIC_API_URL explicitly to use a local backend.
const defaultUrl = "https://vigora-backend.onrender.com";

export const API_BASE_URL = normalizeApiBaseUrl(
  process.env.EXPO_PUBLIC_API_URL,
  defaultUrl
);

export { API_REQUEST_TIMEOUT_MS };
