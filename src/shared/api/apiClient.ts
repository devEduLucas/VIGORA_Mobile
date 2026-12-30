import { API_BASE_URL } from "./config";
import {
  authenticatedRequest,
  ApiError,
  HttpMethod,
} from "./requestClient";
import {
  expireSession,
  getAccessToken,
  getStoredUser,
  refreshAccessToken,
} from "../auth/authService";
import { notifyEmailVerificationRequired } from "../auth/sessionEvents";

export { ApiError };

interface RequestOptions {
  method?: HttpMethod;
  body?: unknown;
}

const session = {
  getAccessToken,
  refreshAccessToken,
  expireSession,
  onEmailVerificationRequired: async () => {
    const user = await getStoredUser();
    notifyEmailVerificationRequired(user?.email);
  },
};

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return authenticatedRequest<T>({
    baseUrl: API_BASE_URL,
    path,
    method: options.method,
    body: options.body,
    session,
  });
}

export const api = {
  get<T>(path: string): Promise<T> {
    return request<T>(path);
  },
  post<T>(path: string, body: unknown): Promise<T> {
    return request<T>(path, { method: "POST", body });
  },
  put<T>(path: string, body: unknown): Promise<T> {
    return request<T>(path, { method: "PUT", body });
  },
  patch<T>(path: string, body: unknown): Promise<T> {
    return request<T>(path, { method: "PATCH", body });
  },
  delete<T>(path: string, body?: unknown): Promise<T> {
    return request<T>(path, { method: "DELETE", body });
  },
};

export function toQuery(
  params: Record<string, string | number | undefined | null>
): string {
  const values = Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([key, value]) => encodeURIComponent(key) + "=" + encodeURIComponent(String(value)));
  return values.length ? "?" + values.join("&") : "";
}
