import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import {
  Modal,
  Pressable,
  ScrollView,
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
  MetricBar,
  SectionHeading,
} from "../../../shared/components/app/AppUi";
import { api, ApiError, toQuery } from "../../../shared/api/apiClient";
import {
  ApiPage,
  MealSummary,
  NutritionDailySummary,
  NutritionGoal,
} from "../../../shared/api/models";
import type { ThemeColors } from "../../../shared/theme/colors";
import { useTheme, useThemedStyles } from "../../../shared/theme/ThemeProvider";
import { NutritionAiMealModal } from "../components/NutritionAiMealModal";
import { formatDate, todayLocalDate } from "../../../shared/utils/format";

const WEEKLY_TARGET_NOTE = "VIGORA_WEEKLY_KCAL=";

const MEAL_TYPES = [
  { label: "Café da manhã", shortLabel: "Café", value: "CAFE_MANHA", icon: "cafe-outline" },
  { label: "Lanche da manhã", shortLabel: "Lanche", value: "LANCHE_MANHA", icon: "nutrition-outline" },
  { label: "Almoço", shortLabel: "Almoço", value: "ALMOCO", icon: "restaurant-outline" },
  { label: "Lanche da tarde", shortLabel: "Tarde", value: "LANCHE_TARDE", icon: "cafe-outline" },
  { label: "Jantar", shortLabel: "Jantar", value: "JANTAR", icon: "restaurant-outline" },
  { label: "Ceia", shortLabel: "Ceia", value: "CEIA", icon: "moon-outline" },
] as const;

type MealTypeValue = (typeof MEAL_TYPES)[number]["value"];

function formatKcal(value: number | null | undefined): string {
  const safeValue = typeof value === "number" && Number.isFinite(value) ? value : 0;
  return Math.round(safeValue).toLocaleString("pt-BR");
}

function parseAmount(value: string): number {
  const amount = Number(value.trim().replace(",", "."));
  return Number.isFinite(amount) ? amount : 0;
}

function optionalGoalValue(value: string, label: string): number | null {
  if (!value.trim()) return null;
  const parsed = parseAmount(value);
  if (parsed <= 0) {
    throw new Error(`Informe um valor válido para ${label} ou deixe o campo vazio.`);
  }
  return parsed;
}

function getWeeklyTarget(goal?: NutritionGoal | null): number {
  if (!goal) return 0;

  const savedTarget = goal.notes?.match(/VIGORA_WEEKLY_KCAL=(\d+(?:[.,]\d+)?)/);
  if (savedTarget?.[1]) {
    const parsed = Number(savedTarget[1].replace(",", "."));
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }

  // Backward compatibility: older goals stored only a daily calorie target.
  return (goal.caloriesKcal || 0) * 7;
}

function getWeekDates(dateValue: string): string[] {
  const [year, month, day] = dateValue.split("-").map(Number);
  const current = new Date(Date.UTC(year, month - 1, day));
  const mondayOffset = (current.getUTCDay() + 6) % 7;
  current.setUTCDate(current.getUTCDate() - mondayOffset);

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(current);
    date.setUTCDate(current.getUTCDate() + index);
    return date.toISOString().slice(0, 10);
  });
}

function dateInTimeZone(value: string, timeZone: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const part = (type: string) => parts.find((entry) => entry.type === type)?.value || "";
    return `${part("year")}-${part("month")}-${part("day")}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function formatDateKey(dateValue: string): string {
  const [year, month, day] = dateValue.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
  });
}

function formatWeekRange(dates: string[]): string {
  if (dates.length < 7) return "Semana atual";
  return `${formatDateKey(dates[0])} — ${formatDateKey(dates[6])}`;
}

export function NutritionScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const [summary, setSummary] = useState<NutritionDailySummary | null>(null);
  const [meals, setMeals] = useState<MealSummary[]>([]);
  const [weeklyCalories, setWeeklyCalories] = useState(0);
  const [weekDates, setWeekDates] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dailyUnavailable, setDailyUnavailable] = useState(false);
  const [weeklyUnavailable, setWeeklyUnavailable] = useState(false);
  const [mealsUnavailable, setMealsUnavailable] = useState(false);

  const [nutritionAiModal, setNutritionAiModal] = useState(false);
  const [nutritionAiMealType, setNutritionAiMealType] = useState<MealTypeValue>("ALMOCO");
  const [goalModal, setGoalModal] = useState(false);

  const [calorieTarget, setCalorieTarget] = useState("");
  const [proteinTarget, setProteinTarget] = useState("");
  const [carbTarget, setCarbTarget] = useState("");
  const [fatTarget, setFatTarget] = useState("");
  const [fiberTarget, setFiberTarget] = useState("");
  const [goalFormError, setGoalFormError] = useState("");
  const [savingGoal, setSavingGoal] = useState(false);

  const loadSequence = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++loadSequence.current;
    setLoading(true);
    setError("");

    try {
      const [dailyResult, mealResult] = await Promise.allSettled([
        api.get<NutritionDailySummary>("/nutrition/summary/daily"),
        api.get<ApiPage<MealSummary>>(
          "/nutrition/meals" + toQuery({ page: 0, size: 100 })
        ),
      ]);

      if (requestId !== loadSequence.current) return;

      setDailyUnavailable(dailyResult.status === "rejected");
      setMealsUnavailable(mealResult.status === "rejected");

      if (dailyResult.status === "fulfilled") {
        const today = dailyResult.value;
        setSummary(today);

        const dates = getWeekDates(today.date);
        setWeekDates(dates);

        const otherDays = dates.filter((date) => date !== today.date);
        const weekResults = await Promise.allSettled(
          otherDays.map((date) =>
            api.get<NutritionDailySummary>(
              "/nutrition/summary/daily" + toQuery({ date })
            )
          )
        );

        if (requestId !== loadSequence.current) return;

        const completeWeek = weekResults.every((result) => result.status === "fulfilled");
        setWeeklyUnavailable(!completeWeek);

        if (completeWeek) {
          const total = [
            today,
            ...weekResults.map((result) =>
              result.status === "fulfilled" ? result.value : null
            ),
          ].reduce((sum, day) => sum + (day?.caloriesKcal || 0), 0);
          setWeeklyCalories(total);
        }

        if (mealResult.status === "fulfilled") {
          setMeals(
            (mealResult.value.content || []).filter(
              (meal) => dateInTimeZone(meal.consumedAt, today.timeZone) === today.date
            )
          );
        } else {
          setMeals([]);
        }

        if (!completeWeek) {
          setError("Não foi possível completar o resumo da semana. Tente atualizar.");
        }
      } else {
        setSummary(null);
        setWeekDates([]);
        setWeeklyUnavailable(true);
        setMeals([]);
        const reason = dailyResult.reason;
        setError(
          reason instanceof ApiError
            ? reason.message
            : "Não foi possível carregar seu diário nutricional."
        );
      }

      if (mealResult.status === "rejected" && dailyResult.status === "fulfilled") {
        setError("O resumo carregou, mas não foi possível consultar suas refeições.");
      }
    } catch (reason) {
      if (requestId === loadSequence.current) {
        setError(
          reason instanceof ApiError
            ? reason.message
            : "Não foi possível atualizar seu diário."
        );
      }
    } finally {
      if (requestId === loadSequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const goal = summary?.goal || null;
  const calories = summary?.caloriesKcal || 0;
  const weeklyTarget = getWeeklyTarget(goal);
  const dailyTarget = goal?.caloriesKcal || (weeklyTarget > 0 ? weeklyTarget / 7 : 0);
  const dailyProgress = dailyTarget > 0
    ? Math.min(100, (calories / dailyTarget) * 100)
    : 0;

  const todayMeals = useMemo(() => meals, [meals]);

  function openNutritionAiModal(type: MealTypeValue = "ALMOCO") {
    setNutritionAiMealType(type);
    setNutritionAiModal(true);
  }

  function openGoalModal() {
    setCalorieTarget(weeklyTarget > 0 ? String(Math.round(weeklyTarget)) : "");
    setProteinTarget(goal?.proteinGrams ? String(goal.proteinGrams) : "");
    setCarbTarget(goal?.carbohydrateGrams ? String(goal.carbohydrateGrams) : "");
    setFatTarget(goal?.fatGrams ? String(goal.fatGrams) : "");
    setFiberTarget(goal?.fiberGrams ? String(goal.fiberGrams) : "");
    setGoalFormError("");
    setGoalModal(true);
  }

  async function createGoal() {
    const weeklyCaloriesValue = parseAmount(calorieTarget);
    if (weeklyCaloriesValue <= 0) {
      setGoalFormError("Informe uma meta semanal de calorias maior que zero.");
      return;
    }

    let protein: number | null;
    let carbs: number | null;
    let fat: number | null;
    let fiber: number | null;

    try {
      protein = optionalGoalValue(proteinTarget, "proteínas");
      carbs = optionalGoalValue(carbTarget, "carboidratos");
      fat = optionalGoalValue(fatTarget, "gorduras");
      fiber = optionalGoalValue(fiberTarget, "fibras");
    } catch (reason) {
      setGoalFormError(
        reason instanceof Error ? reason.message : "Revise os valores das metas."
      );
      return;
    }

    const weeklyCalories = Math.round(weeklyCaloriesValue * 100) / 100;
    const dailyCalories = Math.round((weeklyCalories / 7) * 100) / 100;
    const request = {
      caloriesKcal: dailyCalories,
      proteinGrams: protein,
      carbohydrateGrams: carbs,
      fatGrams: fat,
      fiberGrams: fiber,
      startsOn: goal?.startsOn || todayLocalDate(),
      endsOn: goal?.endsOn || null,
      source: "USUARIO",
      notes: WEEKLY_TARGET_NOTE + weeklyCalories.toFixed(2),
    };

    setSavingGoal(true);
    setGoalFormError("");
    setError("");

    try {
      if (goal?.id) {
        await api.put(`/nutrition/goals/${goal.id}`, request);
      } else {
        await api.post("/nutrition/goals", request);
      }
      setGoalModal(false);
      await load();
    } catch (reason) {
      setGoalFormError(
        reason instanceof ApiError
          ? reason.message
          : "Não foi possível salvar sua meta."
      );
    } finally {
      setSavingGoal(false);
    }
  }

  return (
    <AppPage contentStyle={{ gap: 18 }}>
      <View style={styles.nutritionMasthead}>
        <View style={styles.plateIllustration}>
          <View style={styles.plateOuter}>
            <View style={styles.plateInner}>
              <Ionicons name="leaf-outline" size={28} color={colors.primary} />
            </View>
          </View>
          <View style={styles.plateAccent}><Ionicons name="sparkles" size={13} color={colors.primary} /></View>
        </View>
        <View style={styles.nutritionMastheadCopy}>
          <Text style={styles.nutritionEyebrow}>NUTRIÇÃO E BEM-ESTAR</Text>
          <Text style={styles.nutritionHeadline}>Alimente sua evolução.</Text>
          <Text style={styles.nutritionSupport}>Energia e equilíbrio para o seu próximo passo.</Text>
        </View>
      </View>
      {error ? <ErrorNotice message={error} onRetry={load} /> : null}

      {loading ? (
        <LoadingState label="Atualizando seu diário alimentar..." />
      ) : dailyUnavailable || !summary ? (
        <ErrorNotice
          message="Não foi possível consultar seu consumo de hoje."
          onRetry={load}
        />
      ) : (
        <>
          <AppCard style={styles.dailyCard}>
            <View style={styles.dailyTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardEyebrow}>CONSUMO DE HOJE</Text>
                <View style={styles.dailyValueRow}>
                  <Text style={styles.dailyValue}>{formatKcal(calories)}</Text>
                  <Text style={styles.dailyUnit}>kcal</Text>
                </View>
                <Text style={styles.dailySupport}>
                  {dailyTarget > 0
                    ? `Média diária da sua meta: ${formatKcal(dailyTarget)} kcal`
                    : "Defina sua meta semanal para acompanhar o ritmo."}
                </Text>
              </View>
              <View style={styles.dailyBadge}>
                <Text style={styles.dailyBadgeValue}>
                  {dailyTarget > 0 ? `${Math.round(dailyProgress)}%` : "—"}
                </Text>
                <Text style={styles.dailyBadgeLabel}>da média</Text>
              </View>
            </View>

            <View style={styles.dailyTrack}>
              <View
                style={[
                  styles.dailyTrackFill,
                  { width: `${dailyProgress}%` },
                ]}
              />
            </View>

            <View style={styles.dailyFooter}>
              <Text style={styles.dailyFooterText}>
                {dailyTarget > 0
                  ? calories > dailyTarget
                    ? `${formatKcal(calories - dailyTarget)} kcal acima da média`
                    : `${formatKcal(dailyTarget - calories)} kcal até a média`
                  : "Meta não configurada"}
              </Text>
              <Text style={styles.dailyFooterText}>
                {summary.itemCount || 0} itens registrados
              </Text>
            </View>
          </AppCard>

          <AppCard style={styles.weekCard}>
            <View style={styles.weekHeader}>
              <View>
                <Text style={styles.cardEyebrow}>ACOMPANHAMENTO SEMANAL</Text>
                <Text style={styles.weekRange}>{formatWeekRange(weekDates)}</Text>
              </View>

            </View>

            {weeklyUnavailable ? (
              <Text style={styles.weekUnavailable}>
                Não foi possível calcular os sete dias. Atualize para tentar novamente.
              </Text>
            ) : (
              <>
                <View style={styles.weekNumbers}>
                  <View style={styles.weekNumberBlock}>
                    <Text style={styles.weekNumberLabel}>CONSUMIDO</Text>
                    <Text style={styles.weekNumberValue}>
                      {formatKcal(weeklyCalories)}
                      <Text style={styles.weekNumberUnit}> kcal</Text>
                    </Text>
                  </View>
                  <View style={styles.weekDivider} />
                  <View style={styles.weekNumberBlock}>
                    <Text style={styles.weekNumberLabel}>META DA SEMANA</Text>
                    <Text style={styles.weekNumberValue}>
                      {weeklyTarget > 0 ? formatKcal(weeklyTarget) : "—"}
                      <Text style={styles.weekNumberUnit}>
                        {weeklyTarget > 0 ? " kcal" : " Definir"}
                      </Text>
                    </Text>
                  </View>
                </View>

                <Text
                  style={[
                    styles.weekStatusText,
                    weeklyTarget > 0 &&
                      weeklyCalories > weeklyTarget &&
                      styles.weekStatusTextExceeded,
                  ]}
                >
                  {weeklyTarget <= 0
                    ? "Defina uma meta para acompanhar sua semana."
                    : weeklyCalories > weeklyTarget
                      ? `Você ultrapassou sua meta semanal em ${formatKcal(weeklyCalories - weeklyTarget)} kcal.`
                      : weeklyCalories === weeklyTarget
                        ? "Sua meta semanal foi atingida."
                        : `Restam ${formatKcal(weeklyTarget - weeklyCalories)} kcal para atingir sua meta semanal.`}
                </Text>
              </>
            )}
            <Pressable onPress={openGoalModal} style={styles.weekGoalAction}>
              <Text style={styles.weekGoalActionText}>
                {goal ? "Ajustar minha meta" : "Definir meta semanal"}
              </Text>
              <Text style={styles.weekGoalArrow}>›</Text>
            </Pressable>
          </AppCard>

          <View>
            <SectionHeading
              title="Macronutrientes"
              action={goal ? "Editar meta" : "Definir"}
              onAction={openGoalModal}
            />
            <AppCard style={styles.macroCard}>
              {goal && (goal.proteinGrams || goal.carbohydrateGrams || goal.fatGrams || goal.fiberGrams) ? (
                <View style={styles.macroGrid}>
                  <View style={styles.macroItem}>
                    <Text style={styles.macroLabel}>Proteínas</Text>
                    <Text style={styles.macroValue}>
                      {Math.round(summary.proteinGrams || 0)}
                      <Text style={styles.macroUnit}>
                        {goal.proteinGrams ? ` / ${Math.round(goal.proteinGrams)} g` : " g"}
                      </Text>
                    </Text>
                  </View>
                  <View style={styles.macroItem}>
                    <Text style={styles.macroLabel}>Carboidratos</Text>
                    <Text style={styles.macroValue}>
                      {Math.round(summary.carbohydrateGrams || 0)}
                      <Text style={styles.macroUnit}>
                        {goal.carbohydrateGrams ? ` / ${Math.round(goal.carbohydrateGrams)} g` : " g"}
                      </Text>
                    </Text>
                  </View>
                  <View style={styles.macroItem}>
                    <Text style={styles.macroLabel}>Gorduras</Text>
                    <Text style={styles.macroValue}>
                      {Math.round(summary.fatGrams || 0)}
                      <Text style={styles.macroUnit}>
                        {goal.fatGrams ? ` / ${Math.round(goal.fatGrams)} g` : " g"}
                      </Text>
                    </Text>
                  </View>
                  <View style={styles.macroItem}>
                    <Text style={styles.macroLabel}>Fibras</Text>
                    <Text style={styles.macroValue}>
                      {Math.round(summary.fiberGrams || 0)}
                      <Text style={styles.macroUnit}>
                        {goal.fiberGrams ? ` / ${Math.round(goal.fiberGrams)} g` : " g"}
                      </Text>
                    </Text>
                  </View>
                </View>
              ) : (
                <View style={styles.macroEmpty}>
                  <Text style={styles.macroEmptyTitle}>Metas de macros opcionais</Text>
                  <Text style={styles.macroEmptyText}>
                    Você pode acrescentar proteínas, carboidratos, gorduras e fibras à sua meta.
                  </Text>
                </View>
              )}
            </AppCard>
          </View>

          <View>
            <View style={styles.mealSectionHeader}>
              <Text style={styles.mealSectionTitle}>Diário alimentar</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Adicionar refeição com IA Gemini"
                onPress={() => openNutritionAiModal("ALMOCO")}
                style={({ pressed }) => [styles.geminiAction, pressed && styles.pressed]}
              >
                <Ionicons name="sparkles" size={15} color={colors.primary} />
                <View style={styles.geminiActionCopy}>
                  <Text style={styles.geminiActionText}>Adicionar com IA</Text>
                  <Text style={styles.geminiActionProvider}>GEMINI</Text>
                </View>
              </Pressable>
            </View>
            <View style={styles.mealList}>
              {MEAL_TYPES.map((type) => {
                const typeMeals = todayMeals.filter((meal) => meal.type === type.value);
                const mealCalories = typeMeals.reduce(
                  (sum, meal) => sum + (meal.caloriesKcal || 0),
                  0
                );
                const subtitle = typeMeals.length
                  ? typeMeals.length === 1
                    ? typeMeals[0].name
                    : `${typeMeals.length} registros hoje`
                  : "Nada registrado";

                return (
                  <Pressable
                    key={type.value}
                    accessibilityRole="button"
                    accessibilityLabel={`Adicionar ${type.label.toLowerCase()}`}
                    onPress={() => openNutritionAiModal(type.value)}
                    style={({ pressed }) => pressed && styles.pressed}
                  >
                    <AppCard style={styles.mealCard}>
                      <View style={styles.mealIcon} accessibilityElementsHidden>
                        <Ionicons name={type.icon} size={21} color={colors.textMuted} />
                      </View>
                      <View style={styles.mealCopy}>
                        <Text style={styles.mealTitle}>{type.label}</Text>
                        <Text style={styles.mealSubtitle} numberOfLines={1}>
                          {subtitle}
                        </Text>
                      </View>
                      {typeMeals.length ? (
                        <View style={styles.mealCaloriesBlock}>
                          <Text style={styles.mealCalories}>{formatKcal(mealCalories)}</Text>
                          <Text style={styles.mealCaloriesUnit}>kcal</Text>
                        </View>
                      ) : (
                        <View style={styles.addMealButton}>
                          <Text style={styles.addMealPlus}>+</Text>
                        </View>
                      )}
                    </AppCard>
                  </Pressable>
                );
              })}
            </View>
            {mealsUnavailable ? (
              <Text style={styles.mealsHint}>
                Não foi possível carregar todos os registros do diário.
              </Text>
            ) : null}
          </View>
        </>
      )}

      <NutritionAiMealModal
        visible={nutritionAiModal}
        initialMealType={nutritionAiMealType}
        onClose={() => setNutritionAiModal(false)}
        onSaved={async () => {
          setNutritionAiModal(false);
          await load();
        }}
      />

      <Modal
        visible={goalModal}
        animationType="slide"
        transparent
        onRequestClose={() => setGoalModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalEyebrow}>OBJETIVO NUTRICIONAL</Text>
            <Text style={styles.modalTitle}>Sua meta semanal</Text>
            <Text style={styles.modalDescription}>
              Defina seu limite de calorias para os sete dias. O VIGORA também mostra a média diária equivalente.
            </Text>
            <TextInput
              value={calorieTarget}
              onChangeText={setCalorieTarget}
              keyboardType="decimal-pad"
              placeholder="Calorias na semana (kcal)"
              placeholderTextColor={colors.placeholder}
              style={styles.modalInput}
            />
            <Text style={styles.fieldLabel}>METAS DIÁRIAS DE MACRONUTRIENTES · OPCIONAL</Text>
            <TextInput
              value={proteinTarget}
              onChangeText={setProteinTarget}
              keyboardType="decimal-pad"
              placeholder="Proteínas (g/dia)"
              placeholderTextColor={colors.placeholder}
              style={styles.modalInput}
            />
            <View style={styles.goalGrid}>
              <TextInput
                value={carbTarget}
                onChangeText={setCarbTarget}
                keyboardType="decimal-pad"
                placeholder="Carboidratos (g)"
                placeholderTextColor={colors.placeholder}
                style={styles.goalInput}
              />
              <TextInput
                value={fatTarget}
                onChangeText={setFatTarget}
                keyboardType="decimal-pad"
                placeholder="Gorduras (g)"
                placeholderTextColor={colors.placeholder}
                style={styles.goalInput}
              />
              <TextInput
                value={fiberTarget}
                onChangeText={setFiberTarget}
                keyboardType="decimal-pad"
                placeholder="Fibras (g)"
                placeholderTextColor={colors.placeholder}
                style={styles.goalInput}
              />
            </View>
            {goalFormError ? (
              <Text style={styles.goalFormError}>{goalFormError}</Text>
            ) : null}
            <ActionButton
              title={savingGoal ? "Salvando..." : "Salvar meta"}
              onPress={createGoal}
              disabled={savingGoal}
            />
            <Pressable
              onPress={() => setGoalModal(false)}
              style={styles.cancelButton}
            >
              <Text style={styles.cancelText}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </AppPage>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  nutritionMasthead: { minHeight: 112, flexDirection: "row", alignItems: "center", gap: 14, padding: 15, borderRadius: 24, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  plateIllustration: { width: 78, height: 78, alignItems: "center", justifyContent: "center", borderRadius: 24, backgroundColor: colors.primaryMuted },
  plateOuter: { width: 60, height: 60, alignItems: "center", justifyContent: "center", borderRadius: 30, borderWidth: 4, borderColor: colors.primaryBorder, backgroundColor: colors.surface },
  plateInner: { width: 43, height: 43, alignItems: "center", justifyContent: "center", borderRadius: 22, borderWidth: 1, borderColor: colors.borderStrong },
  plateAccent: { position: "absolute", right: 4, top: 5, width: 23, height: 23, alignItems: "center", justifyContent: "center", borderRadius: 12, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  nutritionMastheadCopy: { flex: 1, gap: 4 },
  nutritionEyebrow: { color: colors.primary, fontSize: 9, fontWeight: "900", letterSpacing: 1.5 },
  nutritionHeadline: { color: colors.text, fontSize: 20, fontWeight: "900", letterSpacing: -0.5 },
  nutritionSupport: { color: colors.textMuted, fontSize: 11, lineHeight: 16 },
  dailyCard: {
    backgroundColor: "#13231A",
    borderColor: "rgba(168,242,61,0.28)",
    gap: 15,
  },
  dailyTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  cardEyebrow: {
    color: colors.textSubtle,
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1.5,
  },
  dailyValueRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
    marginTop: 5,
  },
  dailyValue: {
    color: colors.text,
    fontSize: 34,
    fontWeight: "900",
    letterSpacing: -1,
  },
  dailyUnit: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "700",
  },
  dailySupport: {
    color: colors.textMuted,
    fontSize: 10,
    marginTop: 3,
  },
  dailyBadge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 4,
    borderColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  dailyBadgeValue: {
    color: colors.primary,
    fontSize: 16,
    fontWeight: "900",
  },
  dailyBadgeLabel: {
    color: colors.textSubtle,
    fontSize: 7,
  },
  dailyTrack: {
    height: 8,
    backgroundColor: "#28392D",
    borderRadius: 10,
    overflow: "hidden",
  },
  dailyTrackFill: {
    height: 8,
    borderRadius: 10,
    backgroundColor: colors.primary,
  },
  dailyFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
  dailyFooterText: {
    color: colors.textSubtle,
    fontSize: 9,
    fontWeight: "700",
  },
  weekCard: {
    backgroundColor: colors.surface,
    borderColor: colors.borderStrong,
    gap: 14,
  },
  weekHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  weekRange: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "800",
    marginTop: 5,
  },
  weekNumbers: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 3,
  },
  weekNumberBlock: {
    flex: 1,
    gap: 6,
  },
  weekNumberLabel: {
    color: colors.textSubtle,
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1,
  },
  weekNumberValue: {
    color: colors.text,
    fontSize: 21,
    fontWeight: "900",
    letterSpacing: -0.4,
  },
  weekNumberUnit: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: "700",
  },
  weekDivider: {
    width: 1,
    height: 43,
    backgroundColor: colors.border,
  },
  weekStatusText: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 17,
    fontWeight: "700",
    paddingTop: 1,
  },
  weekStatusTextExceeded: {
    color: colors.danger,
  },
  weekUnavailable: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 17,
  },
  weekGoalAction: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 11,
  },
  weekGoalActionText: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: "900",
  },
  weekGoalArrow: {
    color: colors.primary,
    fontSize: 19,
    marginTop: -2,
  },
  macroCard: {
    paddingVertical: 15,
  },
  macroGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 16,
  },
  macroItem: {
    width: "46%",
    gap: 5,
  },
  macroLabel: {
    color: colors.textSubtle,
    fontSize: 9,
    fontWeight: "700",
  },
  macroValue: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "900",
  },
  macroUnit: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: "700",
  },
  macroEmpty: {
    gap: 5,
  },
  macroEmptyTitle: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "800",
  },
  macroEmptyText: {
    color: colors.textMuted,
    fontSize: 10,
    lineHeight: 15,
  },
  mealSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 12,
  },
  mealSectionTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  geminiAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    borderWidth: 1,
    borderColor: "rgba(168,242,61,0.28)",
    backgroundColor: colors.primaryMuted,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  geminiActionCopy: {
    gap: 1,
  },
  geminiActionText: {
    color: colors.primary,
    fontSize: 10,
    fontWeight: "800",
  },
  geminiActionProvider: {
    color: colors.textSubtle,
    fontSize: 7,
    fontWeight: "900",
    letterSpacing: 1,
  },
  mealList: {
    gap: 9,
  },
  mealCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  mealIcon: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceRaised,
  },
  mealCopy: {
    flex: 1,
    gap: 4,
  },
  mealTitle: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "800",
  },
  mealSubtitle: {
    color: colors.textSubtle,
    fontSize: 9,
  },
  mealCaloriesBlock: {
    alignItems: "flex-end",
    gap: 1,
  },
  mealCalories: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "900",
  },
  mealCaloriesUnit: {
    color: colors.textSubtle,
    fontSize: 8,
    fontWeight: "700",
  },
  addMealButton: {
    width: 37,
    height: 37,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primaryMuted,
  },
  addMealPlus: {
    color: colors.primary,
    fontSize: 23,
    fontWeight: "500",
    marginTop: -2,
  },
  mealsHint: {
    color: colors.textSubtle,
    fontSize: 9,
    marginTop: 8,
  },
  pressed: {
    opacity: 0.8,
    transform: [{ scale: 0.99 }],
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.74)",
  },
  modalCard: {
    backgroundColor: colors.backgroundElevated,
    borderTopLeftRadius: 27,
    borderTopRightRadius: 27,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 21,
    paddingBottom: 30,
    gap: 12,
  },
  modalHandle: {
    width: 42,
    height: 4,
    borderRadius: 4,
    backgroundColor: colors.borderStrong,
    alignSelf: "center",
    marginBottom: 4,
  },
  modalEyebrow: {
    color: colors.primary,
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1.5,
  },
  modalTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "900",
  },
  modalDescription: {
    color: colors.textMuted,
    fontSize: 10,
    lineHeight: 16,
  },
  modalScrollContent: {
    gap: 12,
    paddingBottom: 8,
  },
  modalInput: {
    minHeight: 48,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    color: colors.text,
    paddingHorizontal: 13,
    fontSize: 11,
  },
  fieldLabel: {
    color: colors.textSubtle,
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1,
    marginTop: 3,
  },
  typeList: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  typeChip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    backgroundColor: colors.surface,
  },
  typeChipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  typeChipText: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: "700",
  },
  typeChipTextSelected: {
    color: colors.primary,
  },
  searchLoading: {
    paddingVertical: 8,
  },
  foodResults: {
    maxHeight: 190,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
  },
  foodResult: {
    minHeight: 49,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  foodResultName: {
    color: colors.text,
    fontSize: 11,
    fontWeight: "800",
  },
  foodResultUnit: {
    color: colors.primary,
    fontSize: 9,
    fontWeight: "900",
  },
  foodMeta: {
    color: colors.textSubtle,
    fontSize: 8,
    marginTop: 3,
  },
  noFoodResults: {
    color: colors.textSubtle,
    fontSize: 9,
    paddingVertical: 8,
  },
  selectedFoodCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 13,
    padding: 12,
    backgroundColor: colors.primaryMuted,
    borderWidth: 1,
    borderColor: "rgba(168,242,61,0.25)",
  },
  selectedFoodName: {
    color: colors.text,
    fontSize: 11,
    fontWeight: "800",
  },
  removeFood: {
    color: colors.primary,
    fontSize: 9,
    fontWeight: "900",
  },
  portionCard: {
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 12,
  },
  quantityRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  quantityLabel: {
    color: colors.text,
    fontSize: 10,
    fontWeight: "800",
  },
  quantityHelp: {
    color: colors.textSubtle,
    fontSize: 8,
    marginTop: 4,
  },
  quantityInput: {
    width: 86,
    minHeight: 42,
    backgroundColor: colors.surfaceInput,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 11,
    color: colors.text,
    textAlign: "center",
    fontSize: 13,
    fontWeight: "800",
  },
  previewRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 10,
  },
  previewLabel: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: "700",
  },
  previewValue: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: "900",
  },
  addedFoodsCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    padding: 12,
    gap: 10,
  },
  addedFoodsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  addedFoodsTitle: {
    color: colors.text,
    fontSize: 11,
    fontWeight: "900",
  },
  addedFoodsCount: {
    color: colors.textSubtle,
    fontSize: 8,
    fontWeight: "700",
  },
  addedFoodRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingBottom: 8,
  },
  addedFoodName: {
    color: colors.text,
    fontSize: 10,
    fontWeight: "800",
  },
  addedFoodCalories: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: "800",
  },
  removeItemButton: {
    width: 25,
    height: 25,
    borderRadius: 13,
    backgroundColor: colors.surfaceRaised,
    alignItems: "center",
    justifyContent: "center",
  },
  removeItemText: {
    color: colors.textMuted,
    fontSize: 18,
    lineHeight: 20,
  },
  mealTotalRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
    paddingTop: 2,
  },
  mealTotalLabel: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: "800",
  },
  mealTotalValue: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: "900",
  },
  incompleteHint: {
    color: colors.textSubtle,
    fontSize: 7,
    marginTop: 3,
    textAlign: "right",
  },
  emptyMealHint: {
    color: colors.textSubtle,
    fontSize: 9,
    lineHeight: 14,
    textAlign: "center",
    paddingVertical: 12,
  },
  goalGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  goalInput: {
    flexGrow: 1,
    minWidth: "46%",
    minHeight: 45,
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    paddingHorizontal: 11,
    color: colors.text,
    fontSize: 10,
  },
  goalFormError: {
    color: colors.danger,
    fontSize: 9,
    lineHeight: 14,
  },
  cancelButton: {
    alignItems: "center",
    paddingVertical: 6,
  },
  cancelText: {
    color: colors.textSubtle,
    fontSize: 11,
    fontWeight: "800",
  },
});
