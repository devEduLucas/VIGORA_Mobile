import { useEffect, useMemo, useState } from "react";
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
import { ActionButton } from "../../../shared/components/app/AppUi";
import { api, ApiError } from "../../../shared/api/apiClient";
import type { ThemeColors } from "../../../shared/theme/colors";
import { useTheme, useThemedStyles } from "../../../shared/theme/ThemeProvider";
import { formatMealType } from "../../../shared/utils/format";

type MealType = "CAFE_MANHA" | "LANCHE_MANHA" | "ALMOCO" | "LANCHE_TARDE" | "JANTAR" | "CEIA" | "OUTRA";

interface NutritionAiOption {
  source: "CATALOGO" | "USDA_FDC";
  foodId: string | null;
  externalId: number | null;
  name: string;
  brand: string | null;
  preparation: string | null;
  dataType: string | null;
  caloriesPer100Grams: number | null;
  proteinPer100Grams: number | null;
  carbohydratePer100Grams: number | null;
  fatPer100Grams: number | null;
  fiberPer100Grams: number | null;
  sodiumMgPer100Grams: number | null;
  missingNutrients: string[];
  sourceName: string;
  sourceVersion: string | null;
  attribution: string | null;
}

interface NutritionAiFoodItem {
  requestedName: string;
  preparation: string | null;
  quantityDescription: string;
  suggestedQuantityGrams: number | null;
  quantityEstimated: boolean;
  quantityNeedsConfirmation: boolean;
  options: NutritionAiOption[];
  resolutionMessage: string | null;
}

interface NutritionAiAnalysis {
  suggestedMealName: string;
  items: NutritionAiFoodItem[];
  clarificationQuestions: string[];
}

interface NutritionAiMealModalProps {
  visible: boolean;
  initialMealType: MealType;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

function parseAmount(value: string): number {
  const normalized = value.trim().replace(",", ".");
  if (!normalized) return 0;
  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : 0;
}

function formatMacro(valuePer100: number | null, quantity: number): string {
  if (valuePer100 == null || !Number.isFinite(valuePer100) || quantity <= 0) return "—";
  return ((valuePer100 * quantity) / 100).toLocaleString("pt-BR", {
    maximumFractionDigits: 1,
    minimumFractionDigits: 0,
  });
}

function sourceLabel(source: NutritionAiOption["source"]): string {
  return source === "USDA_FDC" ? "USDA FoodData Central" : "Catálogo TACO";
}

export function NutritionAiMealModal({
  visible,
  initialMealType,
  onClose,
  onSaved,
}: NutritionAiMealModalProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const [description, setDescription] = useState("");
  const [mealType, setMealType] = useState<MealType>(initialMealType);
  const [mealName, setMealName] = useState("");
  const [analysis, setAnalysis] = useState<NutritionAiAnalysis | null>(null);
  const [selectedOptions, setSelectedOptions] = useState<Record<number, number>>({});
  const [quantities, setQuantities] = useState<Record<number, string>>({});
  const [confirmedQuantities, setConfirmedQuantities] = useState<Record<number, boolean>>({});
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!visible) return;
    setDescription("");
    setMealType(initialMealType);
    setMealName("");
    setAnalysis(null);
    setSelectedOptions({});
    setQuantities({});
    setConfirmedQuantities({});
    setError("");
    setAnalyzing(false);
    setSaving(false);
  }, [visible, initialMealType]);

  const selectedItems = useMemo(() => {
    if (!analysis) return [];
    return analysis.items.map((item, index) => {
      const optionIndex = selectedOptions[index];
      const option = optionIndex == null ? null : item.options[optionIndex] ?? null;
      const quantity = parseAmount(quantities[index] ?? "");
      return { item, option, quantity, index };
    });
  }, [analysis, selectedOptions, quantities]);

  const itemsReadyForPreview = selectedItems.length > 0 && selectedItems.every(
    ({ option, quantity }) => option !== null && quantity > 0
  );

  const readyToSave = itemsReadyForPreview && selectedItems.every(
    ({ item, index }) => !item.quantityNeedsConfirmation || confirmedQuantities[index] === true
  );

  const mealTotals = useMemo(() => {
    if (!itemsReadyForPreview) return null;
    const sum = (
      key: "caloriesPer100Grams" | "proteinPer100Grams" | "carbohydratePer100Grams" | "fatPer100Grams" | "fiberPer100Grams"
    ): number | null => {
      const values = selectedItems.map(({ option }) => option![key]);
      if (values.some((value) => value == null || !Number.isFinite(value))) return null;
      return selectedItems.reduce(
        (total, { option, quantity }) => total + (option![key] as number) * quantity / 100,
        0
      );
    };
    return {
      calories: sum("caloriesPer100Grams"),
      protein: sum("proteinPer100Grams"),
      carbohydrate: sum("carbohydratePer100Grams"),
      fat: sum("fatPer100Grams"),
      fiber: sum("fiberPer100Grams"),
    };
  }, [itemsReadyForPreview, selectedItems]);

  async function analyzeMeal() {
    const prompt = description.trim();
    if (!prompt || analyzing) return;

    setAnalyzing(true);
    setError("");
    setAnalysis(null);
    setSelectedOptions({});
    setQuantities({});
    setConfirmedQuantities({});

    try {
      const result = await api.post<NutritionAiAnalysis>("/nutrition/ai/analyze", {
        description: prompt,
      });
      if (!result || !Array.isArray(result.items) || result.items.length === 0) {
        throw new Error("A IA não identificou alimentos nessa descrição. Tente descrever de outra forma.");
      }

      const nextSelected: Record<number, number> = {};
      const nextQuantities: Record<number, string> = {};
      const nextConfirmedQuantities: Record<number, boolean> = {};
      result.items.forEach((item, index) => {
        if (item.options?.length === 1) nextSelected[index] = 0;
        nextQuantities[index] = item.suggestedQuantityGrams == null
          ? ""
          : String(item.suggestedQuantityGrams);
        nextConfirmedQuantities[index] = !item.quantityNeedsConfirmation;
      });

      setAnalysis(result);
      setSelectedOptions(nextSelected);
      setQuantities(nextQuantities);
      setConfirmedQuantities(nextConfirmedQuantities);
    } catch (reason) {
      setError(
        reason instanceof ApiError
          ? reason.message
          : reason instanceof Error
            ? reason.message
            : "Não foi possível analisar a refeição. Tente novamente."
      );
    } finally {
      setAnalyzing(false);
    }
  }

  function selectOption(itemIndex: number, optionIndex: number) {
    setSelectedOptions((current) => ({ ...current, [itemIndex]: optionIndex }));
  }

  function updateQuantity(itemIndex: number, value: string) {
    setQuantities((current) => ({ ...current, [itemIndex]: value }));
    if (analysis?.items[itemIndex]?.quantityNeedsConfirmation) {
      setConfirmedQuantities((current) => ({ ...current, [itemIndex]: false }));
    }
  }

  function confirmQuantity(itemIndex: number) {
    const item = analysis?.items[itemIndex];
    if (!item?.quantityNeedsConfirmation || parseAmount(quantities[itemIndex] ?? "") <= 0) {
      return;
    }
    setConfirmedQuantities((current) => ({ ...current, [itemIndex]: true }));
  }

  async function saveMeal() {
    if (!analysis || !readyToSave || saving) return;

    setSaving(true);
    setError("");
    try {
      await api.post("/nutrition/ai/meals", {
        name: mealName.trim() || analysis.suggestedMealName || formatMealType(mealType),
        type: mealType,
        consumedAt: new Date().toISOString(),
        notes: "Alimentos identificados com assistência de IA e confirmados pelo usuário.",
        items: selectedItems.map(({ option, quantity }) => ({
          source: option!.source,
          foodId: option!.foodId,
          externalId: option!.externalId,
          quantityGrams: quantity,
        })),
      });
      await onSaved();
    } catch (reason) {
      setError(
        reason instanceof ApiError
          ? reason.message
          : "Não foi possível registrar a refeição. Revise os dados e tente novamente."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <View style={styles.eyebrowRow}>
                <Ionicons name="sparkles" size={13} color={colors.primary} />
                <Text style={styles.eyebrow}>GEMINI · NUTRIÇÃO INTELIGENTE</Text>
              </View>
              <Text style={styles.title}>Adicionar com IA</Text>
              <Text style={styles.subtitle}>
                Descreva o que você comeu. Revise os alimentos e as quantidades antes de registrar.
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} style={styles.closeButton}>
              <Text style={styles.closeText}>×</Text>
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollContent}
          >
            <Text style={styles.fieldLabel}>REFEIÇÃO</Text>
            <View style={styles.mealTypeList}>
              {([
                ["Café", "CAFE_MANHA"],
                ["Lanche manhã", "LANCHE_MANHA"],
                ["Almoço", "ALMOCO"],
                ["Lanche tarde", "LANCHE_TARDE"],
                ["Jantar", "JANTAR"],
                ["Ceia", "CEIA"],
              ] as const).map(([label, value]) => (
                <Pressable
                  key={value}
                  onPress={() => setMealType(value)}
                  style={[styles.mealTypeChip, mealType === value && styles.mealTypeChipSelected]}
                >
                  <Text style={[styles.mealTypeText, mealType === value && styles.mealTypeTextSelected]}>
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <TextInput
              value={mealName}
              onChangeText={setMealName}
              placeholder="Nome da refeição (opcional)"
              placeholderTextColor={colors.placeholder}
              style={styles.input}
            />

            <Text style={styles.fieldLabel}>O QUE VOCÊ COMEU?</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              editable={!analyzing && !saving}
              multiline
              textAlignVertical="top"
              placeholder="Ex.: 1 pão francês, 2 ovos mexidos e uma banana."
              placeholderTextColor={colors.placeholder}
              style={[styles.input, styles.descriptionInput]}
            />
            <Text style={styles.helper}>
              Informe as quantidades quando souber. Se estiverem ausentes, o app pedirá para confirmar.
            </Text>

            <ActionButton
              title={analyzing ? "Analisando alimentos..." : "Analisar refeição"}
              onPress={analyzeMeal}
              disabled={analyzing || saving || !description.trim()}
            />

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            {analysis ? (
              <View style={styles.analysisSection}>
                <View style={styles.analysisHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.fieldLabel}>RESULTADO DA ANÁLISE</Text>
                    <Text style={styles.analysisTitle}>{analysis.suggestedMealName}</Text>
                  </View>
                  <Text style={styles.analysisCount}>
                    {analysis.items.length} {analysis.items.length === 1 ? "alimento" : "alimentos"}
                  </Text>
                </View>

                {analysis.clarificationQuestions?.length ? (
                  <View style={styles.clarificationCard}>
                    <Text style={styles.clarificationTitle}>Confirme estes detalhes</Text>
                    {analysis.clarificationQuestions.map((question, index) => (
                      <Text key={index} style={styles.clarificationText}>• {question}</Text>
                    ))}
                  </View>
                ) : null}

                {analysis.items.map((item, index) => {
                  const selectedIndex = selectedOptions[index];
                  const selected = selectedIndex == null ? null : item.options[selectedIndex] ?? null;
                  const quantity = parseAmount(quantities[index] ?? "");

                  return (
                    <View key={index} style={styles.foodCard}>
                      <View style={styles.foodHeading}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.foodName}>{item.requestedName}</Text>
                          <Text style={styles.foodDescription}>
                            {[item.preparation, item.quantityDescription].filter(Boolean).join(" · ")}
                          </Text>
                        </View>
                        <Text style={styles.foodNumber}>{String(index + 1).padStart(2, "0")}</Text>
                      </View>

                      {item.options.length > 1 ? (
                        <Text style={styles.fieldLabel}>ESCOLHA A CORRESPONDÊNCIA</Text>
                      ) : null}

                      {item.options.map((option, optionIndex) => {
                        const active = selectedIndex === optionIndex;
                        return (
                          <Pressable
                            key={option.source + ":" + String(option.foodId ?? option.externalId)}
                            onPress={() => selectOption(index, optionIndex)}
                            style={[styles.optionCard, active && styles.optionCardSelected]}
                          >
                            <View style={styles.optionTop}>
                              <View style={{ flex: 1 }}>
                                <Text style={styles.optionName}>{option.name}</Text>
                                <Text style={styles.optionSource}>{sourceLabel(option.source)}</Text>
                              </View>
                              <View style={[styles.optionRadio, active && styles.optionRadioSelected]}>
                                {active ? <View style={styles.optionRadioDot} /> : null}
                              </View>
                            </View>
                            <Text style={styles.optionMacros}>
                              {formatMacro(option.proteinPer100Grams, 100)} g proteína · {formatMacro(option.carbohydratePer100Grams, 100)} g carboidratos · {formatMacro(option.fiberPer100Grams, 100)} g fibras por 100 g
                            </Text>
                          </Pressable>
                        );
                      })}

                      {selected ? (
                        <View style={styles.quantityPanel}>
                          <View style={styles.quantityRow}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.quantityTitle}>Quantidade consumida</Text>
                              <Text style={styles.helper}>Gramas do alimento selecionado</Text>
                            </View>
                            <TextInput
                              value={quantities[index] ?? ""}
                              onChangeText={(value) => updateQuantity(index, value)}
                              keyboardType="decimal-pad"
                              selectTextOnFocus
                              placeholder="g"
                              placeholderTextColor={colors.placeholder}
                              style={styles.quantityInput}
                            />
                          </View>

                          {item.quantityNeedsConfirmation ? (
                            <View style={styles.quantityConfirmation}>
                              <Text style={styles.warningText}>
                                {item.quantityEstimated
                                  ? "A quantidade foi estimada pela IA. Confira ou ajuste os gramas e confirme abaixo."
                                  : "Informe a quantidade em gramas e confirme antes de registrar."}
                              </Text>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityState={{ selected: confirmedQuantities[index] === true }}
                                onPress={() => confirmQuantity(index)}
                                disabled={quantity <= 0}
                                style={[
                                  styles.confirmQuantityButton,
                                  confirmedQuantities[index] === true && styles.confirmQuantityButtonActive,
                                  quantity <= 0 && styles.confirmQuantityButtonDisabled,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.confirmQuantityText,
                                    confirmedQuantities[index] === true && styles.confirmQuantityTextActive,
                                  ]}
                                >
                                  {confirmedQuantities[index] === true
                                    ? "Quantidade confirmada"
                                    : "Confirmar quantidade"}
                                </Text>
                              </Pressable>
                            </View>
                          ) : null}

                          <View style={styles.macroGrid}>
                            {([
                              ["Calorias", selected.caloriesPer100Grams, "kcal"],
                              ["Proteínas", selected.proteinPer100Grams, "g"],
                              ["Carboidratos", selected.carbohydratePer100Grams, "g"],
                              ["Gorduras", selected.fatPer100Grams, "g"],
                              ["Fibras", selected.fiberPer100Grams, "g"],
                            ] as const).map(([label, value, unit]) => (
                              <View key={label} style={styles.macroCell}>
                                <Text style={styles.macroLabel}>{label}</Text>
                                <Text style={styles.macroValue}>
                                  {formatMacro(value, quantity)} {value == null ? "" : unit}
                                </Text>
                              </View>
                            ))}
                          </View>

                          {selected.missingNutrients?.length ? (
                            <Text style={styles.missingText}>
                              Fonte sem dados para: {selected.missingNutrients.join(", ")}.
                            </Text>
                          ) : null}
                          <Text style={styles.attribution}>
                            Fonte: {selected.sourceName}
                            {selected.sourceVersion ? " · " + selected.sourceVersion : ""}
                          </Text>
                        </View>
                      ) : item.resolutionMessage ? (
                        <View style={styles.unresolvedCard}>
                          <Text style={styles.warningText}>{item.resolutionMessage}</Text>
                        </View>
                      ) : (
                        <Text style={styles.helper}>Selecione uma opção para continuar.</Text>
                      )}
                    </View>
                  );
                })}
                {mealTotals ? (
                  <View style={styles.totalCard}>
                    <Text style={styles.totalTitle}>Total estimado da refeição</Text>
                    <View style={styles.totalGrid}>
                      {([
                        ["Calorias", mealTotals.calories, "kcal"],
                        ["Proteínas", mealTotals.protein, "g"],
                        ["Carboidratos", mealTotals.carbohydrate, "g"],
                        ["Gorduras", mealTotals.fat, "g"],
                        ["Fibras", mealTotals.fiber, "g"],
                      ] as const).map(([label, value, unit]) => (
                        <View key={label} style={styles.totalCell}>
                          <Text style={styles.macroLabel}>{label}</Text>
                          <Text style={styles.totalValue}>
                            {value == null ? "—" : value.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " " + unit}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}
          </ScrollView>

          {analysis ? (
            <View style={styles.footer}>
              <ActionButton
                title={saving ? "Registrando refeição..." : "Confirmar e registrar refeição"}
                onPress={saveMeal}
                disabled={saving || analyzing || !readyToSave}
              />
              <Text style={styles.footerHint}>
                A refeição só será salva depois da sua confirmação.
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.76)",
  },
  sheet: {
    width: "100%",
    maxWidth: 620,
    minWidth: 0,
    alignSelf: "stretch",
    maxHeight: "96%",
    backgroundColor: colors.backgroundElevated,
    borderTopLeftRadius: 27,
    borderTopRightRadius: 27,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    paddingBottom: 28,
    gap: 12,
  },
  handle: {
    width: 42,
    height: 4,
    borderRadius: 4,
    backgroundColor: colors.borderStrong,
    alignSelf: "center",
    marginBottom: 3,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  eyebrowRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  eyebrow: {
    color: colors.primary,
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1.5,
  },
  title: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "900",
    marginTop: 4,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: 10,
    lineHeight: 15,
    marginTop: 5,
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
  },
  closeText: {
    color: colors.textMuted,
    fontSize: 24,
    lineHeight: 26,
  },
  scrollContent: {
    width: "100%",
    minWidth: 0,
    gap: 11,
    paddingBottom: 12,
  },
  fieldLabel: {
    color: colors.textSubtle,
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1,
  },
  mealTypeList: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  mealTypeChip: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: colors.surface,
  },
  mealTypeChipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  mealTypeText: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: "700",
  },
  mealTypeTextSelected: {
    color: colors.primary,
  },
  input: {
    width: "100%",
    maxWidth: "100%",
    minWidth: 0,
    alignSelf: "stretch",
    flexShrink: 1,
    minHeight: 46,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    color: colors.text,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 11,
  },
  descriptionInput: {
    minHeight: 88,
    maxHeight: 130,
  },
  helper: {
    color: colors.textSubtle,
    fontSize: 8,
    lineHeight: 13,
  },
  errorText: {
    color: colors.danger,
    fontSize: 10,
    lineHeight: 15,
  },
  analysisSection: {
    gap: 11,
    marginTop: 7,
  },
  analysisHeader: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 10,
  },
  analysisTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "900",
    marginTop: 4,
  },
  analysisCount: {
    color: colors.primary,
    fontSize: 9,
    fontWeight: "800",
  },
  clarificationCard: {
    backgroundColor: "rgba(212,182,110,0.10)",
    borderWidth: 1,
    borderColor: "rgba(212,182,110,0.28)",
    borderRadius: 13,
    padding: 12,
    gap: 5,
  },
  clarificationTitle: {
    color: colors.text,
    fontSize: 10,
    fontWeight: "900",
  },
  clarificationText: {
    color: colors.textMuted,
    fontSize: 9,
    lineHeight: 14,
  },
  foodCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 15,
    padding: 12,
    gap: 9,
  },
  foodHeading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  foodName: {
    color: colors.text,
    fontSize: 12,
    fontWeight: "900",
  },
  foodDescription: {
    color: colors.textSubtle,
    fontSize: 8,
    marginTop: 3,
  },
  foodNumber: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: "900",
  },
  optionCard: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.backgroundElevated,
    borderRadius: 12,
    padding: 10,
    gap: 6,
  },
  optionCardSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  optionTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  optionName: {
    color: colors.text,
    fontSize: 10,
    fontWeight: "800",
  },
  optionSource: {
    color: colors.textSubtle,
    fontSize: 7,
    marginTop: 3,
  },
  optionRadio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  optionRadioSelected: {
    borderColor: colors.primary,
  },
  optionRadioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  optionMacros: {
    color: colors.textMuted,
    fontSize: 8,
    lineHeight: 13,
  },
  quantityPanel: {
    backgroundColor: colors.backgroundElevated,
    borderRadius: 12,
    padding: 10,
    gap: 9,
  },
  quantityRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  quantityTitle: {
    color: colors.text,
    fontSize: 10,
    fontWeight: "800",
  },
  quantityInput: {
    width: 88,
    minHeight: 42,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 11,
    color: colors.text,
    textAlign: "center",
    fontSize: 13,
    fontWeight: "800",
  },
  warningText: {
    color: "#D4B66E",
    fontSize: 8,
    lineHeight: 13,
  },
  quantityConfirmation: {
    gap: 7,
    paddingTop: 2,
  },
  confirmQuantityButton: {
    alignSelf: "flex-start",
    minHeight: 34,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  confirmQuantityButtonActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  confirmQuantityButtonDisabled: {
    opacity: 0.45,
  },
  confirmQuantityText: {
    color: colors.textMuted,
    fontSize: 9,
    fontWeight: "800",
  },
  confirmQuantityTextActive: {
    color: colors.primary,
  },
  macroGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  macroCell: {
    minWidth: "30%",
    flexGrow: 1,
    borderRadius: 9,
    backgroundColor: colors.surface,
    padding: 8,
  },
  macroLabel: {
    color: colors.textSubtle,
    fontSize: 7,
    fontWeight: "700",
  },
  macroValue: {
    color: colors.text,
    fontSize: 10,
    fontWeight: "900",
    marginTop: 3,
  },
  missingText: {
    color: colors.textSubtle,
    fontSize: 7,
    lineHeight: 12,
  },
  attribution: {
    color: colors.textSubtle,
    fontSize: 7,
    lineHeight: 11,
  },
  unresolvedCard: {
    backgroundColor: "rgba(212,182,110,0.08)",
    borderWidth: 1,
    borderColor: "rgba(212,182,110,0.24)",
    borderRadius: 11,
    padding: 10,
  },
  totalCard: {
    backgroundColor: colors.primaryMuted,
    borderColor: "rgba(168,242,61,0.24)",
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 9,
  },
  totalTitle: {
    color: colors.text,
    fontSize: 11,
    fontWeight: "900",
  },
  totalGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },
  totalCell: {
    minWidth: "30%",
    flexGrow: 1,
    borderRadius: 9,
    backgroundColor: colors.surface,
    padding: 8,
  },
  totalValue: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: "900",
    marginTop: 3,
  },
  footer: {
    gap: 7,
  },
  footerHint: {
    color: colors.textSubtle,
    fontSize: 8,
    textAlign: "center",
  },
});

export type { MealType as NutritionAiMealType };
