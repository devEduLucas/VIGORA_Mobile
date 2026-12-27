import test from "node:test";
import assert from "node:assert/strict";
import { squatPoseAt } from "../src/features/training/animation/squatPose.ts";

test("squat pose starts in the standing position", () => {
  const pose = squatPoseAt(0);
  assert.equal(pose.depth, 0);
  assert.equal(pose.hipHeight, 1.14);
  assert.equal(pose.kneeForward, 0);
});

test("squat pose reaches a deeper hip position at the bottom", () => {
  const standing = squatPoseAt(0);
  const bottom = squatPoseAt(1.01);
  assert.equal(bottom.depth, 1);
  assert.ok(bottom.hipHeight < standing.hipHeight);
  assert.ok(bottom.kneeForward > standing.kneeForward);
  assert.ok(bottom.torsoLean > standing.torsoLean);
});

test("squat pose returns to standing at the end of its cycle", () => {
  const pose = squatPoseAt(2.8);
  assert.equal(pose.depth, 0);
  assert.equal(pose.hipHeight, 1.14);
});

test("negative and large elapsed times remain inside the movement cycle", () => {
  for (const elapsed of [-5, 2.1, 100000]) {
    const pose = squatPoseAt(elapsed);
    assert.ok(pose.depth >= 0 && pose.depth <= 1);
    assert.ok(Number.isFinite(pose.hipHeight));
    assert.ok(Number.isFinite(pose.torsoLean));
  }
});
