import { useEffect, useState } from "react";
import { ActivityIndicator, ImageBackground, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import {
  ActionButton,
  AppCard,
  AppPage,
  ErrorNotice,
  LoadingState,
  MetricBar,
  SectionHeading,
} from "../../../shared/components/app/AppUi";
import type { ThemeColors } from "../../../shared/theme/colors";
import { useTheme, useThemedStyles } from "../../../shared/theme/ThemeProvider";
import { firstName, formatDate } from "../../../shared/utils/format";
import { VigoraLogo } from "../../../shared/components/VigoraLogo";
import { CalorieSummary, PressableScale, QuickAction, Reveal } from "./HomeParts";
import { useHomeData } from "./useHomeData";

function greeting(now: Date): string {
  const hour = now.getHours();
  if (hour < 12) return "Bom dia";
  if (hour < 18) return "Boa tarde";
  return "Boa noite";
}

const goTraining = () => router.navigate("/(app)/(tabs)/training");
const goNutrition = () => router.navigate("/(app)/(tabs)/nutrition");
const goProgress = () => router.navigate("/(app)/(tabs)/progress");

export function HomeScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { user, profile, workouts, sessions, nutrition, loading, refreshing, error, load } = useHomeData();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(interval);
  }, []);

  const workout = workouts?.find((item) => item.active) || workouts?.[0];
  const name = firstName(profile?.fullName || user?.nomeCompleto);

  const heroTitle = loading
    ? "Carregando seu treino..."
    : workout?.name ?? (workouts ? "Crie sua primeira ficha" : "Seus treinos");
  const heroDescription = workout
    ? workout.description || ("Versão " + workout.version)
    : workouts
      ? "Organize seus exercícios por dia."
      : "";
  const openWorkout = () =>
    workout
      ? router.push({ pathname: "/(app)/workout/[id]", params: { id: workout.id } })
      : goTraining();

  return (
    <AppPage contentStyle={{ gap: 24 }} scroll>
      <Reveal index={0}>
        <View style={styles.homeMasthead}>
          <View style={styles.brandRow}>
            <VigoraLogo compact />
            <View style={styles.timeBadge}>
              <Ionicons name="time-outline" size={14} color={colors.primary} />
              <Text style={styles.timeText}>{now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</Text>
            </View>
          </View>
          <Text style={styles.date}>{now.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })}</Text>
          <Text accessibilityRole="header" style={styles.greeting}>{greeting(now)}, {name || "atleta"}.</Text>
          <Text style={styles.motivation}>Sua constância de hoje constrói a evolução de amanhã.</Text>
        </View>
      </Reveal>

      {error ? <ErrorNotice message={error} onRetry={load} /> : null}
      {refreshing && !loading ? (
        <ActivityIndicator color={colors.primary} accessibilityLabel="Atualizando painel" />
      ) : null}

      <Reveal index={1}>
        <PressableScale
          accessible={false}
          disabled={loading}
          onPress={openWorkout}
        >
          <ImageBackground
            source={require("../../../../assets/images/vigora-auth-hero.webp")}
            imageStyle={styles.heroImage}
            style={styles.hero}
          >
            <View style={styles.heroOverlay} />
            <View style={styles.heroContent}>
              <Text style={styles.eyebrow}>{workout?.active ? "FICHA ATIVA" : "SEU TREINO"}</Text>
              <Text accessibilityRole="header" numberOfLines={2} style={styles.heroTitle}>{heroTitle}</Text>
              {heroDescription ? (
                <Text numberOfLines={2} style={styles.heroDescription}>{heroDescription}</Text>
              ) : null}
              {loading ? null : (
                <ActionButton
                  title={workout ? "Abrir treino" : workouts ? "Criar ficha" : "Ver treinos"}
                  onPress={openWorkout}
                />
              )}
            </View>
          </ImageBackground>
        </PressableScale>
      </Reveal>

      <Reveal index={2}>
        <View style={styles.actions}>
          <QuickAction icon="restaurant-outline" label="Registrar refeição" onPress={goNutrition} />
          <QuickAction icon="barbell-outline" label="Meus treinos" onPress={goTraining} />
          <QuickAction icon="trending-up-outline" label="Evolução" onPress={goProgress} />
        </View>
      </Reveal>

      <Reveal index={3}>
        <SectionHeading title="Nutrição de hoje" action="Abrir diário" onAction={goNutrition} />
        {loading ? (
          <LoadingState label="Calculando seu resumo..." />
        ) : !nutrition ? (
          <ErrorNotice message="Não foi possível carregar o resumo nutricional." onRetry={load} />
        ) : nutrition.itemCount <= 0 ? (
          <AppCard>
            <View style={styles.mealEmpty}>
              <View style={styles.mealIcon}>
                <Ionicons name="restaurant-outline" size={26} color={colors.primary} />
              </View>
              <Text style={styles.mealTitle}>Nenhuma refeição hoje</Text>
              <Text style={styles.mealText}>Registre para acompanhar calorias e macronutrientes.</Text>
              <ActionButton title="Registrar refeição" onPress={goNutrition} />
            </View>
          </AppCard>
        ) : (
          <AppCard>
            <CalorieSummary calories={nutrition.caloriesKcal} goal={nutrition.goal?.caloriesKcal ?? null} />
            <MetricBar label="Proteínas" value={nutrition.proteinGrams} goal={nutrition.goal?.proteinGrams} />
            <MetricBar label="Carboidratos" value={nutrition.carbohydrateGrams} goal={nutrition.goal?.carbohydrateGrams} color="#70B7A4" />
            <MetricBar label="Gorduras" value={nutrition.fatGrams} goal={nutrition.goal?.fatGrams} color="#D4B66E" />
          </AppCard>
        )}
      </Reveal>

      <Reveal index={4}>
        <SectionHeading title="Últimas sessões" action="Ver evolução" onAction={goProgress} />
        {loading ? (
          <LoadingState label="Buscando seu histórico..." />
        ) : !sessions ? (
          <ErrorNotice message="Não foi possível carregar o histórico." onRetry={load} />
        ) : (
          <AppCard>
            {sessions.length === 0 ? (
              <Text style={styles.empty}>Seu histórico aparece após o primeiro treino sincronizado.</Text>
            ) : (
              sessions.slice(0, 3).map((session, index) => (
                <PressableScale
                  key={session.startedAt + "-" + index}
                  onPress={() => router.push({ pathname: "/(app)/session-history/[id]", params: { id: session.id } })}
                  style={[styles.session, index > 0 && styles.divider]}
                >
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={styles.sessionName}>{session.workoutName || "Sessão de treino"}</Text>
                    <Text style={styles.sessionDate}>{formatDate(session.startedAt)}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={colors.textSubtle} />
                </PressableScale>
              ))
            )}
          </AppCard>
        )}
      </Reveal>
    </AppPage>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  homeMasthead: { gap: 5, paddingTop: 4, paddingBottom: 2 },
  brandRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  timeBadge: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 32, paddingHorizontal: 11, borderRadius: 16, backgroundColor: colors.primaryMuted },
  timeText: { color: colors.text, fontSize: 12, fontWeight: "800", fontVariant: ["tabular-nums"] },
  date: { color: colors.textMuted, fontSize: 12, fontWeight: "700", textTransform: "capitalize" },
  greeting: { color: colors.text, fontSize: 27, fontWeight: "900", marginTop: 1, letterSpacing: -0.6 },
  motivation: { color: colors.textMuted, fontSize: 12, lineHeight: 18 },
  hero: { minHeight: 260, borderRadius: 24, overflow: "hidden", justifyContent: "flex-end", backgroundColor: "#18291D" },
  heroImage: { borderRadius: 24 },
  heroOverlay: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(3,10,5,0.62)" },
  heroContent: { padding: 20, gap: 10 },
  eyebrow: { color: colors.primary, fontSize: 12, fontWeight: "900", letterSpacing: 1.5 },
  heroTitle: { color: colors.white, fontSize: 28, lineHeight: 33, fontWeight: "900" },
  heroDescription: { color: "rgba(255,255,255,0.88)", fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: "row", gap: 12 },
  mealEmpty: { alignItems: "center", gap: 10, paddingVertical: 12 },
  mealIcon: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryMuted },
  mealTitle: { color: colors.text, fontSize: 16, fontWeight: "800", textAlign: "center" },
  mealText: { color: colors.textMuted, fontSize: 13, lineHeight: 19, textAlign: "center" },
  empty: { color: colors.textMuted, fontSize: 13, lineHeight: 19 },
  session: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  sessionName: { flex: 1, color: colors.text, fontSize: 14, fontWeight: "700" },
  sessionDate: { color: colors.textMuted, fontSize: 12 },
});
