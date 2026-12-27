export interface SessionAuthResponse {
  accessToken: string;
  refreshToken: string;
  usuario: { id: string };
}

export interface SessionStorage {
  getAccessToken(): Promise<string | null>;
  getRefreshToken(): Promise<string | null>;
  hasUser(): Promise<boolean>;
  saveAuthResponse(response: SessionAuthResponse): Promise<void>;
  clearSession(): Promise<void>;
}

export interface SessionRefreshTransport {
  refresh(refreshToken: string): Promise<SessionAuthResponse>;
}

export interface SessionManagerOptions {
  storage: SessionStorage;
  transport: SessionRefreshTransport;
  onSessionExpired?: () => void;
}

interface AuthFailure {
  status?: number;
  code?: string;
}

export class SessionProtocolError extends Error {
  readonly status = 502;
  readonly code = "INVALID_AUTH_RESPONSE";

  constructor() {
    super("O servidor retornou uma resposta de autenticação inválida.");
    this.name = "SessionProtocolError";
  }
}

/**
 * Owns refresh-token rotation and session invalidation.
 *
 * Network/server failures preserve the local session so temporary outages do not
 * force a logout. A definitive invalid-refresh response clears all credentials.
 */
export class SessionManager {
  private refreshInFlight: Promise<string | null> | null = null;

  private readonly options: SessionManagerOptions;

  constructor(options: SessionManagerOptions) {
    this.options = options;
  }

  async restoreSession(): Promise<boolean> {
    const { storage } = this.options;
    const [accessToken, refreshToken, hasUser] = await Promise.all([
      storage.getAccessToken(),
      storage.getRefreshToken(),
      storage.hasUser(),
    ]);

    if (!accessToken && !refreshToken) {
      if (hasUser) await storage.clearSession();
      return false;
    }

    if (!hasUser) {
      await this.expireSession();
      return false;
    }

    // Older sessions may have an access token but no refresh token. Keep the
    // access token until the API rejects it; that rejection will invalidate it.
    if (!refreshToken) return Boolean(accessToken);

    try {
      return Boolean(await this.refreshAccessToken());
    } catch {
      // A timeout, offline device, rate limit or 5xx is not proof that the
      // user's credentials were revoked. Keep the local session for retry.
      return Boolean(await storage.getAccessToken());
    }
  }

  async refreshAccessToken(rejectedAccessToken?: string): Promise<string | null> {
    if (this.refreshInFlight) return this.refreshInFlight;

    const operation = (async (): Promise<string | null> => {
      const { storage, transport } = this.options;
      const currentAccessToken = await storage.getAccessToken();

      // Another request may already have completed a rotation while this
      // request was still waiting for its 401 response. Reuse the new token
      // instead of rotating the refresh token again.
      if (
        rejectedAccessToken &&
        currentAccessToken &&
        currentAccessToken !== rejectedAccessToken
      ) {
        return currentAccessToken;
      }

      const refreshToken = await storage.getRefreshToken();
      if (!refreshToken) {
        await this.expireSession();
        return null;
      }

      try {
        const response = await transport.refresh(refreshToken);
        if (
          !response ||
          typeof response.accessToken !== "string" ||
          !response.accessToken ||
          typeof response.refreshToken !== "string" ||
          !response.refreshToken ||
          typeof response.usuario?.id !== "string" ||
          !response.usuario.id
        ) {
          throw new SessionProtocolError();
        }

        await storage.saveAuthResponse(response);
        return response.accessToken;
      } catch (error) {
        if (this.isInvalidRefreshToken(error)) {
          await this.expireSession();
          return null;
        }
        throw error;
      }
    })();

    this.refreshInFlight = operation;
    try {
      return await operation;
    } finally {
      if (this.refreshInFlight === operation) {
        this.refreshInFlight = null;
      }
    }
  }

  async expireSession(): Promise<void> {
    try {
      await this.options.storage.clearSession();
    } finally {
      this.options.onSessionExpired?.();
    }
  }

  private isInvalidRefreshToken(error: unknown): boolean {
    const failure = error as AuthFailure | null;
    return failure?.status === 401 || failure?.code === "INVALID_REFRESH_TOKEN";
  }
}
