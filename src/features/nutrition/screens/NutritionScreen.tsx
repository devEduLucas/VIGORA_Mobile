import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  PageHeading,
  ScreenEntrance,
  SectionHeading,
  TopBar,
} from "../../../shared/components/app/AppUi";
import { api, ApiError, toQuery } from "../../../shared/api/apiClient";
import {
  ApiPage,
  FoodDetail,
  FoodSummary,
  MealSummary,
  NutritionDailySummary,
  NutritionGoal,
} from "../../../shared/api/models";
import { colors } from "../../../shared/theme/colors";
import { formatDate, formatMealType, todayLocalDate } from "../../../shared/utils/format";

const WEEKLY_TARGET_NOTE = "VIGORA_WEEKLY_KCAL=";

const MEAL_TYPES = [
  { label: "Café da manhã", shortLabel: "Café", value: "CAFE_MANHA", symbol: "C" },
  { label: "Lanche da manhã", shortLabel: "Lanche", value: "LANCHE_MANHA", symbol: "L" },
  { label: "Almoço", shortLabel: "Almoço", value: "ALMOCO", symbol: "A" },
  { label: "Lanche da tarde", shortLabel: "Tarde", value: "LANCHE_TARDE", symbol: "T" },
  { label: "Jantar", shortLabel: "Jantar", value: "JANTAR", symbol: "J" },
  { label: "Ceia", shortLabel: "Ceia", value: "CEIA", symbol: "C" },
] as const;

type MealTypeValue = (typeof MEAL_TYPES)[number]["value"];

interface MealFoodDraft {
  food: FoodDetail;
  quantity: number;
  caloriesKcal: number | null;
}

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
  const [summary, setSummary] = useState<NutritionDailySummary | null>(null);
  const [meals, setMeals] = useState<MealSummary[]>([]);
  const [weeklyCalories, setWeeklyCalories] = useState(0);
  const [weekDates, setWeekDates] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dailyUnavailable, setDailyUnavailable] = useState(false);
  const [weeklyUnavailable, setWeeklyUnavailable] = useState(false);
  const [mealsUnavailable, setMealsUnavailable] = useState(false);

  const [mealModal, setMealModal] = useState(false);
  const [goalModal, setGoalModal] = useState(false);
  const [mealName, setMealName] = useState("");
  const [mealType, setMealType] = useState<MealTypeValue>("ALMOCO");
  const [foodSearch, setFoodSearch] = useState("");
  const [foods, setFoods] = useState<FoodSummary[]>([]);
  const [selectedFood, setSelectedFood] = useState<FoodDetail | null>(null);
  const [mealItems, setMealItems] = useState<MealFoodDraft[]>([]);
  const [quantity, setQuantity] = useState("100");
  const [searchingFoods, setSearchingFoods] = useState(false);
  const [loadingFoodDetail, setLoadingFoodDetail] = useState(false);
  const [savingMeal, setSavingMeal] = useState(false);

  const [calorieTarget, setCalorieTarget] = useState("");
  const [proteinTarget, setProteinTarget] = useState("");
  const [carbTarget, setCarbTarget] = useState("");
  const [fatTarget, setFatTarget] = useState("");
  const [fiberTarget, setFiberTarget] = useState("");
  const [goalFormError, setGoalFormError] = useState("");
  const [savingGoal, setSavingGoal] = useState(false);

  const loadSequence = useRef(0);
  const searchSequence = useRef(0);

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

  useEffect(() => {
    const requestId = ++searchSequence.current;
    const query = foodSearch.trim();

    if (!mealModal || selectedFood || query.length < 2) {
      setFoods([]);
      setSearchingFoods(false);
      return;
    }

    const timeout = setTimeout(async () => {
      setSearchingFoods(true);
      try {
        const result = await api.get<ApiPage<FoodSummary>>(
          "/nutrition/foods" + toQuery({ q: query, page: 0, size: 15 })
        );
        if (requestId === searchSequence.current) {
          setFoods(result.content || []);
        }
      } catch (reason) {
        if (requestId === searchSequence.current) {
          setError(
            reason instanceof ApiError
              ? reason.message
              : "Não foi possível buscar alimentos."
          );
        }
      } finally {
        if (requestId === searchSequence.current) setSearchingFoods(false);
      }
    }, 260);

    return () => clearTimeout(timeout);
  }, [foodSearch, mealModal, selectedFood]);

  const goal = summary?.goal || null;
  const calories = summary?.caloriesKcal || 0;
  const weeklyTarget = getWeeklyTarget(goal);
  const dailyTarget = goal?.caloriesKcal || (weeklyTarget > 0 ? weeklyTarget / 7 : 0);
  const dailyProgress = dailyTarget > 0
    ? Math.min(100, (calories / dailyTarget) * 100)
    : 0;

  const todayMeals = useMemo(() => meals, [meals]);

  const selectedEnergyPer100 = selectedFood?.nutrients.find(
    (nutrient) => nutrient.code === "ENERGY_KCAL"
  )?.quantityPer100;
  const selectedQuantity = parseAmount(quantity);
  const previewCalories = selectedFood && selectedEnergyPer100 != null && selectedQuantity > 0
    ? (selectedEnergyPer100 * selectedQuantity) / 100
    : null;
  const draftCalories = mealItems.reduce(
    (sum, item) => sum + (item.caloriesKcal ?? 0),
    0
  );
  const hasIncompleteCalories = mealItems.some((item) => item.caloriesKcal == null);

  function openMealModal(type: MealTypeValue = "ALMOCO") {
    setMealName("");
    setMealType(type);
    setFoodSearch("");
    setFoods([]);
    setSelectedFood(null);
    setMealItems([]);
    setQuantity("100");
    setMealModal(true);
  }

  async function chooseFood(food: FoodSummary) {
    setLoadingFoodDetail(true);
    setError("");
    try {
      const detail = await api.get<FoodDetail>(`/nutrition/foods/${food.id}`);
      setSelectedFood(detail);
      setQuantity("100");
      setFoodSearch("");
      setFoods([]);
    } catch (reason) {
      setError(
        reason instanceof ApiError
          ? reason.message
          : "Não foi possível carregar os dados nutricionais deste alimento."
      );
    } finally {
      setLoadingFoodDetail(false);
    }
  }

  function addFoodToMeal() {
    if (!selectedFood || selectedQuantity <= 0) return;

    setMealItems((current) => [
      ...current,
      {
        food: selectedFood,
        quantity: selectedQuantity,
        caloriesKcal: previewCalories,
      },
    ]);
    setSelectedFood(null);
    setFoodSearch("");
    setQuantity("100");
  }

  async function createMeal() {
    if (!mealItems.length || savingMeal) return;

    setSavingMeal(true);
    setError("");

    try {
      await api.post("/nutrition/meals", {
        name: mealName.trim() || formatMealType(mealType),
        type: mealType,
        consumedAt: new Date().toISOString(),
        notes: null,
        items: mealItems.map((item) => ({
          foodId: item.food.id,
          portionId: null,
          quantity: item.quantity,
          unit: item.food.baseMeasure,
        })),
      });

      setMealModal(false);
      setMealName("");
      setFoodSearch("");
      setFoods([]);
      setSelectedFood(null);
      setMealItems([]);
      setQuantity("100");
      await load();
    } catch (reason) {
      setError(
        reason instanceof ApiError
          ? reason.message
          : "Não foi possível registrar a refeição."
      );
    } finally {
      setSavingMeal(false);
    }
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
      <ScreenEntrance>
        <TopBar />
        <PageHeading
          eyebrow="ALIMENTAÇÃO E EQUILÍBRIO"
          title="Nutrição"
          description="Acompanhe o que você come e seu ritmo ao longo da semana."
          right={
            <View style={styles.todayPill}>
              <View style={styles.todayDot} />
              <Text style={styles.todayPillText}>HOJE</Text>
            </View>
          }
        />
      </ScreenEntrance>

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
              <View style={styles.weekSymbol}>
                <Text style={styles.weekSymbolText}>7D</Text>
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

                <View
                  style={[
                    styles.weekStatus,
                    weeklyTarget > 0 &&
                      weeklyCalories > weeklyTarget &&
                      styles.weekStatusExceeded,
                  ]}
                >
                  <View
                    style={[
                      styles.weekStatusDot,
                      weeklyTarget > 0 &&
                        weeklyCalories > weeklyTarget &&
                        styles.weekStatusDotExceeded,
                    ]}
                  />
                  <Text style={styles.weekStatusText}>
                    {weeklyTarget <= 0
                      ? "Defina uma meta para acompanhar sua semana."
                      : weeklyCalories > weeklyTarget
                        ? `Meta excedida em ${formatKcal(weeklyCalories - weeklyTarget)} kcal.`
                        : weeklyCalories === weeklyTarget
                          ? "Meta semanal atingida."
                          : `Restam ${formatKcal(weeklyTarget - weeklyCalories)} kcal até sua meta.`}
                  </Text>
                </View>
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
            <SectionHeading
              title="Diário alimentar"
              action="Adicionar refeição +"
              onAction={() => openMealModal("ALMOCO")}
            />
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
                    onPress={() => openMealModal(type.value)}
                    style={({ pressed }) => pressed && styles.pressed}
                  >
                    <AppCard style={styles.mealCard}>
                      <View style={styles.mealIcon}>
                        <Text style={styles.mealIconText}>{type.symbol}</Text>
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

      <Modal
        visible={mealModal}
        animationType="slide"
        transparent
        onRequestClose={() => setMealModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, styles.mealModal]}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalEyebrow}>DIÁRIO ALIMENTAR</Text>
            <Text style={styles.modalTitle}>Adicionar refeição</Text>
            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.modalScrollContent}
            >
              <TextInput
                value={mealName}
                onChangeText={setMealName}
                placeholder="Nome da refeição (opcional)"
                placeholderTextColor={colors.placeholder}
                style={styles.modalInput}
              />

              <View style={styles.typeList}>
                {MEAL_TYPES.map((type) => (
                  <Pressable
                    key={type.value}
                    onPress={() => setMealType(type.value)}
                    style={[
                      styles.typeChip,
                      mealType === type.value && styles.typeChipSelected,
                    ]}
                  >
                    <Text
                      style={[
                        styles.typeChipText,
                        mealType === type.value && styles.typeChipTextSelected,
                      ]}
                    >
                      {type.shortLabel}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.fieldLabel}>ENCONTRE UM ALIMENTO</Text>
              <TextInput
                value={foodSearch}
                onChangeText={(value) => {
                  setFoodSearch(value);
                  setSelectedFood(null);
                }}
                placeholder="Buscar no catálogo de alimentos..."
                placeholderTextColor={colors.placeholder}
                style={styles.modalInput}
              />

              {searchingFoods || loadingFoodDetail ? (
                <View style={styles.searchLoading}>
                  <Text style={styles.foodMeta}>
                    {loadingFoodDetail ? "Carregando informações nutricionais..." : "Buscando alimentos..."}
                  </Text>
                </View>
              ) : null}

              {!selectedFood && foods.length ? (
                <View style={styles.foodResults}>
                  {foods.map((food) => (
                    <Pressable
                      key={food.id}
                      style={styles.foodResult}
                      onPress={() => chooseFood(food)}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.foodResultName}>{food.name}</Text>
                        <Text style={styles.foodMeta}>
                          {food.brand ? food.brand + " · " : ""}
                          {food.category || "Alimento"}
                        </Text>
                      </View>
                      <Text style={styles.foodResultUnit}>
                        {food.baseMeasure === "ML" ? "ml" : "g"}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}

              {!selectedFood && foodSearch.trim().length >= 2 && !foods.length && !searchingFoods ? (
                <Text style={styles.noFoodResults}>Nenhum alimento encontrado para essa busca.</Text>
              ) : null}

              {selectedFood ? (
                <View style={styles.selectedFoodCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.selectedFoodName}>{selectedFood.name}</Text>
                    <Text style={styles.foodMeta}>
                      {selectedFood.sourceName || "Composição nutricional do catálogo"}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => setSelectedFood(null)}
                    hitSlop={8}
                  >
                    <Text style={styles.removeFood}>Trocar</Text>
                  </Pressable>
                </View>
              ) : null}

              {selectedFood ? (
                <View style={styles.portionCard}>
                  <View style={styles.quantityRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.quantityLabel}>
                        Quantidade ({selectedFood.baseMeasure === "ML" ? "ml" : "g"})
                      </Text>
                      <Text style={styles.quantityHelp}>
                        Informe quanto você consumiu.
                      </Text>
                    </View>
                    <TextInput
                      value={quantity}
                      onChangeText={setQuantity}
                      keyboardType="decimal-pad"
                      selectTextOnFocus
                      style={styles.quantityInput}
                    />
                  </View>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewLabel}>Calorias desta porção</Text>
                    <Text style={styles.previewValue}>
                      {previewCalories == null
                        ? "Não informado"
                        : `${formatKcal(previewCalories)} kcal`}
                    </Text>
                  </View>
                  <ActionButton
                    title="Adicionar alimento"
                    onPress={addFoodToMeal}
                    compact
                    disabled={selectedQuantity <= 0}
                  />
                </View>
              ) : null}

              {mealItems.length ? (
                <View style={styles.addedFoodsCard}>
                  <View style={styles.addedFoodsHeader}>
                    <Text style={styles.addedFoodsTitle}>Na sua refeição</Text>
                    <Text style={styles.addedFoodsCount}>
                      {mealItems.length} {mealItems.length === 1 ? "item" : "itens"}
                    </Text>
                  </View>
                  {mealItems.map((item, index) => (
                    <View key={`${item.food.id}-${index}`} style={styles.addedFoodRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.addedFoodName}>{item.food.name}</Text>
                        <Text style={styles.foodMeta}>
                          {item.quantity.toLocaleString("pt-BR")} {item.food.baseMeasure === "ML" ? "ml" : "g"}
                        </Text>
                      </View>
                      <Text style={styles.addedFoodCalories}>
                        {item.caloriesKcal == null
                          ? "—"
                          : `${formatKcal(item.caloriesKcal)} kcal`}
                      </Text>
                      <Pressable
                        onPress={() =>
                          setMealItems((current) => current.filter((_, itemIndex) => itemIndex !== index))
                        }
                        hitSlop={8}
                        style={styles.removeItemButton}
                      >
                        <Text style={styles.removeItemText}>×</Text>
                      </Pressable>
                    </View>
                  ))}
                  <View style={styles.mealTotalRow}>
                    <Text style={styles.mealTotalLabel}>Total da refeição</Text>
                    <View style={{ alignItems: "flex-end" }}>
                      <Text style={styles.mealTotalValue}>{formatKcal(draftCalories)} kcal</Text>
                      {hasIncompleteCalories ? (
                        <Text style={styles.incompleteHint}>Há itens sem valor calórico informado.</Text>
                      ) : null}
                    </View>
                  </View>
                </View>
              ) : (
                <Text style={styles.emptyMealHint}>
                  Escolha um alimento e informe a quantidade para ver as calorias antes de registrar.
                </Text>
              )}
            </ScrollView>

            <ActionButton
              title={savingMeal ? "Registrando..." : "Registrar refeição"}
              onPress={createMeal}
              disabled={savingMeal || mealItems.length === 0}
            />
            <Pressable
              onPress={() => setMealModal(false)}
              style={styles.cancelButton}
            >
              <Text style={styles.cancelText}>Cancelar</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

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

const styles = StyleSheet.create({
  todayPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.primaryMuted,
    borderRadius: 18,
    paddingVertical: 7,
    paddingHorizontal: 10,
    marginBottom: 3,
  },
  todayDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  todayPillText: {
    color: colors.primary,
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1,
  },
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
  weekSymbol: {
    width: 38,
    height: 38,
    borderRadius: 14,
    backgroundColor: colors.primaryMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  weekSymbolText: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: "900",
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
  weekStatus: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    backgroundColor: colors.primaryMuted,
    padding: 11,
  },
  weekStatusExceeded: {
    backgroundColor: "rgba(255,119,119,0.10)",
  },
  weekStatusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  weekStatusDotExceeded: {
    backgroundColor: colors.danger,
  },
  weekStatusText: {
    flex: 1,
    color: colors.text,
    fontSize: 10,
    lineHeight: 15,
    fontWeight: "700",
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
  mealIconText: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: "900",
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
  mealModal: {
    maxHeight: "93%",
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
