// @ts-nocheck
import assert from "node:assert/strict";
import { test } from "node:test";
import type { SessionDetail } from "../../../shared/api/models";
import { parseMuscleGroupsSnapshot, summarizeTrainingWeek } from "./trainingAnalytics.ts";

test("soma volume, séries e participação por grupo muscular", () => {
  const session = {
    status: "CONCLUIDA",
    estimatedCalories: 128.4,
    exercises: [
      {
        sets: [
          { loadKg: 60, reps: 10 },
          { loadKg: 70, reps: 8 },
        ],
        muscleGroupsSnapshot: JSON.stringify([
          { nome: "Peitoral", papel: "PRIMARIO" },
          { nome: "Tríceps", papel: "SECUNDARIO" },
        ]),
      },
      {
        sets: [{ loadKg: 20, reps: 12 }],
        muscleGroupsSnapshot: JSON.stringify([
          { nome: "Tríceps", papel: "PRIMARIO" },
        ]),
      },
    ],
  } as unknown as SessionDetail;

  const summary = summarizeTrainingWeek([session]);
  assert.equal(summary.completedSets, 3);
  assert.equal(summary.volumeKg, 1400);
  assert.equal(summary.weightedSets, 3);
  assert.equal(summary.estimatedCalories, 128.4);
  assert.equal(summary.calorieSessions, 1);
  assert.deepEqual(summary.muscles, [
    { name: "Tríceps", sets: 3, primarySets: 1 },
    { name: "Peitoral", sets: 2, primarySets: 2 },
  ]);
});

test("não inventa calorias quando nenhuma sessão tem estimativa", () => {
  const summary = summarizeTrainingWeek([{
    status: "CONCLUIDA",
    estimatedCalories: null,
    exercises: [{
      sets: [{ loadKg: null, reps: 12 }],
      muscleGroupsSnapshot: null,
    }],
  } as unknown as SessionDetail]);

  assert.equal(summary.estimatedCalories, null);
  assert.equal(summary.calorieSessions, 0);
  assert.equal(summary.volumeKg, 0);
  assert.equal(summary.completedSets, 1);
  assert.deepEqual(summary.muscles, []);
});

test("ignora snapshots musculares inválidos", () => {
  assert.deepEqual(parseMuscleGroupsSnapshot("não é JSON"), []);
  assert.deepEqual(parseMuscleGroupsSnapshot(JSON.stringify([{ nome: "Costas" }, null, { nome: 42 }])), [
    { name: "Costas", role: "SECUNDARIO" },
  ]);
});
