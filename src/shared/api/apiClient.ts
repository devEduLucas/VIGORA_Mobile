import { API_BASE_URL } from "./config";
import { getAccessToken, refreshAccessToken } from "../auth/authService";

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  authenticated?: boolean;
}

async function executeRequest(
  path: string,
  method: NonNullable<RequestOptions["method"]>,
  body: unknown,
  token: string | null
): Promise<{ status: number; payload: unknown }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);

  try {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (token) headers.Authorization = "Bearer " + token;

    const response = await fetch(API_BASE_URL + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });

    if (response.status === 204) return { status: response.status, payload: null };

    const raw = await response.text();
    let payload: unknown = null;
    if (raw) {
      try {
        payload = JSON.parse(raw);
      } catch {
        payload = raw;
      }
    }
    return { status: response.status, payload };
  } catch {
    throw new ApiError(
      controller.signal.aborted
        ? "O servidor demorou para responder. Tente novamente."
        : "Não foi possível conectar ao VIGORA. Verifique sua conexão.",
      controller.signal.aborted ? 408 : 0
    );
  } finally {
    clearTimeout(timeout);
  }
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? "GET";
  const authenticated = options.authenticated ?? true;
  let token = authenticated ? await getAccessToken() : null;

  if (authenticated && !token) token = await refreshAccessToken();

  let result = await executeRequest(path, method, options.body, token);

  if (result.status === 401 && authenticated) {
    const renewedToken = await refreshAccessToken();
    if (renewedToken) {
      token = renewedToken;
      result = await executeRequest(path, method, options.body, token);
    }
  }

  if (result.status < 200 || result.status >= 300) {
    const payload = result.payload as Record<string, unknown> | null;
    throw new ApiError(
      (typeof payload?.detail === "string" && payload.detail) ||
        (typeof payload?.message === "string" && payload.message) ||
        (typeof payload?.title === "string" && payload.title) ||
        "Não foi possível concluir esta operação.",
      result.status,
      typeof payload?.code === "string" ? payload.code : undefined
    );
  }

  return result.payload as T;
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
  delete<T>(path: string): Promise<T> {
    return request<T>(path, { method: "DELETE" });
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
