import { useCallback, useEffect, useState } from "react";
import {
  ImageBackground,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router } from "expo-router";
import { api, toQuery, ApiError } from "../../../shared/api/apiClient";
import {
  ApiPage,
  NutritionDailySummary,
  SessionSummary,
  UserProfile,
  WorkoutSummary,
} from "../../../shared/api/models";
import { getStoredUser, VigoraUser } from "../../../shared/auth/authService";
import {
  ActionButton,
  AppCard,
  AppPage,
  EmptyState,
  ErrorNotice,
  LoadingState,
  MetricBar,
  ScreenEntrance,
  SectionHeading,
  TopBar,
} from "../../../shared/components/app/AppUi";
import { colors } from "../../../shared/theme/colors";
import { firstName, formatDateLong, formatDate } from "../../../shared/utils/format";

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}

export function HomeScreen() {
  const [user, setUser] = useState<VigoraUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [workouts, setWorkouts] = useState<WorkoutSummary[] | null>(null);
  const [sessions, setSessions] = useState<SessionSummary[] | null>(null);
  const [nutrition, setNutrition] = useState<NutritionDailySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");

    const localUser = await getStoredUser();
    setUser(localUser);

    const results = await Promise.allSettled([
      api.get<UserProfile>("/users/me/profile"),
      api.get<ApiPage<WorkoutSummary>>("/workouts" + toQuery({ page: 0, size: 20 })),
      api.get<ApiPage<SessionSummary>>("/training-sessions" + toQuery({ page: 0, size: 5 })),
      api.get<NutritionDailySummary>("/nutrition/summary/daily"),
    ]);

    if (results[0].status === "fulfilled") setProfile(results[0].value);
    else setProfile(null);

    if (results[1].status === "fulfilled") setWorkouts(results[1].value.content || []);
    else setWorkouts(null);

    if (results[2].status === "fulfilled") setSessions(results[2].value.content || []);
    else setSessions(null);

    if (results[3].status === "fulfilled") setNutrition(results[3].value);
    else setNutrition(null);

    const failed = results.every((result) => result.status === "rejected");
    if (failed) {
      const reason = results.find((result) => result.status === "rejected");
      setError(reason?.status === "rejected" && reason.reason instanceof ApiError
        ? reason.reason.message
        : "Não foi possível carregar o painel agora.");
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const activeWorkout = workouts?.find((workout) => workout.active) || workouts?.[0];
  const displayName = firstName(profile?.fullName || user?.nomeCompleto);
  const calorieGoal = nutrition?.goal?.caloriesKcal ?? null;
  const calories = nutrition?.caloriesKcal ?? 0;

  return (
    <AppPage
      contentStyle={{ gap: 22 }}
      scroll
    >
      <ScreenEntrance>
        <TopBar firstName={displayName} />
        <View style={styles.greeting}>
          <Text style={styles.date}>{formatDateLong()}</Text>
          <Text style={styles.greetingTitle}>{greeting()}, {displayName}.</Text>
          <Text style={styles.greetingSubtitle}>Um passo de cada vez. O importante é continuar.</Text>
        </View>

        <ImageBackground
          source={require("../../../../assets/images/vigora-auth-hero.webp")}
          imageStyle={styles.heroImage}
          style={styles.hero}
        >
          <View style={styles.heroOverlay} />
          <View style={styles.heroContent}>
            <Text style={styles.heroEyebrow}>VIGORA • SUA ROTINA</Text>
            <Text style={styles.heroTitle}>Hoje é dia de evoluir.</Text>
            <Text style={styles.heroDescription}>
              Treino, alimentação e consistência no mesmo ritmo.
            </Text>
            <ActionButton
              title="Ver meus treinos"
              onPress={() => router.navigate("/(app)/(tabs)/training")}
              compact
            />
          </View>
          <View style={styles.heroAccent} />
        </ImageBackground>
      </ScreenEntrance>

      {error ? <ErrorNotice message={error} onRetry={load} /> : null}

      <View>
        <SectionHeading title="Seu treinamento" action="Ver tudo" onAction={() => router.navigate("/(app)/(tabs)/training")} />
        {loading ? (
          <LoadingState label="Buscando suas fichas..." />
        ) : workouts === null ? (
          <ErrorNotice message="Não foi possível consultar suas fichas agora." onRetry={load} />
        ) : activeWorkout ? (
          <Pressable onPress={() => router.push({ pathname: "/(app)/workout/[id]", params: { id: activeWorkout.id } })}>
            <AppCard style={styles.workoutCard}>
              <View style={styles.workoutBadge}>
                <Text style={styles.workoutBadgeText}>{activeWorkout.active ? "FICHA ATIVA" : "FICHA DISPONÍVEL"}</Text>
              </View>
              <Text style={styles.workoutName}>{activeWorkout.name}</Text>
              <Text style={styles.workoutDescription}>
                {activeWorkout.description || "Sua próxima sessão começa com planejamento."}
              </Text>
              <View style={styles.workoutFooter}>
                <Text style={styles.workoutMeta}>Versão {activeWorkout.version}</Text>
                <Text style={styles.workoutLink}>Abrir ficha ↗</Text>
              </View>
            </AppCard>
          </Pressable>
        ) : (
          <AppCard>
            <EmptyState
              title="Sua primeira ficha começa aqui"
              description="Crie uma rotina de treino e organize seus exercícios por dia."
              action="Criar ficha"
              onAction={() => router.navigate("/(app)/(tabs)/training")}
            />
          </AppCard>
        )}
      </View>

      <View>
        <SectionHeading title="Nutrição de hoje" action="Abrir diário" onAction={() => router.navigate("/(app)/(tabs)/nutrition")} />
        {loading ? (
          <LoadingState label="Calculando seu resumo..." />
        ) : nutrition ? (
          <AppCard style={styles.nutritionCard}>
            <View style={styles.calorieRow}>
              <View>
                <Text style={styles.cardEyebrow}>CONSUMO ENERGÉTICO</Text>
                <Text style={styles.calorieValue}>{Math.round(calories).toLocaleString("pt-BR")} <Text style={styles.calorieUnit}>kcal</Text></Text>
                <Text style={styles.calorieGoal}>
                  {calorieGoal ? "Meta de " + Math.round(calorieGoal).toLocaleString("pt-BR") + " kcal" : "Nenhuma meta diária definida"}
                </Text>
              </View>
              <View style={styles.calorieRing}>
                <Text style={styles.calorieRingValue}>
                  {calorieGoal ? Math.min(100, Math.round((calories / Math.max(calorieGoal, 1)) * 100)) + "%" : "—"}
                </Text>
                <Text style={styles.calorieRingLabel}>da meta</Text>
              </View>
            </View>
            <MetricBar label="Proteínas" value={nutrition.proteinGrams} goal={nutrition.goal?.proteinGrams} />
            <MetricBar label="Carboidratos" value={nutrition.carbohydrateGrams} goal={nutrition.goal?.carbohydrateGrams} color="#70B7A4" />
            <MetricBar label="Gorduras" value={nutrition.fatGrams} goal={nutrition.goal?.fatGrams} color="#D4B66E" />
            {!nutrition.goal ? (
              <Text style={styles.noGoal}>Defina uma meta na seção Nutrição para acompanhar seus indicadores.</Text>
            ) : null}
          </AppCard>
        ) : nutrition === null ? (
          <ErrorNotice message="Não foi possível carregar o resumo nutricional agora." onRetry={load} />
        ) : (
          <AppCard>
            <EmptyState
              title="Seu diário está esperando por você"
              description="Registre suas refeições para acompanhar calorias e macronutrientes."
              action="Registrar refeição"
              onAction={() => router.navigate("/(app)/(tabs)/nutrition")}
            />
          </AppCard>
        )}
      </View>

      <View>
        <SectionHeading title="Sua constância" action="Ver evolução" onAction={() => router.navigate("/(app)/(tabs)/progress")} />
        <AppCard style={styles.consistencyCard}>
          <View style={styles.consistencyTop}>
            <View>
              <Text style={styles.cardEyebrow}>SESSÕES REGISTRADAS</Text>
              <Text style={styles.consistencyValue}>{sessions === null ? "—" : sessions.length}</Text>
              <Text style={styles.consistencyCaption}>registros recentes carregados</Text>
            </View>
            <View style={styles.consistencyIcon}>
              <Text style={styles.consistencyGlyph}>↗</Text>
            </View>
          </View>
          {sessions === null ? (
            <Text style={styles.noGoal}>Não foi possível carregar o histórico de sessões.</Text>
          ) : sessions.length > 0 ? (
            <View style={styles.sessionLine}>
              <Text style={styles.sessionName}>{sessions[0].workoutName || "Sessão de treino"}</Text>
              <Text style={styles.sessionDate}>{formatDate(sessions[0].startedAt)}</Text>
            </View>
          ) : (
            <Text style={styles.noGoal}>Seu histórico aparecerá aqui depois do primeiro treino sincronizado.</Text>
          )}
        </AppCard>
      </View>

      <Text style={styles.footerLine}>PROGRESSO REAL. NO SEU RITMO.</Text>
    </AppPage>
  );
}

const styles = StyleSheet.create({
  greeting: { gap: 5, marginTop: 3 },
  date: { color: colors.textSubtle, fontSize: 10, textTransform: "capitalize", fontWeight: "700" },
  greetingTitle: { color: colors.text, fontSize: 25, fontWeight: "900", letterSpacing: -0.7 },
  greetingSubtitle: { color: colors.textMuted, fontSize: 11, lineHeight: 17 },
  hero: { minHeight: 195, borderRadius: 23, overflow: "hidden", justifyContent: "center", backgroundColor: "#18291D" },
  heroImage: { borderRadius: 23 },
  heroOverlay: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(3,10,5,0.55)" },
  heroContent: { padding: 20, gap: 8, maxWidth: 310 },
  heroEyebrow: { color: colors.primary, fontSize: 9, fontWeight: "900", letterSpacing: 1.7 },
  heroTitle: { color: colors.white, fontSize: 25, lineHeight: 29, fontWeight: "900", letterSpacing: -0.7 },
  heroDescription: { color: "rgba(255,255,255,0.8)", fontSize: 11, lineHeight: 17, marginBottom: 4 },
  heroAccent: { position: "absolute", width: 90, height: 90, borderRadius: 90, borderWidth: 16, borderColor: "rgba(168,242,61,0.16)", right: -25, bottom: -30 },
  workoutCard: { borderColor: "rgba(168,242,61,0.23)" },
  workoutBadge: { alignSelf: "flex-start", borderRadius: 8, paddingHorizontal: 9, paddingVertical: 5, backgroundColor: colors.primaryMuted },
  workoutBadgeText: { color: colors.primary, fontSize: 8, fontWeight: "900", letterSpacing: 1.2 },
  workoutName: { color: colors.text, fontSize: 19, fontWeight: "900", marginTop: 13 },
  workoutDescription: { color: colors.textMuted, fontSize: 11, lineHeight: 17, marginTop: 5 },
  workoutFooter: { borderTopWidth: 1, borderTopColor: colors.border, marginTop: 15, paddingTop: 13, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  workoutMeta: { color: colors.textSubtle, fontSize: 10 },
  workoutLink: { color: colors.primary, fontSize: 10, fontWeight: "900" },
  nutritionCard: { gap: 5 },
  calorieRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  cardEyebrow: { color: colors.textSubtle, fontSize: 8, fontWeight: "900", letterSpacing: 1.2 },
  calorieValue: { color: colors.text, fontSize: 29, fontWeight: "900", marginTop: 5 },
  calorieUnit: { color: colors.textMuted, fontSize: 12, fontWeight: "700" },
  calorieGoal: { color: colors.textMuted, fontSize: 10, marginTop: 2 },
  calorieRing: { width: 72, height: 72, borderRadius: 36, borderWidth: 5, borderColor: colors.primary, alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryMuted },
  calorieRingValue: { color: colors.primary, fontSize: 16, fontWeight: "900" },
  calorieRingLabel: { color: colors.textSubtle, fontSize: 8 },
  noGoal: { color: colors.textSubtle, fontSize: 10, lineHeight: 16, marginTop: 12 },
  consistencyCard: { gap: 14 },
  consistencyTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  consistencyValue: { color: colors.text, fontSize: 29, fontWeight: "900", marginTop: 5 },
  consistencyCaption: { color: colors.textSubtle, fontSize: 9, marginTop: 1 },
  consistencyIcon: { width: 48, height: 48, borderRadius: 16, backgroundColor: colors.primaryMuted, alignItems: "center", justifyContent: "center" },
  consistencyGlyph: { color: colors.primary, fontSize: 25, fontWeight: "900" },
  sessionLine: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 13, flexDirection: "row", justifyContent: "space-between" },
  sessionName: { color: colors.textMuted, fontSize: 10, fontWeight: "700" },
  sessionDate: { color: colors.textSubtle, fontSize: 10 },
  footerLine: { color: colors.textSubtle, fontSize: 8, fontWeight: "900", letterSpacing: 1.8, textAlign: "center", marginTop: 2 },
});
