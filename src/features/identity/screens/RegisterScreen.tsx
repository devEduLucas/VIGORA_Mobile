import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { AuthApiError, signUp } from "../../../shared/auth/authService";
import { AuthField } from "../../../shared/components/auth/AuthField";
import { AuthScreenLayout } from "../../../shared/components/auth/AuthScreenLayout";
import { GoogleAuthButton } from "../../../shared/components/auth/GoogleAuthButton";
import { LegalAcceptance } from "../../../shared/components/auth/LegalAcceptance";
import { PrimaryButton } from "../../../shared/components/PrimaryButton";
import type { ThemeColors } from "../../../shared/theme/colors";
import { useTheme, useThemedStyles } from "../../../shared/theme/ThemeProvider";

type RegisterField = "nomeCompleto" | "email" | "senha" | "confirmacao";
type RegisterFieldErrors = Partial<Record<RegisterField, string>>;

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function RegisterScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const [nomeCompleto, setNomeCompleto] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({});
  const [formError, setFormError] = useState("");
  const [legalError, setLegalError] = useState("");

  function clearFieldError(field: RegisterField) {
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    setFormError("");
  }

  async function handleSignUp() {
    const nextErrors: RegisterFieldErrors = {};
    if (nomeCompleto.trim().length < 2) {
      nextErrors.nomeCompleto = "Informe seu nome completo.";
    }
    if (!isValidEmail(email)) {
      nextErrors.email = "Digite um endereço de e-mail válido.";
    }
    if (senha.length < 8) {
      nextErrors.senha = "Sua senha precisa ter pelo menos 8 caracteres.";
    }
    if (!confirmacao) {
      nextErrors.confirmacao = "Confirme sua senha.";
    } else if (senha !== confirmacao) {
      nextErrors.confirmacao = "As senhas não coincidem.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setFormError("");
      return;
    }
    if (!legalAccepted) {
      setLegalError("Aceite os documentos para continuar com o cadastro.");
      return;
    }

    setFieldErrors({});
    setFormError("");
    setLegalError("");
    setLoading(true);

    try {
      const result = await signUp(nomeCompleto, email, senha);

      if (result.legalAcceptanceRecorded) {
        router.replace({
          pathname: "/verify-email",
          params: { email: result.user.email },
        });
      } else {
        Alert.alert(
          "Conta criada",
          "Sua conta foi criada, mas o servidor não confirmou o registro do aceite dos documentos. Vamos continuar com a confirmação do seu e-mail; o registro do aceite precisa ser revisado.",
          [{
            text: "Continuar",
            onPress: () => router.replace({
              pathname: "/verify-email",
              params: { email: result.user.email },
            }),
          }]
        );
      }
    } catch (reason) {
      if (reason instanceof AuthApiError && reason.code === "EMAIL_VERIFICATION_PENDING") {
        // The email belongs to an existing pending registration. Never create a
        // second account or overwrite its password; resume the email verification flow.
        router.replace({
          pathname: "/verify-email",
          params: { email: email.trim().toLowerCase() },
        });
        return;
      }

      const next: RegisterFieldErrors = {};
      if (reason instanceof AuthApiError) {
        const errors = reason.fieldErrors;
        if (errors?.nomeCompleto) next.nomeCompleto = errors.nomeCompleto;
        if (errors?.email) next.email = errors.email;
        if (errors?.senha) next.senha = errors.senha;
        if (reason.code === "EMAIL_ALREADY_REGISTERED" && !next.email) {
          next.email = reason.message;
        }
      }

      if (Object.keys(next).length > 0) {
        setFieldErrors(next);
      } else {
        setFormError(
          reason instanceof AuthApiError
            ? reason.message
            : "Não foi possível criar sua conta. Tente novamente."
        );
      }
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
      <AuthField
        label="Nome completo"
        icon="user"
        value={nomeCompleto}
        error={fieldErrors.nomeCompleto}
        onChangeText={(value) => {
          setNomeCompleto(value);
          clearFieldError("nomeCompleto");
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
        error={fieldErrors.email}
        onChangeText={(value) => {
          setEmail(value);
          clearFieldError("email");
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
          clearFieldError("senha");
          if (fieldErrors.confirmacao) clearFieldError("confirmacao");
        }}
        placeholder="Mínimo de 8 caracteres"
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="next"
      />

      <Text style={styles.passwordHint}>
        {senha.length >= 8
          ? "Tamanho mínimo atingido"
          : "Use pelo menos 8 caracteres"}
      </Text>

      <AuthField
        label="Confirmar senha"
        icon="lock"
        password
        value={confirmacao}
        error={fieldErrors.confirmacao}
        onChangeText={(value) => {
          setConfirmacao(value);
          clearFieldError("confirmacao");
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

      {formError ? <Text accessibilityRole="alert" style={styles.formError}>{formError}</Text> : null}

      <PrimaryButton
        title="Criar minha conta"
        onPress={handleSignUp}
        loading={loading}
        disabled={loading}
        style={styles.submit}
      />

      <GoogleAuthButton
        mode="register"
        legalAccepted={legalAccepted}
        onLegalAcceptanceRequired={() => setLegalError("Aceite os documentos para continuar com o cadastro.")}
        onSuccess={() => router.replace("/home")}
      />
    </AuthScreenLayout>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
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
  passwordHint: {
    color: colors.textSubtle,
    fontSize: 10,
    marginTop: -8,
    marginBottom: 16,
    marginLeft: 3,
  },
  formError: {
    color: colors.danger,
    fontSize: 12,
    lineHeight: 18,
    marginTop: -5,
    marginBottom: 10,
  },
});
