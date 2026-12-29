import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ActionButton } from "../../../shared/components/app/AppUi";
import type { ThemeColors } from "../../../shared/theme/colors";
import { useTheme, useThemedStyles } from "../../../shared/theme/ThemeProvider";

const push = "Peito, ombros e tríceps";
const pull = "Costas e bíceps";
const legs = "Pernas e glúteos";

export const TEMPLATES = [
  { frequency: 3, name: "Full Body", description: "Corpo todo, 3x por semana", days: ["Full Body A", "Full Body B", "Full Body C"] },
  { frequency: 4, name: "Upper / Lower", description: "Superiores e inferiores, 4x por semana", days: ["Upper A - Superiores", "Lower A - Inferiores", "Upper B - Superiores", "Lower B - Inferiores"] },
  { frequency: 5, name: "Upper / Lower + PPL", description: "Híbrida, 5x por semana", days: ["Upper - Superiores", "Lower - Inferiores", "Push - " + push, "Pull - " + pull, "Legs - " + legs] },
  { frequency: 6, name: "Push / Pull / Legs 6x", description: "Cada grupo 2x por semana", days: ["Push A - " + push, "Pull A - " + pull, "Legs A - " + legs, "Push B - " + push, "Pull B - " + pull, "Legs B - " + legs] },
];

export type WorkoutTemplate = (typeof TEMPLATES)[number];

export function WorkoutTemplates({ existing, busy, onPick }: { existing: string[]; busy: boolean; onPick: (template: WorkoutTemplate) => void }) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const [frequency, setFrequency] = useState(4);
  const template = TEMPLATES.find((item) => item.frequency === frequency) ?? TEMPLATES[0];

  return (
    <View style={styles.section}>
      <Text style={styles.title}>Quantas vezes você treina por semana?</Text>
      <View style={styles.options}>
        {TEMPLATES.map((item) => {
          const active = item.frequency === frequency;
          return (
            <Pressable key={item.frequency} accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => setFrequency(item.frequency)} style={[styles.option, active && styles.optionActive]}>
              <Text style={[styles.optionText, active && styles.optionTextActive]}>{item.frequency}x</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.card}>
        <Text style={styles.name}>{template.name}</Text>
        {template.days.map((day, index) => (
          <View key={day} style={styles.row}>
            <Text style={styles.index}>{index + 1}</Text>
            <Text style={styles.day}>{day}</Text>
          </View>
        ))}
        <ActionButton
          title={busy ? "Criando..." : existing.includes(template.name) ? "Abrir ficha" : "Usar este modelo"}
          onPress={() => onPick(template)}
          disabled={busy}
        />
      </View>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  section: { gap: 12, marginTop: 12 },
  title: { color: colors.text, fontSize: 17, fontWeight: "800" },
  options: { flexDirection: "row", gap: 8 },
  option: { flex: 1, minHeight: 46, alignItems: "center", justifyContent: "center", borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  optionActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  optionText: { color: colors.textMuted, fontSize: 15, fontWeight: "900" },
  optionTextActive: { color: colors.background },
  card: { gap: 12, padding: 18, borderRadius: 22, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface },
  name: { color: colors.text, fontSize: 22, fontWeight: "900", fontStyle: "italic", textTransform: "uppercase" },
  row: { flexDirection: "row", gap: 12 },
  index: { width: 16, color: colors.primary, fontSize: 13, fontWeight: "900" },
  day: { flex: 1, color: colors.textMuted, fontSize: 13 },
});
