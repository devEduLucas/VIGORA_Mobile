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
  MetricBar,
  PageHeading,
  ScreenEntrance,
  SectionHeading,
  TopBar,
} from "../../../shared/components/app/AppUi";
import { api, ApiError, toQuery } from "../../../shared/api/apiClient";
import {
  ApiPage,
  FoodSummary,
  MealSummary,
  NutritionDailySummary,
} from "../../../shared/api/models";
import { colors } from "../../../shared/theme/colors";
import { formatMealType, formatDate, todayLocalDate } from "../../../shared/utils/format";

const MEAL_TYPES = [
  { label: "Café", value: "CAFE_MANHA" },
  { label: "Lanche", value: "LANCHE_MANHA" },
  { label: "Almoço", value: "ALMOCO" },
  { label: "Tarde", value: "LANCHE_TARDE" },
  { label: "Jantar", value: "JANTAR" },
  { label: "Ceia", value: "CEIA" },
];

export function NutritionScreen() {
  const [summary, setSummary] = useState<NutritionDailySummary | null>(null);
  const [meals, setMeals] = useState<MealSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dailyUnavailable, setDailyUnavailable] = useState(false);
  const [mealsUnavailable, setMealsUnavailable] = useState(false);
  const [mealModal, setMealModal] = useState(false);
  const [goalModal, setGoalModal] = useState(false);
  const [mealName, setMealName] = useState("");
  const [mealType, setMealType] = useState("ALMOCO");
  const [foodSearch, setFoodSearch] = useState("");
  const [foods, setFoods] = useState<FoodSummary[]>([]);
  const [selectedFood, setSelectedFood] = useState<FoodSummary | null>(null);
  const [quantity, setQuantity] = useState("100");
  const [savingMeal, setSavingMeal] = useState(false);
  const [savingGoal, setSavingGoal] = useState(false);
  const [calorieTarget, setCalorieTarget] = useState("");
  const [proteinTarget, setProteinTarget] = useState("");
  const [carbTarget, setCarbTarget] = useState("");
  const [fatTarget, setFatTarget] = useState("");
  const loadSequence = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++loadSequence.current;
    setLoading(true);
    setError("");

    try {
      const [daily, mealPage] = await Promise.allSettled([
        api.get<NutritionDailySummary>("/nutrition/summary/daily"),
        api.get<ApiPage<MealSummary>>("/nutrition/meals" + toQuery({ page: 0, size: 30 })),
      ]);

      if (requestId !== loadSequence.current) return;

      setDailyUnavailable(daily.status === "rejected");
      if (daily.status === "fulfilled") setSummary(daily.value);
      else setSummary(null);

      setMealsUnavailable(mealPage.status === "rejected");
      if (mealPage.status === "fulfilled") setMeals(mealPage.value.content || []);
      else setMeals([]);

      if (daily.status === "rejected" && mealPage.status === "rejected") {
        const reason = daily.reason;
        setError(reason instanceof ApiError ? reason.message : "Não foi possível carregar seu diário.");
      }
    } catch (reason) {
      if (requestId === loadSequence.current) {
        setError(reason instanceof ApiError ? reason.message : "Não foi possível atualizar seu diário.");
      }
    } finally {
      if (requestId === loadSequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!mealModal) return;
    const timeout = setTimeout(async () => {
      if (foodSearch.trim().length < 2) {
        setFoods([]);
        return;
      }
      try {
        const result = await api.get<ApiPage<FoodSummary>>(
          "/nutrition/foods" + toQuery({ q: foodSearch.trim(), page: 0, size: 15 })
        );
        setFoods(result.content || []);
      } catch (reason) {
        setError(reason instanceof ApiError ? reason.message : "Não foi possível buscar alimentos.");
      }
    }, 280);
    return () => clearTimeout(timeout);
  }, [foodSearch, mealModal]);

  async function createMeal() {
    const amount = Number(quantity.replace(",", "."));
    if (!selectedFood || !Number.isFinite(amount) || amount <= 0) return;
    setSavingMeal(true);
    setError("");

    try {
      await api.post("/nutrition/meals", {
        name: mealName.trim() || formatMealType(mealType),
        type: mealType,
        consumedAt: new Date().toISOString(),
        notes: null,
        items: [
          {
            foodId: selectedFood.id,
            portionId: null,
            quantity: amount,
            unit: selectedFood.baseMeasure,
          },
        ],
      });
      setMealModal(false);
      setMealName("");
      setFoodSearch("");
      setFoods([]);
      setSelectedFood(null);
      setQuantity("100");
      await load();
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Não foi possível registrar a refeição.");
    } finally {
      setSavingMeal(false);
    }
  }

  async function createGoal() {
    const calories = Number(calorieTarget.replace(",", "."));
    const protein = Number(proteinTarget.replace(",", "."));
    const carbs = Number(carbTarget.replace(",", "."));
    const fat = Number(fatTarget.replace(",", "."));

    if (![calories, protein, carbs, fat].every((value) => Number.isFinite(value) && value > 0)) {
      setError("Preencha metas válidas para calorias e macronutrientes.");
      return;
    }

    setSavingGoal(true);
    setError("");
    try {
      await api.post("/nutrition/goals", {
        caloriesKcal: calories,
        proteinGrams: protein,
        carbohydrateGrams: carbs,
        fatGrams: fat,
        startsOn: todayLocalDate(),
        endsOn: null,
        source: "USUARIO",
        notes: "Meta definida pelo usuário no aplicativo VIGORA.",
      });
      setGoalModal(false);
      await load();
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "Não foi possível salvar sua meta.");
    } finally {
      setSavingGoal(false);
    }
  }

  const goal = summary?.goal;
  const calories = summary?.caloriesKcal || 0;
  const calorieGoal = goal?.caloriesKcal || 0;
  const remaining = calorieGoal > 0 ? Math.max(0, calorieGoal - calories) : null;

  return (
    <AppPage contentStyle={{ gap: 20 }}>
      <ScreenEntrance>
        <TopBar />
        <PageHeading
          eyebrow="ALIMENTAÇÃO E EQUILÍBRIO"
          title="Nutrição"
          description="Acompanhe suas refeições e entenda sua ingestão diária."
          right={<Text style={styles.titleMark}>◉</Text>}
        />
      </ScreenEntrance>

      {error ? <ErrorNotice message={error} onRetry={load} /> : null}

      {loading ? (
        <LoadingState label="Carregando seu diário nutricional..." />
      ) : dailyUnavailable ? (
        <ErrorNotice message="Não foi possível consultar o resumo nutricional. Tente novamente." onRetry={load} />
      ) : (
        <>
          <AppCard style={styles.calorieCard}>
            <View style={styles.calorieTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardEyebrow}>CONSUMO DE HOJE</Text>
                <Text style={styles.calorieValue}>{Math.round(calories).toLocaleString("pt-BR")} <Text style={styles.calorieUnit}>kcal</Text></Text>
                <Text style={styles.calorieSub}>
                  {goal ? "Meta diária: " + Math.round(calorieGoal).toLocaleString("pt-BR") + " kcal" : "Você ainda não definiu uma meta"}
                </Text>
              </View>
              <View style={styles.calorieBadge}>
                <Text style={styles.caloriePercent}>
                  {goal ? Math.min(100, Math.round((calories / Math.max(calorieGoal, 1)) * 100)) + "%" : "—"}
                </Text>
                <Text style={styles.caloriePercentLabel}>atingido</Text>
              </View>
            </View>
            <View style={styles.calorieTrack}>
              <View style={[styles.calorieFill, { width: goal ? Math.min(100, (calories / Math.max(calorieGoal, 1)) * 100) + "%" : "0%" }]} />
            </View>
            <View style={styles.calorieBottom}>
              <Text style={styles.calorieBottomText}>
                {remaining !== null ? Math.round(remaining).toLocaleString("pt-BR") + " kcal restantes" : "Meta não configurada"}
              </Text>
              <Text style={styles.calorieBottomText}>{summary?.itemCount || 0} itens registrados</Text>
            </View>
          </AppCard>

          <View>
            <SectionHeading title="Macronutrientes" action={goal ? "Editar depois" : "Definir meta"} onAction={() => setGoalModal(true)} />
            <AppCard>
              {goal ? (
                <>
                  <MetricBar label="Proteínas" value={summary?.proteinGrams || 0} goal={goal.proteinGrams} />
                  <MetricBar label="Carboidratos" value={summary?.carbohydrateGrams || 0} goal={goal.carbohydrateGrams} color="#70B7A4" />
                  <MetricBar label="Gorduras" value={summary?.fatGrams || 0} goal={goal.fatGrams} color="#D4B66E" />
                  <MetricBar label="Fibras" value={summary?.fiberGrams || 0} goal={goal.fiberGrams} color="#9E8BE8" />
                </>
              ) : (
                <EmptyState
                  title="Uma meta para guiar sua rotina"
                  description="Defina seus próprios alvos diários para acompanhar os macronutrientes."
                  action="Definir meta diária"
                  onAction={() => setGoalModal(true)}
                />
              )}
            </AppCard>
          </View>

          <View>
            <SectionHeading title="Diário alimentar" action="Adicionar +" onAction={() => setMealModal(true)} />
            {mealsUnavailable ? (
              <ErrorNotice message="Não foi possível carregar as refeições registradas." onRetry={load} />
            ) : meals.length ? (
              <View style={{ gap: 9 }}>
                {meals.map((meal) => (
                  <AppCard key={meal.id} style={styles.mealCard}>
                    <View style={styles.mealIcon}><Text style={styles.mealGlyph}>◒</Text></View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.mealType}>{formatMealType(meal.type)}</Text>
                      <Text style={styles.mealName}>{meal.name}</Text>
                      <Text style={styles.mealMeta}>{formatDate(meal.consumedAt)} · {meal.itemCount} itens</Text>
                    </View>
                    <Text style={styles.mealCalories}>{Math.round(meal.caloriesKcal)} <Text style={styles.mealKcal}>kcal</Text></Text>
                  </AppCard>
                ))}
              </View>
            ) : (
              <AppCard>
                <EmptyState
                  title="Nenhuma refeição registrada"
                  description="Adicione alimentos ao seu diário para visualizar os totais do dia."
                  action="Registrar refeição"
                  onAction={() => setMealModal(true)}
                />
              </AppCard>
            )}
          </View>

          <View>
            <SectionHeading title="Seu diário, seus dados" />
            <AppCard style={styles.noteCard}>
              <Text style={styles.noteTitle}>Informação com contexto</Text>
              <Text style={styles.noteText}>
                Os valores são calculados a partir dos alimentos e das quantidades registradas. Use metas e orientações adequadas às suas necessidades individuais.
              </Text>
            </AppCard>
          </View>
        </>
      )}

      <Modal visible={mealModal} animationType="slide" transparent onRequestClose={() => setMealModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, styles.mealModal]}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalEyebrow}>DIÁRIO ALIMENTAR</Text>
            <Text style={styles.modalTitle}>Adicionar refeição</Text>
            <TextInput value={mealName} onChangeText={setMealName} placeholder="Nome da refeição (opcional)" placeholderTextColor={colors.placeholder} style={styles.modalInput} />
            <View style={styles.typeList}>
              {MEAL_TYPES.map((type) => (
                <Pressable key={type.value} onPress={() => setMealType(type.value)} style={[styles.typeChip, mealType === type.value && styles.typeChipSelected]}>
                  <Text style={[styles.typeChipText, mealType === type.value && styles.typeChipTextSelected]}>{type.label}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput value={foodSearch} onChangeText={(value) => { setFoodSearch(value); setSelectedFood(null); }} placeholder="Buscar alimento no catálogo..." placeholderTextColor={colors.placeholder} style={styles.modalInput} />
            {selectedFood ? (
              <View style={styles.selectedFood}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.selectedFoodName}>{selectedFood.name}</Text>
                  <Text style={styles.foodMeta}>{selectedFood.sourceName || "Alimento cadastrado"}</Text>
                </View>
                <Pressable onPress={() => setSelectedFood(null)}><Text style={styles.removeFood}>Trocar</Text></Pressable>
              </View>
            ) : (
              <View style={styles.foodResults}>
                {foods.slice(0, 6).map((food) => (
                  <Pressable key={food.id} style={styles.foodResult} onPress={() => setSelectedFood(food)}>
                    <Text style={styles.foodResultName}>{food.name}</Text>
                    <Text style={styles.foodMeta}>{food.category || "Alimento"} · {food.baseMeasure === "ML" ? "ml" : "g"}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            {selectedFood ? (
              <View style={styles.quantityRow}>
                <Text style={styles.quantityLabel}>Quantidade ({selectedFood.baseMeasure === "ML" ? "ml" : "g"})</Text>
                <TextInput value={quantity} onChangeText={setQuantity} keyboardType="decimal-pad" style={styles.quantityInput} />
              </View>
            ) : null}
            <ActionButton title={savingMeal ? "Salvando..." : "Registrar refeição"} onPress={createMeal} disabled={savingMeal || !selectedFood || !(Number(quantity.replace(",", ".")) > 0)} />
            <Pressable onPress={() => setMealModal(false)} style={styles.cancelButton}><Text style={styles.cancelText}>Cancelar</Text></Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={goalModal} animationType="slide" transparent onRequestClose={() => setGoalModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalEyebrow}>OBJETIVO DIÁRIO</Text>
            <Text style={styles.modalTitle}>Defina suas metas</Text>
            <Text style={styles.modalDescription}>Informe metas que você já definiu para sua rotina ou com orientação profissional.</Text>
            <TextInput value={calorieTarget} onChangeText={setCalorieTarget} keyboardType="decimal-pad" placeholder="Calorias (kcal)" placeholderTextColor={colors.placeholder} style={styles.modalInput} />
            <View style={styles.goalGrid}>
              <TextInput value={proteinTarget} onChangeText={setProteinTarget} keyboardType="decimal-pad" placeholder="Proteínas (g)" placeholderTextColor={colors.placeholder} style={styles.goalInput} />
              <TextInput value={carbTarget} onChangeText={setCarbTarget} keyboardType="decimal-pad" placeholder="Carboidratos (g)" placeholderTextColor={colors.placeholder} style={styles.goalInput} />
              <TextInput value={fatTarget} onChangeText={setFatTarget} keyboardType="decimal-pad" placeholder="Gorduras (g)" placeholderTextColor={colors.placeholder} style={styles.goalInput} />
            </View>
            <ActionButton title={savingGoal ? "Salvando..." : "Salvar metas"} onPress={createGoal} disabled={savingGoal} />
            <Pressable onPress={() => setGoalModal(false)} style={styles.cancelButton}><Text style={styles.cancelText}>Cancelar</Text></Pressable>
          </View>
        </View>
      </Modal>
    </AppPage>
  );
}

const styles = StyleSheet.create({
  titleMark: { color: colors.primary, fontSize: 30 },
  calorieCard: { backgroundColor: "#13231A", borderColor: "rgba(168,242,61,0.26)", gap: 14 },
  calorieTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  cardEyebrow: { color: colors.textSubtle, fontSize: 8, fontWeight: "900", letterSpacing: 1.4 },
  calorieValue: { color: colors.text, fontSize: 31, fontWeight: "900", marginTop: 5 },
  calorieUnit: { color: colors.textMuted, fontSize: 11, fontWeight: "700" },
  calorieSub: { color: colors.textMuted, fontSize: 10, marginTop: 3 },
  calorieBadge: { width: 68, height: 68, borderRadius: 34, borderWidth: 4, borderColor: colors.primary, alignItems: "center", justifyContent: "center" },
  caloriePercent: { color: colors.primary, fontSize: 16, fontWeight: "900" },
  caloriePercentLabel: { color: colors.textSubtle, fontSize: 7 },
  calorieTrack: { height: 9, backgroundColor: "#28392D", borderRadius: 10, overflow: "hidden" },
  calorieFill: { height: 9, borderRadius: 10, backgroundColor: colors.primary },
  calorieBottom: { flexDirection: "row", justifyContent: "space-between" },
  calorieBottomText: { color: colors.textSubtle, fontSize: 9, fontWeight: "700" },
  mealCard: { flexDirection: "row", alignItems: "center", gap: 11, paddingVertical: 13 },
  mealIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: colors.primaryMuted, alignItems: "center", justifyContent: "center" },
  mealGlyph: { color: colors.primary, fontSize: 19, fontWeight: "900" },
  mealType: { color: colors.primary, fontSize: 8, fontWeight: "900", letterSpacing: 0.8 },
  mealName: { color: colors.text, fontSize: 12, fontWeight: "800", marginTop: 3 },
  mealMeta: { color: colors.textSubtle, fontSize: 8, marginTop: 3 },
  mealCalories: { color: colors.text, fontSize: 13, fontWeight: "900" },
  mealKcal: { color: colors.textSubtle, fontSize: 8 },
  noteCard: { backgroundColor: colors.surfaceRaised },
  noteTitle: { color: colors.text, fontSize: 12, fontWeight: "800" },
  noteText: { color: colors.textMuted, fontSize: 10, lineHeight: 16, marginTop: 5 },
  modalBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.74)" },
  modalCard: { backgroundColor: colors.backgroundElevated, borderTopLeftRadius: 27, borderTopRightRadius: 27, borderWidth: 1, borderColor: colors.border, padding: 21, paddingBottom: 30, gap: 12 },
  mealModal: { maxHeight: "91%" },
  modalHandle: { width: 42, height: 4, borderRadius: 4, backgroundColor: colors.borderStrong, alignSelf: "center", marginBottom: 5 },
  modalEyebrow: { color: colors.primary, fontSize: 8, fontWeight: "900", letterSpacing: 1.5 },
  modalTitle: { color: colors.text, fontSize: 22, fontWeight: "900" },
  modalDescription: { color: colors.textMuted, fontSize: 10, lineHeight: 16 },
  modalInput: { minHeight: 48, borderRadius: 13, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface, color: colors.text, paddingHorizontal: 13, fontSize: 11 },
  typeList: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  typeChip: { borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: colors.surface },
  typeChipSelected: { borderColor: colors.primary, backgroundColor: colors.primaryMuted },
  typeChipText: { color: colors.textMuted, fontSize: 9, fontWeight: "700" },
  typeChipTextSelected: { color: colors.primary },
  foodResults: { maxHeight: 180, gap: 2 },
  foodResult: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  foodResultName: { color: colors.text, fontSize: 11, fontWeight: "800" },
  foodMeta: { color: colors.textSubtle, fontSize: 8, marginTop: 3 },
  selectedFood: { borderRadius: 12, padding: 12, backgroundColor: colors.primaryMuted, borderWidth: 1, borderColor: "rgba(168,242,61,0.25)", flexDirection: "row", alignItems: "center" },
  selectedFoodName: { color: colors.text, fontSize: 11, fontWeight: "800" },
  removeFood: { color: colors.primary, fontSize: 9, fontWeight: "900" },
  quantityRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  quantityLabel: { color: colors.textMuted, fontSize: 10, fontWeight: "700" },
  quantityInput: { width: 85, minHeight: 41, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 11, color: colors.text, textAlign: "center", fontSize: 12 },
  goalGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  goalInput: { flexGrow: 1, minWidth: "46%", minHeight: 45, backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.borderStrong, paddingHorizontal: 11, color: colors.text, fontSize: 10 },
  cancelButton: { alignItems: "center", paddingVertical: 8 },
  cancelText: { color: colors.textSubtle, fontSize: 11, fontWeight: "800" },
});
