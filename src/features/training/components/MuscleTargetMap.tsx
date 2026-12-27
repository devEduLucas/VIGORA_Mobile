import { StyleSheet, Text, View } from "react-native";
import { colors } from "../../../shared/theme/colors";

function MuscleFigure({ posterior = false }: { posterior?: boolean }) {
  return (
    <View style={styles.figure}>
      <View style={styles.head} />
      <View style={styles.neck} />
      <View style={[styles.arm, styles.armLeft]} />
      <View style={[styles.arm, styles.armRight]} />
      <View style={styles.torso}>
        <View style={styles.torsoCenter} />
        <View style={styles.torsoSideLeft} />
        <View style={styles.torsoSideRight} />
      </View>
      <View style={styles.pelvis} />
      {posterior ? (
        <>
          <View style={[styles.glute, styles.left]} />
          <View style={[styles.glute, styles.right]} />
        </>
      ) : (
        <>
          <View style={[styles.quadriceps, styles.left]} />
          <View style={[styles.quadriceps, styles.right]} />
        </>
      )}
      <View style={[styles.leg, styles.legLeft]} />
      <View style={[styles.leg, styles.legRight]} />
      <View style={[styles.knee, styles.kneeLeft]} />
      <View style={[styles.knee, styles.kneeRight]} />
      <View style={[styles.calf, styles.calfLeft]} />
      <View style={[styles.calf, styles.calfRight]} />
      <View style={[styles.foot, styles.footLeft]} />
      <View style={[styles.foot, styles.footRight]} />
    </View>
  );
}

export function MuscleTargetMap() {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Músculos trabalhados</Text>
      <View style={styles.figures}>
        <MuscleFigure />
        <MuscleFigure posterior />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#080D0A",
    padding: 14,
    gap: 6,
  },
  title: { color: colors.text, fontSize: 13, fontWeight: "800" },
  figures: {
    flexDirection: "row",
    justifyContent: "space-evenly",
    alignItems: "center",
    paddingTop: 4,
  },
  figure: { position: "relative", width: 104, height: 190, alignItems: "center" },
  head: { position: "absolute", top: 2, width: 22, height: 24, borderRadius: 12, backgroundColor: "#839187" },
  neck: { position: "absolute", top: 23, width: 10, height: 12, borderRadius: 5, backgroundColor: "#839187" },
  torso: { position: "absolute", top: 32, width: 48, height: 54, borderRadius: 18, backgroundColor: "#66776C" },
  torsoCenter: { position: "absolute", top: 4, left: 22, width: 3, height: 44, borderRadius: 2, backgroundColor: "#45554A" },
  torsoSideLeft: { position: "absolute", top: 18, left: 5, width: 12, height: 24, borderRadius: 8, backgroundColor: "#849187" },
  torsoSideRight: { position: "absolute", top: 18, right: 5, width: 12, height: 24, borderRadius: 8, backgroundColor: "#849187" },
  arm: { position: "absolute", top: 38, width: 12, height: 52, borderRadius: 8, backgroundColor: "#849187" },
  armLeft: { left: 19, transform: [{ rotate: "10deg" }] },
  armRight: { right: 19, transform: [{ rotate: "-10deg" }] },
  pelvis: { position: "absolute", top: 80, width: 44, height: 18, borderRadius: 10, backgroundColor: "#66776C" },
  leg: { position: "absolute", top: 94, width: 17, height: 43, borderRadius: 9, backgroundColor: "#849187" },
  legLeft: { left: 35 },
  legRight: { right: 35 },
  quadriceps: { position: "absolute", top: 99, width: 12, height: 34, borderRadius: 8, backgroundColor: "#FF4D5A" },
  glute: { position: "absolute", top: 82, width: 20, height: 18, borderRadius: 10, backgroundColor: "#FF4D5A" },
  left: { left: 36 },
  right: { right: 36 },
  knee: { position: "absolute", top: 132, width: 17, height: 17, borderRadius: 9, backgroundColor: "#9AA69E" },
  kneeLeft: { left: 35 },
  kneeRight: { right: 35 },
  calf: { position: "absolute", top: 146, width: 13, height: 31, borderRadius: 8, backgroundColor: "#75857A" },
  calfLeft: { left: 37 },
  calfRight: { right: 37 },
  foot: { position: "absolute", top: 174, width: 24, height: 9, borderRadius: 7, backgroundColor: "#3C4B40" },
  footLeft: { left: 25 },
  footRight: { right: 25 },
});
