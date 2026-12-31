import { API_REQUEST_TIMEOUT_MS } from "../api/timeouts.ts";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { API_BASE_URL } from "../api/config";
import { SessionManager } from "./sessionManager";
import { notifySessionExpired } from "./sessionEvents";
import { PREVIEW_USER, UI_PREVIEW_MODE } from "../preview/uiPreview";

export interface VigoraUser {
  id: string;
  nomeCompleto: string;
  email: string;
  papeis: string[];
  permissoes: string[];
}

interface AuthResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  refreshToken: string;
  usuario: VigoraUser;
}

export interface SignUpResult {
  user: VigoraUser;
  legalAcceptanceRecorded: boolean;
}

export class AuthApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly fieldErrors?: Record<string, string>;

  constructor(
    message: string,
    status: number,
    code?: string,
    fieldErrors?: Record<string, string>
  ) {
    super(message);
    this.name = "AuthApiError";
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

const ACCESS_TOKEN_KEY = "vigora.accessToken";
const REFRESH_TOKEN_KEY = "vigora.refreshToken";
const USER_KEY = "vigora.user";
const LEGAL_DOCUMENT_VERSION = "DRAFT-0.1";
const memoryStore: Record<string, string | undefined> = {};


async function readSecret(key: string): Promise<string | null> {
  if (Platform.OS === "web") return memoryStore[key] ?? null;
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return memoryStore[key] ?? null;
  }
}

async function writeSecret(key: string, value: string): Promise<void> {
  memoryStore[key] = value;
  if (Platform.OS === "web") return;
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    // Native secure storage remains the source of truth on supported devices.
  }
}

async function removeSecret(key: string): Promise<void> {
  delete memoryStore[key];
  if (Platform.OS === "web") return;
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Local sign-out must remain possible if native storage is unavailable.
  }
}

async function saveAuthResponse(response: AuthResponse): Promise<void> {
  if (!response.accessToken || !response.refreshToken || !response.usuario?.id) {
    throw new AuthApiError("O servidor retornou uma sessão incompleta.", 502);
  }

  await Promise.all([
    writeSecret(ACCESS_TOKEN_KEY, response.accessToken),
    writeSecret(REFRESH_TOKEN_KEY, response.refreshToken),
    writeSecret(USER_KEY, JSON.stringify(response.usuario)),
  ]);
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), API_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(API_BASE_URL + path, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const raw = await response.text();
    let payload: any = null;
    if (raw) {
      try {
        payload = JSON.parse(raw);
      } catch {
        payload = null;
      }
    }

    if (!response.ok) {
      const fieldErrors =
        payload?.errors && typeof payload.errors === "object" && !Array.isArray(payload.errors)
          ? Object.entries(payload.errors).reduce<Record<string, string>>((result, [field, message]) => {
              if (typeof message === "string") result[field] = message;
              return result;
            }, {})
          : undefined;

      throw new AuthApiError(
        payload?.detail || payload?.message || payload?.title ||
          "Não foi possível concluir a operação. Tente novamente.",
        response.status,
        payload?.code,
        fieldErrors
      );
    }

    return payload as T;
  } catch (error) {
    if (error instanceof AuthApiError) throw error;
    if (controller.signal.aborted) {
      throw new AuthApiError("O servidor ainda pode estar iniciando ou demorou para responder. Tente novamente.", 408);
    }
    throw new AuthApiError(
      "Não foi possível conectar ao VIGORA. Verifique sua conexão e se o back-end está ativo.",
      0
    );
  } finally {
    clearTimeout(timeout);
  }
}

async function recordLegalAcceptance(): Promise<boolean> {
  const accessToken = await readSecret(ACCESS_TOKEN_KEY);
  if (!accessToken) return false;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch(API_BASE_URL + "/users/me/consents", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + accessToken,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        type: "ACEITE_TERMOS_E_PRIVACIDADE",
        termsVersion: LEGAL_DOCUMENT_VERSION,
        purpose: "Aceite dos Termos de Uso e ciência da Política de Privacidade do VIGORA.",
        accepted: true,
        source: "APP_MOBILE",
      }),
      signal: controller.signal,
    });
    return response.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

export async function signIn(email: string, senha: string): Promise<VigoraUser> {
  const response = await postJson<AuthResponse>("/auth/login", {
    email: email.trim().toLowerCase(),
    senha,
  });
  await saveAuthResponse(response);
  sessionManager.markSessionActive();
  return response.usuario;
}

export async function signInWithGoogle(idToken: string): Promise<VigoraUser> {
  const response = await postJson<AuthResponse>("/auth/google/login", { idToken });
  await saveAuthResponse(response);
  sessionManager.markSessionActive();
  return response.usuario;
}

export async function signUpWithGoogle(idToken: string): Promise<VigoraUser> {
  const response = await postJson<AuthResponse>("/auth/google/register", {
    idToken,
    acceptedTerms: true,
  });
  await saveAuthResponse(response);
  sessionManager.markSessionActive();
  return response.usuario;
}

export async function signUp(
  nomeCompleto: string,
  email: string,
  senha: string
): Promise<SignUpResult> {
  const response = await postJson<AuthResponse>("/auth/register", {
    nomeCompleto: nomeCompleto.trim(),
    email: email.trim().toLowerCase(),
    senha,
  });
  await saveAuthResponse(response);
  sessionManager.markSessionActive();
  return {
    user: response.usuario,
    legalAcceptanceRecorded: await recordLegalAcceptance(),
  };
}

export async function requestPasswordReset(email: string): Promise<void> {
  await postJson<{ message: string }>("/auth/password/forgot", {
    email: email.trim().toLowerCase(),
  });
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  await postJson<null>("/auth/password/reset", { token, newPassword });
  await clearSession();
}

export async function requestEmailVerification(email: string): Promise<void> {
  await postJson<{ message: string }>("/auth/email/verification/request", {
    email: email.trim().toLowerCase(),
  });
}

export async function confirmEmailVerification(token: string): Promise<void> {
  await postJson<null>("/auth/email/verification/confirm", { token });
}

export async function getStoredUser(): Promise<VigoraUser | null> {
  if (UI_PREVIEW_MODE) return PREVIEW_USER;
  const raw = await readSecret(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as VigoraUser;
  } catch {
    await removeSecret(USER_KEY);
    return null;
  }
}

export async function getAccessToken(): Promise<string | null> {
  return readSecret(ACCESS_TOKEN_KEY);
}

export async function getRefreshToken(): Promise<string | null> {
  return readSecret(REFRESH_TOKEN_KEY);
}

/** Checks local credentials only; it never contacts the API. */
export async function hasStoredSession(): Promise<boolean> {
  if (UI_PREVIEW_MODE) return true;
  const [accessToken, refreshToken, user] = await Promise.all([
    getAccessToken(),
    getRefreshToken(),
    getStoredUser(),
  ]);
  return Boolean((accessToken || refreshToken) && user);
}

const sessionManager = new SessionManager({
  storage: {
    getAccessToken: () => readSecret(ACCESS_TOKEN_KEY),
    getRefreshToken: () => readSecret(REFRESH_TOKEN_KEY),
    hasUser: async () => Boolean(await getStoredUser()),
    saveAuthResponse: (response) => saveAuthResponse(response as AuthResponse),
    clearSession,
  },
  transport: {
    refresh: (refreshToken) =>
      postJson<AuthResponse>("/auth/refresh", { refreshToken }),
  },
  onSessionExpired: notifySessionExpired,
});

export async function refreshAccessToken(
  rejectedAccessToken?: string
): Promise<string | null> {
  return sessionManager.refreshAccessToken(rejectedAccessToken);
}

export async function restoreSession(): Promise<boolean> {
  if (UI_PREVIEW_MODE) return true;
  return sessionManager.restoreSession();
}

export async function expireSession(): Promise<void> {
  await sessionManager.expireSession();
}

export async function signOut(): Promise<void> {
  if (UI_PREVIEW_MODE) return;
  const refreshToken = await readSecret(REFRESH_TOKEN_KEY);
  try {
    if (refreshToken) await postJson<null>("/auth/logout", { refreshToken });
  } finally {
    await clearSession();
  }
}

export async function clearSession(): Promise<void> {
  await Promise.all([
    removeSecret(ACCESS_TOKEN_KEY),
    removeSecret(REFRESH_TOKEN_KEY),
    removeSecret(USER_KEY),
  ]);
}
