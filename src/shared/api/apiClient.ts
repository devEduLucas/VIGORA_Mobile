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
import { getUiPreviewApiResponse, UI_PREVIEW_MODE } from "../preview/uiPreview";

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
  if (UI_PREVIEW_MODE) {
    const method = options.method ?? "GET";
    if (method === "GET" || (method === "POST" && path.split("?")[0] === "/nutrition/ai/analyze")) {
      try {
        return getUiPreviewApiResponse(path, method) as T;
      } catch (error) {
        throw new ApiError(
          error instanceof Error ? error.message : "Não foi possível carregar os dados demonstrativos.",
          404,
          "UI_PREVIEW_FIXTURE_MISSING",
        );
      }
    }

    throw new ApiError(
      "O modo de visualização é somente leitura. Esta ação não foi enviada ao back-end.",
      403,
      "UI_PREVIEW_READ_ONLY",
    );
  }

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
