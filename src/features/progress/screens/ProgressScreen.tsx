import { useCallback, useEffect, useRef, useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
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
import { api, ApiError, toQuery } from "../../../shared/api/apiClient";
import { ApiPage, BodyMeasure, SessionSummary, UserObjective } from "../../../shared/api/models";
import { colors } from "../../../shared/theme/colors";
import { formatDate } from "../../../shared/utils/format";

export function ProgressScreen() {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [measures, setMeasures] = useState<BodyMeasure[]>([]);
  const [objectives, setObjectives] = useState<UserObjective[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sessionsUnavailable, setSessionsUnavailable] = useState(false);
  const [measuresUnavailable, setMeasuresUnavailable] = useState(false);
  const [objectivesUnavailable, setObjectivesUnavailable] = useState(false);
  const [measureModal, setMeasureModal] = useState(false);
  const [weight, setWeight] = useState("");
  const [bodyFat, setBodyFat] = useState("");
  const [waist, setWaist] = useState("");
  const [saving, setSaving] = useState(false);
  const loadSequence = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++loadSequence.current;
    setLoading(true);
    setError("");

    try {
      const results = await Promise.allSettled([
        api.get<ApiPage<SessionSummary>>("/training-sessions" + toQuery({ page: 0, size: 30 })),
        api.get<ApiPage<BodyMeasure>>("/users/me/measures" + toQuery({ page: 0, size: 30 })),
        api.get<UserObjective[]>("/users/me/objectives"),
      ]);

      if (requestId !== loadSequence.current) return;

      setSessionsUnavailable(results[0].status === "rejected");
      setSessions(results[0].status === "fulfilled" ? results[0].value.content || [] : []);
      setMeasuresUnavailable(results[1].status === "rejected");
      setMeasures(results[1].status === "fulfilled" ? results[1].value.content || [] : []);
      setObjectivesUnavailable(results[2].status === "rejected");
      setObjectives(results[2].status === "fulfilled" ? results[2].value : []);

      if (results.every((result) => result.status === "rejected")) {
        const reason = results[0].status === "rejected" ? results[0].reason : null;
        setError(reason instanceof ApiError ? reason.message : "Não foi possível carregar sua evolução.");
      }
    } catch (reason) {
      if (requestId === loadSequence.current) {
        setError(reason instanceof ApiError ? reason.message : "Não foi possível atualizar sua evolução.");
      }
    } finally {
      if (requestId === loadSequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function saveMeasure() {
    const weightValue = weight.trim() ? Number(weight.replace(",", ".")) : null;
    const fatValue = bodyFat.trim() ? Number(bodyFat.replace(",", ".")) : null;
    const waistValue = waist.trim() ? Number(waist.replace(",", ".")) : null;

    if (
      (weightValue !== null && (!Number.isFinite(weightValue) || weightValue <= 0 || weightValue > 500)) ||
      (fatValue !== null && (!Number.isFinite(fatValue) || fatValue < 0 || fatValue > 100)) ||
      (waistValue !== null && (!Number.isFinite(waistValue) || waistValue < 0))
    ) {
      setError("Confira os valores informados antes de salvar.");
      return;
    }

    if (weightValue === null && fatValue === null && waistValue === null) {
      setError("Informe pelo menos uma medida.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      await api.post("/users/me/measures", {
        measuredAt: new Date().toISOString(),
        weightKg: weightValue,
        bodyFatPercent: fatValue,
        waistCm: waistValue,
        notes: null,
      });
      setMeasureModal(false);
      setWeight("");
      setBodyFat("");
      setWaist("");
      await load();
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Não foi possível salvar a medida.");
    } finally {
      setSaving(false);
    }
  }

  const lastSevenDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    date.setHours(0, 0, 0, 0);
    const next = new Date(date);
    next.setDate(next.getDate() + 1);
    const count = sessions.filter((session) => {
      const created = new Date(session.startedAt).getTime();
      return created >= date.getTime() && created < next.getTime();
    }).length;
    return {
      label: date.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "").slice(0, 3),
      count,
    };
  });
  const maxCount = Math.max(1, ...lastSevenDays.map((day) => day.count));
  const latestMeasure = measures[0];

  return (
    <AppPage
      contentStyle={{ gap: 20 }}
      stickyHeader={
        <ScreenEntrance>
          <TopBar />
          <PageHeading
            eyebrow="SEU CAMINHO, SEUS RESULTADOS"
            title="Evolução"
            description="Acompanhe o que você vem construindo, sem comparações."
            right={<Text style={styles.titleMark}>↗</Text>}
          />
        </ScreenEntrance>
      }
    >
      {error ? <ErrorNotice message={error} onRetry={load} /> : null}

      {loading ? <LoadingState label="Organizando seu histórico..." /> : (
        <>
          <View>
            <SectionHeading title="Consistência semanal" />
            <AppCard style={styles.weekCard}>
              <View style={styles.weekTop}>
                <View>
                  <Text style={styles.cardEyebrow}>SESSÕES NESTES 7 DIAS</Text>
                  <Text style={styles.weekValue}>{lastSevenDays.reduce((sum, day) => sum + day.count, 0)}</Text>
                  <Text style={styles.weekCaption}>treinos registrados no período</Text>
                </View>
                <View style={styles.weekBadge}><Text style={styles.weekGlyph}>✦</Text></View>
              </View>
              {sessionsUnavailable ? <Text style={styles.emptyCaption}>Não foi possível consultar as sessões deste período.</Text> : <View style={styles.barChart}>
                {lastSevenDays.map((day, index) => (
                  <View key={index} style={styles.barColumn}>
                    <Text style={styles.barValue}>{day.count || ""}</Text>
                    <View style={styles.barTrack}>
                      <View style={[styles.barFill, { height: day.count ? Math.max(12, (day.count / maxCount) * 72) : 4 }]} />
                    </View>
                    <Text style={styles.barLabel}>{day.label}</Text>
                  </View>
                ))}
              </View>}
              {!sessionsUnavailable && sessions.length === 0 ? (
                <Text style={styles.emptyCaption}>Quando você sincronizar seus primeiros treinos, eles aparecerão aqui.</Text>
              ) : null}
            </AppCard>
          </View>

          <View>
            <SectionHeading title="Medidas corporais" action="Registrar +" onAction={() => setMeasureModal(true)} />
            {measuresUnavailable ? (
              <ErrorNotice message="Não foi possível consultar suas medidas corporais." onRetry={load} />
            ) : measures.length ? (
              <AppCard style={styles.measureCard}>
                <View style={styles.measureFeatured}>
                  <View>
                    <Text style={styles.cardEyebrow}>ÚLTIMO REGISTRO DE PESO</Text>
                    <Text style={styles.measureValue}>
                      {latestMeasure?.weightKg !== null && latestMeasure?.weightKg !== undefined
                        ? latestMeasure.weightKg.toLocaleString("pt-BR") + " kg"
                        : "Não informado"}
                    </Text>
                    <Text style={styles.measureDate}>Atualizado em {formatDate(latestMeasure?.measuredAt)}</Text>
                  </View>
                  <View style={styles.measureIcon}><Text style={styles.measureGlyph}>◎</Text></View>
                </View>
                <View style={styles.measureList}>
                  {measures.slice(0, 5).map((measure) => (
                    <View key={measure.id} style={styles.measureRow}>
                      <Text style={styles.measureRowDate}>{formatDate(measure.measuredAt)}</Text>
                      <Text style={styles.measureRowValue}>
                        {measure.weightKg !== null ? measure.weightKg + " kg" : "—"}
                      </Text>
                      <Text style={styles.measureRowSecondary}>
                        {measure.bodyFatPercent !== null ? measure.bodyFatPercent + "% gordura" : measure.waistCm !== null ? measure.waistCm + " cm cintura" : "Registro"}
                      </Text>
                    </View>
                  ))}
                </View>
              </AppCard>
            ) : (
              <AppCard>
                <EmptyState
                  title="Seu histórico começa com um registro"
                  description="Adicione medidas que você deseja acompanhar. Só você verá essas informações."
                  action="Registrar medida"
                  onAction={() => setMeasureModal(true)}
                />
              </AppCard>
            )}
          </View>

          <View>
            <SectionHeading title="Objetivos" />
            {objectivesUnavailable ? (
              <ErrorNotice message="Não foi possível consultar seus objetivos." onRetry={load} />
            ) : objectives.length ? (
              <View style={{ gap: 9 }}>
                {objectives.map((objective) => (
                  <AppCard key={objective.id} style={styles.objectiveCard}>
                    <View style={styles.objectiveTop}>
                      <Text style={styles.objectiveCategory}>{objective.category}</Text>
                      <Text style={styles.objectiveStatus}>{objective.status}</Text>
                    </View>
                    <Text style={styles.objectiveTitle}>{objective.description || objective.type}</Text>
                    <Text style={styles.objectiveDates}>
                      {formatDate(objective.startsOn)}{objective.endsOn ? " – " + formatDate(objective.endsOn) : " · Em andamento"}
                    </Text>
                  </AppCard>
                ))}
              </View>
            ) : (
              <AppCard>
                <EmptyState
                  title="Defina o que significa evoluir para você"
                  description="Seus objetivos de treino, nutrição e rotina aparecerão nesta área."
                />
              </AppCard>
            )}
          </View>

          <View>
            <SectionHeading title="Treinos recentes" />
            {sessionsUnavailable ? (
              <ErrorNotice message="Não foi possível carregar o histórico de sessões." onRetry={load} />
            ) : sessions.length ? (
              <View style={{ gap: 9 }}>
                {sessions.slice(0, 6).map((session) => (
                  <AppCard key={session.id} style={styles.sessionCard}>
                    <View style={styles.sessionIcon}><Text style={styles.sessionGlyph}>✣</Text></View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.sessionTitle}>{session.workoutName || "Sessão de treino"}</Text>
                      <Text style={styles.sessionMeta}>{session.dayName || "Treinamento"} · {formatDate(session.startedAt)}</Text>
                    </View>
                    <Text style={styles.sessionStatus}>{session.status}</Text>
                  </AppCard>
                ))}
              </View>
            ) : (
              <AppCard>
                <EmptyState title="Ainda sem sessões" description="Quando suas sessões forem sincronizadas, seu histórico ficará disponível aqui." />
              </AppCard>
            )}
          </View>
        </>
      )}

      <Modal visible={measureModal} animationType="slide" transparent onRequestClose={() => setMeasureModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalEyebrow}>ACOMPANHAMENTO PESSOAL</Text>
            <Text style={styles.modalTitle}>Registrar medidas</Text>
            <Text style={styles.modalDescription}>Preencha apenas os campos que deseja registrar.</Text>
            <TextInput value={weight} onChangeText={setWeight} keyboardType="decimal-pad" placeholder="Peso em kg" placeholderTextColor={colors.placeholder} style={styles.modalInput} />
            <TextInput value={bodyFat} onChangeText={setBodyFat} keyboardType="decimal-pad" placeholder="Percentual de gordura (opcional)" placeholderTextColor={colors.placeholder} style={styles.modalInput} />
            <TextInput value={waist} onChangeText={setWaist} keyboardType="decimal-pad" placeholder="Circunferência da cintura em cm (opcional)" placeholderTextColor={colors.placeholder} style={styles.modalInput} />
            <ActionButton title={saving ? "Salvando..." : "Salvar registro"} onPress={saveMeasure} disabled={saving} />
            <Pressable onPress={() => setMeasureModal(false)} style={styles.cancelButton}><Text style={styles.cancelText}>Cancelar</Text></Pressable>
          </View>
        </View>
      </Modal>
    </AppPage>
  );
}

const styles = StyleSheet.create({
  titleMark: { color: colors.primary, fontSize: 31, fontWeight: "900" },
  weekCard: { gap: 15 },
  weekTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  cardEyebrow: { color: colors.textSubtle, fontSize: 8, fontWeight: "900", letterSpacing: 1.2 },
  weekValue: { color: colors.text, fontSize: 30, fontWeight: "900", marginTop: 4 },
  weekCaption: { color: colors.textMuted, fontSize: 9 },
  weekBadge: { width: 43, height: 43, borderRadius: 15, backgroundColor: colors.primaryMuted, justifyContent: "center", alignItems: "center" },
  weekGlyph: { color: colors.primary, fontSize: 22 },
  barChart: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", height: 110, paddingTop: 4 },
  barColumn: { flex: 1, alignItems: "center", justifyContent: "flex-end", gap: 5 },
  barValue: { height: 12, color: colors.primary, fontSize: 8, fontWeight: "900" },
  barTrack: { width: 17, height: 74, borderRadius: 9, backgroundColor: "#26372B", justifyContent: "flex-end", overflow: "hidden" },
  barFill: { width: 17, borderRadius: 9, backgroundColor: colors.primary },
  barLabel: { color: colors.textSubtle, fontSize: 8, textTransform: "capitalize" },
  emptyCaption: { color: colors.textSubtle, fontSize: 9, textAlign: "center", lineHeight: 14 },
  measureCard: { gap: 13 },
  measureFeatured: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  measureValue: { color: colors.text, fontSize: 25, fontWeight: "900", marginTop: 6 },
  measureDate: { color: colors.textSubtle, fontSize: 9, marginTop: 3 },
  measureIcon: { width: 43, height: 43, borderRadius: 15, backgroundColor: colors.primaryMuted, justifyContent: "center", alignItems: "center" },
  measureGlyph: { color: colors.primary, fontSize: 24 },
  measureList: { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 9, gap: 8 },
  measureRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  measureRowDate: { color: colors.textMuted, fontSize: 9, width: 60 },
  measureRowValue: { color: colors.text, fontSize: 10, fontWeight: "900", width: 70 },
  measureRowSecondary: { color: colors.textSubtle, fontSize: 8, flex: 1, textAlign: "right" },
  objectiveCard: { paddingVertical: 13, gap: 7 },
  objectiveTop: { flexDirection: "row", justifyContent: "space-between" },
  objectiveCategory: { color: colors.primary, fontSize: 8, fontWeight: "900", letterSpacing: 1 },
  objectiveStatus: { color: colors.textSubtle, fontSize: 8, fontWeight: "900" },
  objectiveTitle: { color: colors.text, fontSize: 12, fontWeight: "800" },
  objectiveDates: { color: colors.textSubtle, fontSize: 8 },
  sessionCard: { flexDirection: "row", alignItems: "center", gap: 10, padding: 13 },
  sessionIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: colors.primaryMuted, justifyContent: "center", alignItems: "center" },
  sessionGlyph: { color: colors.primary, fontSize: 17 },
  sessionTitle: { color: colors.text, fontSize: 11, fontWeight: "800" },
  sessionMeta: { color: colors.textSubtle, fontSize: 8, marginTop: 3 },
  sessionStatus: { color: colors.primary, fontSize: 8, fontWeight: "900" },
  modalBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.74)" },
  modalCard: { backgroundColor: colors.backgroundElevated, borderTopLeftRadius: 27, borderTopRightRadius: 27, borderWidth: 1, borderColor: colors.border, padding: 21, paddingBottom: 30, gap: 12 },
  modalHandle: { width: 42, height: 4, borderRadius: 4, backgroundColor: colors.borderStrong, alignSelf: "center", marginBottom: 5 },
  modalEyebrow: { color: colors.primary, fontSize: 8, fontWeight: "900", letterSpacing: 1.5 },
  modalTitle: { color: colors.text, fontSize: 22, fontWeight: "900" },
  modalDescription: { color: colors.textMuted, fontSize: 10, lineHeight: 16 },
  modalInput: { minHeight: 48, borderRadius: 13, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface, color: colors.text, paddingHorizontal: 13, fontSize: 11 },
  cancelButton: { alignItems: "center", paddingVertical: 8 },
  cancelText: { color: colors.textSubtle, fontSize: 11, fontWeight: "800" },
});
