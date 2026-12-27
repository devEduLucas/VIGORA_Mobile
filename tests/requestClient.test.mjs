import test from "node:test";
import assert from "node:assert/strict";
import { authenticatedRequest, ApiError } from "../src/shared/api/requestClient.ts";

function makeSession({
  token = "access-valid",
  refresh = async () => "access-renewed",
  expire = async () => {},
} = {}) {
  const calls = { refresh: 0, expire: 0 };
  return {
    calls,
    async getAccessToken() { return token; },
    async refreshAccessToken(rejectedToken) {
      calls.refresh += 1;
      return refresh(rejectedToken);
    },
    async expireSession() {
      calls.expire += 1;
      await expire();
    },
  };
}

const okJson = (value) =>
  new Response(JSON.stringify(value), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

test("sends protected requests with a Bearer token and parses JSON", async () => {
  const session = makeSession();
  let requestedUrl;
  let authorization;

  const result = await authenticatedRequest({
    baseUrl: "https://api.example.test/api/v1/",
    path: "/users/me/profile",
    session,
    fetchImpl: async (url, init) => {
      requestedUrl = url;
      authorization = init.headers.Authorization;
      return okJson({ fullName: "Test User" });
    },
  });

  assert.equal(requestedUrl, "https://api.example.test/api/v1/users/me/profile");
  assert.equal(authorization, "Bearer access-valid");
  assert.deepEqual(result, { fullName: "Test User" });
  assert.equal(session.calls.refresh, 0);
});

test("renews an expired access token once and retries with the rotated token", async () => {
  const session = makeSession({ refresh: async () => "access-renewed" });
  const authorizationHeaders = [];
  let requests = 0;

  const result = await authenticatedRequest({
    baseUrl: "https://api.example.test/api/v1",
    path: "/training-sessions?page=0",
    session,
    fetchImpl: async (_url, init) => {
      requests += 1;
      authorizationHeaders.push(init.headers.Authorization);
      return requests === 1
        ? new Response(JSON.stringify({ code: "AUTHENTICATION_REQUIRED" }), { status: 401 })
        : okJson({ content: [] });
    },
  });

  assert.equal(requests, 2);
  assert.deepEqual(authorizationHeaders, ["Bearer access-valid", "Bearer access-renewed"]);
  assert.equal(session.calls.refresh, 1);
  assert.deepEqual(result, { content: [] });
});

test("a second 401 clears the session and returns a typed expiry error", async () => {
  const session = makeSession();
  let requests = 0;

  await assert.rejects(
    authenticatedRequest({
      baseUrl: "https://api.example.test/api/v1",
      path: "/nutrition/summary/daily",
      session,
      fetchImpl: async () => {
        requests += 1;
        return new Response(JSON.stringify({ code: "AUTHENTICATION_REQUIRED" }), { status: 401 });
      },
    }),
    (error) => error instanceof ApiError &&
      error.status === 401 &&
      error.code === "SESSION_EXPIRED",
  );

  assert.equal(requests, 2);
  assert.equal(session.calls.refresh, 1);
  assert.equal(session.calls.expire, 1);
});

test("403 does not refresh or erase a valid session", async () => {
  const session = makeSession();

  await assert.rejects(
    authenticatedRequest({
      baseUrl: "https://api.example.test/api/v1",
      path: "/admin/resource",
      session,
      fetchImpl: async () =>
        new Response(JSON.stringify({ detail: "Acesso negado.", code: "ACCESS_DENIED" }), {
          status: 403,
        }),
    }),
    (error) => error instanceof ApiError && error.status === 403 && error.code === "ACCESS_DENIED",
  );

  assert.equal(session.calls.refresh, 0);
  assert.equal(session.calls.expire, 0);
});

test("missing access token is refreshed before protected endpoint is called", async () => {
  const session = makeSession({
    token: null,
    refresh: async () => "access-from-refresh",
  });
  let authorization;

  await authenticatedRequest({
    baseUrl: "https://api.example.test/api/v1",
    path: "/workouts",
    session,
    fetchImpl: async (_url, init) => {
      authorization = init.headers.Authorization;
      return okJson({ content: [] });
    },
  });

  assert.equal(session.calls.refresh, 1);
  assert.equal(authorization, "Bearer access-from-refresh");
});

test("missing access and refresh token never sends an anonymous API call", async () => {
  const session = makeSession({ token: null, refresh: async () => null });
  let requests = 0;

  await assert.rejects(
    authenticatedRequest({
      baseUrl: "https://api.example.test/api/v1",
      path: "/workouts",
      session,
      fetchImpl: async () => {
        requests += 1;
        return okJson({});
      },
    }),
    (error) => error instanceof ApiError && error.status === 401 && error.code === "SESSION_EXPIRED",
  );

  assert.equal(requests, 0);
  assert.equal(session.calls.expire, 0);
});

test("refresh network failure is surfaced without erasing the session", async () => {
  const session = makeSession({
    refresh: async () => {
      throw Object.assign(new Error("Não foi possível conectar."), { status: 0 });
    },
  });

  await assert.rejects(
    authenticatedRequest({
      baseUrl: "https://api.example.test/api/v1",
      path: "/users/me/profile",
      session,
      fetchImpl: async () =>
        new Response(JSON.stringify({ code: "AUTHENTICATION_REQUIRED" }), { status: 401 }),
    }),
    (error) => error instanceof ApiError && error.status === 0,
  );

  assert.equal(session.calls.expire, 0);
});

test("204 responses return null and never fail JSON parsing", async () => {
  const result = await authenticatedRequest({
    baseUrl: "https://api.example.test/api/v1",
    path: "/users/me/consents/1",
    method: "DELETE",
    session: makeSession(),
    fetchImpl: async () => new Response(null, { status: 204 }),
  });

  assert.equal(result, null);
});

test("request timeout is reported as HTTP-style 408", async () => {
  const session = makeSession();

  await assert.rejects(
    authenticatedRequest({
      baseUrl: "https://api.example.test/api/v1",
      path: "/slow",
      session,
      timeoutMs: 10,
      fetchImpl: async (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
        }),
    }),
    (error) => error instanceof ApiError && error.status === 408,
  );
});
