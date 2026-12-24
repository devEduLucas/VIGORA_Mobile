// @ts-nocheck (roda direto no Node: node --experimental-strip-types sessionState.test.ts)
import assert from "node:assert";
import { nextPending, setKey, toNumber } from "./sessionState.ts";

const list = [
  { id: "a", exerciseName: "A", variationName: "A", prescriptions: [{}, {}] },
  { id: "b", exerciseName: "B", variationName: "B" },
];
const set = { load: "", reps: "", seconds: "" };
assert.deepStrictEqual(nextPending(list, {}, 0), { ex: 0, set: 0 });
assert.deepStrictEqual(nextPending(list, { [setKey("b", 0)]: set }, 1), { ex: 0, set: 0 });
assert.strictEqual(nextPending(list, { "a:0": set, "a:1": set, "b:0": set }, 0), null);
assert.strictEqual(toNumber("22,5"), 22.5);
assert.strictEqual(toNumber("-3"), 0);
console.log("ok");
