import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "../../theme/colors";

export function GoogleAuthButton() {
  function handlePress() {
    Alert.alert(
      "Google em breve",
      "A autenticação com Google ainda não está disponível no back-end VIGORA. Por enquanto, entre com seu e-mail e senha."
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
        accessibilityLabel="Continuar com Google, disponível em breve"
        accessibilityHint="A autenticação Google ainda está sendo preparada."
        onPress={handlePress}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <View style={styles.googleMark}>
          <Text style={styles.googleLetter}>G</Text>
        </View>

        <Text style={styles.buttonLabel}>Continuar com Google</Text>

        <View style={styles.soonBadge}>
          <Text style={styles.soonText}>EM BREVE</Text>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 19,
  },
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
  soonBadge: {
    position: "absolute",
    right: 12,
    top: -8,
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: "rgba(168,242,61,0.22)",
    backgroundColor: colors.background,
  },
  soonText: {
    color: colors.primary,
    fontSize: 7,
    fontWeight: "900",
    letterSpacing: 0.8,
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.99 }],
  },
});
