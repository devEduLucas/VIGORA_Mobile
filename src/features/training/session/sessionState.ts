export type Prescription = {
  repsMin?: number | null;
  repsMax?: number | null;
  targetLoadKg?: number | null;
  restSeconds?: number | null;
  durationSeconds?: number | null;
};
export type SessionExercise = {
  id: string;
  exerciseName: string;
  variationName: string;
  prescriptions?: Prescription[];
};
export type DoneSet = { load: string; reps: string; seconds: string };
export type Draft = { done: Record<string, DoneSet>; notes: Record<string, string>; ex: number; set: number };
export type Position = { ex: number; set: number };

export const emptyDraft: Draft = { done: {}, notes: {}, ex: 0, set: 0 };

export const setKey = (exerciseId: string, set: number) => exerciseId + ":" + set;

// Exercício sem prescrição vale uma série livre.
export const setsOf = (exercise: SessionExercise): Prescription[] =>
  exercise.prescriptions?.length ? exercise.prescriptions : [{}];

/** Próxima série pendente a partir do exercício atual, dando a volta. null = treino completo. */
export function nextPending(list: SessionExercise[], done: Draft["done"], from: number): Position | null {
  for (let step = 0; step < list.length; step++) {
    const ex = (from + step) % list.length;
    const set = setsOf(list[ex]).findIndex((_, i) => !done[setKey(list[ex].id, i)]);
    if (set >= 0) return { ex, set };
  }
  return null;
}

export const toNumber = (value: string) => {
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};
