import { useCallback, useEffect, useState } from "react";
import {
  Modal,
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
import type { ThemeColors } from "../../../shared/theme/colors";
import { useTheme, useThemedStyles } from "../../../shared/theme/ThemeProvider";

export function WorkoutDetailScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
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
  const [sets, setSets] = useState<string[]>([""]);
  const [loadingExercise, setLoadingExercise] = useState(false);
  const [savingExercise, setSavingExercise] = useState(false);
  const [activatingWorkout, setActivatingWorkout] = useState(false);
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [deletingWorkout, setDeletingWorkout] = useState(false);
  const [deleteError, setDeleteError] = useState("");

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

  async function activateWorkout() {
    if (!workout || workout.active) return;
    setActivatingWorkout(true);
    setError("");
    try {
      const updated = await api.patch<WorkoutDetail>("/workouts/" + workout.id, {
        name: workout.name,
        description: workout.description,
        active: true,
      });
      setWorkout(updated);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Não foi possível ativar esta ficha.");
    } finally {
      setActivatingWorkout(false);
    }
  }

  async function deleteWorkout() {
    if (!workout || deletingWorkout) return;
    setDeletingWorkout(true);
    setDeleteError("");
    try {
      await api.delete<void>("/workouts/" + workout.id);
      setDeleteVisible(false);
      router.back();
    } catch (reason) {
      setDeleteError(reason instanceof ApiError ? reason.message : "Não foi possível excluir a ficha.");
    } finally {
      setDeletingWorkout(false);
    }
  }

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
      setSets([""]);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Não foi possível abrir as variações.");
    } finally {
      setLoadingExercise(false);
    }
  }

  const setsReady = sets.every((reps) => Number(reps) > 0);

  async function addExercise() {
    if (!exerciseDayId || !variationId || !setsReady) return;
    setSavingExercise(true);
    try {
      const updated = await api.post<WorkoutDetail>("/workout-days/" + exerciseDayId + "/exercises", {
        variationId,
        defaultRestSeconds: 60,
        notes: null,
        prescriptions: sets.map((reps, index) => ({
          order: index + 1, repsMin: Number(reps), repsMax: Number(reps), targetLoadKg: null, restSeconds: 60, durationSeconds: null, distanceMeters: null, targetRpe: null, notes: null,
        })),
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
            {workout.active ? <Text style={styles.status}>Ficha ativa</Text> : null}
            <Text style={styles.title}>{workout.name}</Text>
            {workout.description ? <Text style={styles.description}>{workout.description}</Text> : null}
            {!workout.active ? (
              <Pressable
                accessibilityRole="button"
                onPress={activateWorkout}
                disabled={activatingWorkout}
                style={({ pressed }) => [styles.activateButton, pressed && styles.pressed]}
              >
                <Ionicons name="checkmark-circle-outline" size={17} color={colors.primary} />
                <Text style={styles.activateText}>{activatingWorkout ? "Ativando..." : "Ativar esta ficha"}</Text>
              </Pressable>
            ) : null}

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
                  const prescriptions = exercise.prescriptions ?? [];
                  return (
                    <View key={exercise.id} style={styles.row}>
                      <Text style={styles.index}>{index + 1}</Text>
                      <View style={[styles.flex, styles.exerciseBody]}>
                        <Text style={styles.exerciseName}>{exercise.exerciseName}</Text>
                        <Text style={styles.meta}>{exercise.variationName}</Text>
                        <View style={styles.prescriptionChips}>
                          {prescriptions.map((prescription, setIndex) => {
                            const reps = prescription.repsMin != null
                              ? prescription.repsMax != null && prescription.repsMax !== prescription.repsMin
                                ? prescription.repsMin + "–" + prescription.repsMax
                                : String(prescription.repsMax ?? prescription.repsMin)
                              : null;
                            const load = prescription.targetLoadKg != null
                              ? Number(prescription.targetLoadKg).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " kg"
                              : null;
                            const target = load && reps ? load + " × " + reps
                              : load || (reps ? reps + " reps" : prescription.durationSeconds != null
                                ? prescription.durationSeconds + " s"
                                : prescription.distanceMeters != null ? prescription.distanceMeters + " m" : "Livre");
                            return (
                              <View key={setIndex} style={styles.prescriptionChip}>
                                <Text style={styles.prescriptionOrder}>S{setIndex + 1}</Text>
                                <Text style={styles.prescriptionText}>{target}</Text>
                              </View>
                            );
                          })}
                        </View>
                        <Text style={styles.meta}>{prescriptions.length} {prescriptions.length === 1 ? "série planejada" : "séries planejadas"}</Text>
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

      {workout ? (
        <View style={styles.footer}>
          <Pressable
            accessibilityRole="button"
            onPress={() => { setDeleteError(""); setDeleteVisible(true); }}
            style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
          >
            <Ionicons name="trash-outline" size={17} color={colors.danger} />
            <Text style={styles.removeText}>Excluir treino</Text>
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
        <TextInput value={dayName} onChangeText={setDayName} placeholder="Ex.: Treino A, superiores" placeholderTextColor={colors.placeholder} style={inputStyle(colors)} maxLength={100} />
        <TextInput value={dayNotes} onChangeText={setDayNotes} placeholder="Observações (opcional)" placeholderTextColor={colors.placeholder} style={[inputStyle(colors), styles.notes]} multiline maxLength={500} />
      </BottomSheet>

      <BottomSheet
        visible={Boolean(exerciseDayId)}
        title="Adicionar exercício"
        error={error}
        onClose={closeExercise}
        footer={<ActionButton title={savingExercise ? "Adicionando..." : "Adicionar à ficha"} onPress={addExercise} disabled={savingExercise || !variationId || !setsReady} />}
      >
        <TextInput value={exerciseQuery} onChangeText={searchExercises} placeholder="Buscar exercício" placeholderTextColor={colors.placeholder} style={inputStyle(colors)} />
        {loadingExercise ? <LoadingState label="Buscando..." /> : null}
        {selectedExercise ? (
          <>
            <Text style={styles.meta}>Repetições de cada série</Text>
            <View style={styles.setGrid}>
              {sets.map((reps, index) => (
                <View key={index} style={styles.setBox}>
                  <Text style={styles.meta}>Série {index + 1}</Text>
                  <TextInput
                    value={reps}
                    onChangeText={(value) => setSets((current) => current.map((item, i) => (i === index ? value.replace(/\D/g, "") : item)))}
                    accessibilityLabel={"Repetições da série " + (index + 1)}
                    keyboardType="number-pad"
                    placeholder="Repetições"
                    placeholderTextColor={colors.placeholder}
                    maxLength={3}
                    style={[inputStyle(colors), styles.setInput]}
                  />
                </View>
              ))}
            </View>
            <View style={styles.setActions}>
              <Pressable accessibilityRole="button" onPress={() => setSets((current) => [...current, ""])} hitSlop={8}>
                <Text style={[styles.chipText, styles.link]}>Adicionar série</Text>
              </Pressable>
              {sets.length > 1 ? (
                <Pressable accessibilityRole="button" onPress={() => setSets((current) => current.slice(0, -1))} hitSlop={8}>
                  <Text style={styles.chipText}>Remover última</Text>
                </Pressable>
              ) : null}
            </View>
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

      <Modal
        visible={deleteVisible}
        transparent
        animationType="fade"
        onRequestClose={() => { if (!deletingWorkout) setDeleteVisible(false); }}
      >
        <View style={styles.confirmBackdrop}>
          <View style={styles.confirmSheet}>
            <View style={styles.confirmIcon}>
              <Ionicons name="trash-outline" size={24} color={colors.danger} />
            </View>
            <Text style={styles.confirmTitle}>Excluir ficha de treino?</Text>
            <Text style={styles.confirmDescription}>
              A ficha “{workout?.name}” deixará de aparecer nas suas fichas. O histórico das sessões concluídas será preservado.
            </Text>
            {deleteError ? <Text accessibilityRole="alert" style={styles.deleteError}>{deleteError}</Text> : null}
            <Pressable
              accessibilityRole="button"
              onPress={deleteWorkout}
              disabled={deletingWorkout}
              style={({ pressed }) => [styles.confirmDelete, pressed && styles.pressed, deletingWorkout && styles.disabled]}
            >
              <Text style={styles.confirmDeleteText}>{deletingWorkout ? "Excluindo..." : "Excluir ficha"}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setDeleteVisible(false)}
              disabled={deletingWorkout}
              style={styles.cancelDelete}
            >
              <Text style={styles.cancelDeleteText}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1, gap: 3 },
  nav: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 20, paddingVertical: 10 },
  back: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  navTitle: { color: colors.textMuted, fontSize: 14, fontWeight: "700" },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 28, gap: 12 },
  status: { color: colors.primary, fontSize: 12, fontWeight: "800" },
  activateButton: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 13, paddingVertical: 9, borderRadius: 14, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.primaryMuted },
  activateText: { color: colors.primary, fontSize: 12, fontWeight: "800" },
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
  exerciseName: { color: colors.text, fontSize: 15, fontWeight: "800" },
  exerciseBody: { gap: 5, paddingVertical: 2 },
  prescriptionChips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 },
  prescriptionChip: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 27, paddingHorizontal: 8, borderRadius: 9, backgroundColor: colors.primaryMuted },
  prescriptionOrder: { color: colors.primary, fontSize: 9, fontWeight: "900" },
  prescriptionText: { color: colors.text, fontSize: 10, fontWeight: "800", fontVariant: ["tabular-nums"] },
  setGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  setBox: { width: 100, gap: 4 },
  setInput: { textAlign: "center", paddingHorizontal: 4 },
  setActions: { flexDirection: "row", gap: 24, paddingVertical: 4 },
  setsValue: { color: colors.text, fontSize: 14, fontWeight: "800", fontVariant: ["tabular-nums"] },
  addExercise: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 50, marginTop: 16, borderRadius: 15, borderWidth: 1, borderStyle: "dashed", borderColor: colors.borderStrong },
  footer: { paddingHorizontal: 20, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.border },
  remove: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 46, borderRadius: 14, borderWidth: 1, borderColor: colors.danger, backgroundColor: colors.dangerBackground },
  removeText: { color: colors.danger, fontSize: 14, fontWeight: "800" },
  confirmBackdrop: { flex: 1, justifyContent: "center", padding: 22, backgroundColor: colors.overlay },
  confirmSheet: { padding: 22, gap: 13, borderRadius: 23, backgroundColor: colors.backgroundElevated, borderWidth: 1, borderColor: colors.border },
  confirmIcon: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: colors.dangerBackground },
  confirmTitle: { color: colors.text, fontSize: 20, fontWeight: "900" },
  confirmDescription: { color: colors.textMuted, fontSize: 12, lineHeight: 18 },
  deleteError: { color: colors.danger, fontSize: 12, lineHeight: 18 },
  confirmDelete: { minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: colors.danger },
  confirmDeleteText: { color: colors.white, fontSize: 13, fontWeight: "900" },
  cancelDelete: { minHeight: 42, alignItems: "center", justifyContent: "center" },
  cancelDeleteText: { color: colors.textMuted, fontSize: 12, fontWeight: "800" },
  disabled: { opacity: 0.55 },
  pressed: { opacity: 0.75 },
  notes: { minHeight: 80, paddingTop: 14, textAlignVertical: "top" },
  option: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  optionActive: { borderColor: colors.primary, backgroundColor: colors.primaryMuted },
});
