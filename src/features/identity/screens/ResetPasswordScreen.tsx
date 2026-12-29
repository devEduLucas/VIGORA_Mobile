import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { AuthApiError, resetPassword } from "../../../shared/auth/authService";
import { AuthField } from "../../../shared/components/auth/AuthField";
import { AuthScreenLayout } from "../../../shared/components/auth/AuthScreenLayout";
import { PrimaryButton } from "../../../shared/components/PrimaryButton";
import type { ThemeColors } from "../../../shared/theme/colors";
import { useTheme, useThemedStyles } from "../../../shared/theme/ThemeProvider";

export function ResetPasswordScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ token?: string | string[] }>();
  const token = Array.isArray(params.token) ? params.token[0] : params.token;
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [loading, setLoading] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [error, setError] = useState("");

  async function handleReset() {
    if (!token) {
      setError("Abra o link enviado por e-mail para continuar.");
      return;
    }
    if (password.length < 8) {
      setError("A nova senha precisa ter pelo menos 8 caracteres.");
      return;
    }
    if (password !== confirmation) {
      setError("As senhas não coincidem.");
      return;
    }

    setLoading(true);
    setError("");
    try {
      await resetPassword(token, password);
      setCompleted(true);
    } catch (reason) {
      setError(
        reason instanceof AuthApiError
          ? reason.message
          : "Não foi possível atualizar sua senha. Solicite um novo link."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthScreenLayout
      title={completed ? "Senha atualizada" : "Crie uma nova senha"}
      subtitle={completed
        ? "Seu acesso está protegido com a nova senha."
        : "Escolha uma senha segura para continuar no VIGORA."}
      compactHero
      footer={
        <View style={styles.footerRow}>
          <Text style={styles.footerText}>Já está tudo certo?</Text>
          <Pressable accessibilityRole="link" hitSlop={10} onPress={() => router.replace("/")}>
            <Text style={styles.footerLink}>Ir para o login</Text>
          </Pressable>
        </View>
      }
    >
      {completed ? (
        <View style={styles.successPanel}>
          <Text style={styles.successTitle}>Tudo pronto</Text>
          <Text style={styles.successText}>
            Sua senha foi alterada. Entre novamente usando sua nova credencial.
          </Text>
        </View>
      ) : (
        <>
          {!token ? (
            <Text style={styles.description}>
              Esta tela precisa ser aberta pelo link de redefinição enviado ao seu e-mail.
            </Text>
          ) : null}

          <AuthField
            label="Nova senha"
            icon="lock"
            password
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              setError("");
            }}
            placeholder="Mínimo de 8 caracteres"
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="next"
          />

          <AuthField
            label="Confirmar nova senha"
            icon="lock"
            password
            value={confirmation}
            onChangeText={(value) => {
              setConfirmation(value);
              setError("");
            }}
            placeholder="Digite novamente sua senha"
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="done"
            onSubmitEditing={handleReset}
          />

          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

          <PrimaryButton
            title="Salvar nova senha"
            onPress={handleReset}
            loading={loading}
            disabled={loading || !token}
            style={styles.submit}
          />
        </>
      )}

      {completed ? (
        <PrimaryButton title="Entrar no VIGORA" onPress={() => router.replace("/")} style={styles.submit} />
      ) : null}
    </AuthScreenLayout>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  description: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 21,
    marginBottom: 20,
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
  error: {
    color: colors.danger,
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 12,
  },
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
});
