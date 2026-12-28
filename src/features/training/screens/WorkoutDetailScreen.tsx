import { useCallback, useEffect, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { api, ApiError } from "../../../shared/api/apiClient";
import { ApiPage, ExerciseDetail, ExerciseSummary, WorkoutDetail } from "../../../shared/api/models";
import {
  ActionButton,
  ErrorNotice,
  LoadingState,
  ScreenEntrance,
} from "../../../shared/components/app/AppUi";
import { BottomSheet, EmptyBlock, inputStyle } from "../components/TrainingUi";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { colors } from "../../../shared/theme/colors";

export function WorkoutDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [workout, setWorkout] = useState<WorkoutDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dayModal, setDayModal] = useState(false);
  const [selectedDayId, setSelectedDayId] = useState<string | null>(null);
  const [dayName, setDayName] = useState("");
  const [dayNotes, setDayNotes] = useState("");
  const [savingDay, setSavingDay] = useState(false);
  const [exerciseDayId, setExerciseDayId] = useState<string | null>(null);
  const [exerciseQuery, setExerciseQuery] = useState("");
  const [exerciseResults, setExerciseResults] = useState<ExerciseSummary[]>([]);
  const [selectedExercise, setSelectedExercise] = useState<ExerciseDetail | null>(null);
  const [variationId, setVariationId] = useState("");
  const [loadingExercise, setLoadingExercise] = useState(false);
  const [savingExercise, setSavingExercise] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError("");
    try {
      const result = await api.get<WorkoutDetail>("/workouts/" + id);
      setWorkout(result);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Não foi possível abrir esta ficha.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function createDay() {
    if (!workout || dayName.trim().length < 2) return;
    setSavingDay(true);
    try {
      const updated = await api.post<WorkoutDetail>("/workouts/" + workout.id + "/days", {
        name: dayName.trim(),
        notes: dayNotes.trim() || null,
      });
      setWorkout(updated);
      setSelectedDayId(updated.days[updated.days.length - 1]?.id ?? null);
      setDayModal(false);
      setDayName("");
      setDayNotes("");
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Não foi possível adicionar o dia.");
    } finally {
      setSavingDay(false);
    }
  }

  async function searchExercises(query: string) {
    setExerciseQuery(query);
    setSelectedExercise(null);
    setVariationId("");
    if (query.trim().length < 2) {
      setExerciseResults([]);
      return;
    }
    setLoadingExercise(true);
    try {
      const result = await api.get<ApiPage<ExerciseSummary>>(
        "/exercises?q=" + encodeURIComponent(query.trim()) + "&page=0&size=15"
      );
      setExerciseResults(result.content || []);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Não foi possível buscar exercícios.");
    } finally {
      setLoadingExercise(false);
    }
  }

  async function chooseExercise(exercise: ExerciseSummary) {
    setLoadingExercise(true);
    try {
      const detail = await api.get<ExerciseDetail>("/exercises/" + exercise.id);
      setSelectedExercise(detail);
      setExerciseResults([]);
      setExerciseQuery(exercise.name);
      setVariationId(detail.variations?.[0]?.id || "");
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Não foi possível abrir as variações.");
    } finally {
      setLoadingExercise(false);
    }
  }

  async function addExercise() {
    if (!exerciseDayId || !variationId) return;
    setSavingExercise(true);
    try {
      const updated = await api.post<WorkoutDetail>("/workout-days/" + exerciseDayId + "/exercises", {
        variationId,
        defaultRestSeconds: 60,
        notes: null,
        prescriptions: [
          { order: 1, repsMin: 10, repsMax: 12, targetLoadKg: null, restSeconds: 60, durationSeconds: null, distanceMeters: null, targetRpe: null, notes: null },
          { order: 2, repsMin: 10, repsMax: 12, targetLoadKg: null, restSeconds: 60, durationSeconds: null, distanceMeters: null, targetRpe: null, notes: null },
          { order: 3, repsMin: 10, repsMax: 12, targetLoadKg: null, restSeconds: 60, durationSeconds: null, distanceMeters: null, targetRpe: null, notes: null },
        ],
      });
      setWorkout(updated);
      setExerciseDayId(null);
      setExerciseQuery("");
      setSelectedExercise(null);
      setVariationId("");
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Não foi possível adicionar o exercício.");
    } finally {
      setSavingExercise(false);
    }
  }

  const days = workout?.days ?? [];
  const day = days.find((item) => item.id === selectedDayId) ?? days[0];
  const total = days.reduce((sum, item) => sum + (item.exercises?.length || 0), 0);
  const closeDay = () => { setDayModal(false); setError(""); };
  const closeExercise = () => { setExerciseDayId(null); setSelectedExercise(null); setVariationId(""); setExerciseQuery(""); setExerciseResults([]); setError(""); };

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <View style={styles.nav}>
        <Pressable accessibilityRole="button" accessibilityLabel="Voltar para Treinamento" onPress={() => router.back()} style={styles.back}>
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={styles.navTitle}>Treinamento</Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {loading ? <LoadingState label="Abrindo sua ficha..." /> : null}
        {error && !dayModal && !exerciseDayId ? <ErrorNotice message={error} onRetry={load} /> : null}
        {workout ? (
          <ScreenEntrance>
            <Text style={[styles.status, !workout.active && styles.statusOff]}>{workout.active ? "Ficha ativa" : "Ficha arquivada"}</Text>
            <Text style={styles.title}>{workout.name}</Text>
            {workout.description ? <Text style={styles.description}>{workout.description}</Text> : null}

            <View style={styles.stats}>
              {[[days.length, days.length === 1 ? "dia" : "dias"], [total, total === 1 ? "exercício" : "exercícios"], [workout.version, "versão"]].map(([value, label]) => (
                <View key={label} style={styles.stat}>
                  <Text style={styles.statValue}>{value}</Text>
                  <Text style={styles.meta}>{label}</Text>
                </View>
              ))}
            </View>

            {day ? (
              <>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                  {days.map((item) => (
                    <Pressable key={item.id} accessibilityRole="tab" accessibilityState={{ selected: item.id === day.id }} onPress={() => setSelectedDayId(item.id)} style={[styles.chip, item.id === day.id && styles.chipActive]}>
                      <Text style={[styles.chipText, item.id === day.id && styles.chipTextActive]}>Dia {item.order}</Text>
                    </Pressable>
                  ))}
                  <Pressable accessibilityRole="button" accessibilityLabel="Adicionar dia" onPress={() => setDayModal(true)} style={[styles.chip, styles.chipAdd]}>
                    <Ionicons name="add" size={16} color={colors.primary} />
                    <Text style={[styles.chipText, styles.link]}>Adicionar dia</Text>
                  </Pressable>
                </ScrollView>

                <Text style={styles.dayName}>{day.name}</Text>
                {day.notes ? <Text style={styles.description}>{day.notes}</Text> : null}

                {day.exercises?.length ? day.exercises.map((exercise, index) => {
                  const sets = exercise.prescriptions?.length || 0;
                  const first = exercise.prescriptions?.[0];
                  const reps = first?.repsMin ? (first.repsMax && first.repsMax !== first.repsMin ? first.repsMin + "–" + first.repsMax : String(first.repsMin)) : "";
                  return (
                    <View key={exercise.id} style={styles.row}>
                      <Text style={styles.index}>{index + 1}</Text>
                      <View style={styles.flex}>
                        <Text style={styles.exerciseName}>{exercise.exerciseName}</Text>
                        <Text style={styles.meta}>{exercise.variationName}</Text>
                      </View>
                      <View style={styles.sets}>
                        <Text style={styles.setsValue}>{reps ? sets + " × " + reps : sets}</Text>
                        <Text style={styles.meta}>{reps ? "séries × reps" : "séries"}</Text>
                      </View>
                    </View>
                  );
                }) : (
                  <EmptyBlock icon="barbell-outline" title="Dia sem exercícios" description="Adicione exercícios para completar esta divisão." />
                )}

                <Pressable accessibilityRole="button" onPress={() => setExerciseDayId(day.id)} style={styles.addExercise}>
                  <Ionicons name="add" size={18} color={colors.primary} />
                  <Text style={[styles.chipText, styles.link]}>Adicionar exercício</Text>
                </Pressable>
              </>
            ) : (
              <EmptyBlock icon="calendar-outline" title="Organize sua semana" description="Crie o primeiro dia da ficha e depois adicione os exercícios." action="Adicionar primeiro dia" onAction={() => setDayModal(true)} />
            )}
          </ScreenEntrance>
        ) : null}
      </ScrollView>

      {workout && day?.exercises?.length ? (
        <View style={styles.footer}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: "/(app)/session/[id]", params: { id: workout.id, dayId: day.id } })}
            style={({ pressed }) => [styles.start, pressed && styles.pressed]}
          >
            <Ionicons name="play" size={18} color={colors.background} />
            <Text style={styles.startText}>Iniciar treino</Text>
          </Pressable>
        </View>
      ) : null}

      <BottomSheet
        visible={dayModal}
        title="Adicionar dia"
        error={error}
        onClose={closeDay}
        footer={<ActionButton title={savingDay ? "Salvando..." : "Adicionar dia"} onPress={createDay} disabled={savingDay || dayName.trim().length < 2} />}
      >
        <TextInput value={dayName} onChangeText={setDayName} placeholder="Ex.: Treino A, superiores" placeholderTextColor={colors.placeholder} style={inputStyle} maxLength={100} />
        <TextInput value={dayNotes} onChangeText={setDayNotes} placeholder="Observações (opcional)" placeholderTextColor={colors.placeholder} style={[inputStyle, styles.notes]} multiline maxLength={500} />
      </BottomSheet>

      <BottomSheet
        visible={Boolean(exerciseDayId)}
        title="Adicionar exercício"
        error={error}
        onClose={closeExercise}
        footer={<ActionButton title={savingExercise ? "Adicionando..." : "Adicionar à ficha"} onPress={addExercise} disabled={savingExercise || !variationId} />}
      >
        <TextInput value={exerciseQuery} onChangeText={searchExercises} placeholder="Buscar exercício" placeholderTextColor={colors.placeholder} style={inputStyle} />
        {loadingExercise ? <LoadingState label="Buscando..." /> : null}
        {selectedExercise ? (
          <>
            <Text style={styles.meta}>Variações de {selectedExercise.name}</Text>
            {selectedExercise.variations?.map((variation) => {
              const selected = variationId === variation.id;
              return (
                <Pressable key={variation.id} accessibilityRole="radio" accessibilityState={{ selected }} onPress={() => setVariationId(variation.id)} style={[styles.option, selected && styles.optionActive]}>
                  <View style={styles.flex}>
                    <Text style={styles.exerciseName}>{variation.name}</Text>
                    <Text style={styles.meta}>{variation.mainEquipment || "Equipamento não informado"}</Text>
                  </View>
                  <Ionicons name={selected ? "checkmark-circle" : "ellipse-outline"} size={22} color={selected ? colors.primary : colors.textSubtle} />
                </Pressable>
              );
            })}
          </>
        ) : exerciseResults.map((exercise) => (
          <Pressable key={exercise.id} accessibilityRole="button" onPress={() => chooseExercise(exercise)} style={styles.option}>
            <View style={styles.flex}>
              <Text style={styles.exerciseName}>{exercise.name}</Text>
              <Text style={styles.meta}>{exercise.variationCount} variações · {exercise.category}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textSubtle} />
          </Pressable>
        ))}
      </BottomSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, gap: 3 },
  nav: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingVertical: 10 },
  back: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  navTitle: { color: colors.textMuted, fontSize: 14, fontWeight: "700" },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 28, gap: 12 },
  status: { color: colors.primary, fontSize: 12, fontWeight: "800" },
  statusOff: { color: colors.textSubtle },
  title: { color: colors.text, fontSize: 30, fontWeight: "900", letterSpacing: -0.8, marginTop: 4 },
  description: { color: colors.textMuted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  stats: { flexDirection: "row", marginVertical: 20, paddingVertical: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border },
  stat: { flex: 1, alignItems: "center", gap: 2 },
  statValue: { color: colors.text, fontSize: 22, fontWeight: "800" },
  meta: { color: colors.textSubtle, fontSize: 12 },
  chips: { gap: 8, paddingBottom: 18 },
  chip: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 40, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.primaryMuted, borderColor: colors.primary },
  chipAdd: { borderStyle: "dashed", borderColor: colors.borderStrong },
  chipText: { color: colors.textMuted, fontSize: 13, fontWeight: "800" },
  chipTextActive: { color: colors.primary },
  link: { color: colors.primary },
  dayName: { color: colors.text, fontSize: 19, fontWeight: "800" },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: colors.border },
  index: { width: 22, color: colors.primary, fontSize: 14, fontWeight: "800" },
  exerciseName: { color: colors.text, fontSize: 15, fontWeight: "700" },
  sets: { alignItems: "flex-end", gap: 3 },
  setsValue: { color: colors.text, fontSize: 14, fontWeight: "800", fontVariant: ["tabular-nums"] },
  addExercise: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 50, marginTop: 16, borderRadius: 15, borderWidth: 1, borderStyle: "dashed", borderColor: colors.borderStrong },
  footer: { paddingHorizontal: 20, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.border },
  start: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 54, borderRadius: 17, backgroundColor: colors.primary },
  startText: { color: colors.background, fontSize: 16, fontWeight: "900" },
  pressed: { opacity: 0.8 },
  notes: { minHeight: 80, paddingTop: 14, textAlignVertical: "top" },
  option: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  optionActive: { borderColor: colors.primary, backgroundColor: colors.primaryMuted },
});
