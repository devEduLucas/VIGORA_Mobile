import test from "node:test";
import assert from "node:assert/strict";
import { API_REQUEST_TIMEOUT_MS } from "../src/shared/api/timeouts.ts";

test("keeps requests alive long enough for a Render free-service cold start", () => {
  assert.equal(API_REQUEST_TIMEOUT_MS, 90_000);
});
