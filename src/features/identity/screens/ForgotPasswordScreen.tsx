import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { AuthApiError, requestPasswordReset } from "../../../shared/auth/authService";
import { AuthField } from "../../../shared/components/auth/AuthField";
import { AuthScreenLayout } from "../../../shared/components/auth/AuthScreenLayout";
import { PrimaryButton } from "../../../shared/components/PrimaryButton";
import type { ThemeColors } from "../../../shared/theme/colors";
import { useTheme, useThemedStyles } from "../../../shared/theme/ThemeProvider";

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function ForgotPasswordScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  async function handleRequest() {
    if (!isValidEmail(email)) {
      setError("Digite um endereço de e-mail válido.");
      setSent(false);
      return;
    }

    setLoading(true);
    setError("");
    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch (reason) {
      setSent(false);
      setError(
        reason instanceof AuthApiError
          ? reason.message
          : "Não foi possível solicitar a redefinição. Tente novamente."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthScreenLayout
      title="Recupere seu acesso"
      subtitle="Vamos ajudar você a voltar para sua jornada."
      compactHero
      footer={
        <View style={styles.footerRow}>
          <Text style={styles.footerText}>Lembrou sua senha?</Text>
          <Pressable accessibilityRole="link" hitSlop={10} onPress={() => router.replace("/")}>
            <Text style={styles.footerLink}>Voltar ao login</Text>
          </Pressable>
        </View>
      }
    >
      <Text style={styles.description}>
        Informe o e-mail associado à sua conta. Se ele estiver cadastrado, enviaremos um link seguro para criar uma nova senha.
      </Text>

      <AuthField
        label="E-mail"
        icon="mail"
        value={email}
        onChangeText={(value) => {
          setEmail(value);
          setError("");
          setSent(false);
        }}
        error={error && !sent ? error : undefined}
        placeholder="seu@email.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="done"
        onSubmitEditing={handleRequest}
      />

      {sent ? (
        <View style={styles.successPanel}>
          <Text style={styles.successTitle}>Solicitação recebida</Text>
          <Text style={styles.successText}>
            Caso exista uma conta com esse endereço, você receberá um e-mail com as instruções. Verifique também sua pasta de spam.
          </Text>
        </View>
      ) : null}

      <PrimaryButton
        title={sent ? "Enviar novamente" : "Enviar link de recuperação"}
        onPress={handleRequest}
        loading={loading}
        disabled={loading}
        style={styles.submit}
      />
    </AuthScreenLayout>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  description: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 21,
    marginBottom: 22,
  },
  successPanel: {
    borderWidth: 1,
    borderColor: "rgba(168,242,61,0.24)",
    backgroundColor: "rgba(168,242,61,0.08)",
    borderRadius: 16,
    padding: 15,
    marginBottom: 16,
  },
  successTitle: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: "900",
    marginBottom: 5,
  },
  successText: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 19,
  },
  submit: { marginTop: 5 },
  footerRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  footerText: { color: colors.textMuted, fontSize: 13 },
  footerLink: { color: colors.primary, fontSize: 13, fontWeight: "900" },
});
