import { useCallback, useEffect, useState } from "react";
import {
  Modal,
  Pressable,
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
  AppCard,
  AppPage,
  EmptyState,
  ErrorNotice,
  InfoPill,
  LoadingState,
  PageHeading,
  SectionHeading,
  ScreenEntrance,
} from "../../../shared/components/app/AppUi";
import { colors } from "../../../shared/theme/colors";

export function WorkoutDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [workout, setWorkout] = useState<WorkoutDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dayModal, setDayModal] = useState(false);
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

  return (
    <AppPage>
      <ScreenEntrance>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backText}>‹  Treinamento</Text>
        </Pressable>
        {loading ? <LoadingState label="Abrindo sua ficha..." /> : null}
        {error ? <ErrorNotice message={error} onRetry={load} /> : null}
        {workout ? (
          <>
            <PageHeading
              eyebrow={workout.active ? "FICHA ATIVA" : "FICHA ARQUIVADA"}
              title={workout.name}
              description={workout.description || "Sua rotina de exercícios organizada por dia."}
            />
            <View style={styles.statsRow}>
              <AppCard style={styles.statCard}>
                <Text style={styles.statNumber}>{workout.days?.length || 0}</Text>
                <Text style={styles.statLabel}>DIAS</Text>
              </AppCard>
              <AppCard style={styles.statCard}>
                <Text style={styles.statNumber}>
                  {(workout.days || []).reduce((sum, day) => sum + (day.exercises?.length || 0), 0)}
                </Text>
                <Text style={styles.statLabel}>EXERCÍCIOS</Text>
              </AppCard>
              <AppCard style={styles.statCard}>
                <Text style={styles.statNumber}>v{workout.version}</Text>
                <Text style={styles.statLabel}>VERSÃO</Text>
              </AppCard>
            </View>
            <SectionHeading title="Divisão do treino" action="Adicionar dia +" onAction={() => setDayModal(true)} />
            {workout.days?.length ? (
              <View style={{ gap: 12 }}>
                {workout.days.map((day) => (
                  <AppCard key={day.id} style={styles.dayCard}>
                    <View style={styles.dayHeader}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.dayOrder}>DIA {day.order}</Text>
                        <Text style={styles.dayName}>{day.name}</Text>
                        {day.notes ? <Text style={styles.dayNotes}>{day.notes}</Text> : null}
                      </View>
                      <View style={styles.dayCount}>
                        <Text style={styles.dayCountText}>{day.exercises?.length || 0}</Text>
                      </View>
                    </View>
                    {day.exercises?.length ? (
                      <View style={styles.exerciseList}>
                        {day.exercises.map((exercise, index) => (
                          <View key={exercise.id} style={styles.exerciseRow}>
                            <View style={styles.exerciseIndex}><Text style={styles.exerciseIndexText}>{String(index + 1).padStart(2, "0")}</Text></View>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.exerciseName}>{exercise.exerciseName}</Text>
                              <Text style={styles.exerciseVariant}>{exercise.variationName}</Text>
                              <Text style={styles.exerciseMeta}>
                                {exercise.prescriptions?.length || 0} séries
                                {exercise.prescriptions?.[0]?.repsMin ? " · " + exercise.prescriptions[0].repsMin + "–" + exercise.prescriptions[0].repsMax + " reps" : ""}
                              </Text>
                            </View>
                          </View>
                        ))}
                      </View>
                    ) : (
                      <EmptyState title="Dia sem exercícios" description="Adicione exercícios para completar esta divisão." />
                    )}
                    {day.exercises?.length ? (
                      <ActionButton
                        title="Iniciar treino"
                        onPress={() => router.push({ pathname: "/(app)/session/[id]", params: { id: workout.id, dayId: day.id } })}
                      />
                    ) : null}
                    <ActionButton
                      title="Adicionar exercício"
                      variant="secondary"
                      compact
                      onPress={() => setExerciseDayId(day.id)}
                    />
                  </AppCard>
                ))}
              </View>
            ) : (
              <AppCard>
                <EmptyState
                  title="Organize sua semana"
                  description="Crie o primeiro dia da ficha e depois adicione os exercícios."
                  action="Adicionar primeiro dia"
                  onAction={() => setDayModal(true)}
                />
              </AppCard>
            )}
            <InfoPill text="A sincronização dos treinos será a próxima etapa" />
          </>
        ) : null}
      </ScreenEntrance>

      <Modal visible={dayModal} animationType="slide" transparent onRequestClose={() => setDayModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalEyebrow}>ESTRUTURA DA FICHA</Text>
            <Text style={styles.modalTitle}>Adicionar dia</Text>
            <TextInput value={dayName} onChangeText={setDayName} placeholder="Ex.: Treino A — Superiores" placeholderTextColor={colors.placeholder} style={styles.modalInput} maxLength={100} />
            <TextInput value={dayNotes} onChangeText={setDayNotes} placeholder="Observações (opcional)" placeholderTextColor={colors.placeholder} style={[styles.modalInput, styles.modalNotes]} multiline maxLength={500} />
            <ActionButton title={savingDay ? "Salvando..." : "Adicionar dia"} onPress={createDay} disabled={savingDay || dayName.trim().length < 2} />
            <Pressable onPress={() => setDayModal(false)} style={styles.cancelButton}><Text style={styles.cancelText}>Cancelar</Text></Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={Boolean(exerciseDayId)} animationType="slide" transparent onRequestClose={() => setExerciseDayId(null)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, styles.exerciseModal]}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalEyebrow}>CATÁLOGO VIGORA</Text>
            <Text style={styles.modalTitle}>Adicionar exercício</Text>
            <TextInput value={exerciseQuery} onChangeText={searchExercises} placeholder="Buscar exercício..." placeholderTextColor={colors.placeholder} style={styles.modalInput} />
            {loadingExercise ? <LoadingState label="Buscando..." /> : null}
            {selectedExercise ? (
              <>
                <Text style={styles.selectLabel}>{selectedExercise.name} · escolha uma variação</Text>
                {selectedExercise.variations?.map((variation) => (
                  <Pressable key={variation.id} onPress={() => setVariationId(variation.id)} style={[styles.variationRow, variationId === variation.id && styles.variationSelected]}>
                    <Text style={[styles.variationName, variationId === variation.id && styles.variationNameSelected]}>{variation.name}</Text>
                    <Text style={styles.variationMeta}>{variation.mainEquipment || "Equipamento não informado"}</Text>
                  </Pressable>
                ))}
              </>
            ) : exerciseResults.map((exercise) => (
              <Pressable key={exercise.id} onPress={() => chooseExercise(exercise)} style={styles.searchResult}>
                <Text style={styles.variationName}>{exercise.name}</Text>
                <Text style={styles.variationMeta}>{exercise.variationCount} variações · {exercise.category}</Text>
              </Pressable>
            ))}
            <ActionButton title={savingExercise ? "Adicionando..." : "Adicionar à ficha"} onPress={addExercise} disabled={savingExercise || !variationId} />
            <Pressable onPress={() => { setExerciseDayId(null); setSelectedExercise(null); setExerciseQuery(""); setExerciseResults([]); }} style={styles.cancelButton}>
              <Text style={styles.cancelText}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </AppPage>
  );
}

const styles = StyleSheet.create({
  backButton: { alignSelf: "flex-start", paddingVertical: 5 },
  backText: { color: colors.primary, fontSize: 12, fontWeight: "800" },
  statsRow: { flexDirection: "row", gap: 8 },
  statCard: { flex: 1, alignItems: "center", padding: 12, borderRadius: 16 },
  statNumber: { color: colors.text, fontSize: 19, fontWeight: "900" },
  statLabel: { color: colors.textSubtle, fontSize: 8, fontWeight: "900", letterSpacing: 1, marginTop: 3 },
  dayCard: { gap: 15 },
  dayHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  dayOrder: { color: colors.primary, fontSize: 8, fontWeight: "900", letterSpacing: 1.6 },
  dayName: { color: colors.text, fontSize: 17, fontWeight: "900", marginTop: 4 },
  dayNotes: { color: colors.textMuted, fontSize: 10, marginTop: 3 },
  dayCount: { width: 34, height: 34, borderRadius: 12, backgroundColor: colors.primaryMuted, alignItems: "center", justifyContent: "center" },
  dayCountText: { color: colors.primary, fontSize: 13, fontWeight: "900" },
  exerciseList: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8, gap: 12 },
  exerciseRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  exerciseIndex: { width: 31, height: 31, borderRadius: 10, backgroundColor: colors.surfaceRaised, alignItems: "center", justifyContent: "center" },
  exerciseIndexText: { color: colors.textSubtle, fontSize: 9, fontWeight: "900" },
  exerciseName: { color: colors.text, fontSize: 11, fontWeight: "800" },
  exerciseVariant: { color: colors.textMuted, fontSize: 9, marginTop: 2 },
  exerciseMeta: { color: colors.primary, fontSize: 8, fontWeight: "800", marginTop: 3 },
  modalBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.72)" },
  modalCard: { backgroundColor: colors.backgroundElevated, borderTopLeftRadius: 27, borderTopRightRadius: 27, borderWidth: 1, borderColor: colors.border, padding: 21, paddingBottom: 30, gap: 12 },
  exerciseModal: { maxHeight: "88%" },
  modalHandle: { width: 42, height: 4, borderRadius: 4, backgroundColor: colors.borderStrong, alignSelf: "center", marginBottom: 5 },
  modalEyebrow: { color: colors.primary, fontSize: 8, fontWeight: "900", letterSpacing: 1.5 },
  modalTitle: { color: colors.text, fontSize: 22, fontWeight: "900" },
  modalInput: { minHeight: 48, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 13, paddingHorizontal: 13, color: colors.text, fontSize: 12 },
  modalNotes: { minHeight: 70, paddingTop: 12, textAlignVertical: "top" },
  cancelButton: { alignItems: "center", paddingVertical: 9 },
  cancelText: { color: colors.textSubtle, fontSize: 11, fontWeight: "800" },
  selectLabel: { color: colors.textMuted, fontSize: 10, fontWeight: "800", marginTop: 4 },
  variationRow: { borderRadius: 12, padding: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, gap: 4 },
  variationSelected: { borderColor: colors.primary, backgroundColor: colors.primaryMuted },
  variationName: { color: colors.text, fontSize: 11, fontWeight: "800" },
  variationNameSelected: { color: colors.primary },
  variationMeta: { color: colors.textSubtle, fontSize: 9 },
  searchResult: { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border },
});
