import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { AuthApiError, signIn } from "../../../shared/auth/authService";
import { AuthField } from "../../../shared/components/auth/AuthField";
import { AuthScreenLayout } from "../../../shared/components/auth/AuthScreenLayout";
import { GoogleAuthButton } from "../../../shared/components/auth/GoogleAuthButton";
import { PrimaryButton } from "../../../shared/components/PrimaryButton";
import type { ThemeColors } from "../../../shared/theme/colors";
import { useTheme, useThemedStyles } from "../../../shared/theme/ThemeProvider";

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function LoginScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; senha?: string }>({});
  const [formError, setFormError] = useState("");

  async function handleSignIn() {
    const nextErrors: { email?: string; senha?: string } = {};
    if (!email.trim()) nextErrors.email = "Informe seu e-mail.";
    else if (!isValidEmail(email)) nextErrors.email = "Digite um endereço de e-mail válido.";
    if (!senha) nextErrors.senha = "Informe sua senha.";

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setFormError("");
      return;
    }

    setFieldErrors({});
    setFormError("");
    setLoading(true);

    try {
      await signIn(email, senha);
      router.replace("/home");
    } catch (reason) {
      if (reason instanceof AuthApiError && reason.code === "EMAIL_NOT_VERIFIED") {
        router.replace({
          pathname: "/verify-email",
          params: { email: email.trim().toLowerCase() },
        });
        return;
      }

      const next: { email?: string; senha?: string } = {};
      if (reason instanceof AuthApiError) {
        if (reason.fieldErrors?.email) next.email = reason.fieldErrors.email;
        if (reason.fieldErrors?.senha) next.senha = reason.fieldErrors.senha;
        if (reason.code === "INVALID_CREDENTIALS" && !next.email && !next.senha) {
          next.senha = reason.message;
        }
      }

      if (Object.keys(next).length > 0) {
        setFieldErrors(next);
      } else {
        setFormError(
          reason instanceof AuthApiError
            ? reason.message
            : "Não foi possível entrar. Tente novamente."
        );
      }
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
      <AuthField
        label="E-mail"
        icon="mail"
        value={email}
        error={fieldErrors.email}
        onChangeText={(value) => {
          setEmail(value);
          setFieldErrors((current) => ({ ...current, email: undefined }));
          setFormError("");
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
        error={fieldErrors.senha}
        onChangeText={(value) => {
          setSenha(value);
          setFieldErrors((current) => ({ ...current, senha: undefined }));
          setFormError("");
        }}
        placeholder="Digite sua senha"
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="done"
        onSubmitEditing={handleSignIn}
      />

      {formError ? <Text accessibilityRole="alert" style={styles.formError}>{formError}</Text> : null}

      <View style={styles.forgotRow}>
        <Pressable
          accessibilityRole="link"
          hitSlop={10}
          onPress={() => router.push("/forgot-password")}
        >
          <Text style={styles.footerLink}>Esqueci minha senha</Text>
        </Pressable>
      </View>

      <PrimaryButton
        title="Entrar no VIGORA"
        onPress={handleSignIn}
        loading={loading}
        disabled={loading}
        style={styles.submit}
      />

      <GoogleAuthButton onSuccess={() => router.replace("/home")} />
    </AuthScreenLayout>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  submit: { marginTop: 8 },
  forgotRow: {
    alignItems: "flex-end",
    marginTop: -5,
    marginBottom: 13,
  },
  formError: {
    color: colors.danger,
    fontSize: 12,
    lineHeight: 18,
    marginTop: -5,
    marginBottom: 10,
  },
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
