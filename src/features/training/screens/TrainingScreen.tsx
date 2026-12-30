import { useCallback, useEffect, useRef, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import { api, ApiError, toQuery } from "../../../shared/api/apiClient";
import { ApiPage, ExerciseSummary, WorkoutDetail, WorkoutSummary } from "../../../shared/api/models";
import {
  ActionButton,
  AppPage,
  ErrorNotice,
  LoadingState,
} from "../../../shared/components/app/AppUi";
import { BottomSheet, EmptyBlock, inputStyle } from "../components/TrainingUi";
import { WorkoutHeroCard } from "../components/WorkoutHeroCard";
import { WorkoutTemplate, WorkoutTemplates } from "../components/WorkoutTemplates";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import type { ThemeColors } from "../../../shared/theme/colors";
import { useTheme, useThemedStyles } from "../../../shared/theme/ThemeProvider";

type TrainingMode = "workouts" | "catalog";

export function TrainingScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const [mode, setMode] = useState<TrainingMode>("workouts");
  const [workouts, setWorkouts] = useState<WorkoutSummary[]>([]);
  const [exercises, setExercises] = useState<ExerciseSummary[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(true);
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
        "/exercises" + toQuery({ q: query.trim(), page: 0, size: 100 })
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

  useFocusEffect(
    useCallback(() => {
      loadWorkouts();
    }, [loadWorkouts])
  );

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
      setWorkouts((current) => [created, ...current.map((item) => ({ ...item, active: false }))]);
      setWorkoutName("");
      setDescription("");
      setCreateVisible(false);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Não foi possível criar a ficha.");
    } finally {
      setSaving(false);
    }
  }

  async function applyTemplate(template: WorkoutTemplate) {
    const open = (id: string) => router.push({ pathname: "/(app)/workout/[id]", params: { id } });
    const current = workouts.find((item) => item.name === template.name);
    if (current) return open(current.id);
    setSaving(true);
    setError("");
    try {
      let created = await api.post<WorkoutDetail>("/workouts", { name: template.name, description: template.description });
      setWorkouts((list) => [created, ...list.map((item) => ({ ...item, active: false }))]);
      for (const name of template.days) {
        created = await api.post<WorkoutDetail>("/workouts/" + created.id + "/days", { name, notes: null });
      }
      open(created.id);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Não foi possível montar a ficha. Confira se faltam dias nela.");
    } finally {
      setSaving(false);
    }
  }

  const closeCreate = () => { setCreateVisible(false); setError(""); };

  return (
    <AppPage contentStyle={{ gap: 12 }}>
      <View style={styles.trainingMasthead}>
        <View style={styles.trainingArt}>
          <View style={styles.artDisc}><Ionicons name="barbell" size={30} color={colors.primary} /></View>
          <View style={styles.artLine} />
        </View>
        <View style={styles.trainingCopy}>
          <Text style={styles.mastheadEyebrow}>TREINO COM PROPÓSITO</Text>
          <Text style={styles.mastheadTitle}>Construa sua força.</Text>
          <Text style={styles.mastheadDescription}>Planeje, execute e acompanhe cada evolução.</Text>
        </View>
      </View>
      <View style={styles.tabs}>
        {([["workouts", "Minhas fichas"], ["catalog", "Exercícios"]] as const).map(([key, label]) => (
          <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: mode === key }} onPress={() => setMode(key)} style={[styles.tab, mode === key && styles.tabActive]}>
            <Text style={[styles.tabText, mode === key && styles.tabTextActive]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {error && !createVisible ? <ErrorNotice message={error} onRetry={() => mode === "workouts" ? loadWorkouts() : loadExercises(search)} /> : null}

      {mode === "workouts" ? (
        loading ? (
          <LoadingState label="Carregando suas fichas..." />
        ) : workoutsUnavailable ? (
          <EmptyBlock icon="cloud-offline-outline" title="Fichas indisponíveis" description="Não foi possível consultar suas fichas agora." action="Tentar novamente" onAction={loadWorkouts} />
        ) : (
          <>
            <View style={styles.listHead}>
              <Text style={styles.count}>{workouts.length === 0 ? "Nenhuma ficha ainda" : workouts.length + (workouts.length === 1 ? " ficha" : " fichas")}</Text>
              <Pressable accessibilityRole="button" onPress={() => setCreateVisible(true)} hitSlop={8} style={styles.newButton}>
                <Ionicons name="add" size={18} color={colors.primary} />
                <Text style={styles.newText}>Nova ficha</Text>
              </Pressable>
            </View>
            {workouts.map((workout) => <WorkoutHeroCard key={workout.id} workout={workout} />)}
            <WorkoutTemplates existing={workouts.map((item) => item.name)} busy={saving} onPick={applyTemplate} />
          </>
        )
      ) : (
        <>
          <View style={styles.search}>
            <Ionicons name="search" size={18} color={colors.textSubtle} />
            <TextInput value={search} onChangeText={setSearch} placeholder="Buscar exercício ou grupo muscular" placeholderTextColor={colors.placeholder} style={styles.searchInput} autoCapitalize="none" returnKeyType="search" />
            {search ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Limpar busca" hitSlop={10} onPress={() => setSearch("")}>
                <Ionicons name="close-circle" size={18} color={colors.textSubtle} />
              </Pressable>
            ) : null}
          </View>
          {searching ? (
            <LoadingState label="Pesquisando exercícios..." />
          ) : catalogUnavailable ? (
            <EmptyBlock icon="cloud-offline-outline" title="Catálogo indisponível" description="Não foi possível carregar os exercícios agora." action="Tentar novamente" onAction={() => loadExercises(search)} />
          ) : exercises.length === 0 ? (
            <EmptyBlock icon="search" title="Nenhum exercício encontrado" description="Busque por outro nome ou grupo muscular." />
          ) : (
            <View>
              {exercises.map((exercise) => (
                <Pressable
                  key={exercise.id}
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: "/(app)/exercise/[id]", params: { id: exercise.id } })}
                  style={({ pressed }) => [styles.row, pressed && styles.pressed]}
                >
                  <View style={styles.flex}>
                    <Text style={styles.rowName}>{exercise.name}</Text>
                    <Text style={styles.meta}>{exercise.category} · {exercise.variationCount} {exercise.variationCount === 1 ? "variação" : "variações"}</Text>
                    {exercise.description ? <Text style={styles.meta} numberOfLines={1}>{exercise.description}</Text> : null}
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textSubtle} />
                </Pressable>
              ))}
            </View>
          )}
        </>
      )}

      <BottomSheet
        visible={createVisible}
        title="Nova ficha"
        error={error}
        onClose={closeCreate}
        footer={<ActionButton title={saving ? "Criando..." : "Criar ficha"} onPress={createWorkout} disabled={saving || !workoutName.trim()} />}
      >
        <TextInput value={workoutName} onChangeText={setWorkoutName} placeholder="Nome (ex.: Divisão A/B)" placeholderTextColor={colors.placeholder} style={inputStyle(colors)} maxLength={140} />
        <TextInput value={description} onChangeText={setDescription} placeholder="Descrição (opcional)" placeholderTextColor={colors.placeholder} style={[inputStyle(colors), styles.multiline]} multiline maxLength={600} />
      </BottomSheet>
    </AppPage>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  flex: { flex: 1, gap: 4 },
  trainingMasthead: { minHeight: 112, flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: 24, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  trainingArt: { width: 72, height: 72, alignItems: "center", justifyContent: "center", borderRadius: 22, backgroundColor: colors.primaryMuted, overflow: "hidden" },
  artDisc: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.primaryBorder },
  artLine: { position: "absolute", right: -12, bottom: 8, width: 42, height: 4, borderRadius: 3, backgroundColor: colors.primary, opacity: 0.6, transform: [{ rotate: "-35deg" }] },
  trainingCopy: { flex: 1, gap: 4 },
  mastheadEyebrow: { color: colors.primary, fontSize: 9, fontWeight: "900", letterSpacing: 1.7 },
  mastheadTitle: { color: colors.text, fontSize: 20, fontWeight: "900", letterSpacing: -0.5 },
  mastheadDescription: { color: colors.textMuted, fontSize: 11, lineHeight: 16 },
  tabs: { flexDirection: "row", gap: 24, marginTop: 2, marginBottom: 0 },
  tab: { paddingVertical: 12, borderBottomWidth: 3, borderBottomColor: "transparent" },
  tabActive: { borderBottomColor: colors.primary },
  tabText: { color: colors.textSubtle, fontSize: 14, fontWeight: "700" },
  tabTextActive: { color: colors.text },
  listHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  count: { color: colors.textMuted, fontSize: 13 },
  newButton: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 20, backgroundColor: colors.primaryMuted },
  newText: { color: colors.primary, fontSize: 13, fontWeight: "800" },
  pressed: { opacity: 0.7 },
  meta: { color: colors.textSubtle, fontSize: 12 },
  search: { flexDirection: "row", alignItems: "center", gap: 10, ...inputStyle(colors), borderColor: colors.border },
  searchInput: { flex: 1, color: colors.text, fontSize: 14, paddingVertical: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.border },
  rowName: { color: colors.text, fontSize: 16, fontWeight: "700" },
  multiline: { minHeight: 90, paddingTop: 14, textAlignVertical: "top" },
});
