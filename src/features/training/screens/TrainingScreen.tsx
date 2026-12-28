import { useCallback, useEffect, useRef, useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router } from "expo-router";
import { api, ApiError, toQuery } from "../../../shared/api/apiClient";
import { ApiPage, ExerciseSummary, WorkoutDetail, WorkoutSummary } from "../../../shared/api/models";
import {
  ActionButton,
  AppCard,
  AppPage,
  EmptyState,
  ErrorNotice,
  LoadingState,
  PageHeading,
  ScreenEntrance,
  SectionHeading,
  TopBar,
} from "../../../shared/components/app/AppUi";
import { colors } from "../../../shared/theme/colors";

type TrainingMode = "workouts" | "catalog";

export function TrainingScreen() {
  const [mode, setMode] = useState<TrainingMode>("workouts");
  const [workouts, setWorkouts] = useState<WorkoutSummary[]>([]);
  const [exercises, setExercises] = useState<ExerciseSummary[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [workoutsUnavailable, setWorkoutsUnavailable] = useState(false);
  const [catalogUnavailable, setCatalogUnavailable] = useState(false);
  const [createVisible, setCreateVisible] = useState(false);
  const [workoutName, setWorkoutName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const workoutsRequest = useRef(0);
  const catalogRequest = useRef(0);

  const loadWorkouts = useCallback(async () => {
    const requestId = ++workoutsRequest.current;
    setLoading(true);
    setError("");
    setWorkoutsUnavailable(false);
    try {
      const page = await api.get<ApiPage<WorkoutSummary>>("/workouts" + toQuery({ page: 0, size: 50 }));
      if (requestId === workoutsRequest.current) setWorkouts(page.content || []);
    } catch (reason) {
      if (requestId === workoutsRequest.current) {
        setWorkoutsUnavailable(true);
        setError(reason instanceof ApiError ? reason.message : "Não foi possível carregar suas fichas.");
      }
    } finally {
      if (requestId === workoutsRequest.current) setLoading(false);
    }
  }, []);

  const loadExercises = useCallback(async (query = "") => {
    const requestId = ++catalogRequest.current;
    setSearching(true);
    setError("");
    setCatalogUnavailable(false);
    try {
      const page = await api.get<ApiPage<ExerciseSummary>>(
        "/exercises" + toQuery({ q: query.trim(), page: 0, size: 30 })
      );
      if (requestId === catalogRequest.current) setExercises(page.content || []);
    } catch (reason) {
      if (requestId === catalogRequest.current) {
        setCatalogUnavailable(true);
        setError(reason instanceof ApiError ? reason.message : "Não foi possível carregar o catálogo.");
      }
    } finally {
      if (requestId === catalogRequest.current) setSearching(false);
    }
  }, []);

  useEffect(() => {
    loadWorkouts();
  }, [loadWorkouts]);

  useEffect(() => {
    if (mode !== "catalog") return;
    const timeout = setTimeout(() => loadExercises(search), 280);
    return () => clearTimeout(timeout);
  }, [search, mode, loadExercises]);

  async function createWorkout() {
    const name = workoutName.trim();
    if (name.length < 2) {
      setError("Dê um nome para sua ficha.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const created = await api.post<WorkoutDetail>("/workouts", {
        name,
        description: description.trim() || null,
      });
      setWorkouts((current) => [created, ...current]);
      setWorkoutName("");
      setDescription("");
      setCreateVisible(false);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Não foi possível criar a ficha.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppPage
      contentStyle={{ gap: 20 }}
      stickyHeader={
        <ScreenEntrance>
          <TopBar />
          <PageHeading
            eyebrow="MOVIMENTO E CONSISTÊNCIA"
            title="Treinamento"
            description="Organize suas fichas e descubra novas formas de se movimentar."
            right={<Text style={styles.titleMark}>✣</Text>}
          />
        </ScreenEntrance>
      }
    >
      <View style={styles.segment}>
        <Pressable
          onPress={() => setMode("workouts")}
          style={[styles.segmentItem, mode === "workouts" && styles.segmentActive]}
        >
          <Text style={[styles.segmentText, mode === "workouts" && styles.segmentTextActive]}>Minhas fichas</Text>
        </Pressable>
        <Pressable
          onPress={() => setMode("catalog")}
          style={[styles.segmentItem, mode === "catalog" && styles.segmentActive]}
        >
          <Text style={[styles.segmentText, mode === "catalog" && styles.segmentTextActive]}>Exercícios</Text>
        </Pressable>
      </View>

      {error ? <ErrorNotice message={error} onRetry={() => mode === "workouts" ? loadWorkouts() : loadExercises(search)} /> : null}

      {mode === "workouts" ? (
        <>
          <View>
            <SectionHeading
              title="Sua biblioteca"
              action="Nova ficha +"
              onAction={() => setCreateVisible(true)}
            />
            {loading ? (
              <LoadingState label="Carregando suas fichas..." />
            ) : workoutsUnavailable ? (
              <AppCard>
                <EmptyState
                  title="Fichas indisponíveis"
                  description="Não foi possível consultar suas fichas agora."
                  action="Tentar novamente"
                  onAction={loadWorkouts}
                />
              </AppCard>
            ) : workouts.length === 0 ? (
              <AppCard>
                <EmptyState
                  title="Seu treino começa com um plano"
                  description="Crie sua primeira ficha para separar exercícios por dia e acompanhar sua rotina."
                  action="Criar primeira ficha"
                  onAction={() => setCreateVisible(true)}
                />
              </AppCard>
            ) : (
              <View style={{ gap: 12 }}>
                {workouts.map((workout) => (
                  <Pressable
                    key={workout.id}
                    onPress={() => router.push({ pathname: "/(app)/workout/[id]", params: { id: workout.id } })}
                    style={({ pressed }) => pressed && styles.cardPressed}
                  >
                    <AppCard style={styles.workoutCard}>
                      <View style={styles.workoutTop}>
                        <View style={styles.workoutSymbol}>
                          <Text style={styles.workoutSymbolText}>✣</Text>
                        </View>
                        <View style={styles.workoutStatus}>
                          <View style={[styles.statusDot, workout.active ? styles.statusActive : styles.statusInactive]} />
                          <Text style={[styles.statusText, workout.active && styles.statusTextActive]}>
                            {workout.active ? "ATIVA" : "ARQUIVADA"}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.workoutName}>{workout.name}</Text>
                      <Text style={styles.workoutDescription}>
                        {workout.description || "Adicione dias e exercícios para montar essa rotina."}
                      </Text>
                      <View style={styles.workoutBottom}>
                        <Text style={styles.workoutVersion}>Versão {workout.version}</Text>
                        <Text style={styles.openLink}>Abrir ficha ↗</Text>
                      </View>
                    </AppCard>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
          <AppCard style={styles.tipCard}>
            <Text style={styles.tipEyebrow}>DICA VIGORA</Text>
            <Text style={styles.tipTitle}>O melhor treino é aquele que cabe na sua rotina.</Text>
            <Text style={styles.tipText}>Organize os dias, escolha os exercícios e evolua no seu próprio ritmo.</Text>
          </AppCard>
        </>
      ) : (
        <View>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Buscar exercício, grupo muscular..."
            placeholderTextColor={colors.placeholder}
            style={styles.searchInput}
            autoCapitalize="none"
            returnKeyType="search"
          />
          <SectionHeading title="Catálogo de exercícios" />
          {searching ? (
            <LoadingState label="Pesquisando exercícios..." />
          ) : catalogUnavailable ? (
            <AppCard>
              <EmptyState
                title="Catálogo indisponível"
                description="Não foi possível carregar os exercícios agora."
                action="Tentar novamente"
                onAction={() => loadExercises(search)}
              />
            </AppCard>
          ) : exercises.length === 0 ? (
            <AppCard>
              <EmptyState
                title="Nenhum exercício encontrado"
                description="Experimente buscar por outro nome ou grupo muscular."
              />
            </AppCard>
          ) : (
            <View style={{ gap: 10 }}>
              {exercises.map((exercise) => (
                <Pressable
                  key={exercise.id}
                  onPress={() => router.push({ pathname: "/(app)/exercise/[id]", params: { id: exercise.id } })}
                  style={({ pressed }) => pressed && styles.cardPressed}
                >
                  <AppCard style={styles.exerciseCard}>
                    <View style={styles.exerciseTop}>
                      <Text style={styles.exerciseCategory}>{exercise.category}</Text>
                      <Text style={styles.exerciseCount}>{exercise.variationCount} variações</Text>
                    </View>
                    <Text style={styles.exerciseName}>{exercise.name}</Text>
                    <Text style={styles.exerciseDescription} numberOfLines={2}>
                      {exercise.description || "Toque para consultar as variações disponíveis."}
                    </Text>
                  </AppCard>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      )}

      <Modal visible={createVisible} animationType="slide" transparent onRequestClose={() => setCreateVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalEyebrow}>NOVA ROTINA</Text>
            <Text style={styles.modalTitle}>Crie sua ficha</Text>
            <Text style={styles.modalDescription}>Dê um nome que ajude a identificar seu plano de treinamento.</Text>
            <TextInput
              value={workoutName}
              onChangeText={setWorkoutName}
              placeholder="Ex.: Divisão A/B"
              placeholderTextColor={colors.placeholder}
              style={styles.modalInput}
              maxLength={140}
            />
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="Descrição (opcional)"
              placeholderTextColor={colors.placeholder}
              style={[styles.modalInput, styles.descriptionInput]}
              multiline
              maxLength={600}
            />
            <ActionButton title={saving ? "Criando..." : "Criar ficha"} onPress={createWorkout} disabled={saving || !workoutName.trim()} />
            <Pressable onPress={() => setCreateVisible(false)} style={styles.cancelButton}>
              <Text style={styles.cancelText}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </AppPage>
  );
}

const styles = StyleSheet.create({
  titleMark: { color: colors.primary, fontSize: 31, fontWeight: "900" },
  segment: { flexDirection: "row", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, padding: 4, borderRadius: 15 },
  segmentItem: { flex: 1, alignItems: "center", paddingVertical: 10, borderRadius: 11 },
  segmentActive: { backgroundColor: colors.primaryMuted, borderWidth: 1, borderColor: "rgba(168,242,61,0.2)" },
  segmentText: { color: colors.textSubtle, fontSize: 11, fontWeight: "800" },
  segmentTextActive: { color: colors.primary },
  workoutCard: { padding: 17 },
  cardPressed: { opacity: 0.78, transform: [{ scale: 0.992 }] },
  workoutTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  workoutSymbol: { width: 42, height: 42, borderRadius: 14, backgroundColor: colors.primaryMuted, alignItems: "center", justifyContent: "center" },
  workoutSymbolText: { color: colors.primary, fontSize: 23, fontWeight: "900" },
  workoutStatus: { flexDirection: "row", alignItems: "center", gap: 6 },
  statusDot: { width: 6, height: 6, borderRadius: 6 },
  statusActive: { backgroundColor: colors.primary },
  statusInactive: { backgroundColor: colors.textSubtle },
  statusText: { color: colors.textSubtle, fontSize: 8, fontWeight: "900", letterSpacing: 1 },
  statusTextActive: { color: colors.primary },
  workoutName: { color: colors.text, fontSize: 18, fontWeight: "900", marginTop: 13 },
  workoutDescription: { color: colors.textMuted, fontSize: 11, lineHeight: 17, marginTop: 5 },
  workoutBottom: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, marginTop: 14 },
  workoutVersion: { color: colors.textSubtle, fontSize: 9 },
  openLink: { color: colors.primary, fontSize: 10, fontWeight: "900" },
  tipCard: { backgroundColor: "#122218", borderColor: "rgba(168,242,61,0.18)" },
  tipEyebrow: { color: colors.primary, fontSize: 8, fontWeight: "900", letterSpacing: 1.4 },
  tipTitle: { color: colors.text, fontSize: 16, lineHeight: 21, fontWeight: "900", marginTop: 8 },
  tipText: { color: colors.textMuted, fontSize: 10, lineHeight: 16, marginTop: 6 },
  searchInput: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 14, minHeight: 50, paddingHorizontal: 15, color: colors.text, fontSize: 12, marginBottom: 18 },
  exerciseCard: { paddingVertical: 14 },
  exerciseTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  exerciseCategory: { color: colors.primary, fontSize: 8, fontWeight: "900", letterSpacing: 1 },
  exerciseCount: { color: colors.textSubtle, fontSize: 9 },
  exerciseName: { color: colors.text, fontSize: 14, fontWeight: "800", marginTop: 8 },
  exerciseDescription: { color: colors.textMuted, fontSize: 10, lineHeight: 15, marginTop: 4 },
  modalBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.72)" },
  modalCard: { backgroundColor: colors.backgroundElevated, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 22, paddingBottom: 32, borderWidth: 1, borderColor: colors.border, gap: 12 },
  modalHandle: { width: 42, height: 4, borderRadius: 4, backgroundColor: colors.borderStrong, alignSelf: "center", marginBottom: 6 },
  modalEyebrow: { color: colors.primary, fontSize: 8, fontWeight: "900", letterSpacing: 1.7 },
  modalTitle: { color: colors.text, fontSize: 23, fontWeight: "900" },
  modalDescription: { color: colors.textMuted, fontSize: 11, lineHeight: 17, marginBottom: 3 },
  modalInput: { minHeight: 49, borderRadius: 13, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface, color: colors.text, paddingHorizontal: 14, fontSize: 12 },
  descriptionInput: { minHeight: 76, paddingTop: 13, textAlignVertical: "top" },
  cancelButton: { alignItems: "center", paddingVertical: 10 },
  cancelText: { color: colors.textSubtle, fontSize: 11, fontWeight: "800" },
});
