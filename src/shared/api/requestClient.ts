import { API_REQUEST_TIMEOUT_MS } from "./timeouts.ts";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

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

export interface RequestSession {
  getAccessToken(): Promise<string | null>;
  refreshAccessToken(rejectedAccessToken?: string): Promise<string | null>;
  expireSession(): Promise<void>;
  onEmailVerificationRequired?(): Promise<void> | void;
}

export interface AuthenticatedRequestOptions {
  baseUrl: string;
  path: string;
  method?: HttpMethod;
  body?: unknown;
  session: RequestSession;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

interface HttpResult {
  status: number;
  payload: unknown;
}

function errorFromUnknown(error: unknown, fallback: string): ApiError {
  if (error instanceof ApiError) return error;

  const candidate = error as { message?: string; status?: number; code?: string } | null;
  return new ApiError(
    typeof candidate?.message === "string" && candidate.message
      ? candidate.message
      : fallback,
    typeof candidate?.status === "number" ? candidate.status : 0,
    typeof candidate?.code === "string" ? candidate.code : undefined,
  );
}

async function executeRequest(
  url: string,
  method: HttpMethod,
  body: unknown,
  token: string,
  fetchImpl: typeof fetch,
  timeoutMs: number,
): Promise<HttpResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers: Record<string, string> = {
      Accept: "application/json",
      Authorization: "Bearer " + token,
    };
    if (body !== undefined) headers["Content-Type"] = "application/json";

    const response = await fetchImpl(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });

    if (response.status === 204) {
      return { status: response.status, payload: null };
    }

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
        ? "O servidor ainda pode estar iniciando ou demorou para responder. Tente novamente."
        : "Não foi possível conectar ao VIGORA. Verifique sua conexão.",
      controller.signal.aborted ? 408 : 0,
    );
  } finally {
    clearTimeout(timeout);
  }
}

function createHttpError(status: number, payload: unknown): ApiError {
  const problem =
    payload && typeof payload === "object"
      ? (payload as Record<string, unknown>)
      : null;

  return new ApiError(
    (typeof problem?.detail === "string" && problem.detail) ||
      (typeof problem?.message === "string" && problem.message) ||
      (typeof problem?.title === "string" && problem.title) ||
      "Não foi possível concluir esta operação.",
    status,
    typeof problem?.code === "string" ? problem.code : undefined,
  );
}

function sessionExpiredError(): ApiError {
  return new ApiError(
    "Sua sessão expirou. Entre novamente para continuar.",
    401,
    "SESSION_EXPIRED",
  );
}

/**
 * Sends an authenticated request and performs at most one retry after token
 * rotation. A second 401 is definitive: local credentials are removed and
 * navigation is notified. 403 never triggers a refresh or logout.
 */
async function executeAuthenticatedRequest<T>(
  options: AuthenticatedRequestOptions,
): Promise<T> {
  const {
    baseUrl,
    path,
    method = "GET",
    body,
    session,
    fetchImpl = fetch,
    timeoutMs = API_REQUEST_TIMEOUT_MS,
  } = options;

  let token: string | null;
  try {
    token = await session.getAccessToken();
    if (!token) token = await session.refreshAccessToken();
  } catch (error) {
    throw errorFromUnknown(error, "Não foi possível validar sua sessão.");
  }

  // Never send protected requests anonymously when the local access token is
  // missing and the refresh operation could not restore it.
  if (!token) throw sessionExpiredError();

  const requestUrl = baseUrl.replace(/\/+$/, "") + (path.startsWith("/") ? path : "/" + path);
  let result = await executeRequest(requestUrl, method, body, token, fetchImpl, timeoutMs);

  if (result.status === 401) {
    let renewedToken: string | null;
    try {
      renewedToken = await session.refreshAccessToken(token);
    } catch (error) {
      throw errorFromUnknown(error, "Não foi possível renovar sua sessão.");
    }

    if (!renewedToken) throw sessionExpiredError();

    result = await executeRequest(
      requestUrl,
      method,
      body,
      renewedToken,
      fetchImpl,
      timeoutMs,
    );

    if (result.status === 401) {
      await session.expireSession();
      throw sessionExpiredError();
    }
  }

  if (result.status < 200 || result.status >= 300) {
    const httpError = createHttpError(result.status, result.payload);
    if (httpError.code === "EMAIL_NOT_VERIFIED") {
      await session.onEmailVerificationRequired?.();
    }
    throw httpError;
  }

  return result.payload as T;
}


/**
 * Development-only diagnostics deliberately omit credentials and response
 * bodies. They make transport/authentication failures visible in the Expo
 * terminal without leaking access or refresh tokens.
 */
export async function authenticatedRequest<T>(
  options: AuthenticatedRequestOptions,
): Promise<T> {
  try {
    return await executeAuthenticatedRequest<T>(options);
  } catch (error) {
    const apiError = errorFromUnknown(error, "Não foi possível concluir esta operação.");
    if (typeof __DEV__ !== "undefined" && __DEV__) {
      const endpoint = options.path.split("?")[0].replace(
        /\/[0-9a-f-]{36}(?=\/|$)/gi,
        "/:id",
      );
      const statusLabel = apiError.status === 0 ? "NETWORK" : "HTTP " + apiError.status;
      console.warn(
        "[VIGORA API] " +
          (options.method ?? "GET") +
          " " +
          endpoint +
          " -> " +
          statusLabel +
          " [" +
          options.baseUrl.replace(/^(https?:\/\/[^/]+).*$/i, "$1") +
          "]" +
          (apiError.code ? " (" + apiError.code + ")" : ""),
      );
    }
    throw apiError;
  }
}
