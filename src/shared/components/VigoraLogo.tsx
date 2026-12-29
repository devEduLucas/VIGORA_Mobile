import { StyleSheet, Text, View } from "react-native";
import type { ThemeColors } from "../theme/colors";
import { useTheme, useThemedStyles } from "../theme/ThemeProvider";

interface VigoraLogoProps {
  compact?: boolean;
}

export function VigoraLogo({ compact = false }: VigoraLogoProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <View style={styles.mark} accessibilityLabel="Símbolo VIGORA">
        <View style={styles.leftStroke} />
        <View style={styles.rightStroke} />
        <View style={styles.spark} />
      </View>
      {!compact ? (
        <View>
          <Text style={styles.wordmark}>VIGORA</Text>
          <Text style={styles.tagline}>
            FITNESS · NUTRIÇÃO · EVOLUÇÃO · TREINO
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  mark: { width: 36, height: 34, justifyContent: "center", alignItems: "center" },
  leftStroke: {
    position: "absolute",
    width: 8,
    height: 31,
    borderRadius: 8,
    backgroundColor: colors.primary,
    transform: [{ rotate: "-23deg" }, { translateX: -6 }, { translateY: -1 }],
  },
  rightStroke: {
    position: "absolute",
    width: 8,
    height: 31,
    borderRadius: 8,
    backgroundColor: colors.white,
    transform: [{ rotate: "23deg" }, { translateX: 6 }, { translateY: -1 }],
  },
  spark: {
    position: "absolute",
    width: 7,
    height: 7,
    borderRadius: 7,
    right: 1,
    top: 0,
    backgroundColor: colors.primary,
  },
  wordmark: {
    color: colors.white,
    fontSize: 19,
    fontWeight: "900",
    letterSpacing: 3.2,
  },
  tagline: {
    color: "rgba(244,247,242,0.76)",
    fontSize: 6.5,
    fontWeight: "800",
    letterSpacing: 0.75,
    marginTop: 3,
  },
});
