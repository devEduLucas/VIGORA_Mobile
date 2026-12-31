import type {
  ApiPage,
  BodyMeasure,
  ExerciseDetail,
  ExerciseSummary,
  MealSummary,
  NutritionDailySummary,
  SessionDetail,
  SessionSummary,
  UserObjective,
  UserProfile,
  WorkoutDetail,
  WorkoutSummary,
} from "../api/models";

export const UI_PREVIEW_MODE = true;

export const PREVIEW_USER = {
  id: "preview-user",
  nomeCompleto: "Atleta Demonstração",
  email: "atleta@vigora.local",
  papeis: ["USUARIO"],
  permissoes: [],
};

function dateOnly(daysAgo = 0): string {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

function dateTime(daysAgo: number, hour: number, minute = 0): string {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}

function page<T>(content: T[], size = content.length): ApiPage<T> {
  return {
    content,
    page: 0,
    size,
    totalElements: content.length,
    totalPages: content.length ? 1 : 0,
  };
}

const profile: UserProfile = {
  userId: PREVIEW_USER.id,
  fullName: PREVIEW_USER.nomeCompleto,
  email: PREVIEW_USER.email,
  dateOfBirth: null,
  heightCm: 178,
  activityLevel: "MODERADO",
  timeZone: "America/Sao_Paulo",
  latestWeightKg: 75.4,
  bodyMassIndex: 23.8,
};

const workouts: WorkoutSummary[] = [
  {
    id: "preview-workout-upper",
    name: "Treino A · Superior",
    description: "Peito, costas, ombros e braços.",
    active: true,
    version: 3,
    createdAt: dateTime(28, 9),
    updatedAt: dateTime(1, 9),
  },
  {
    id: "preview-workout-lower",
    name: "Treino B · Inferior",
    description: "Quadríceps, posteriores e panturrilhas.",
    active: false,
    version: 2,
    createdAt: dateTime(21, 9),
    updatedAt: dateTime(4, 9),
  },
];

const exercises: ExerciseSummary[] = [
  {
    id: "preview-exercise-supino",
    name: "Supino reto",
    slug: "supino-reto",
    description: "Exercício composto para desenvolvimento do peitoral.",
    category: "FORCA",
    difficulty: "INTERMEDIARIO",
    custom: false,
    variationCount: 2,
  },
  {
    id: "preview-exercise-remada",
    name: "Remada baixa",
    slug: "remada-baixa",
    description: "Movimento de puxada horizontal para as costas.",
    category: "FORCA",
    difficulty: "INTERMEDIARIO",
    custom: false,
    variationCount: 2,
  },
  {
    id: "preview-exercise-agachamento",
    name: "Agachamento livre",
    slug: "agachamento-livre",
    description: "Exercício composto para membros inferiores.",
    category: "FORCA",
    difficulty: "AVANCADO",
    custom: false,
    variationCount: 2,
  },
  {
    id: "preview-exercise-stiff",
    name: "Stiff",
    slug: "stiff",
    description: "Ênfase em posteriores de coxa e glúteos.",
    category: "FORCA",
    difficulty: "INTERMEDIARIO",
    custom: false,
    variationCount: 1,
  },
  {
    id: "preview-exercise-puxada",
    name: "Puxada alta",
    slug: "puxada-alta",
    description: "Puxada vertical para dorsais.",
    category: "FORCA",
    difficulty: "INICIANTE",
    custom: false,
    variationCount: 2,
  },
];

function exerciseDetail(summary: ExerciseSummary): ExerciseDetail {
  const equipment = summary.id.includes("agachamento") ? "Barra" : summary.id.includes("stiff") ? "Halteres" : "Barra e banco";
  return {
    id: summary.id,
    name: summary.name,
    slug: summary.slug,
    description: summary.description,
    category: summary.category,
    difficulty: summary.difficulty,
    custom: false,
    variations: [
      {
        id: summary.id + "-variation-main",
        exerciseId: summary.id,
        name: summary.name + " tradicional",
        slug: summary.slug + "-tradicional",
        description: "Variação principal para execução controlada e progressão de carga.",
        instructions: "Mantenha a postura estável, controle a fase excêntrica e evite compensações durante o movimento.",
        difficulty: summary.difficulty,
        mainEquipmentId: null,
        mainEquipment: equipment,
        met: 5.0,
        custom: false,
        muscleGroups: summary.id.includes("agachamento") || summary.id.includes("stiff")
          ? "Quadríceps, glúteos e posteriores de coxa"
          : "Peitoral, dorsais e músculos auxiliares",
        accessoryEquipment: null,
        media: [],
      },
    ],
  };
}

function workoutDetail(summary: WorkoutSummary): WorkoutDetail {
  const upper = summary.id === "preview-workout-upper";
  const selectedExercises = upper
    ? [exercises[0], exercises[1], exercises[4]]
    : [exercises[2], exercises[3]];
  const dayId = upper ? "preview-day-upper" : "preview-day-lower";
  return {
    ...summary,
    days: [
      {
        id: dayId,
        name: upper ? "Peito e costas" : "Pernas completas",
        order: 1,
        notes: "Priorize a execução e respeite os intervalos.",
        exercises: selectedExercises.map((exercise, index) => ({
          id: dayId + "-exercise-" + index,
          variationId: exercise.id + "-variation-main",
          exerciseName: exercise.name,
          variationName: exercise.name + " tradicional",
          order: index + 1,
          defaultRestSeconds: 90,
          notes: null,
          prescriptions: [
            {
              order: 1,
              repsMin: 8,
              repsMax: 12,
              targetLoadKg: index === 0 ? 40 : 25,
              restSeconds: 90,
              durationSeconds: null,
              distanceMeters: null,
              targetRpe: 8,
              notes: null,
            },
            {
              order: 2,
              repsMin: 8,
              repsMax: 12,
              targetLoadKg: index === 0 ? 40 : 25,
              restSeconds: 90,
              durationSeconds: null,
              distanceMeters: null,
              targetRpe: 8,
              notes: null,
            },
            {
              order: 3,
              repsMin: 8,
              repsMax: 12,
              targetLoadKg: index === 0 ? 40 : 25,
              restSeconds: 90,
              durationSeconds: null,
              distanceMeters: null,
              targetRpe: 8,
              notes: null,
            },
          ],
        })),
      },
    ],
  };
}

const sessions: SessionSummary[] = [
  {
    id: "preview-session-1",
    status: "CONCLUIDA",
    startedAt: dateTime(1, 18, 10),
    finishedAt: dateTime(1, 19, 2),
    workoutName: "Treino A · Superior",
    dayName: "Peito e costas",
    weightKgSnapshot: 75.4,
    estimatedCalories: 285,
  },
  {
    id: "preview-session-2",
    status: "CONCLUIDA",
    startedAt: dateTime(3, 18, 0),
    finishedAt: dateTime(3, 18, 48),
    workoutName: "Treino B · Inferior",
    dayName: "Pernas completas",
    weightKgSnapshot: 75.5,
    estimatedCalories: 340,
  },
  {
    id: "preview-session-3",
    status: "CONCLUIDA",
    startedAt: dateTime(5, 17, 45),
    finishedAt: dateTime(5, 18, 35),
    workoutName: "Treino A · Superior",
    dayName: "Peito e costas",
    weightKgSnapshot: 75.6,
    estimatedCalories: 270,
  },
];

function sessionDetail(summary: SessionSummary): SessionDetail {
  const lower = summary.dayName === "Pernas completas";
  const names = lower
    ? ["Agachamento livre", "Stiff"]
    : ["Supino reto", "Remada baixa"];
  const muscles = lower
    ? [{ nome: "Quadríceps", papel: "PRIMARIO" }, { nome: "Glúteos", papel: "PRIMARIO" }, { nome: "Posteriores de coxa", papel: "SECUNDARIO" }]
    : [{ nome: "Peitoral", papel: "PRIMARIO" }, { nome: "Dorsais", papel: "PRIMARIO" }, { nome: "Tríceps", papel: "SECUNDARIO" }];
  return {
    id: summary.id,
    status: "CONCLUIDA",
    startedAt: summary.startedAt,
    finishedAt: summary.finishedAt,
    timeZone: "America/Sao_Paulo",
    notes: null,
    perceivedEffort: 8,
    workoutName: summary.workoutName,
    dayName: summary.dayName,
    weightKgSnapshot: summary.weightKgSnapshot,
    estimatedCalories: summary.estimatedCalories,
    exercises: names.map((name, index) => ({
      id: summary.id + "-exercise-" + index,
      variationId: "preview-variation-" + index,
      order: index + 1,
      exerciseNameSnapshot: name,
      variationNameSnapshot: name + " tradicional",
      equipmentSnapshot: index === 0 ? "Barra" : "Polia",
      metSnapshot: 5.0,
      muscleGroupsSnapshot: JSON.stringify(muscles),
      startedAt: summary.startedAt,
      finishedAt: summary.finishedAt,
      notes: null,
      sets: [1, 2, 3].map((order) => ({
        id: summary.id + "-set-" + index + "-" + order,
        order,
        type: "NORMAL",
        reps: 10,
        loadKg: index === 0 ? 40 + (summary.id.endsWith("3") ? 2 : 0) : 30,
        restSeconds: 90,
        durationSeconds: null,
        distanceMeters: null,
        rpe: 8,
        rir: 2,
        completedAt: summary.finishedAt,
        notes: null,
      })),
    })),
  };
}

const measures: BodyMeasure[] = [
  { id: "preview-measure-1", measuredAt: dateTime(28, 8), weightKg: 76.8, bodyFatPercent: 19.2, waistCm: 84, hipCm: 98, armCm: 32, thighCm: 56, notes: null },
  { id: "preview-measure-2", measuredAt: dateTime(21, 8), weightKg: 76.2, bodyFatPercent: 19.0, waistCm: 83.5, hipCm: 98, armCm: 32, thighCm: 56, notes: null },
  { id: "preview-measure-3", measuredAt: dateTime(14, 8), weightKg: 75.9, bodyFatPercent: 18.8, waistCm: 83, hipCm: 97.5, armCm: 32.2, thighCm: 56, notes: null },
  { id: "preview-measure-4", measuredAt: dateTime(7, 8), weightKg: 75.6, bodyFatPercent: 18.6, waistCm: 82.5, hipCm: 97.5, armCm: 32.2, thighCm: 56.2, notes: null },
  { id: "preview-measure-5", measuredAt: dateTime(1, 8), weightKg: 75.4, bodyFatPercent: 18.5, waistCm: 82, hipCm: 97, armCm: 32.5, thighCm: 56.4, notes: null },
];

const objectives: UserObjective[] = [
  { id: "preview-objective-1", category: "CONDICIONAMENTO", type: "FREQUENCIA_SEMANAL", description: "Treinar 4 vezes por semana", startsOn: dateOnly(20), endsOn: null, status: "ATIVO" },
  { id: "preview-objective-2", category: "COMPOSICAO_CORPORAL", type: "PESO", description: "Manter constância e acompanhar a evolução", startsOn: dateOnly(20), endsOn: null, status: "ATIVO" },
];

const nutritionGoal = {
  id: "preview-nutrition-goal",
  caloriesKcal: 2400,
  proteinGrams: 150,
  carbohydrateGrams: 270,
  fatGrams: 70,
  fiberGrams: 30,
  source: "USUARIO",
  startsOn: dateOnly(20),
  endsOn: null,
  notes: "VIGORA_WEEKLY_KCAL=16800",
};

function dailySummary(date: string): NutritionDailySummary {
  const isToday = date === dateOnly();
  return {
    date,
    timeZone: "America/Sao_Paulo",
    caloriesKcal: isToday ? 1180 : 1850,
    proteinGrams: isToday ? 92 : 132,
    carbohydrateGrams: isToday ? 124 : 205,
    fatGrams: isToday ? 36 : 58,
    fiberGrams: isToday ? 14 : 26,
    sodiumMg: isToday ? 1120 : 1850,
    goal: nutritionGoal,
    itemCount: isToday ? 2 : 3,
    incompleteNutritionItems: 0,
  };
}

const meals: MealSummary[] = [
  {
    id: "preview-meal-breakfast",
    name: "Ovos, pão integral e frutas",
    type: "CAFE_MANHA",
    consumedAt: dateTime(0, 8, 15),
    itemCount: 3,
    caloriesKcal: 420,
    incompleteNutritionItems: 0,
  },
  {
    id: "preview-meal-lunch",
    name: "Frango grelhado com arroz",
    type: "ALMOCO",
    consumedAt: dateTime(0, 12, 30),
    itemCount: 2,
    caloriesKcal: 760,
    incompleteNutritionItems: 0,
  },
];

const consents = [
  {
    id: "preview-consent-1",
    type: "ACEITE_TERMOS_E_PRIVACIDADE",
    termsVersion: "DRAFT-0.1",
    purpose: "Aceite dos Termos de Uso e ciência da Política de Privacidade.",
    accepted: true,
    acceptedAt: dateTime(28, 10),
    revokedAt: null,
    source: "APP_MOBILE",
  },
];

function previewAiAnalysis() {
  return {
    suggestedMealName: "Almoço equilibrado",
    items: [
      {
        requestedName: "Frango grelhado",
        preparation: "Grelhado",
        quantityDescription: "Uma porção média",
        suggestedQuantityGrams: 150,
        quantityEstimated: true,
        quantityNeedsConfirmation: false,
        options: [
          {
            source: "CATALOGO",
            foodId: null,
            externalId: null,
            name: "Peito de frango grelhado",
            brand: null,
            preparation: "Grelhado",
            dataType: "SR Legacy",
            caloriesPer100Grams: 159,
            proteinPer100Grams: 32,
            carbohydratePer100Grams: 0,
            fatPer100Grams: 3.2,
            fiberPer100Grams: 0,
            sodiumMgPer100Grams: 74,
            missingNutrients: [],
            sourceName: "Catálogo demonstrativo",
            sourceVersion: "PREVIEW",
            attribution: null,
          },
        ],
        resolutionMessage: null,
      },
      {
        requestedName: "Arroz branco",
        preparation: "Cozido",
        quantityDescription: "Três colheres de sopa",
        suggestedQuantityGrams: 100,
        quantityEstimated: true,
        quantityNeedsConfirmation: false,
        options: [
          {
            source: "CATALOGO",
            foodId: null,
            externalId: null,
            name: "Arroz branco cozido",
            brand: null,
            preparation: "Cozido",
            dataType: "SR Legacy",
            caloriesPer100Grams: 128,
            proteinPer100Grams: 2.5,
            carbohydratePer100Grams: 28.1,
            fatPer100Grams: 0.2,
            fiberPer100Grams: 1.6,
            sodiumMgPer100Grams: 1,
            missingNutrients: [],
            sourceName: "Catálogo demonstrativo",
            sourceVersion: "PREVIEW",
            attribution: null,
          },
        ],
        resolutionMessage: null,
      },
    ],
    clarificationQuestions: [],
  };
}

export function getUiPreviewApiResponse(path: string, method: "GET" | "POST"): unknown {
  if (method === "POST" && path.split("?")[0] === "/nutrition/ai/analyze") {
    return previewAiAnalysis();
  }

  if (method !== "GET") {
    throw new Error("O modo de visualização permite apenas consultas demonstrativas.");
  }

  const [pathname, query = ""] = path.split("?");
  const params = new URLSearchParams(query);

  if (pathname === "/users/me/profile") return profile;
  if (pathname === "/users/me/objectives") return objectives;
  if (pathname === "/users/me/measures") return page(measures.slice(0, Number(params.get("size") || 30)));
  if (pathname === "/users/me/restrictions") return [];
  if (pathname === "/users/me/consents") return consents;
  if (pathname === "/workouts") return page(workouts);
  if (pathname === "/exercises") {
    const search = (params.get("q") || "").trim().toLocaleLowerCase("pt-BR");
    const filtered = search
      ? exercises.filter((item) => (item.name + " " + (item.description || "")).toLocaleLowerCase("pt-BR").includes(search))
      : exercises;
    return page(filtered);
  }
  if (pathname === "/training-sessions") return page(sessions);
  if (pathname === "/nutrition/summary/daily") {
    return dailySummary(params.get("date") || dateOnly());
  }
  if (pathname === "/nutrition/meals") return page(meals);

  const workoutMatch = pathname.match(/^\/workouts\/([^/]+)$/);
  if (workoutMatch) {
    const selected = workouts.find((item) => item.id === workoutMatch[1]) || workouts[0];
    return workoutDetail(selected);
  }

  const exerciseMatch = pathname.match(/^\/exercises\/([^/]+)$/);
  if (exerciseMatch) {
    const selected = exercises.find((item) => item.id === exerciseMatch[1]) || exercises[0];
    return exerciseDetail(selected);
  }

  const sessionMatch = pathname.match(/^\/training-sessions\/([^/]+)$/);
  if (sessionMatch) {
    const selected = sessions.find((item) => item.id === sessionMatch[1]) || sessions[0];
    return sessionDetail(selected);
  }

  throw new Error("Endpoint sem fixture no modo de visualização: " + pathname);
}
