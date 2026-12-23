import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { VigoraUser, getStoredUser, signOut } from "../shared/auth/authService";
import { VigoraLogo } from "../shared/components/VigoraLogo";
import { colors } from "../shared/theme/colors";

export default function HomeRoute() {
  const [user, setUser] = useState<VigoraUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getStoredUser()
      .then(setUser)
      .finally(() => setLoading(false));
  }, []);

  async function handleSignOut() {
    await signOut();
    router.replace("/");
  }

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <VigoraLogo />
      {loading ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : (
        <>
          <Text style={styles.eyebrow}>ACESSO CONFIRMADO</Text>
          <Text style={styles.title}>
            Olá, {user?.nomeCompleto?.trim().split(" ")[0] || "atleta"}.
          </Text>
          <Text style={styles.description}>
            Sua jornada no VIGORA começou. Estamos preparando seu espaço de treinamento,
            nutrição e evolução.
          </Text>
          <View style={styles.nextCard}>
            <Text style={styles.nextLabel}>PRÓXIMA ETAPA</Text>
            <Text style={styles.nextTitle}>Seu painel de evolução</Text>
            <Text style={styles.nextDescription}>
              Esta tela é temporária. O dashboard será construído sobre os próximos
              contratos do back-end.
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={handleSignOut}
            style={({ pressed }) => [styles.logout, pressed && styles.pressed]}
          >
            <Text style={styles.logoutText}>Sair da conta</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: 26,
    justifyContent: "center",
  },
  loader: { marginTop: 36 },
  eyebrow: {
    color: colors.primary,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 2,
    marginTop: 54,
    marginBottom: 10,
  },
  title: { color: colors.text, fontSize: 32, fontWeight: "900", letterSpacing: -0.6 },
  description: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 22,
    marginTop: 12,
    maxWidth: 340,
  },
  nextCard: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 22,
    padding: 20,
    marginTop: 32,
  },
  nextLabel: {
    color: colors.primary,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1.7,
  },
  nextTitle: { color: colors.text, fontSize: 18, fontWeight: "800", marginTop: 10 },
  nextDescription: { color: colors.textMuted, fontSize: 12, lineHeight: 19, marginTop: 6 },
  logout: {
    alignSelf: "flex-start",
    marginTop: 28,
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: 14,
    borderColor: colors.borderStrong,
    borderWidth: 1,
  },
  logoutText: { color: colors.text, fontSize: 13, fontWeight: "700" },
  pressed: { opacity: 0.7 },
});
