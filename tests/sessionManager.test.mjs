import test from "node:test";
import assert from "node:assert/strict";
import { SessionManager } from "../src/shared/auth/sessionManager.ts";

const authResponse = (accessToken = "access-new", refreshToken = "refresh-new") => ({
  accessToken,
  refreshToken,
  usuario: { id: "user-1" },
});

class MemoryStorage {
  constructor({ accessToken = "access-old", refreshToken = "refresh-old", hasUser = true } = {}) {
    this.accessToken = accessToken;
    this.refreshToken = refreshToken;
    this.userExists = hasUser;
    this.clearCount = 0;
    this.saveCount = 0;
  }

  async getAccessToken() { return this.accessToken; }
  async getRefreshToken() { return this.refreshToken; }
  async hasUser() { return this.userExists; }

  async saveAuthResponse(response) {
    this.accessToken = response.accessToken;
    this.refreshToken = response.refreshToken;
    this.userExists = true;
    this.saveCount += 1;
  }

  async clearSession() {
    this.accessToken = null;
    this.refreshToken = null;
    this.userExists = false;
    this.clearCount += 1;
  }
}

function invalidRefreshError() {
  return Object.assign(new Error("Refresh token inválido ou expirado."), {
    status: 401,
    code: "INVALID_REFRESH_TOKEN",
  });
}

test("restoreSession reads a stored session without rotating a valid refresh token", async () => {
  const storage = new MemoryStorage();
  let refreshCalls = 0;

  const manager = new SessionManager({
    storage,
    transport: { async refresh() { refreshCalls += 1; return authResponse(); } },
  });

  assert.equal(await manager.restoreSession(), true);
  assert.equal(refreshCalls, 0);
  assert.equal(storage.accessToken, "access-old");
  assert.equal(storage.refreshToken, "refresh-old");
  assert.equal(storage.saveCount, 0);
});

test("restoreSession allows refresh-only local sessions; first protected request will renew", async () => {
  const storage = new MemoryStorage({ accessToken: null, refreshToken: "refresh-old" });
  const manager = new SessionManager({
    storage,
    transport: { async refresh() { throw new Error("Must be deferred to API request"); } },
  });

  assert.equal(await manager.restoreSession(), true);
  assert.equal(storage.refreshToken, "refresh-old");
  assert.equal(storage.clearCount, 0);
});

test("orphaned user data is cleared when no credentials remain", async () => {
  const storage = new MemoryStorage({ accessToken: null, refreshToken: null, hasUser: true });
  const manager = new SessionManager({
    storage,
    transport: { async refresh() { throw new Error("Must not be called"); } },
  });

  assert.equal(await manager.restoreSession(), false);
  assert.equal(storage.userExists, false);
  assert.equal(storage.clearCount, 1);
});

test("credentials without a stored user are invalidated", async () => {
  const storage = new MemoryStorage({ hasUser: false });
  let expiryEvents = 0;
  const manager = new SessionManager({
    storage,
    transport: { async refresh() { throw new Error("Must not be called"); } },
    onSessionExpired: () => { expiryEvents += 1; },
  });

  assert.equal(await manager.restoreSession(), false);
  assert.equal(storage.accessToken, null);
  assert.equal(storage.refreshToken, null);
  assert.equal(storage.clearCount, 1);
  assert.equal(expiryEvents, 1);
});

test("definitive 401 from refresh clears every credential and emits expiry once", async () => {
  const storage = new MemoryStorage({ accessToken: null });
  let expiryEvents = 0;

  const manager = new SessionManager({
    storage,
    transport: { async refresh() { throw invalidRefreshError(); } },
    onSessionExpired: () => { expiryEvents += 1; },
  });

  assert.equal(await manager.refreshAccessToken(), null);
  assert.equal(storage.accessToken, null);
  assert.equal(storage.refreshToken, null);
  assert.equal(storage.userExists, false);
  assert.equal(storage.clearCount, 1);
  assert.equal(expiryEvents, 1);
});

test("temporary network failure preserves credentials and propagates to the caller", async () => {
  const storage = new MemoryStorage();
  let expiryEvents = 0;

  const manager = new SessionManager({
    storage,
    transport: {
      async refresh() {
        throw Object.assign(new Error("offline"), { status: 0 });
      },
    },
    onSessionExpired: () => { expiryEvents += 1; },
  });

  await assert.rejects(
    manager.refreshAccessToken("access-old"),
    (error) => error.status === 0,
  );
  assert.equal(storage.accessToken, "access-old");
  assert.equal(storage.refreshToken, "refresh-old");
  assert.equal(storage.clearCount, 0);
  assert.equal(expiryEvents, 0);
});

test("parallel 401 responses share exactly one refresh operation", async () => {
  const storage = new MemoryStorage();
  let refreshCalls = 0;
  let resolveRefresh;

  const manager = new SessionManager({
    storage,
    transport: {
      refresh() {
        refreshCalls += 1;
        return new Promise((resolve) => { resolveRefresh = resolve; });
      },
    },
  });

  const first = manager.refreshAccessToken("access-old");
  const second = manager.refreshAccessToken("access-old");
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(refreshCalls, 1);
  resolveRefresh(authResponse());
  assert.deepEqual(await Promise.all([first, second]), ["access-new", "access-new"]);
  assert.equal(storage.saveCount, 1);
});

test("late 401 from an old access token reuses the already-rotated token", async () => {
  const storage = new MemoryStorage();
  let refreshCalls = 0;

  const manager = new SessionManager({
    storage,
    transport: {
      async refresh() {
        refreshCalls += 1;
        return authResponse();
      },
    },
  });

  assert.equal(await manager.refreshAccessToken("access-old"), "access-new");
  assert.equal(await manager.refreshAccessToken("access-old"), "access-new");
  assert.equal(refreshCalls, 1);
  assert.equal(storage.refreshToken, "refresh-new");
});

test("missing refresh token invalidates the session instead of sending anonymous requests", async () => {
  const storage = new MemoryStorage({ accessToken: "access-old", refreshToken: null });
  let expiryEvents = 0;

  const manager = new SessionManager({
    storage,
    transport: { async refresh() { throw new Error("Must not be called"); } },
    onSessionExpired: () => { expiryEvents += 1; },
  });

  assert.equal(await manager.refreshAccessToken("access-old"), null);
  assert.equal(storage.accessToken, null);
  assert.equal(storage.refreshToken, null);
  assert.equal(storage.clearCount, 1);
  assert.equal(expiryEvents, 1);
});

test("malformed refresh response is a protocol error, not a logout", async () => {
  const storage = new MemoryStorage();
  const manager = new SessionManager({
    storage,
    transport: { async refresh() { return { accessToken: "partial" }; } },
  });

  await assert.rejects(
    manager.refreshAccessToken("access-old"),
    (error) => error.status === 502 && error.code === "INVALID_AUTH_RESPONSE",
  );
  assert.equal(storage.accessToken, "access-old");
  assert.equal(storage.refreshToken, "refresh-old");
  assert.equal(storage.clearCount, 0);
});


test("repeated invalid requests emit one session-expired event until a new login", async () => {
  const storage = new MemoryStorage({ accessToken: null, refreshToken: null });
  let expiryEvents = 0;

  const manager = new SessionManager({
    storage,
    transport: {
      async refresh() {
        return authResponse("access-rotated", "refresh-rotated");
      },
    },
    onSessionExpired: () => { expiryEvents += 1; },
  });

  await manager.refreshAccessToken();
  await manager.refreshAccessToken();
  assert.equal(storage.clearCount, 1);
  assert.equal(expiryEvents, 1);

  await storage.saveAuthResponse(authResponse("access-after-login", "refresh-after-login"));
  manager.markSessionActive();
  assert.equal(await manager.refreshAccessToken("access-after-login"), "access-rotated");
  assert.equal(expiryEvents, 1);
});
