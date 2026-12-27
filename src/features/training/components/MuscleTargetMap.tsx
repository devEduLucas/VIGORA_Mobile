import { StyleSheet, Text, View } from "react-native";
import { colors } from "../../../shared/theme/colors";

function MuscleFigure({ posterior = false }: { posterior?: boolean }) {
  return (
    <View style={styles.figure} accessibilityLabel={posterior ? "Vista posterior com glúteos destacados" : "Vista anterior com quadríceps destacados"}>
      <View style={styles.head} />
      <View style={styles.neck} />
      <View style={[styles.arm, styles.armLeft]} />
      <View style={[styles.arm, styles.armRight]} />
      <View style={styles.torso}>
        <View style={[styles.torsoLine, posterior && styles.posteriorLine]} />
      </View>
      <View style={styles.pelvis} />
      {posterior ? (
        <>
          <View style={[styles.glute, styles.gluteLeft]} />
          <View style={[styles.glute, styles.gluteRight]} />
        </>
      ) : (
        <>
          <View style={[styles.quadriceps, styles.quadricepsLeft]} />
          <View style={[styles.quadriceps, styles.quadricepsRight]} />
        </>
      )}
      <View style={[styles.upperLeg, styles.upperLegLeft]} />
      <View style={[styles.upperLeg, styles.upperLegRight]} />
      <View style={[styles.lowerLeg, styles.lowerLegLeft]} />
      <View style={[styles.lowerLeg, styles.lowerLegRight]} />
      <View style={[styles.foot, styles.footLeft]} />
      <View style={[styles.foot, styles.footRight]} />
    </View>
  );
}

export function MuscleTargetMap() {
  return (
    <View style={styles.card}>
      <View style={styles.heading}>
        <View style={styles.headingCopy}>
          <Text style={styles.eyebrow}>MAPA MUSCULAR</Text>
          <Text style={styles.title}>Músculos recrutados</Text>
        </View>
        <View style={styles.legend}>
          <View style={styles.legendDot} />
          <Text style={styles.legendText}>ALVO</Text>
        </View>
      </View>

      <View style={styles.figuresRow}>
        <View style={styles.figureColumn}>
          <MuscleFigure />
          <Text style={styles.figureLabel}>ANTERIOR</Text>
          <Text style={styles.figureMuscles}>Quadríceps</Text>
        </View>
        <View style={styles.figureColumn}>
          <MuscleFigure posterior />
          <Text style={styles.figureLabel}>POSTERIOR</Text>
          <Text style={styles.figureMuscles}>Glúteo máximo</Text>
        </View>
      </View>

      <View style={styles.targetList}>
        <View style={styles.targetPill}>
          <View style={styles.targetDot} />
          <Text style={styles.targetText}>Quadríceps</Text>
        </View>
        <View style={styles.targetPill}>
          <View style={styles.targetDot} />
          <Text style={styles.targetText}>Glúteo máximo</Text>
        </View>
      </View>
      <Text style={styles.secondary}>
        **Músculos auxiliares:** adutores, posteriores da coxa, panturrilhas e musculatura do core.
      </Text>
      <Text style={styles.note}>Representação anatômica esquemática dos principais grupos envolvidos no agachamento.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: 16,
    gap: 12,
  },
  heading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  headingCopy: { gap: 4 },
  eyebrow: { color: colors.primary, fontSize: 8, fontWeight: "900", letterSpacing: 1.3 },
  title: { color: colors.text, fontSize: 15, fontWeight: "900" },
  legend: { flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 9, paddingHorizontal: 8, paddingVertical: 6, backgroundColor: "rgba(255,77,90,0.10)" },
  legendDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#FF4D5A" },
  legendText: { color: "#FF777F", fontSize: 7, fontWeight: "900", letterSpacing: 0.7 },
  figuresRow: { flexDirection: "row", justifyContent: "center", gap: 34, paddingTop: 2 },
  figureColumn: { alignItems: "center", gap: 5 },
  figure: { width: 112, height: 158, position: "relative", alignItems: "center" },
  head: { position: "absolute", top: 2, left: 44, width: 24, height: 24, borderRadius: 12, backgroundColor: "#87958B" },
  neck: { position: "absolute", top: 24, left: 51, width: 10, height: 12, borderRadius: 5, backgroundColor: "#87958B" },
  torso: { position: "absolute", top: 32, left: 31, width: 50, height: 47, borderRadius: 18, backgroundColor: "#65766C" },
  torsoLine: { position: "absolute", left: 24, top: 5, width: 2, height: 35, borderRadius: 1, backgroundColor: "rgba(7,16,11,0.35)" },
  posteriorLine: { left: 10, width: 30, height: 2, top: 22 },
  arm: { position: "absolute", top: 37, width: 13, height: 51, borderRadius: 8, backgroundColor: "#87958B" },
  armLeft: { left: 18, transform: [{ rotate: "14deg" }] },
  armRight: { right: 18, transform: [{ rotate: "-14deg" }] },
  pelvis: { position: "absolute", top: 74, left: 34, width: 44, height: 19, borderRadius: 10, backgroundColor: "#65766C" },
  upperLeg: { position: "absolute", top: 88, width: 16, height: 37, borderRadius: 9, backgroundColor: "#87958B" },
  upperLegLeft: { left: 37, transform: [{ rotate: "3deg" }] },
  upperLegRight: { right: 37, transform: [{ rotate: "-3deg" }] },
  quadriceps: { position: "absolute", top: 92, width: 11, height: 29, borderRadius: 7, backgroundColor: "#FF4D5A" },
  quadricepsLeft: { left: 39 },
  quadricepsRight: { right: 39 },
  glute: { position: "absolute", top: 76, width: 20, height: 17, borderRadius: 9, backgroundColor: "#FF4D5A" },
  gluteLeft: { left: 35 },
  gluteRight: { right: 35 },
  lowerLeg: { position: "absolute", top: 121, width: 13, height: 29, borderRadius: 8, backgroundColor: "#87958B" },
  lowerLegLeft: { left: 38 },
  lowerLegRight: { right: 38 },
  foot: { position: "absolute", top: 147, width: 22, height: 8, borderRadius: 5, backgroundColor: "#34463A" },
  footLeft: { left: 30 },
  footRight: { right: 30 },
  figureLabel: { color: colors.textSubtle, fontSize: 7, fontWeight: "900", letterSpacing: 1.1 },
  figureMuscles: { color: colors.text, fontSize: 9, fontWeight: "800" },
  targetList: { flexDirection: "row", flexWrap: "wrap", gap: 7, justifyContent: "center" },
  targetPill: { flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 10, borderWidth: 1, borderColor: "rgba(255,77,90,0.28)", backgroundColor: "rgba(255,77,90,0.10)", paddingHorizontal: 10, paddingVertical: 7 },
  targetDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#FF4D5A" },
  targetText: { color: "#FF9299", fontSize: 9, fontWeight: "900" },
  secondary: { color: colors.textMuted, fontSize: 9, lineHeight: 15, textAlign: "center" },
  note: { color: colors.textSubtle, fontSize: 8, lineHeight: 12, textAlign: "center" },
});
