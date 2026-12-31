import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  AuthApiError,
  confirmEmailVerification,
  hasStoredSession,
  refreshAccessToken,
  requestEmailVerification,
} from "../../../shared/auth/authService";
import { AuthField } from "../../../shared/components/auth/AuthField";
import { AuthScreenLayout } from "../../../shared/components/auth/AuthScreenLayout";
import { PrimaryButton } from "../../../shared/components/PrimaryButton";
import type { ThemeColors } from "../../../shared/theme/colors";
import { useTheme, useThemedStyles } from "../../../shared/theme/ThemeProvider";

type VerificationStatus = "idle" | "sending" | "sent" | "verifying" | "verified" | "error";

function firstParam(value?: string | string[]): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export function VerifyEmailScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const params = useLocalSearchParams<{
    email?: string | string[];
    token?: string | string[];
    verified?: string | string[];
  }>();
  const initialEmail = firstParam(params.email);
  const token = firstParam(params.token);
  const alreadyVerified = firstParam(params.verified) === "true";
  const [email, setEmail] = useState(initialEmail);
  const [status, setStatus] = useState<VerificationStatus>(
    token ? "verifying" : alreadyVerified ? "verified" : "idle"
  );
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const started = useRef("");

  useEffect(() => {
    const actionKey = token ? "token:" + token : initialEmail ? "email:" + initialEmail : "";
    if (!actionKey || started.current === actionKey) return;
    started.current = actionKey;

    async function runInitialAction() {
      if (token) {
        setStatus("verifying");
        try {
          await confirmEmailVerification(token);
          setStatus("verified");
          setError("");
        } catch (reason) {
          setStatus("error");
          setError(
            reason instanceof AuthApiError
              ? reason.message
              : "Não foi possível confirmar seu e-mail. Solicite um novo link."
          );
        }
        return;
      }

      if (initialEmail) {
        setStatus("sending");
        try {
          await requestEmailVerification(initialEmail);
          setStatus("sent");
        } catch (reason) {
          setStatus("error");
          setError(
            reason instanceof AuthApiError
              ? reason.message
              : "Não foi possível enviar o link de confirmação."
          );
        }
      }
    }

    void runInitialAction();
  }, [initialEmail, token]);

  async function handleResend() {
    if (!email.trim()) {
      setError("Informe o e-mail utilizado no cadastro.");
      setStatus("error");
      return;
    }

    setLoading(true);
    setError("");
    try {
      await requestEmailVerification(email);
      setStatus("sent");
    } catch (reason) {
      setStatus("error");
      setError(
        reason instanceof AuthApiError
          ? reason.message
          : "Não foi possível enviar o link. Tente novamente."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleContinue() {
    const hasSession = await hasStoredSession();
    if (!hasSession) {
      router.replace("/");
      return;
    }

    try {
      // The session created at registration carries email_verified=false.
      // Rotate the refresh token after confirmation to obtain a fresh access token.
      const accessToken = await refreshAccessToken();
      router.replace(accessToken ? "/home" : "/");
    } catch {
      router.replace("/");
    }
  }

  const verified = status === "verified";

  return (
    <AuthScreenLayout
      title={verified ? "E-mail confirmado" : "Confirme seu e-mail"}
      subtitle={verified
        ? "Seu endereço foi validado com sucesso."
        : "Mais um passo para manter sua conta VIGORA protegida."}
      compactHero
      footer={
        <View style={styles.footerRow}>
          <Text style={styles.footerText}>Quer voltar?</Text>
          <Pressable accessibilityRole="link" hitSlop={10} onPress={() => router.replace("/")}>
            <Text style={styles.footerLink}>Ir para o login</Text>
          </Pressable>
        </View>
      }
    >
      {verified ? (
        <>
          <View style={styles.successPanel}>
            <Text style={styles.successTitle}>Confirmação concluída</Text>
            <Text style={styles.successText}>
              Seu endereço de e-mail foi confirmado. Você já pode continuar no VIGORA.
            </Text>
          </View>
          <PrimaryButton title="Continuar" onPress={handleContinue} style={styles.submit} />
        </>
      ) : (
        <>
          <Text style={styles.description}>
            Enviaremos um link de confirmação para o endereço informado. Abra a mensagem no seu dispositivo para concluir a validação.
          </Text>

          <AuthField
            label="E-mail"
            icon="mail"
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              setError("");
              if (status === "error") setStatus("idle");
            }}
            placeholder="seu@email.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="done"
            onSubmitEditing={handleResend}
          />

          {status === "sending" || status === "verifying" ? (
            <Text style={styles.statusText}>
              {status === "sending" ? "Enviando link de confirmação..." : "Validando seu link..."}
            </Text>
          ) : null}

          {status === "sent" ? (
            <View style={styles.successPanel}>
              <Text style={styles.successTitle}>Confira sua caixa de entrada</Text>
              <Text style={styles.successText}>
                Se o endereço estiver pendente de confirmação, enviaremos um link. Confira também a pasta de spam.
              </Text>
            </View>
          ) : null}

          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

          <PrimaryButton
            title={status === "sent" ? "Enviar outro link" : "Enviar link de confirmação"}
            onPress={handleResend}
            loading={loading || status === "sending" || status === "verifying"}
            disabled={loading || status === "sending" || status === "verifying"}
            style={styles.submit}
          />
        </>
      )}
    </AuthScreenLayout>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  description: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 21,
    marginBottom: 21,
  },
  statusText: {
    color: colors.textMuted,
    fontSize: 12,
    marginBottom: 12,
    textAlign: "center",
  },
  successPanel: {
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primaryMuted,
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
