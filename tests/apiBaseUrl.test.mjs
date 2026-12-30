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

test("uses the deployed API fallback when no local environment variable is set", () => {
  assert.equal(
    normalizeApiBaseUrl("  ", "https://vigora-backend.onrender.com"),
    "https://vigora-backend.onrender.com/api/v1",
  );
});

test("allows an explicit LAN URL for a physical device using a local backend", () => {
  assert.equal(
    normalizeApiBaseUrl("http://192.168.1.20:8082/api/v1", "https://vigora-backend.onrender.com"),
    "http://192.168.1.20:8082/api/v1",
  );
});

test("rejects malformed API URLs early", () => {
  assert.throws(
    () => normalizeApiBaseUrl("vigora-backend.onrender.com", "http://localhost:8080"),
    /deve começar com http/,
  );
});
