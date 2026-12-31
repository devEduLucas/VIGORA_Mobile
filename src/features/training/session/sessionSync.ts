import AsyncStorage from "@react-native-async-storage/async-storage";
import { api } from "../../../shared/api/apiClient";
import type { SessionDetail, SessionSyncRequest } from "../../../shared/api/models";
import type { Draft, SessionExercise } from "./sessionState";
import { createSessionId, setKey, setsOf } from "./sessionState";
import { UI_PREVIEW_MODE } from "../../../shared/preview/uiPreview";

const PENDING_KEY = "sessions:pending";

export interface PendingTrainingSession {
  request: SessionSyncRequest;
  finishedAt: string;
}

function readNumber(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function readInteger(value: string): number | null {
  const parsed = readNumber(value);
  return parsed != null && Number.isInteger(parsed) ? parsed : null;
}

async function readPending(): Promise<PendingTrainingSession[]> {
  const stored = await AsyncStorage.getItem(PENDING_KEY);
  if (!stored) return [];
  try {
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter((item): item is PendingTrainingSession =>
      !!item && typeof item === "object" &&
      typeof (item as PendingTrainingSession).request?.id === "string" &&
      typeof (item as PendingTrainingSession).finishedAt === "string",
    );
    const legacy = parsed.filter((item) => !valid.includes(item as PendingTrainingSession));
    if (legacy.length) {
      await AsyncStorage.setItem("sessions:pending:legacy", JSON.stringify(legacy));
      await AsyncStorage.setItem(PENDING_KEY, JSON.stringify(valid));
    }
    return valid;
  } catch {
    return [];
  }
}

async function persistPending(items: PendingTrainingSession[]) {
  await AsyncStorage.setItem(PENDING_KEY, JSON.stringify(items));
}

export function buildSessionSyncRequest({
  workoutId,
  dayId,
  exercises,
  draft,
  done,
}: {
  workoutId: string;
  dayId: string;
  exercises: SessionExercise[];
  draft: Draft;
  done: Draft["done"];
}): SessionSyncRequest {
  const startedAt = draft.startedAt || new Date().toISOString();
  const mappedExercises = exercises.flatMap((exercise, exerciseIndex) => {
    const prescriptions = setsOf(exercise);
    const completedSets = prescriptions.flatMap((prescription, setIndex) => {
      const values = done[setKey(exercise.id, setIndex)];
      if (!values) return [];
      return [{
        id: values.id || createSessionId(),
        order: setIndex + 1,
        type: "NORMAL" as const,
        reps: readInteger(values.reps),
        loadKg: readNumber(values.load),
        restSeconds: prescription.restSeconds ?? null,
        durationSeconds: readInteger(values.seconds) ?? prescription.durationSeconds ?? null,
        distanceMeters: null,
        rpe: null,
        rir: null,
        completedAt: values.completedAt || new Date().toISOString(),
        notes: null,
      }];
    });
    if (!completedSets.length) return [];
    return [{
      id: draft.exerciseSessionIds[exercise.id] || createSessionId(),
      workoutExerciseId: exercise.id,
      variationId: exercise.variationId,
      order: exerciseIndex + 1,
      // Uma única série cronometrada usa durationSeconds; timestamps iguais fariam a API calcular 0s.
      startedAt: completedSets.length > 1 ? draft.exerciseStartedAt[exercise.id] || startedAt : null,
      finishedAt: completedSets.length > 1 ? draft.exerciseFinishedAt[exercise.id] || null : null,
      notes: draft.notes[exercise.id]?.trim() || null,
      sets: completedSets,
    }];
  });

  return {
    id: draft.sessionId || createSessionId(),
    workoutId,
    workoutDayId: dayId,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    startedAt,
    notes: null,
    exercises: mappedExercises,
  };
}

async function getSession(sessionId: string): Promise<SessionDetail | null> {
  try {
    return await api.get<SessionDetail>("/training-sessions/" + sessionId);
  } catch {
    return null;
  }
}

async function syncOne(item: PendingTrainingSession): Promise<boolean> {
  let session: SessionDetail | null = null;
  try {
    session = await api.post<SessionDetail>("/training-sessions/sync", item.request);
  } catch {
    // A retry may follow a timeout after the server committed the idempotent request.
    session = await getSession(item.request.id);
    if (!session) return false;
  }

  if (session.status === "CONCLUIDA") return true;

  try {
    session = await api.post<SessionDetail>(
      "/training-sessions/" + item.request.id + "/complete",
      { finishedAt: item.finishedAt, perceivedEffort: null, notes: null },
    );
  } catch {
    session = await getSession(item.request.id);
  }

  return session?.status === "CONCLUIDA";
}

/** Keeps unfinished uploads on-device and retries them whenever a screen regains focus. */
export async function flushPendingTrainingSessions(): Promise<void> {
  if (UI_PREVIEW_MODE) return;
  const pending = await readPending();
  if (!pending.length) return;

  const remaining = [...pending];
  for (const item of pending) {
    try {
      if (!(await syncOne(item))) continue;
      const index = remaining.findIndex((candidate) => candidate.request.id === item.request.id);
      if (index >= 0) remaining.splice(index, 1);
      await persistPending(remaining);
    } catch {
      // Keep this item for a later connectivity retry.
    }
  }
}

export async function queueAndSyncTrainingSession(
  request: SessionSyncRequest,
  finishedAt: string,
): Promise<boolean> {
  if (UI_PREVIEW_MODE) return false;
  const pending = await readPending();
  const existing = pending.find((item) => item.request.id === request.id);
  if (!existing) pending.push({ request, finishedAt });
  await persistPending(pending);
  await flushPendingTrainingSessions();
  const remaining = await readPending();
  return !remaining.some((item) => item.request.id === request.id);
}
