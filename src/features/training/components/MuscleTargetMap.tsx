import { Image, StyleSheet, Text, View } from "react-native";
import type { ThemeColors } from "../../../shared/theme/colors";
import { useTheme, useThemedStyles } from "../../../shared/theme/ThemeProvider";

const squatMuscleTargets = require("../../../../assets/exercises/f9909800-5f62-4e59-843a-6b48168769bb.webp");

export function MuscleTargetMap() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Referência muscular provisória</Text>
      <Text style={styles.note}>A imagem do agachamento é usada temporariamente até a criação do mapa específico deste exercício.</Text>
      <View style={styles.imageFrame}>
        <Image
          source={squatMuscleTargets}
          style={styles.image}
          resizeMode="contain"
          resizeMethod="scale"
          accessible
          accessibilityLabel="Imagem de referência temporária do agachamento em vistas frontal e posterior, com quadríceps e glúteos destacados."
        />
      </View>
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.swatch, styles.primarySwatch]} />
          <Text style={styles.legendText}>Na imagem: quadríceps</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.swatch, styles.secondarySwatch]} />
          <Text style={styles.legendText}>Na imagem: glúteos</Text>
        </View>
      </View>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  card: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#080D0A",
    padding: 16,
    gap: 14,
  },
  title: { color: colors.text, fontSize: 14, fontWeight: "800" },
  note: { color: colors.textMuted, fontSize: 10, lineHeight: 15 },
  imageFrame: {
    width: "100%",
    aspectRatio: 1,
    borderRadius: 13,
    backgroundColor: "#FFFFFF",
    overflow: "hidden",
  },
  image: { width: "100%", height: "100%", transform: [{ scale: 1.22 }]},
  legend: { flexDirection: "row", flexWrap: "wrap", columnGap: 18, rowGap: 10, paddingTop: 2 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 7 },
  swatch: { width: 12, height: 15, borderRadius: 5 },
  primarySwatch: { backgroundColor: "#F52F37" },
  secondarySwatch: { backgroundColor: "#E87870" },
  legendText: { color: colors.textMuted, fontSize: 10, fontWeight: "700" },
});
