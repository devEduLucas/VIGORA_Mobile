import { useCallback, useRef, useState } from "react";
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { ActionButton, AppCard, AppPage, ErrorNotice, LoadingState, SectionHeading } from "../../../shared/components/app/AppUi";
import { api, ApiError, toQuery } from "../../../shared/api/apiClient";
import type { ApiPage, BodyMeasure, SessionDetail, SessionSummary, UserObjective } from "../../../shared/api/models";
import { getStoredUser } from "../../../shared/auth/authService";
import type { ThemeColors } from "../../../shared/theme/colors";
import { useTheme, useThemedStyles } from "../../../shared/theme/ThemeProvider";
import { firstName, formatDate } from "../../../shared/utils/format";
import { PressableScale, Reveal } from "../../home/screens/HomeParts";
import { ActivityChart, Empty, Segmented, TrendChart } from "./ProgressParts";
import { bestWeek, countBetween, dayStart, PAGE_SIZE, PERIODS, summarize, weekStreak } from "./progressData";
import { flushPendingTrainingSessions } from "../../training/session/sessionSync";
import { summarizeTrainingWeek } from "./trainingAnalytics";

const METRICS = [
  { label: "Peso", key: "weightKg", unit: "kg" },
  { label: "Gordura", key: "bodyFatPercent", unit: "%" },
  { label: "Cintura", key: "waistCm", unit: "cm" },
] as const;
const FIELDS = ["Peso (kg)", "Gordura corporal (%)", "Cintura (cm)"];
const LIME = "#A8E063"; // o cartão de destaque é escuro nos dois temas

type Data = {
  sessions: SessionSummary[] | null;
  measures: BodyMeasure[] | null;
  objectives: UserObjective[] | null;
  weeklyDetails: SessionDetail[] | null;
  weeklySessionCount: number;
  weeklyLimited: boolean;
};

export function ProgressScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const [data, setData] = useState<Data>({ sessions: null, measures: null, objectives: null, weeklyDetails: null, weeklySessionCount: 0, weeklyLimited: false });
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [period, setPeriod] = useState(0);
  const [metric, setMetric] = useState(0);
  const [allSessions, setAllSessions] = useState(false);
  const [allMeasures, setAllMeasures] = useState(false);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(["", "", ""]);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const request = ++latest.current;
    setError("");
    await flushPendingTrainingSessions().catch(() => undefined);
    const [user, sessions, measures, objectives] = await Promise.allSettled([
      getStoredUser(),
      api.get<ApiPage<SessionSummary>>("/training-sessions" + toQuery({ page: 0, size: PAGE_SIZE })),
      api.get<ApiPage<BodyMeasure>>("/users/me/measures" + toQuery({ page: 0, size: 30 })),
      api.get<UserObjective[]>("/users/me/objectives"),
    ]);
    if (request !== latest.current) return;
    if (user.status === "fulfilled" && user.value?.nomeCompleto) setName(firstName(user.value.nomeCompleto));
    const sessionList = sessions.status === "fulfilled" ? sessions.value.content || [] : null;
    const recentCompleted = (sessionList || []).filter((item) =>
      item.status === "CONCLUIDA" && Date.parse(item.startedAt) >= dayStart(6),
    );
    const recentForDetails = recentCompleted.slice(0, 20);
    setData((prev) => ({
      sessions: sessionList ?? prev.sessions,
      measures: measures.status === "fulfilled" ? measures.value.content || [] : prev.measures,
      objectives: objectives.status === "fulfilled" ? objectives.value : prev.objectives,
      weeklyDetails: sessions.status === "fulfilled" ? null : (prev.weeklyDetails ?? []),
      weeklySessionCount: recentCompleted.length,
      weeklyLimited: recentCompleted.length > recentForDetails.length,
    }));
    const failed = [sessions, measures, objectives].find((r): r is PromiseRejectedResult => r.status === "rejected");
    if (failed) setError(failed.reason instanceof ApiError ? failed.reason.message : "Parte da sua evolução não foi atualizada.");
    setLoading(false);

    if (sessions.status === "fulfilled") {
      if (!recentForDetails.length) {
        if (request === latest.current) setData((prev) => ({ ...prev, weeklyDetails: [] }));
        return;
      }
      const details: SessionDetail[] = [];
      // Limita a concorrência para não disparar dezenas de consultas simultâneas no backend.
      for (let offset = 0; offset < recentForDetails.length; offset += 5) {
        const batch = recentForDetails.slice(offset, offset + 5);
        const results = await Promise.allSettled(
          batch.map((item) => api.get<SessionDetail>("/training-sessions/" + item.id)),
        );
        details.push(...results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []));
        if (request !== latest.current) return;
      }
      setData((prev) => ({ ...prev, weeklyDetails: details }));
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function saveMeasure() {
    const [weight, fat, waist] = form.map((v) => (v.trim() ? Number(v.replace(",", ".")) : null));
    if (
      (weight !== null && (!Number.isFinite(weight) || weight <= 0 || weight > 500)) ||
      (fat !== null && (!Number.isFinite(fat) || fat < 0 || fat > 100)) ||
      (waist !== null && (!Number.isFinite(waist) || waist < 0))
    ) return setFormError("Confira os valores informados antes de salvar.");
    if (weight === null && fat === null && waist === null) return setFormError("Informe pelo menos uma medida.");
    setSaving(true);
    setFormError("");
    try {
      await api.post("/users/me/measures", { measuredAt: new Date().toISOString(), weightKg: weight, bodyFatPercent: fat, waistCm: waist, notes: null });
      setModal(false);
      setForm(["", "", ""]);
      await load();
    } catch (reason) {
      setFormError(reason instanceof ApiError ? reason.message : "Não foi possível salvar a medida.");
    } finally {
      setSaving(false);
    }
  }

  const sessions = [...(data.sessions ?? [])].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  const measures = [...(data.measures ?? [])].sort((a, b) => Date.parse(b.measuredAt) - Date.parse(a.measuredAt));
  const times = sessions.map((s) => Date.parse(s.startedAt));
  const week = summarize(times, 7, 1);
  const range = summarize(times, PERIODS[period].buckets, PERIODS[period].days);
  const weeklyAnalytics = summarizeTrainingWeek(data.weeklyDetails || []);
  const maxMuscleSets = Math.max(1, ...weeklyAnalytics.muscles.map((muscle) => muscle.sets));
  const streak = weekStreak(times);
  const mosaic = Array.from({ length: 28 }, (_, i) => countBetween(times, dayStart(27 - i), dayStart(26 - i)) > 0);
  const chosen = METRICS[metric];
  const points = measures.flatMap((m) => {
    const value = m[chosen.key];
    return value == null ? [] : [{ value, at: m.measuredAt }];
  }).slice(0, 8).reverse();
  const change = points.length > 1 ? points[points.length - 1].value - points[0].value : null;
  const signed = (n: number) => (n > 0 ? "+" : "") + n.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

  const message = !times.length
    ? "Seu primeiro treino registrado começa esta história."
    : week.delta !== null && week.delta > 0
      ? `${week.delta} a mais que nos 7 dias anteriores. Ótimo ritmo.`
      : streak > 1
        ? `${streak} semanas seguidas com treino. Mantenha a sequência.`
        : week.current
          ? "Você já treinou nesta semana. Cada sessão conta."
          : "Um treino nesta semana já retoma o seu ritmo.";

  return (
    <AppPage scroll contentStyle={{ gap: 24 }}>
      <View style={styles.progressMasthead}>
        <View style={styles.progressArt}>
          <Ionicons name="trending-up" size={30} color={colors.primary} />
          <View style={styles.progressArtLine} />
        </View>
        <View style={styles.progressMastheadCopy}>
          <Text style={styles.progressEyebrow}>EVOLUÇÃO CONTÍNUA</Text>
          <Text style={styles.progressHeadline}>Seu progresso, sessão após sessão.</Text>
          <Text style={styles.progressSupport}>Acompanhe sua consistência e a força que você está construindo.</Text>
        </View>
      </View>
      {error ? <ErrorNotice message={error} onRetry={load} /> : null}
      {loading ? <LoadingState label="Organizando seu histórico..." /> : (
        <>
          {data.sessions ? (
            <Reveal index={0}>
              <View style={styles.hero}>
                <Text accessibilityRole="header" style={styles.heroHello}>{name ? `${name}, sua semana` : "Sua semana"}</Text>
                <Text style={styles.heroNumber}>
                  {week.current}{week.complete ? "" : "+"} <Text style={styles.heroUnit}>{week.current === 1 ? "treino" : "treinos"}</Text>
                </Text>
                <Text style={styles.heroText}>{message}</Text>
                <View accessible accessibilityLabel={`${mosaic.filter(Boolean).length} dias com treino nos últimos 28`} style={styles.mosaic}>
                  {mosaic.map((on, i) => (
                    <View key={i} style={styles.cell}><View style={[styles.square, on && styles.squareOn, i === 27 && styles.today]} /></View>
                  ))}
                </View>
                <Text style={styles.heroText}>{mosaic.filter(Boolean).length} dias ativos nos últimos 28</Text>
                {times.length ? (
                  <View style={styles.records}>
                    <View style={styles.record}>
                      <Ionicons name="flame" size={22} color={LIME} />
                      <Text style={styles.recordText}>{streak} {streak === 1 ? "semana seguida" : "semanas seguidas"}</Text>
                    </View>
                    <View style={styles.record}>
                      <Ionicons name="trophy" size={22} color={LIME} />
                      <Text style={styles.recordText}>Recorde recente: {bestWeek(times)} em 7 dias</Text>
                    </View>
                  </View>
                ) : null}
              </View>
            </Reveal>
          ) : null}

          <Reveal index={1}>
            <SectionHeading title="Treino muscular · últimos 7 dias" />
            <AppCard style={styles.card}>
              {data.weeklyDetails === null ? (
                <LoadingState label="Calculando suas séries e volume..." />
              ) : data.weeklySessionCount === 0 ? (
                <Empty icon="barbell-outline" title="Sem sessões nesta semana" description="Quando você concluir um treino, o volume e os músculos trabalhados aparecerão aqui." />
              ) : (
                <>
                  <View style={styles.trainingMetrics}>
                    <View style={styles.trainingMetric}>
                      <Text style={styles.trainingMetricValue}>
                        {weeklyAnalytics.volumeKg > 0 ? Math.round(weeklyAnalytics.volumeKg).toLocaleString("pt-BR") : "—"}
                      </Text>
                      <Text style={styles.trainingMetricLabel}>volume (kg)</Text>
                    </View>
                    <View style={styles.trainingMetric}>
                      <Text style={styles.trainingMetricValue}>{weeklyAnalytics.completedSets}</Text>
                      <Text style={styles.trainingMetricLabel}>séries</Text>
                    </View>
                    <View style={styles.trainingMetric}>
                      <Text style={styles.trainingMetricValue}>{data.weeklySessionCount}</Text>
                      <Text style={styles.trainingMetricLabel}>treinos</Text>
                    </View>
                  </View>
                  {weeklyAnalytics.estimatedCalories == null ? null : (
                    <View style={styles.calorieSummary}>
                      <Ionicons name="flame-outline" size={16} color={colors.primary} />
                      <Text style={styles.calorieSummaryText}>
                        {Math.round(weeklyAnalytics.estimatedCalories).toLocaleString("pt-BR")} kcal estimadas em {weeklyAnalytics.calorieSessions} {weeklyAnalytics.calorieSessions === 1 ? "treino" : "treinos"}
                      </Text>
                    </View>
                  )}
                  <View style={styles.muscleSummaryHeading}>
                    <Text style={styles.trainingMetricLabel}>SÉRIES POR GRUPO MUSCULAR</Text>
                    <Text style={styles.trainingMetricLabel}>7 DIAS</Text>
                  </View>
                  {weeklyAnalytics.muscles.length ? (
                    weeklyAnalytics.muscles.slice(0, 7).map((muscle) => (
                      <View key={muscle.name} style={styles.muscleSummaryRow}>
                        <View style={styles.muscleSummaryLabels}>
                          <Text style={styles.muscleSummaryName}>{muscle.name}</Text>
                          <Text style={styles.muscleSummaryCount}>{muscle.sets} {muscle.sets === 1 ? "série" : "séries"}</Text>
                        </View>
                        <View style={styles.muscleTrack}>
                          <View style={[styles.muscleFill, { width: (muscle.sets / maxMuscleSets * 100) + "%" }]} />
                        </View>
                      </View>
                    ))
                  ) : (
                    <Text style={styles.muted}>Os grupos musculares ainda não estão disponíveis no snapshot das sessões. As séries e o volume registrados continuam disponíveis.</Text>
                  )}
                  <Text style={styles.trainingFootnote}>
                    Uma série pode contar para mais de um músculo quando ele atua como auxiliar.
                    {data.weeklyLimited ? " O resumo considera as 20 sessões mais recentes desta semana." : ""}
                    {data.weeklyDetails && data.weeklyDetails.length < Math.min(data.weeklySessionCount, 20) ? " Alguns detalhes de sessão não puderam ser carregados; a soma pode estar parcial." : ""}
                  </Text>
                </>
              )}
            </AppCard>
          </Reveal>

          <Reveal index={2}>
            <SectionHeading title="Atividade" />
            {data.sessions ? (
              <AppCard style={styles.card}>
                <Segmented options={PERIODS.map((p) => p.label)} value={period} onChange={setPeriod} />
                <Text style={styles.value}>{range.current}{range.complete ? "" : "+"} <Text style={styles.muted}>no período</Text></Text>
                {range.delta !== null ? <Text style={styles.muted}>{signed(range.delta)} em relação ao período anterior</Text> : null}
                <ActivityChart key={period} bars={range.bars} days={PERIODS[period].days} />
                {range.complete ? null : <Text style={styles.muted}>Considera apenas as {PAGE_SIZE} sessões mais recentes.</Text>}
              </AppCard>
            ) : <ErrorNotice message="Não foi possível carregar suas sessões." onRetry={load} />}
          </Reveal>

          <Reveal index={3}>
            <SectionHeading title="Medidas corporais" action="Registrar" onAction={() => setModal(true)} />
            {!data.measures ? (
              <ErrorNotice message="Não foi possível consultar suas medidas corporais." onRetry={load} />
            ) : (
              <AppCard style={styles.card}>
                {measures.length ? <Segmented options={METRICS.map((m) => m.label)} value={metric} onChange={setMetric} /> : null}
                {points.length ? (
                  <>
                    <TrendChart key={metric} points={points} unit={chosen.unit} />
                    <Text style={styles.muted}>
                      {change === null ? "Registre mais uma vez para ver a variação." : `${signed(change)} ${chosen.unit === "%" ? "p.p." : chosen.unit} desde ${formatDate(points[0].at)}`}
                    </Text>
                  </>
                ) : (
                  <Empty icon="body-outline" title="Sem registros ainda" description="Anote suas medidas para acompanhar a mudança ao longo do tempo." action="Registrar medida" onAction={() => setModal(true)} />
                )}
                {measures.slice(0, allMeasures ? undefined : 3).map((m) => (
                  <View key={m.id} accessible style={styles.row}>
                    <Text style={styles.muted}>{formatDate(m.measuredAt)}</Text>
                    <Text style={[styles.title, styles.right]}>
                      {METRICS.filter((k) => m[k.key] != null).map((k) => `${m[k.key]!.toLocaleString("pt-BR")} ${k.unit}`).join("   ")}
                    </Text>
                  </View>
                ))}
                {measures.length > 3 ? (
                  <PressableScale onPress={() => setAllMeasures(!allMeasures)} style={styles.more}>
                    <Text style={styles.link}>{allMeasures ? "Ver menos" : "Ver histórico completo"}</Text>
                  </PressableScale>
                ) : null}
              </AppCard>
            )}
          </Reveal>

          <Reveal index={4}>
            <SectionHeading title="Objetivos" />
            {!data.objectives ? (
              <ErrorNotice message="Não foi possível consultar seus objetivos." onRetry={load} />
            ) : data.objectives.length ? (
              <View style={styles.list}>
                {data.objectives.map((o) => {
                  const start = Date.parse(o.startsOn);
                  const end = o.endsOn ? Date.parse(o.endsOn) : NaN;
                  const elapsed = end > start ? Math.round(Math.max(0, Math.min(1, (Date.now() - start) / (end - start))) * 100) : null;
                  return (
                    <AppCard key={o.id} style={styles.card}>
                      <View style={styles.row}>
                        <Ionicons name="flag" size={22} color={colors.primary} />
                        <Text style={[styles.title, styles.flex]}>{o.description || o.type}</Text>
                      </View>
                      <Text style={styles.muted}>{o.category} ({o.status})</Text>
                      {elapsed === null ? null : <View style={styles.track}><View style={[styles.fill, { width: `${elapsed}%` }]} /></View>}
                      <Text style={styles.muted}>
                        {elapsed === null ? `Desde ${formatDate(o.startsOn)}, em andamento` : `${elapsed}% do prazo, até ${formatDate(o.endsOn!)}`}
                      </Text>
                    </AppCard>
                  );
                })}
              </View>
            ) : (
              <AppCard><Empty icon="flag-outline" title="Nenhum objetivo ainda" description="Seus objetivos de treino, nutrição e rotina aparecem aqui." /></AppCard>
            )}
          </Reveal>

          <Reveal index={5}>
            <SectionHeading title="Treinos recentes" />
            {!data.sessions ? null : (
              <AppCard style={styles.card}>
                {sessions.length ? sessions.slice(0, allSessions ? undefined : 6).map((s) => (
                  <Pressable
                    key={s.id}
                    accessibilityRole="button"
                    accessibilityLabel={"Abrir sessão " + (s.workoutName || "de treino") + " de " + formatDate(s.startedAt)}
                    onPress={() => router.push({ pathname: "/(app)/session-history/[id]", params: { id: s.id } })}
                    style={({ pressed }) => [styles.row, pressed && styles.sessionPressed]}
                  >
                    <View style={styles.icon}><Ionicons name="barbell" size={20} color={colors.primary} /></View>
                    <View style={styles.flex}>
                      <Text style={styles.title}>{s.workoutName || "Sessão de treino"}</Text>
                      <Text style={styles.muted}>{s.dayName || "Treinamento"}, {formatDate(s.startedAt)}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={17} color={colors.textSubtle} />
                  </Pressable>
                )) : <Empty icon="barbell-outline" title="Ainda sem sessões" description="Sincronize um treino para ver seu histórico." />}
                {sessions.length > 6 ? (
                  <PressableScale onPress={() => setAllSessions(!allSessions)} style={styles.more}>
                    <Text style={styles.link}>{allSessions ? "Ver menos" : "Ver mais sessões"}</Text>
                  </PressableScale>
                ) : null}
              </AppCard>
            )}
          </Reveal>
        </>
      )}

      <Modal visible={modal} animationType="slide" transparent onRequestClose={() => setModal(false)}>
        <KeyboardAvoidingView behavior="padding" style={styles.backdrop}>
          <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled">
            <Text accessibilityRole="header" style={styles.value}>Registrar medidas</Text>
            <Text style={styles.muted}>Preencha apenas o que deseja registrar.</Text>
            {FIELDS.map((label, i) => (
              <View key={label} style={styles.field}>
                <Text style={styles.title}>{label}</Text>
                <TextInput accessibilityLabel={label} value={form[i]} onChangeText={(text) => setForm((f) => f.map((v, j) => (j === i ? text : v)))} keyboardType="decimal-pad" style={styles.input} />
              </View>
            ))}
            {formError ? <Text accessibilityLiveRegion="polite" style={styles.title}>{formError}</Text> : null}
            <ActionButton title={saving ? "Salvando..." : "Salvar registro"} onPress={saveMeasure} disabled={saving} />
            <PressableScale onPress={() => setModal(false)} style={styles.more}><Text style={styles.link}>Cancelar</Text></PressableScale>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </AppPage>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  progressMasthead: { minHeight: 112, flexDirection: "row", alignItems: "center", gap: 14, padding: 16, borderRadius: 24, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  progressArt: { width: 72, height: 72, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryMuted, overflow: "hidden" },
  progressArtLine: { position: "absolute", width: 72, height: 2, backgroundColor: colors.primary, opacity: 0.38, transform: [{ rotate: "-36deg" }] },
  progressMastheadCopy: { flex: 1, gap: 4 },
  progressEyebrow: { color: colors.primary, fontSize: 9, fontWeight: "900", letterSpacing: 1.6 },
  progressHeadline: { color: colors.text, fontSize: 19, fontWeight: "900", letterSpacing: -0.5 },
  progressSupport: { color: colors.textMuted, fontSize: 11, lineHeight: 16 },
  trainingMetrics: { flexDirection: "row", paddingVertical: 5, borderBottomWidth: 1, borderBottomColor: colors.divider },
  trainingMetric: { flex: 1, gap: 4 },
  trainingMetricValue: { color: colors.text, fontSize: 22, fontWeight: "900", fontVariant: ["tabular-nums"] },
  trainingMetricLabel: { color: colors.textSubtle, fontSize: 9, fontWeight: "900", letterSpacing: 0.8 },
  calorieSummary: { flexDirection: "row", alignItems: "center", gap: 7, paddingVertical: 2 },
  calorieSummaryText: { color: colors.textMuted, fontSize: 11, fontWeight: "700" },
  muscleSummaryHeading: { flexDirection: "row", justifyContent: "space-between", marginTop: 5 },
  muscleSummaryRow: { gap: 6 },
  muscleSummaryLabels: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  muscleSummaryName: { color: colors.text, fontSize: 12, fontWeight: "700" },
  muscleSummaryCount: { color: colors.primary, fontSize: 11, fontWeight: "900" },
  muscleTrack: { height: 8, borderRadius: 5, overflow: "hidden", backgroundColor: colors.primaryMuted },
  muscleFill: { height: "100%", borderRadius: 5, backgroundColor: colors.primary },
  trainingFootnote: { color: colors.textSubtle, fontSize: 9, lineHeight: 14, marginTop: 5 },
  sessionPressed: { opacity: 0.75 },
  hero: { padding: 22, gap: 10, borderRadius: 28, backgroundColor: "#0E1C12", borderWidth: 1, borderColor: "#2C4A33" },
  heroHello: { color: "#FFFFFF", fontSize: 18, fontWeight: "800" },
  heroNumber: { color: LIME, fontSize: 64, fontWeight: "900" },
  heroUnit: { color: "#FFFFFF", fontSize: 20, fontWeight: "700" },
  heroText: { color: "#C9D8CC", fontSize: 14, lineHeight: 20 },
  mosaic: { flexDirection: "row", flexWrap: "wrap", marginTop: 8 },
  cell: { width: `${100 / 7}%`, padding: 3 },
  square: { height: 28, borderRadius: 8, backgroundColor: "#213526" },
  squareOn: { backgroundColor: LIME },
  today: { borderWidth: 2, borderColor: "#FFFFFF" },
  records: { flexDirection: "row", gap: 10, marginTop: 6 },
  record: { flex: 1, gap: 6, padding: 12, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.07)" },
  recordText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  card: { gap: 14 },
  list: { gap: 12 },
  value: { color: colors.text, fontSize: 28, fontWeight: "900" },
  title: { color: colors.text, fontSize: 14, fontWeight: "700" },
  muted: { color: colors.textMuted, fontSize: 13, fontWeight: "500" },
  row: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  flex: { flex: 1 },
  right: { flex: 1, textAlign: "right" },
  icon: { width: 40, height: 40, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryMuted },
  track: { height: 8, borderRadius: 4, overflow: "hidden", backgroundColor: colors.primaryMuted },
  fill: { height: "100%", backgroundColor: colors.primary },
  more: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  link: { color: colors.primary, fontSize: 14, fontWeight: "800" },
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.74)" },
  sheet: { flexGrow: 0, maxHeight: "90%", backgroundColor: colors.backgroundElevated, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
  sheetContent: { padding: 22, paddingBottom: 34, gap: 12 },
  field: { gap: 6 },
  input: { minHeight: 48, borderRadius: 13, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface, color: colors.text, paddingHorizontal: 14, fontSize: 16 },
});