import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { AuthApiError, signUp } from "../../../shared/auth/authService";
import { AuthField } from "../../../shared/components/auth/AuthField";
import { AuthScreenLayout } from "../../../shared/components/auth/AuthScreenLayout";
import { GoogleAuthButton } from "../../../shared/components/auth/GoogleAuthButton";
import { LegalAcceptance } from "../../../shared/components/auth/LegalAcceptance";
import { PrimaryButton } from "../../../shared/components/PrimaryButton";
import { colors } from "../../../shared/theme/colors";

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function RegisterScreen() {
  const [nomeCompleto, setNomeCompleto] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [legalError, setLegalError] = useState("");

  async function handleSignUp() {
    if (nomeCompleto.trim().length < 2) {
      setError("Informe seu nome completo.");
      return;
    }
    if (!isValidEmail(email)) {
      setError("Digite um endereço de e-mail válido.");
      return;
    }
    if (senha.length < 12) {
      setError("Sua senha precisa ter pelo menos 12 caracteres.");
      return;
    }
    if (senha !== confirmacao) {
      setError("As senhas não coincidem.");
      return;
    }
    if (!legalAccepted) {
      setLegalError("Aceite os documentos para continuar com o cadastro.");
      return;
    }

    setError("");
    setLegalError("");
    setLoading(true);

    try {
      const result = await signUp(nomeCompleto, email, senha);

      if (result.legalAcceptanceRecorded) {
        router.replace("/home");
      } else {
        Alert.alert(
          "Conta criada",
          "Sua conta foi criada e a sessão está ativa, mas o servidor não confirmou o registro do aceite dos documentos. Antes do lançamento, essa etapa precisa ser validada.",
          [{ text: "Continuar", onPress: () => router.replace("/home") }]
        );
      }
    } catch (reason) {
      setError(
        reason instanceof AuthApiError
          ? reason.message
          : "Não foi possível criar sua conta. Tente novamente."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthScreenLayout
      title="Crie sua conta"
      subtitle="Sua evolução começa com uma decisão."
      compactHero
      footer={
        <View style={styles.footerRow}>
          <Text style={styles.footerText}>Já tem uma conta?</Text>
          <Pressable
            accessibilityRole="link"
            hitSlop={10}
            onPress={() => router.replace("/")}
          >
            <Text style={styles.footerLink}>Entrar</Text>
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
        label="Nome completo"
        icon="user"
        value={nomeCompleto}
        onChangeText={(value) => {
          setNomeCompleto(value);
          if (error) setError("");
        }}
        placeholder="Como podemos te chamar?"
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
      />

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
        placeholder="Mínimo de 12 caracteres"
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="next"
      />

      <View style={styles.passwordHint}>
        <View style={[styles.passwordDot, senha.length >= 12 && styles.passwordDotActive]} />
        <Text style={styles.passwordHintText}>
          {senha.length >= 12
            ? "Senha com tamanho mínimo atingido"
            : "Use pelo menos 12 caracteres"}
        </Text>
      </View>

      <AuthField
        label="Confirmar senha"
        icon="lock"
        password
        value={confirmacao}
        onChangeText={(value) => {
          setConfirmacao(value);
          if (error) setError("");
        }}
        placeholder="Digite sua senha novamente"
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="done"
        onSubmitEditing={handleSignUp}
      />

      <LegalAcceptance
        checked={legalAccepted}
        onChange={(checked) => {
          setLegalAccepted(checked);
          if (checked) setLegalError("");
        }}
        error={legalError}
      />

      <PrimaryButton
        title="Criar minha conta"
        onPress={handleSignUp}
        loading={loading}
        disabled={
          !nomeCompleto.trim() ||
          !email.trim() ||
          senha.length < 12 ||
          !confirmacao ||
          !legalAccepted
        }
        style={styles.submit}
      />

      <GoogleAuthButton />
    </AuthScreenLayout>
  );
}

const styles = StyleSheet.create({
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
  passwordHint: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: -8,
    marginBottom: 16,
    marginLeft: 3,
  },
  passwordDot: { width: 6, height: 6, borderRadius: 6, backgroundColor: colors.textSubtle },
  passwordDotActive: { backgroundColor: colors.primary },
  passwordHintText: { color: colors.textSubtle, fontSize: 10 },
});
