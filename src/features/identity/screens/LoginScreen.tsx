import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { AuthApiError, signIn } from "../../../shared/auth/authService";
import { AuthField } from "../../../shared/components/auth/AuthField";
import { AuthScreenLayout } from "../../../shared/components/auth/AuthScreenLayout";
import { PrimaryButton } from "../../../shared/components/PrimaryButton";
import { colors } from "../../../shared/theme/colors";

export function LoginScreen() {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSignIn() {
    if (!email.trim() || !senha) {
      setError("Informe seu e-mail e sua senha para continuar.");
      return;
    }

    setError("");
    setLoading(true);

    try {
      await signIn(email, senha);
      router.replace("/home");
    } catch (reason) {
      setError(
        reason instanceof AuthApiError
          ? reason.message
          : "Não foi possível entrar. Tente novamente."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthScreenLayout
      title="Bem-vindo de volta"
      subtitle="Seu próximo nível começa hoje."
      footer={
        <View style={styles.footerRow}>
          <Text style={styles.footerText}>Ainda não tem uma conta?</Text>
          <Pressable
            accessibilityRole="link"
            hitSlop={10}
            onPress={() => router.push("/register")}
          >
            <Text style={styles.footerLink}>Criar conta</Text>
          </Pressable>
        </View>
      }
    >
      {error ? (
        <View accessibilityRole="alert" style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      <AuthField
        label="E-mail"
        icon="mail"
        value={email}
        onChangeText={(value) => {
          setEmail(value);
          if (error) setError("");
        }}
        placeholder="seu@email.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
      />

      <AuthField
        label="Senha"
        icon="lock"
        password
        value={senha}
        onChangeText={(value) => {
          setSenha(value);
          if (error) setError("");
        }}
        placeholder="Digite sua senha"
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="done"
        onSubmitEditing={handleSignIn}
      />

      <PrimaryButton
        title="Entrar no VIGORA"
        onPress={handleSignIn}
        loading={loading}
        disabled={!email.trim() || !senha}
        style={styles.submit}
      />

      <View style={styles.secureNote}>
        <View style={styles.secureDot} />
        <Text style={styles.secureText}>Sua jornada, protegida do início ao fim.</Text>
      </View>
    </AuthScreenLayout>
  );
}

const styles = StyleSheet.create({
  submit: { marginTop: 8 },
  footerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  footerText: { color: colors.textMuted, fontSize: 13 },
  footerLink: { color: colors.primary, fontSize: 13, fontWeight: "900" },
  errorBox: {
    backgroundColor: colors.dangerBackground,
    borderColor: "rgba(255,119,119,0.24)",
    borderWidth: 1,
    borderRadius: 13,
    paddingHorizontal: 13,
    paddingVertical: 11,
    marginBottom: 16,
  },
  errorText: { color: colors.danger, fontSize: 12, lineHeight: 18 },
  secureNote: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    marginTop: 16,
  },
  secureDot: { width: 6, height: 6, borderRadius: 6, backgroundColor: colors.primary },
  secureText: { color: colors.textSubtle, fontSize: 10 },
});
