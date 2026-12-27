import test from "node:test";
import assert from "node:assert/strict";
import { normalizeApiBaseUrl } from "../src/shared/api/normalizeApiBaseUrl.ts";

test("appends /api/v1 when only an origin is configured", () => {
  assert.equal(
    normalizeApiBaseUrl("https://vigora.example.com/", "http://localhost:8080"),
    "https://vigora.example.com/api/v1",
  );
});

test("does not duplicate an existing /api/v1 prefix", () => {
  assert.equal(
    normalizeApiBaseUrl("https://vigora.example.com/api/v1/", "http://localhost:8080"),
    "https://vigora.example.com/api/v1",
  );
});

test("uses platform fallback when the environment variable is empty", () => {
  assert.equal(
    normalizeApiBaseUrl("  ", "http://10.0.2.2:8082"),
    "http://10.0.2.2:8082/api/v1",
  );
});

test("rejects malformed API URLs early", () => {
  assert.throws(
    () => normalizeApiBaseUrl("vigora-backend.onrender.com", "http://localhost:8080"),
    /deve começar com http/,
  );
});
