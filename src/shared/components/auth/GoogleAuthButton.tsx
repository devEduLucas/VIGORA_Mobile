import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import type { ThemeColors } from "../../theme/colors";
import { useTheme, useThemedStyles } from "../../theme/ThemeProvider";

export function GoogleAuthButton() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  function handlePress() {
    Alert.alert(
      "Entrar com Google",
      "A integração com o Google ainda não foi habilitada nesta versão. Por enquanto, utilize seu e-mail e senha."
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.dividerRow}>
        <View style={styles.divider} />
        <Text style={styles.dividerLabel}>OU CONTINUE COM</Text>
        <View style={styles.divider} />
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Continuar com Google"
        onPress={handlePress}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <View style={styles.googleMark}>
          <Text style={styles.googleLetter}>G</Text>
        </View>
        <Text style={styles.buttonLabel}>Continuar com Google</Text>
      </Pressable>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  container: { marginTop: 19 },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 16,
  },
  divider: {
    flex: 1,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.10)",
  },
  dividerLabel: {
    color: colors.textSubtle,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1.25,
  },
  button: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 15,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  googleMark: {
    width: 25,
    height: 25,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.white,
    marginRight: 11,
  },
  googleLetter: {
    color: "#4285F4",
    fontSize: 17,
    fontWeight: "900",
  },
  buttonLabel: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "700",
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.99 }],
  },
});
