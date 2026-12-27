export interface SquatPose {
  depth: number;
  hipHeight: number;
  hipShift: number;
  kneeForward: number;
  torsoLean: number;
}

/**
 * Returns a repeatable squat cycle: controlled descent, brief bottom pause,
 * controlled ascent, and a short standing reset.
 */
export function squatPoseAt(elapsedSeconds: number): SquatPose {
  const cycleSeconds = 2.8;
  const time = ((elapsedSeconds % cycleSeconds) + cycleSeconds) % cycleSeconds;
  const descendSeconds = 0.92;
  const bottomPauseSeconds = 0.18;
  const ascentSeconds = 0.92;

  const ease = (value: number) => {
    const clamped = Math.max(0, Math.min(1, value));
    return clamped * clamped * (3 - 2 * clamped);
  };

  let depth = 0;
  if (time < descendSeconds) {
    depth = ease(time / descendSeconds);
  } else if (time < descendSeconds + bottomPauseSeconds) {
    depth = 1;
  } else if (time < descendSeconds + bottomPauseSeconds + ascentSeconds) {
    depth = 1 - ease((time - descendSeconds - bottomPauseSeconds) / ascentSeconds);
  }

  return {
    depth,
    hipHeight: 1.14 - depth * 0.39,
    hipShift: depth * 0.14,
    kneeForward: depth * 0.31,
    torsoLean: depth * 0.31,
  };
}
