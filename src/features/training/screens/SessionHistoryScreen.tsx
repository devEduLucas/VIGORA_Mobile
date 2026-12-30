import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { api } from "../../../shared/api/apiClient";
import type { ApiPage, SessionDetail, SessionSummary } from "../../../shared/api/models";
import { AppCard, AppPage, ErrorNotice, LoadingState, SectionHeading } from "../../../shared/components/app/AppUi";
import type { ThemeColors } from "../../../shared/theme/colors";
import { useTheme, useThemedStyles } from "../../../shared/theme/ThemeProvider";

type MuscleSnapshot = { nome: string; papel: string };

function parseMuscles(snapshot?: string | null): MuscleSnapshot[] {
  if (!snapshot) return [];
  try {
    const parsed: unknown = JSON.parse(snapshot);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const candidate = item as { nome?: unknown; papel?: unknown };
      if (typeof candidate.nome !== "string" || !candidate.nome.trim()) return [];
      return [{ nome: candidate.nome, papel: typeof candidate.papel === "string" ? candidate.papel : "SECUNDARIO" }];
    });
  } catch {
    return [];
  }
}

function formatDateTime(value: string) {
  const date = new Date(value);
  return date.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" }) +
    " · " + date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function formatDuration(startedAt: string, finishedAt: string | null) {
  if (!finishedAt) return "Não disponível";
  const minutes = Math.max(0, Math.round((Date.parse(finishedAt) - Date.parse(startedAt)) / 60000));
  if (minutes < 60) return minutes + " min";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours + "h" + (rest ? " " + rest + "min" : "");
}

function formatLoad(value: number) {
  return value.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}

function maxLoad(exercise: SessionDetail["exercises"][number]) {
  return Math.max(0, ...exercise.sets.flatMap((set) => set.loadKg == null ? [] : [set.loadKg]));
}

export function SessionHistoryScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [session, setSession] = useState<SessionDetail | null>(null);
  const [previous, setPrevious] = useState<SessionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      setPrevious(null);
      try {
        const current = await api.get<SessionDetail>("/training-sessions/" + id);
        if (!active) return;
        setSession(current);

        try {
          const history = await api.get<ApiPage<SessionSummary>>("/training-sessions?page=0&size=50");
          const currentTime = Date.parse(current.startedAt);
          const candidate = current.workoutName && current.dayName
            ? history.content
              .filter((item) =>
                item.id !== current.id &&
                item.status === "CONCLUIDA" &&
                item.workoutName === current.workoutName &&
                item.dayName === current.dayName &&
                Date.parse(item.startedAt) < currentTime,
              )
              .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))[0]
            : undefined;
          if (candidate) {
            const prior = await api.get<SessionDetail>("/training-sessions/" + candidate.id);
            if (active) setPrevious(prior);
          } else if (active) {
            setPrevious(null);
          }
        } catch {
          // A sessão atual continua útil mesmo que a comparação histórica não esteja disponível.
        }
      } catch {
        if (active) setError("Não foi possível carregar os detalhes desta sessão.");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [id, attempt]);

  const metrics = useMemo(() => {
    if (!session) return null;
    const sets = session.exercises.flatMap((exercise) => exercise.sets);
    const weightedSets = sets.filter((set) => set.loadKg != null && set.reps != null);
    const volume = weightedSets.reduce((sum, set) => sum + (set.loadKg || 0) * (set.reps || 0), 0);
    const muscles = new Map<string, string>();
    for (const exercise of session.exercises) {
      for (const muscle of parseMuscles(exercise.muscleGroupsSnapshot)) {
        const role = muscles.get(muscle.nome);
        if (!role || (role !== "PRIMARIO" && muscle.papel === "PRIMARIO")) muscles.set(muscle.nome, muscle.papel);
      }
    }
    return {
      sets: sets.length,
      volume,
      weightedSets: weightedSets.length,
      muscles: [...muscles.entries()].map(([name, role]) => ({ name, role })),
      progressions: session.exercises.filter((exercise) => {
        const prior = previous?.exercises.find((item) => item.variationId === exercise.variationId);
        return !!prior && maxLoad(prior) > 0 && maxLoad(exercise) > maxLoad(prior);
      }).length,
    };
  }, [session, previous]);

  if (loading) {
    return <AppPage><LoadingState label="Abrindo detalhes do treino..." /></AppPage>;
  }

  return (
    <AppPage contentStyle={{ gap: 18 }}>
      <View style={styles.navigation}>
        <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={() => router.back()} style={styles.back}>
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </Pressable>
        <Text style={styles.navigationLabel}>HISTÓRICO DE TREINO</Text>
      </View>

      {error || !session || !metrics ? (
        <ErrorNotice message={error || "Sessão não encontrada."} onRetry={() => setAttempt((value) => value + 1)} />
      ) : (
        <>
          <View style={styles.intro}>
            <Text style={styles.eyebrow}>SESSÃO CONCLUÍDA</Text>
            <Text accessibilityRole="header" style={styles.title}>{session.dayName || session.workoutName || "Treino"}</Text>
            {session.workoutName && session.dayName ? <Text style={styles.subtitle}>{session.workoutName}</Text> : null}
            <Text style={styles.date}>{formatDateTime(session.startedAt)}</Text>
          </View>

          <View style={styles.metricGrid}>
            <AppCard style={styles.metricCard}>
              <Ionicons name="barbell-outline" size={18} color={colors.primary} />
              <Text style={styles.metricValue}>{metrics.volume > 0 ? Math.round(metrics.volume).toLocaleString("pt-BR") : "—"}</Text>
              <Text style={styles.metricLabel}>Volume (kg)</Text>
            </AppCard>
            <AppCard style={styles.metricCard}>
              <Ionicons name="layers-outline" size={18} color={colors.primary} />
              <Text style={styles.metricValue}>{metrics.sets}</Text>
              <Text style={styles.metricLabel}>Séries</Text>
            </AppCard>
            <AppCard style={styles.metricCard}>
              <Ionicons name="time-outline" size={18} color={colors.primary} />
              <Text style={styles.metricValue}>{formatDuration(session.startedAt, session.finishedAt)}</Text>
              <Text style={styles.metricLabel}>Duração</Text>
            </AppCard>
            <AppCard style={styles.metricCard}>
              <Ionicons name="trending-up" size={18} color={colors.primary} />
              <Text style={styles.metricValue}>{metrics.progressions}</Text>
              <Text style={styles.metricLabel}>Progressões vs. anterior</Text>
            </AppCard>
            {session.estimatedCalories != null ? (
              <AppCard style={styles.metricCard}>
                <Ionicons name="flame-outline" size={18} color={colors.primary} />
                <Text style={styles.metricValue}>{Math.round(session.estimatedCalories)}</Text>
                <Text style={styles.metricLabel}>kcal estimadas</Text>
              </AppCard>
            ) : null}
          </View>

          <AppCard style={styles.muscleCard}>
            <SectionHeading title="Grupos musculares trabalhados" />
            {metrics.muscles.length ? (
              <View style={styles.muscleTags}>
                {metrics.muscles.map((muscle) => (
                  <View key={muscle.name} style={styles.muscleTag}>
                    <View style={[styles.muscleDot, muscle.role === "PRIMARIO" && styles.primaryDot]} />
                    <Text style={styles.muscleName}>{muscle.name}</Text>
                    <Text style={styles.muscleRole}>{muscle.role === "PRIMARIO" ? "Principal" : "Auxiliar"}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.muted}>Os grupos musculares não estão disponíveis para esta sessão.</Text>
            )}
          </AppCard>

          <View style={styles.exerciseHeader}>
            <SectionHeading title="Exercícios e séries" />
            <Text style={styles.exerciseCount}>{session.exercises.length} exercícios</Text>
          </View>

          {session.exercises.map((exercise, index) => {
            const prior = previous?.exercises.find((item) => item.variationId === exercise.variationId);
            const previousMax = prior ? maxLoad(prior) : 0;
            const currentMax = maxLoad(exercise);
            const increase = previousMax > 0 ? currentMax - previousMax : 0;
            return (
              <AppCard key={exercise.id} style={styles.exerciseCard}>
                <View style={styles.exerciseTop}>
                  <View style={styles.exerciseIndex}><Text style={styles.exerciseIndexText}>{index + 1}</Text></View>
                  <View style={styles.exerciseCopy}>
                    <Text style={styles.exerciseName}>{exercise.exerciseNameSnapshot}</Text>
                    <Text style={styles.exerciseVariation}>{exercise.variationNameSnapshot}</Text>
                    {exercise.equipmentSnapshot ? <Text style={styles.exerciseEquipment}>{exercise.equipmentSnapshot}</Text> : null}
                  </View>
                  {increase > 0 ? (
                    <View style={styles.progressBadge}>
                      <Ionicons name="trending-up" size={13} color={colors.primary} />
                      <Text style={styles.progressText}>+{formatLoad(increase)} kg vs. anterior</Text>
                    </View>
                  ) : null}
                </View>

                {exercise.sets.map((set) => {
                  const load = set.loadKg == null ? null : formatLoad(set.loadKg) + " kg";
                  const reps = set.reps == null ? null : set.reps + " reps";
                  const performance = load && reps ? load + " × " + set.reps : load || reps ||
                    (set.durationSeconds != null ? Math.round(set.durationSeconds) + " s" : "Registro sem carga/reps");
                  return (
                    <View key={set.id} style={styles.setRow}>
                      <View style={styles.setNumber}><Text style={styles.setNumberText}>S{set.order}</Text></View>
                      <Text style={styles.setPerformance}>{performance}</Text>
                      <Text style={styles.setType}>{set.type === "AQUECIMENTO" ? "Aquecimento" : set.type === "DROP_SET" ? "Drop set" : "Concluída"}</Text>
                    </View>
                  );
                })}
                {currentMax > 0 ? <Text style={styles.exerciseNote}>Maior carga nesta sessão: {formatLoad(currentMax)} kg</Text> : null}
                {exercise.notes ? <Text style={styles.exerciseNote}>“{exercise.notes}”</Text> : null}
              </AppCard>
            );
          })}

          <Text style={styles.footerNote}>
            {metrics.weightedSets ? "Volume calculado pela soma de carga × repetições das séries registradas." : "O volume em kg não foi calculado porque esta sessão não possui séries com carga e repetições registradas."}
            {session.estimatedCalories == null ? " O gasto energético não foi estimado para esta sessão." : ""}
          </Text>
        </>
      )}
    </AppPage>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  navigation: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 },
  back: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  navigationLabel: { color: colors.textMuted, fontSize: 10, fontWeight: "900", letterSpacing: 1.7 },
  intro: { gap: 6, paddingTop: 8 },
  eyebrow: { color: colors.primary, fontSize: 10, fontWeight: "900", letterSpacing: 1.8 },
  title: { color: colors.text, fontSize: 30, lineHeight: 36, fontWeight: "900", letterSpacing: -0.8 },
  subtitle: { color: colors.textMuted, fontSize: 14, fontWeight: "700" },
  date: { color: colors.textMuted, fontSize: 12, textTransform: "capitalize" },
  metricGrid: { flexDirection: "row", flexWrap: "wrap", gap: 9 },
  metricCard: { width: "48%", flexGrow: 1, minHeight: 104, padding: 14, gap: 5 },
  metricValue: { color: colors.text, fontSize: 21, fontWeight: "900" },
  metricLabel: { color: colors.textMuted, fontSize: 11, fontWeight: "700" },
  muscleCard: { gap: 8 },
  muscleTags: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  muscleTag: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 34, paddingHorizontal: 10, borderRadius: 12, backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border },
  muscleDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.textSubtle },
  primaryDot: { backgroundColor: colors.primary },
  muscleName: { color: colors.text, fontSize: 11, fontWeight: "800" },
  muscleRole: { color: colors.textMuted, fontSize: 9, fontWeight: "700" },
  exerciseHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  exerciseCount: { color: colors.textMuted, fontSize: 11, fontWeight: "700" },
  exerciseCard: { gap: 9 },
  exerciseTop: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 3 },
  exerciseIndex: { width: 34, height: 34, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryMuted },
  exerciseIndexText: { color: colors.primary, fontSize: 13, fontWeight: "900" },
  exerciseCopy: { flex: 1, gap: 2 },
  exerciseName: { color: colors.text, fontSize: 14, fontWeight: "900" },
  exerciseVariation: { color: colors.textMuted, fontSize: 11 },
  exerciseEquipment: { color: colors.textSubtle, fontSize: 10 },
  progressBadge: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 9, backgroundColor: colors.primaryMuted },
  progressText: { color: colors.primary, fontSize: 10, fontWeight: "900" },
  setRow: { minHeight: 42, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 10, borderRadius: 12, backgroundColor: colors.surfaceRaised },
  setNumber: { width: 30, height: 26, alignItems: "center", justifyContent: "center", borderRadius: 8, backgroundColor: colors.background },
  setNumberText: { color: colors.textMuted, fontSize: 10, fontWeight: "900" },
  setPerformance: { flex: 1, color: colors.text, fontSize: 13, fontWeight: "900", fontVariant: ["tabular-nums"] },
  setType: { color: colors.textMuted, fontSize: 9, fontWeight: "700" },
  exerciseNote: { color: colors.textMuted, fontSize: 11, fontStyle: "italic", marginTop: 2 },
  muted: { color: colors.textMuted, fontSize: 12, lineHeight: 18 },
  footerNote: { color: colors.textSubtle, fontSize: 10, lineHeight: 15, paddingHorizontal: 2 },
});
