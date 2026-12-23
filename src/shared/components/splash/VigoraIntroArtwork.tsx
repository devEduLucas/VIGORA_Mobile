import { StyleSheet, Text, View } from "react-native";
import { colors } from "../../theme/colors";

export type IntroScene = "training" | "nutrition" | "progress";

interface VigoraIntroArtworkProps {
  scene: IntroScene;
}

export function VigoraIntroArtwork({ scene }: VigoraIntroArtworkProps) {
  return (
    <View style={styles.container}>
      <View pointerEvents="none" style={styles.orbitOuter} />
      <View pointerEvents="none" style={styles.orbitInner} />
      {scene === "training" ? <TrainingArtwork /> : null}
      {scene === "nutrition" ? <NutritionArtwork /> : null}
      {scene === "progress" ? <ProgressArtwork /> : null}
      <View pointerEvents="none" style={styles.floorGlow} />
    </View>
  );
}

function TrainingArtwork() {
  return (
    <View style={styles.trainingCanvas}>
      <View style={styles.trainingHalo} />
      <View style={styles.dumbbell}>
        <View style={styles.dumbbellBar} />
        <View style={[styles.plate, styles.plateLeftOuter]}>
          <View style={styles.plateGroove} />
        </View>
        <View style={[styles.plate, styles.plateLeftInner]}>
          <View style={styles.plateGroove} />
        </View>
        <View style={[styles.plate, styles.plateRightInner]}>
          <View style={styles.plateGroove} />
        </View>
        <View style={[styles.plate, styles.plateRightOuter]}>
          <View style={styles.plateGroove} />
        </View>
        <View style={styles.dumbbellGrip} />
      </View>
      <View style={styles.weightTag}>
        <View style={styles.tagDot} />
        <Text style={styles.weightTagText}>12 KG</Text>
      </View>
      <View style={[styles.spark, styles.sparkOne]} />
      <View style={[styles.spark, styles.sparkTwo]} />
      <View style={[styles.spark, styles.sparkThree]} />
      <View style={styles.trainingCaption}>
        <Text style={styles.artworkOverline}>TREINO</Text>
        <Text style={styles.artworkCaption}>FORÇA EM MOVIMENTO</Text>
      </View>
    </View>
  );
}

function NutritionArtwork() {
  return (
    <View style={styles.nutritionCanvas}>
      <View style={styles.plateShadow} />
      <View style={styles.mealPlate}>
        <View style={styles.plateRim}>
          <View style={styles.plateCenter}>
            <View style={styles.mealProtein} />
            <View style={styles.mealCarbs} />
            <View style={styles.mealGreensA} />
            <View style={styles.mealGreensB} />
            <View style={styles.mealTomato} />
            <View style={styles.mealSeeds} />
          </View>
        </View>
      </View>
      <View style={styles.nutritionBadge}>
        <View style={styles.nutritionBadgeMark}>
          <View style={styles.leafStem} />
          <View style={styles.leafLeft} />
          <View style={styles.leafRight} />
        </View>
        <View>
          <Text style={styles.nutritionBadgeTitle}>EQUILÍBRIO</Text>
          <Text style={styles.nutritionBadgeText}>UM PRATO DE CADA VEZ</Text>
        </View>
      </View>
      <View style={[styles.spark, styles.nutritionSparkOne]} />
      <View style={[styles.spark, styles.nutritionSparkTwo]} />
    </View>
  );
}

function ProgressArtwork() {
  return (
    <View style={styles.progressCanvas}>
      <View style={styles.progressCard}>
        <View style={styles.progressCardHeader}>
          <View>
            <Text style={styles.progressEyebrow}>SEU DESEMPENHO</Text>
            <Text style={styles.progressHeading}>Evolução semanal</Text>
          </View>
          <View style={styles.progressIndicator}>
            <View style={styles.progressIndicatorDot} />
            <Text style={styles.progressIndicatorText}>ATIVO</Text>
          </View>
        </View>

        <View style={styles.progressValueRow}>
          <Text style={styles.progressValue}>82<Text style={styles.progressPercent}>%</Text></Text>
          <View style={styles.progressChange}>
            <Text style={styles.progressChangeArrow}>↗</Text>
            <Text style={styles.progressChangeText}>+12%</Text>
          </View>
        </View>

        <View style={styles.progressTrack}>
          <View style={styles.progressTrackFill} />
        </View>

        <View style={styles.chart}>
          {[34, 51, 43, 69, 58, 84, 100].map((height, index) => (
            <View key={index} style={styles.chartColumn}>
              <View
                style={[
                  styles.chartBar,
                  { height: `${height}%` },
                  index === 6 && styles.chartBarCurrent,
                ]}
              />
            </View>
          ))}
        </View>
        <View style={styles.chartLabels}>
          {["S", "T", "Q", "Q", "S", "S", "D"].map((day, index) => (
            <Text key={index} style={styles.chartLabel}>{day}</Text>
          ))}
        </View>
      </View>
      <View style={styles.progressFloatingCard}>
        <View style={styles.progressFloatingMark}>
          <Text style={styles.progressFloatingIcon}>↗</Text>
        </View>
        <View>
          <Text style={styles.progressFloatingValue}>+12%</Text>
          <Text style={styles.progressFloatingCaption}>CONSISTÊNCIA</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  orbitOuter: {
    position: "absolute",
    width: 278,
    height: 278,
    borderRadius: 139,
    borderWidth: 1,
    borderColor: "rgba(168,242,61,0.13)",
  },
  orbitInner: {
    position: "absolute",
    width: 222,
    height: 222,
    borderRadius: 111,
    borderWidth: 1,
    borderColor: "rgba(168,242,61,0.08)",
  },
  floorGlow: {
    position: "absolute",
    bottom: 12,
    width: 210,
    height: 22,
    borderRadius: 110,
    backgroundColor: "rgba(168,242,61,0.12)",
  },
  trainingCanvas: {
    width: 320,
    height: 290,
    alignItems: "center",
    justifyContent: "center",
  },
  trainingHalo: {
    position: "absolute",
    width: 188,
    height: 188,
    borderRadius: 94,
    backgroundColor: "rgba(168,242,61,0.07)",
    borderWidth: 1,
    borderColor: "rgba(168,242,61,0.17)",
  },
  dumbbell: {
    width: 260,
    height: 124,
    alignItems: "center",
    justifyContent: "center",
  },
  dumbbellBar: {
    position: "absolute",
    width: 184,
    height: 13,
    borderRadius: 8,
    backgroundColor: "#C9D6CB",
    shadowColor: "#A8F23D",
    shadowOpacity: 0.25,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 0 },
  },
  plate: {
    position: "absolute",
    width: 25,
    height: 98,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: "#435747",
    backgroundColor: "#1A2B20",
    alignItems: "center",
    justifyContent: "center",
  },
  plateLeftOuter: { left: 28, height: 80, backgroundColor: "#223829" },
  plateLeftInner: { left: 55, height: 108, backgroundColor: "#A8F23D", borderColor: "#D3FF91" },
  plateRightInner: { right: 55, height: 108, backgroundColor: "#A8F23D", borderColor: "#D3FF91" },
  plateRightOuter: { right: 28, height: 80, backgroundColor: "#223829" },
  plateGroove: {
    width: 5,
    height: "70%",
    borderRadius: 3,
    backgroundColor: "rgba(5,15,8,0.34)",
  },
  dumbbellGrip: {
    position: "absolute",
    width: 48,
    height: 18,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "#E7F0E6",
    backgroundColor: "#718276",
  },
  weightTag: {
    position: "absolute",
    top: 202,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(168,242,61,0.25)",
    backgroundColor: "rgba(12,25,15,0.92)",
  },
  tagDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary },
  weightTagText: { color: colors.white, fontSize: 10, fontWeight: "900", letterSpacing: 1.4 },
  spark: {
    position: "absolute",
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  sparkOne: { top: 61, left: 65 },
  sparkTwo: { top: 93, right: 58, width: 4, height: 4 },
  sparkThree: { bottom: 49, right: 92, width: 5, height: 5 },
  trainingCaption: {
    position: "absolute",
    bottom: 5,
    alignItems: "center",
    gap: 3,
  },
  artworkOverline: { color: colors.primary, fontSize: 8, fontWeight: "900", letterSpacing: 2.6 },
  artworkCaption: { color: "rgba(244,247,242,0.52)", fontSize: 8, fontWeight: "800", letterSpacing: 1.3 },
  nutritionCanvas: {
    width: 320,
    height: 290,
    alignItems: "center",
    justifyContent: "center",
  },
  plateShadow: {
    position: "absolute",
    bottom: 38,
    width: 188,
    height: 22,
    borderRadius: 100,
    backgroundColor: "rgba(0,0,0,0.34)",
  },
  mealPlate: {
    width: 214,
    height: 214,
    borderRadius: 107,
    backgroundColor: "#E6ECE2",
    padding: 9,
    shadowColor: "#A8F23D",
    shadowOpacity: 0.16,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  plateRim: {
    flex: 1,
    borderRadius: 100,
    borderWidth: 2,
    borderColor: "#D0D9CD",
    padding: 9,
  },
  plateCenter: {
    flex: 1,
    overflow: "hidden",
    borderRadius: 100,
    backgroundColor: "#263D2B",
  },
  mealProtein: {
    position: "absolute",
    width: 93,
    height: 65,
    top: 15,
    left: 42,
    borderRadius: 42,
    backgroundColor: "#D48C55",
    transform: [{ rotate: "-18deg" }],
    borderWidth: 4,
    borderColor: "#E7B17A",
  },
  mealCarbs: {
    position: "absolute",
    width: 83,
    height: 66,
    bottom: 12,
    left: 7,
    borderRadius: 38,
    backgroundColor: "#E7D19B",
    transform: [{ rotate: "18deg" }],
  },
  mealGreensA: {
    position: "absolute",
    width: 83,
    height: 93,
    bottom: 4,
    right: 6,
    borderRadius: 48,
    backgroundColor: "#6C9B4B",
    transform: [{ rotate: "-25deg" }],
  },
  mealGreensB: {
    position: "absolute",
    width: 68,
    height: 54,
    top: 4,
    right: 0,
    borderRadius: 38,
    backgroundColor: "#9BC66A",
    transform: [{ rotate: "23deg" }],
  },
  mealTomato: {
    position: "absolute",
    width: 32,
    height: 32,
    left: 28,
    top: 33,
    borderRadius: 16,
    backgroundColor: "#D76F4C",
    borderWidth: 3,
    borderColor: "#F2A17C",
  },
  mealSeeds: {
    position: "absolute",
    width: 26,
    height: 26,
    right: 38,
    bottom: 31,
    borderRadius: 13,
    backgroundColor: "#D6BA76",
    borderWidth: 4,
    borderColor: "#F0D99E",
  },
  nutritionBadge: {
    position: "absolute",
    bottom: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: "rgba(168,242,61,0.2)",
    backgroundColor: "rgba(12,25,15,0.95)",
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  nutritionBadgeMark: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "rgba(168,242,61,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  leafStem: { width: 2, height: 14, backgroundColor: colors.primary, transform: [{ rotate: "25deg" }] },
  leafLeft: {
    position: "absolute",
    width: 8,
    height: 5,
    top: 5,
    left: 4,
    borderRadius: 8,
    backgroundColor: colors.primary,
    transform: [{ rotate: "28deg" }],
  },
  leafRight: {
    position: "absolute",
    width: 8,
    height: 5,
    top: 9,
    right: 3,
    borderRadius: 8,
    backgroundColor: colors.primary,
    transform: [{ rotate: "-28deg" }],
  },
  nutritionBadgeTitle: { color: colors.white, fontSize: 8, fontWeight: "900", letterSpacing: 1.2 },
  nutritionBadgeText: { color: "rgba(244,247,242,0.5)", fontSize: 7, fontWeight: "700", letterSpacing: 0.65, marginTop: 2 },
  nutritionSparkOne: { top: 48, left: 62 },
  nutritionSparkTwo: { right: 58, top: 71, width: 4, height: 4 },
  progressCanvas: {
    width: 320,
    height: 290,
    alignItems: "center",
    justifyContent: "center",
  },
  progressCard: {
    width: 282,
    height: 222,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(168,242,61,0.22)",
    backgroundColor: "#101D14",
    paddingHorizontal: 17,
    paddingTop: 17,
    paddingBottom: 12,
    shadowColor: "#000000",
    shadowOpacity: 0.3,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 12 },
    elevation: 9,
  },
  progressCardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  progressEyebrow: { color: "rgba(244,247,242,0.48)", fontSize: 7, fontWeight: "900", letterSpacing: 1.4 },
  progressHeading: { color: colors.white, fontSize: 13, fontWeight: "800", marginTop: 4 },
  progressIndicator: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: "rgba(168,242,61,0.1)",
  },
  progressIndicatorDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.primary },
  progressIndicatorText: { color: colors.primary, fontSize: 7, fontWeight: "900", letterSpacing: 0.8 },
  progressValueRow: { flexDirection: "row", alignItems: "center", gap: 9, marginTop: 13 },
  progressValue: { color: colors.white, fontSize: 42, lineHeight: 46, fontWeight: "900", letterSpacing: -2 },
  progressPercent: { color: colors.primary, fontSize: 23 },
  progressChange: { flexDirection: "row", alignItems: "center", gap: 3, marginTop: 7 },
  progressChangeArrow: { color: colors.primary, fontSize: 14, fontWeight: "900" },
  progressChangeText: { color: colors.primary, fontSize: 10, fontWeight: "900" },
  progressTrack: { height: 5, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.09)", overflow: "hidden", marginTop: 4 },
  progressTrackFill: { width: "82%", height: "100%", borderRadius: 3, backgroundColor: colors.primary },
  chart: {
    height: 55,
    marginTop: 13,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 9,
  },
  chartColumn: { flex: 1, height: "100%", justifyContent: "flex-end" },
  chartBar: { width: "100%", borderTopLeftRadius: 5, borderTopRightRadius: 5, backgroundColor: "rgba(168,242,61,0.28)" },
  chartBarCurrent: { backgroundColor: colors.primary },
  chartLabels: { flexDirection: "row", justifyContent: "space-between", marginTop: 5 },
  chartLabel: { color: "rgba(244,247,242,0.38)", fontSize: 7, fontWeight: "800" },
  progressFloatingCard: {
    position: "absolute",
    right: 2,
    bottom: 7,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: "rgba(168,242,61,0.24)",
    backgroundColor: "#1A2A1E",
  },
  progressFloatingMark: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(168,242,61,0.15)" },
  progressFloatingIcon: { color: colors.primary, fontSize: 17, fontWeight: "900" },
  progressFloatingValue: { color: colors.primary, fontSize: 10, fontWeight: "900" },
  progressFloatingCaption: { color: "rgba(244,247,242,0.48)", fontSize: 6, fontWeight: "900", letterSpacing: 0.7, marginTop: 1 },
});
