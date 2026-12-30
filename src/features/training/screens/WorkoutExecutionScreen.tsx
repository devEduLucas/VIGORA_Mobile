import { useCallback, useEffect, useState } from "react";
import { Alert, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { useKeepAwake } from "expo-keep-awake";
import { Gesture, GestureDetector, GestureHandlerRootView, ScrollView } from "react-native-gesture-handler";
import Animated, { FadeInDown, SlideInLeft, SlideInRight, ZoomIn } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, ApiError } from "../../../shared/api/apiClient";
import { WorkoutDetail } from "../../../shared/api/models";
import { AppCard, AppPage, EmptyState, ErrorNotice, LoadingState } from "../../../shared/components/app/AppUi";
import type { ThemeColors } from "../../../shared/theme/colors";
import { useTheme, useThemedStyles } from "../../../shared/theme/ThemeProvider";
import { BigButton } from "../session/BigButton";
import { Countdown } from "../session/Countdown";
import { createSessionId, DoneSet, Draft, emptyDraft, nextPending, SessionExercise, setKey, setsOf, toNumber } from "../session/sessionState";
import { buildSessionSyncRequest, queueAndSyncTrainingSession } from "../session/sessionSync";

type Timer = { kind: "rest" | "work"; endsAt: number; total: number };
const startTimer = (kind: Timer["kind"], total: number): Timer => ({ kind, total, endsAt: Date.now() + total * 1000 });

export function WorkoutExecutionScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  useKeepAwake();
  const { id, dayId } = useLocalSearchParams<{ id: string; dayId: string }>();
  const storageKey = "session:" + id + ":" + dayId;

  const [list, setList] = useState<SessionExercise[] | null>(null);
  const [dayName, setDayName] = useState("");
  const [error, setError] = useState("");
  const [storageError, setStorageError] = useState("");
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [input, setInput] = useState<DoneSet>({ load: "", reps: "", seconds: "" });
  const [timer, setTimer] = useState<Timer | null>(null);
  const [direction, setDirection] = useState(1);
  const [showNotes, setShowNotes] = useState(false);
  const [finished, setFinished] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncStatus, setSyncStatus] = useState<"synced" | "pending" | null>(null);

  const load = useCallback(async () => {
    setError("");
    setList(null);
    try {
      const workout = await api.get<WorkoutDetail>("/workouts/" + id);
      const day = workout.days?.find((item) => item.id === dayId);
      if (!day) throw new Error("day");
      const exercises = (day.exercises || []) as SessionExercise[];
      // Falha ao ler o rascunho aborta a abertura, para não sobrescrever o que está salvo.
      const stored = await AsyncStorage.getItem(storageKey);
      const parsed = stored ? JSON.parse(stored) as Partial<Draft> : {};
      const saved: Draft = {
        ...emptyDraft,
        ...parsed,
        done: parsed.done || {},
        notes: parsed.notes || {},
        sessionId: parsed.sessionId || createSessionId(),
        startedAt: parsed.startedAt || new Date().toISOString(),
        exerciseSessionIds: parsed.exerciseSessionIds || {},
        exerciseStartedAt: parsed.exerciseStartedAt || {},
        exerciseFinishedAt: parsed.exerciseFinishedAt || {},
      };
      // IDs são mantidos no rascunho para que retries offline permaneçam idempotentes.
      const exerciseSessionIds = { ...saved.exerciseSessionIds };
      for (const item of exercises) {
        if (!exerciseSessionIds[item.id]) exerciseSessionIds[item.id] = createSessionId();
      }
      // A ficha pode ter mudado desde o rascunho.
      const ex = Math.max(0, Math.min(saved.ex, exercises.length - 1));
      const set = exercises[ex] ? Math.min(saved.set, setsOf(exercises[ex]).length - 1) : 0;
      setDraft({ ...saved, exerciseSessionIds, ex, set });
      setDayName(day.name);
      setList(exercises);
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Não foi possível abrir o treino.");
    }
  }, [id, dayId, storageKey]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!list || finished) return;
    AsyncStorage.setItem(storageKey, JSON.stringify(draft))
      .then(() => setStorageError(""))
      .catch(() => setStorageError("Não foi possível salvar no aparelho. Não feche o app."));
  }, [draft, list, finished, storageKey]);

  const exercise = list?.[draft.ex];
  const sets = exercise ? setsOf(exercise) : [];
  const target = sets[draft.set] || {};
  const timed = !!target.durationSeconds;

  // Preenche com o já registrado, a série anterior ou a meta.
  useEffect(() => {
    if (!exercise) return;
    const known = draft.done[setKey(exercise.id, draft.set)] || draft.done[setKey(exercise.id, draft.set - 1)];
    setInput(known || {
      load: target.targetLoadKg != null ? String(target.targetLoadKg) : "",
      reps: String(target.repsMax || target.repsMin || ""),
      seconds: String(target.durationSeconds || ""),
    });
  }, [exercise?.id, draft.set]);

  function goTo(ex: number, set?: number) {
    if (!list || ex < 0 || ex >= list.length) return;
    const firstPending = setsOf(list[ex]).findIndex((_, i) => !draft.done[setKey(list[ex].id, i)]);
    setDirection(ex >= draft.ex ? 1 : -1);
    setShowNotes(false);
    setDraft((current) => ({ ...current, ex, set: set ?? Math.max(0, firstPending) }));
    Haptics.selectionAsync();
  }

  function completeSet(values: DoneSet = input) {
    if (!list || !exercise) return;
    const now = new Date().toISOString();
    const done = { ...draft.done };
    // Reinsere no fim para o "desfazer" pegar a última registrada.
    const currentKey = setKey(exercise.id, draft.set);
    const previous = done[currentKey];
    delete done[currentKey];
    done[currentKey] = {
      ...values,
      id: previous?.id || createSessionId(),
      completedAt: previous?.completedAt || now,
    };
    const exerciseStartedAt = {
      ...draft.exerciseStartedAt,
      [exercise.id]: draft.exerciseStartedAt[exercise.id] || now,
    };
    const exerciseFinishedAt = { ...draft.exerciseFinishedAt, [exercise.id]: now };
    const next = nextPending(list, done, draft.ex);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setShowNotes(false);
    if (!next) {
      setTimer(null);
      const finalized = { ...draft, done, exerciseStartedAt, exerciseFinishedAt };
      setDraft(finalized);
      finish(done, finalized);
      return;
    }
    setDirection(1);
    setDraft({ ...draft, done, exerciseStartedAt, exerciseFinishedAt, ex: next.ex, set: next.set });
    const rest = target.restSeconds ?? 60;
    setTimer(rest > 0 ? startTimer("rest", rest) : null);
    if (rest > 0) setTimeout(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy), 250);
  }

  function undoLast() {
    const keys = Object.keys(draft.done);
    const last = keys[keys.length - 1];
    if (!list || !last) return;
    const [exerciseId, set] = last.split(":");
    const done = { ...draft.done };
    delete done[last];
    setTimer(null);
    setDraft({ ...draft, done, ex: Math.max(0, list.findIndex((item) => item.id === exerciseId)), set: Number(set) });
  }

  async function finish(done: Draft["done"] = draft.done, draftOverride: Draft = draft) {
    setSaving(true);
    setStorageError("");
    const finishedAt = draftOverride.finishedAt || new Date().toISOString();
    const finalizedDraft = { ...draftOverride, done, finishedAt };
    try {
      // Primeiro persiste o payload local. Se a rede falhar, ele permanece na fila de retry.
      await AsyncStorage.setItem(storageKey, JSON.stringify(finalizedDraft));
      const request = buildSessionSyncRequest({
        workoutId: id,
        dayId,
        exercises: list || [],
        draft: finalizedDraft,
        done,
      });
      if (!request.exercises.length) {
        setStorageError("Registre ao menos uma série antes de salvar o treino.");
        return;
      }
      const synced = await queueAndSyncTrainingSession(request, finishedAt);
      await AsyncStorage.removeItem(storageKey);
      setDraft(finalizedDraft);
      setSyncStatus(synced ? "synced" : "pending");
      setStorageError("");
      setFinished(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      setStorageError("Não foi possível salvar o treino no aparelho. Mantenha esta tela aberta e tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  function confirmFinish() {
    if (!Object.keys(draft.done).length) return router.back();
    Alert.alert("Encerrar treino?", "As séries pendentes não serão registradas.", [
      { text: "Continuar treino", style: "cancel" },
      { text: "Encerrar", onPress: () => finish() },
    ]);
  }

  const swipe = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-40, 40])
    .failOffsetY([-20, 20])
    .onEnd((event) => {
      if (Math.abs(event.translationX) > 80) goTo(draft.ex + (event.translationX < 0 ? 1 : -1));
    });

  if (error || !list) {
    return (
      <AppPage>
        {error ? <ErrorNotice message={error} onRetry={load} /> : <LoadingState label="Preparando seu treino..." />}
        {error ? <BigButton label="Voltar" variant="secondary" onPress={() => router.back()} /> : null}
      </AppPage>
    );
  }

  if (!exercise) {
    return (
      <AppPage>
        <AppCard>
          <EmptyState title="Dia sem exercícios" description="Adicione exercícios na ficha para começar." action="Voltar à ficha" onAction={() => router.back()} />
        </AppCard>
      </AppPage>
    );
  }

  if (finished) {
    const done = Object.values(draft.done);
    const volume = done.reduce((sum, item) => sum + toNumber(item.load) * toNumber(item.reps), 0);
    return (
      <SafeAreaView style={[styles.screen, styles.summary]}>
        <Animated.Text entering={ZoomIn.springify()} style={styles.check} accessibilityElementsHidden importantForAccessibility="no">✓</Animated.Text>
        <Animated.View entering={FadeInDown.delay(120)} style={styles.summaryBody} accessibilityLiveRegion="polite">
          <Text style={styles.name} accessibilityRole="header">Treino concluído</Text>
          <Text style={styles.variation}>{dayName}</Text>
          <Text style={styles.summaryStat}>{done.length} séries</Text>
          <Text style={styles.summaryStat}>{Math.round(volume).toLocaleString("pt-BR")} kg de volume</Text>
          <Text style={styles.variation}>
            {syncStatus === "synced"
              ? "Treino sincronizado com sua evolução."
              : "Treino salvo neste aparelho. A sincronização será retomada quando houver conexão."}
          </Text>
        </Animated.View>
        <BigButton label="Voltar à ficha" onPress={() => router.back()} />
      </SafeAreaView>
    );
  }

  const key = setKey(exercise.id, draft.set);
  const reps = target.repsMin && target.repsMax && target.repsMin !== target.repsMax
    ? target.repsMin + "–" + target.repsMax
    : String(target.repsMax || target.repsMin || "—");
  const total = list.reduce((sum, item) => sum + setsOf(item).length, 0);
  const completed = Object.keys(draft.done).length;
  const following = list[draft.ex + 1]?.exerciseName;

  return (
    <GestureHandlerRootView style={styles.screen}>
      <SafeAreaView style={styles.screen}>
        <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === "ios" ? "padding" : "height"}>
          <View style={styles.header}>
            <Pressable onPress={() => router.back()} style={styles.headerButton} accessibilityRole="button" accessibilityLabel="Sair do treino" accessibilityHint="O progresso fica salvo">
              <Text style={styles.headerIcon}>‹</Text>
            </Pressable>
            <Text style={styles.headerTitle} numberOfLines={1}>{dayName} · {completed}/{total}</Text>
            <Pressable onPress={confirmFinish} disabled={saving} style={styles.headerButton} accessibilityRole="button" accessibilityLabel="Encerrar treino">
              <Text style={styles.headerAction}>Encerrar</Text>
            </Pressable>
          </View>
          <View style={styles.progress} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: total, now: completed }}>
            {list.map((item) => {
              const count = setsOf(item).filter((_, i) => draft.done[setKey(item.id, i)]).length;
              return (
                <View key={item.id} style={styles.segment}>
                  <View style={[styles.segmentFill, { width: `${(count / setsOf(item).length) * 100}%` }]} />
                </View>
              );
            })}
          </View>
          {storageError ? <ErrorNotice message={storageError} /> : null}

          <GestureDetector gesture={swipe}>
            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
              <Animated.View key={exercise.id} entering={(direction > 0 ? SlideInRight : SlideInLeft).duration(220)} style={styles.block}>
                <View>
                  <Text style={styles.eyebrow}>EXERCÍCIO {draft.ex + 1} DE {list.length}</Text>
                  <Text style={styles.name} accessibilityRole="header">{exercise.exerciseName}</Text>
                  <Text style={styles.variation}>{exercise.variationName}</Text>
                </View>

                <View style={styles.chips}>
                  {sets.map((_, i) => {
                    const isDone = !!draft.done[setKey(exercise.id, i)];
                    const current = i === draft.set;
                    return (
                      <Pressable
                        key={i}
                        onPress={() => goTo(draft.ex, i)}
                        style={[styles.chip, isDone && styles.chipDone, current && styles.chipCurrent]}
                        accessibilityRole="button"
                        accessibilityLabel={"Série " + (i + 1) + (isDone ? ", concluída" : ", pendente")}
                        accessibilityState={{ selected: current }}
                      >
                        <Text style={[styles.chipText, (current || isDone) && styles.chipTextActive]}>{isDone ? "✓" : i + 1}</Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Animated.View key={key} entering={ZoomIn.duration(180)} style={styles.hero} accessible accessibilityLabel={"Série " + (draft.set + 1) + " de " + sets.length + ". Meta: " + (timed ? target.durationSeconds + " segundos" : reps + " repetições")}>
                  <Text style={styles.heroLabel}>SÉRIE {draft.set + 1} DE {sets.length}</Text>
                  <Text style={styles.heroValue} adjustsFontSizeToFit numberOfLines={1}>{timed ? target.durationSeconds + "s" : reps}</Text>
                  <Text style={styles.heroUnit}>{timed ? "de execução" : "repetições"}</Text>
                </Animated.View>
              </Animated.View>

              <Stepper label="Carga" unit="kg" step={2.5} value={input.load} onChange={(value) => setInput((v) => ({ ...v, load: value }))} />
              {timed ? (
                <Stepper label="Tempo" unit="s" step={5} value={input.seconds} onChange={(value) => setInput((v) => ({ ...v, seconds: value }))} />
              ) : (
                <Stepper label="Repetições" unit="reps" step={1} value={input.reps} onChange={(value) => setInput((v) => ({ ...v, reps: value }))} />
              )}

              <BigButton variant="secondary" label={showNotes ? "Ocultar observações" : draft.notes[exercise.id] ? "Editar observação" : "Adicionar observação"} onPress={() => setShowNotes(!showNotes)} />
              {showNotes ? (
                <TextInput
                  value={draft.notes[exercise.id] || ""}
                  onChangeText={(text) => setDraft((current) => ({ ...current, notes: { ...current.notes, [exercise.id]: text } }))}
                  placeholder="Ex.: ajustar o banco"
                  placeholderTextColor={colors.placeholder}
                  style={styles.notes}
                  multiline
                  maxLength={800}
                  accessibilityLabel="Observações do exercício"
                />
              ) : null}
            </ScrollView>
          </GestureDetector>

          <View style={styles.footer}>
            <Text style={styles.following} numberOfLines={1}>{following ? "A seguir: " + following : "Último exercício"}</Text>
            <View style={styles.footerRow}>
              <BigButton variant="secondary" label="‹" accessibilityLabel="Exercício anterior" disabled={draft.ex === 0} onPress={() => goTo(draft.ex - 1)} style={styles.arrow} />
              <BigButton
                style={styles.grow}
                disabled={saving}
                label={timed ? "Iniciar série" : draft.done[key] ? "Atualizar série" : "Concluir série"}
                hint={timed ? "Inicia o cronômetro" : "Registra a série e inicia o descanso"}
                onPress={timed ? () => setTimer(startTimer("work", toNumber(input.seconds) || target.durationSeconds || 30)) : () => completeSet()}
              />
              <BigButton variant="secondary" label="›" accessibilityLabel="Próximo exercício" disabled={draft.ex === list.length - 1} onPress={() => goTo(draft.ex + 1)} style={styles.arrow} />
            </View>
          </View>
        </KeyboardAvoidingView>

        {timer?.kind === "work" ? (
          <Countdown key="work" title="EXECUTANDO" next={exercise.exerciseName} endsAt={timer.endsAt} totalSeconds={timer.total} onDone={() => completeSet()}>
            <BigButton label="Concluir agora" onPress={() => {
              const spent = String(Math.max(1, timer.total - Math.ceil((timer.endsAt - Date.now()) / 1000)));
              setTimer(null);
              completeSet({ ...input, seconds: spent });
            }} hint="Registra o tempo feito" />
            <BigButton variant="secondary" label="Cancelar" onPress={() => setTimer(null)} />
          </Countdown>
        ) : null}

        {timer?.kind === "rest" ? (
          <Countdown
            key="rest"
            title="DESCANSO"
            next={"Próximo: " + exercise.exerciseName + "\nSérie " + (draft.set + 1) + " de " + sets.length + " · " + (timed ? target.durationSeconds + " s" : reps + " reps") + (input.load ? " · " + input.load + " kg" : "")}
            endsAt={timer.endsAt}
            totalSeconds={timer.total}
            onDone={() => setTimer(null)}
          >
            <View style={styles.footerRow}>
              <BigButton variant="secondary" label="−15 s" accessibilityLabel="Menos 15 segundos" style={styles.grow} onPress={() => setTimer({ ...timer, endsAt: timer.endsAt - 15000 })} />
              <BigButton variant="secondary" label="+15 s" accessibilityLabel="Mais 15 segundos" style={styles.grow} onPress={() => setTimer({ ...timer, endsAt: timer.endsAt + 15000, total: timer.total + 15 })} />
            </View>
            <BigButton label="Pular descanso" onPress={() => setTimer(null)} />
            <BigButton variant="secondary" label="Desfazer última série" onPress={undoLast} />
          </Countdown>
        ) : null}
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}

function Stepper({ label, unit, step, value, onChange }: { label: string; unit: string; step: number; value: string; onChange: (value: string) => void }) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  function add(delta: number) {
    onChange(String(Math.max(0, toNumber(value) + delta)));
    Haptics.selectionAsync();
  }
  return (
    <View style={styles.stepper}>
      <BigButton variant="secondary" label="−" accessibilityLabel={"Diminuir " + label} onPress={() => add(-step)} style={styles.arrow} />
      <View style={styles.stepperCenter}>
        <TextInput
          value={value}
          onChangeText={onChange}
          keyboardType="decimal-pad"
          selectTextOnFocus
          placeholder="0"
          placeholderTextColor={colors.placeholder}
          style={styles.stepperValue}
          accessibilityLabel={label + " em " + unit}
        />
        <Text style={styles.stepperLabel}>{label.toUpperCase()} ({unit})</Text>
      </View>
      <BigButton variant="secondary" label="+" accessibilityLabel={"Aumentar " + label} onPress={() => add(step)} style={styles.arrow} />
    </View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.backgroundElevated },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 8 },
  headerButton: { minWidth: 56, minHeight: 56, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 },
  headerIcon: { color: colors.text, fontSize: 32 },
  headerTitle: { flex: 1, color: colors.textMuted, fontSize: 14, fontWeight: "800", textAlign: "center" },
  headerAction: { color: colors.primary, fontSize: 14, fontWeight: "900" },
  progress: { flexDirection: "row", gap: 4, paddingHorizontal: 16 },
  segment: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.surfaceRaised, overflow: "hidden" },
  segmentFill: { height: 6, backgroundColor: colors.primary },
  content: { padding: 16, gap: 14 },
  block: { gap: 14 },
  eyebrow: { color: colors.primary, fontSize: 12, fontWeight: "900", letterSpacing: 1.6 },
  name: { color: colors.text, fontSize: 30, fontWeight: "900", marginTop: 4 },
  variation: { color: colors.textMuted, fontSize: 15, marginTop: 2 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { width: 52, height: 52, borderRadius: 16, borderWidth: 1, borderColor: colors.borderStrong, alignItems: "center", justifyContent: "center" },
  chipDone: { backgroundColor: colors.primaryMuted },
  chipCurrent: { borderWidth: 3, borderColor: colors.primary },
  chipText: { color: colors.textMuted, fontSize: 18, fontWeight: "900" },
  chipTextActive: { color: colors.primary },
  hero: { alignItems: "center", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: 24, padding: 14 },
  heroLabel: { color: colors.primary, fontSize: 18, fontWeight: "900", letterSpacing: 1 },
  heroValue: { color: colors.text, fontSize: 80, fontWeight: "900" },
  heroUnit: { color: colors.textMuted, fontSize: 15, fontWeight: "800" },
  stepper: { flexDirection: "row", alignItems: "center", gap: 12 },
  stepperCenter: { flex: 1, alignItems: "center" },
  stepperValue: { color: colors.text, fontSize: 32, fontWeight: "900", textAlign: "center", alignSelf: "stretch", minHeight: 56, padding: 0 },
  stepperLabel: { color: colors.textMuted, fontSize: 12, fontWeight: "800" },
  notes: { minHeight: 90, borderRadius: 14, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface, color: colors.text, padding: 14, fontSize: 15, textAlignVertical: "top" },
  footer: { padding: 16, gap: 10, borderTopWidth: 1, borderTopColor: colors.border },
  following: { color: colors.textMuted, fontSize: 14, fontWeight: "800", textAlign: "center" },
  footerRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  arrow: { width: 64 },
  grow: { flex: 1 },
  summary: { padding: 24, justifyContent: "center", gap: 24 },
  summaryBody: { alignItems: "center", gap: 10 },
  summaryStat: { color: colors.text, fontSize: 24, fontWeight: "900" },
  check: { color: colors.primary, fontSize: 96, fontWeight: "900", textAlign: "center" },
});
