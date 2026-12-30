export interface ApiPage<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface UserProfile {
  userId: string;
  fullName: string;
  email: string;
  dateOfBirth: string | null;
  heightCm: number | null;
  activityLevel: string | null;
  timeZone: string;
  latestWeightKg: number | null;
  bodyMassIndex: number | null;
}

export interface WorkoutSummary {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface WorkoutPrescription {
  order: number;
  repsMin: number | null;
  repsMax: number | null;
  targetLoadKg: number | null;
  restSeconds: number | null;
  durationSeconds: number | null;
  distanceMeters: number | null;
  targetRpe: number | null;
  notes: string | null;
}

export interface WorkoutExercise {
  id: string;
  variationId: string;
  exerciseName: string;
  variationName: string;
  order: number;
  defaultRestSeconds: number | null;
  notes: string | null;
  prescriptions: WorkoutPrescription[];
}

export interface WorkoutDay {
  id: string;
  name: string;
  order: number;
  notes: string | null;
  exercises: WorkoutExercise[];
}

export interface WorkoutDetail extends WorkoutSummary {
  days: WorkoutDay[];
}

export interface ExerciseSummary {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  category: string;
  difficulty: string | null;
  custom: boolean;
  variationCount: number;
}

export interface ExerciseVariation {
  id: string;
  exerciseId: string;
  name: string;
  slug: string;
  description: string | null;
  instructions: string | null;
  difficulty: string | null;
  mainEquipmentId: string | null;
  mainEquipment: string | null;
  met: number | null;
  custom: boolean;
  muscleGroups: string | null;
  accessoryEquipment: string | null;
  media: Array<{
    id: string;
    type: string;
    fileKey: string;
    previewKey: string | null;
    format: string;
    mimeType: string;
    durationSeconds: number | null;
    primary: boolean;
    status: string;
  }>;
}

export interface ExerciseDetail extends Omit<ExerciseSummary, "variationCount"> {
  variations: ExerciseVariation[];
}

export interface SessionSummary {
  id: string;
  status: string;
  startedAt: string;
  finishedAt: string | null;
  workoutName: string | null;
  dayName: string | null;
  weightKgSnapshot: number | null;
  estimatedCalories: number | null;
}

export interface SessionSetDetail {
  id: string;
  order: number;
  type: string;
  reps: number | null;
  loadKg: number | null;
  restSeconds: number | null;
  durationSeconds: number | null;
  distanceMeters: number | null;
  rpe: number | null;
  rir: number | null;
  completedAt: string | null;
  notes: string | null;
}

export interface SessionExerciseDetail {
  id: string;
  variationId: string;
  order: number;
  exerciseNameSnapshot: string;
  variationNameSnapshot: string;
  equipmentSnapshot: string | null;
  metSnapshot: number | null;
  muscleGroupsSnapshot?: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  notes: string | null;
  sets: SessionSetDetail[];
}

export interface SessionDetail {
  id: string;
  status: string;
  startedAt: string;
  finishedAt: string | null;
  timeZone: string;
  notes: string | null;
  perceivedEffort: number | null;
  workoutName: string | null;
  dayName: string | null;
  weightKgSnapshot: number | null;
  estimatedCalories: number | null;
  exercises: SessionExerciseDetail[];
}

export interface SessionSetInput {
  id: string;
  order: number;
  type: "NORMAL" | "AQUECIMENTO" | "DROP_SET" | "REST_PAUSE" | "FALHA" | "OUTRA";
  reps: number | null;
  loadKg: number | null;
  restSeconds: number | null;
  durationSeconds: number | null;
  distanceMeters: number | null;
  rpe: number | null;
  rir: number | null;
  completedAt: string;
  notes: string | null;
}

export interface SessionExerciseInput {
  id: string;
  workoutExerciseId: string | null;
  variationId: string;
  order: number;
  startedAt: string | null;
  finishedAt: string | null;
  notes: string | null;
  sets: SessionSetInput[];
}

export interface SessionSyncRequest {
  id: string;
  workoutId: string;
  workoutDayId: string;
  timeZone: string;
  startedAt: string;
  notes: string | null;
  exercises: SessionExerciseInput[];
}

export interface NutritionGoal {
  id: string;
  caloriesKcal: number | null;
  proteinGrams: number | null;
  carbohydrateGrams: number | null;
  fatGrams: number | null;
  fiberGrams: number | null;
  source: string;
  startsOn: string;
  endsOn: string | null;
  notes: string | null;
}

export interface NutritionDailySummary {
  date: string;
  timeZone: string;
  caloriesKcal: number;
  proteinGrams: number;
  carbohydrateGrams: number;
  fatGrams: number;
  fiberGrams: number;
  sodiumMg: number;
  goal: NutritionGoal | null;
  itemCount: number;
  incompleteNutritionItems: number;
}

export interface MealSummary {
  id: string;
  name: string;
  type: string;
  consumedAt: string;
  itemCount: number;
  caloriesKcal: number;
  incompleteNutritionItems: number;
}

export interface FoodSummary {
  id: string;
  name: string;
  brand: string | null;
  category: string | null;
  preparation: string | null;
  baseMeasure: "G" | "ML";
  custom: boolean;
  sourceName: string | null;
}

export interface FoodDetail extends FoodSummary {
  densityGramsPerMl: number | null;
  sourceVersion: string | null;
  attribution: string | null;
  nutrients: Array<{ code: string; name: string; unit: string; quantityPer100: number }>;
  portions: Array<{
    id: string;
    name: string;
    referenceQuantity: number;
    referenceUnit: string;
    equivalentGrams: number | null;
    equivalentMl: number | null;
    standard: boolean;
  }>;
  missingNutrients: string[];
}

export interface BodyMeasure {
  id: string;
  measuredAt: string;
  weightKg: number | null;
  bodyFatPercent: number | null;
  waistCm: number | null;
  hipCm: number | null;
  armCm: number | null;
  thighCm: number | null;
  notes: string | null;
}

export interface UserObjective {
  id: string;
  category: string;
  type: string;
  description: string | null;
  startsOn: string;
  endsOn: string | null;
  status: string;
}

export interface ProfileObjective {
  category: string;
  type: string;
  description?: string;
  startsOn: string;
  endsOn?: string | null;
}

export interface ProfileUpdate {
  dateOfBirth: string | null;
  heightCm: number | null;
  activityLevel: "SEDENTARIO" | "LEVE" | "MODERADO" | "ALTO" | "MUITO_ALTO" | null;
  timeZone: string;
}
