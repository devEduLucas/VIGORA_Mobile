import type { SessionDetail } from "../../../shared/api/models";

export interface MuscleSetSummary {
  name: string;
  sets: number;
  primarySets: number;
}

export interface WeeklyTrainingSummary {
  completedSets: number;
  volumeKg: number;
  weightedSets: number;
  estimatedCalories: number | null;
  calorieSessions: number;
  muscles: MuscleSetSummary[];
}

export function parseMuscleGroupsSnapshot(snapshot?: string | null): Array<{ name: string; role: string }> {
  if (!snapshot) return [];
  try {
    const parsed: unknown = JSON.parse(snapshot);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const muscle = item as { nome?: unknown; papel?: unknown };
      return typeof muscle.nome === "string" && muscle.nome.trim()
        ? [{ name: muscle.nome, role: typeof muscle.papel === "string" ? muscle.papel : "SECUNDARIO" }]
        : [];
    });
  } catch {
    return [];
  }
}

export function summarizeTrainingWeek(sessions: SessionDetail[]): WeeklyTrainingSummary {
  let completedSets = 0;
  let volumeKg = 0;
  let weightedSets = 0;
  let estimatedCalories = 0;
  let calorieSessions = 0;
  const muscles = new Map<string, MuscleSetSummary>();

  for (const session of sessions) {
    if (session.status !== "CONCLUIDA") continue;
    if (session.estimatedCalories != null) {
      estimatedCalories += session.estimatedCalories;
      calorieSessions++;
    }
    for (const exercise of session.exercises || []) {
      const sets = exercise.sets || [];
      completedSets += sets.length;
      for (const set of sets) {
        if (set.loadKg != null && set.reps != null) {
          volumeKg += set.loadKg * set.reps;
          weightedSets++;
        }
      }
      for (const muscle of parseMuscleGroupsSnapshot(exercise.muscleGroupsSnapshot)) {
        const current = muscles.get(muscle.name) || { name: muscle.name, sets: 0, primarySets: 0 };
        current.sets += sets.length;
        if (muscle.role === "PRIMARIO") current.primarySets += sets.length;
        muscles.set(muscle.name, current);
      }
    }
  }

  return {
    completedSets,
    volumeKg,
    weightedSets,
    estimatedCalories: calorieSessions ? estimatedCalories : null,
    calorieSessions,
    muscles: [...muscles.values()].sort((a, b) => b.sets - a.sets || a.name.localeCompare(b.name, "pt-BR")),
  };
}
