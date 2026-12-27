import { Image, StyleSheet, Text, View } from "react-native";
import { colors } from "../../../shared/theme/colors";

const squatMuscleMap = require("../../../../assets/exercises/squat-muscle-map.jpg");

export function MuscleTargetMap() {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Músculos trabalhados</Text>
      <Image
        source={squatMuscleMap}
        accessibilityLabel="Vista anterior com quadríceps destacados e vista posterior com glúteos destacados"
        resizeMode="contain"
        style={styles.image}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#080D0A",
    paddingHorizontal: 12,
    paddingTop: 13,
    paddingBottom: 8,
    gap: 7,
  },
  title: { color: colors.text, fontSize: 13, fontWeight: "800" },
  image: { width: "100%", aspectRatio: 1.19 },
});
