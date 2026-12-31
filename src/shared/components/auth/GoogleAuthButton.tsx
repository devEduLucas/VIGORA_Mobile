import { useState } from "react";
import Constants from "expo-constants";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  AuthApiError,
  signInWithGoogle,
  signUpWithGoogle,
} from "../../auth/authService";
import type { ThemeColors } from "../../theme/colors";
import { useTheme, useThemedStyles } from "../../theme/ThemeProvider";

type GoogleAuthButtonProps = {
  mode?: "login" | "register";
  legalAccepted?: boolean;
  onLegalAcceptanceRequired?: () => void;
  onSuccess: () => void;
};

export function GoogleAuthButton({
  mode = "login",
  legalAccepted = true,
  onLegalAcceptanceRequired,
  onSuccess,
}: GoogleAuthButtonProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const [loading, setLoading] = useState(false);

  async function handlePress() {
    if (loading) return;

    if (Platform.OS === "web") {
      Alert.alert(
        "Google não disponível na Web",
        "A autenticação com Google está disponível na versão Android do VIGORA. No navegador, utilize seu e-mail e senha."
      );
      return;
    }

    if (mode === "register" && !legalAccepted) {
      onLegalAcceptanceRequired?.();
      return;
    }

    if (
      Constants.executionEnvironment === "storeClient" &&
      Constants.appOwnership === "expo"
    ) {
      Alert.alert(
        "Google indisponível no Expo Go",
        "O Expo Go não inclui o módulo nativo do Google Sign-In. Instale uma build APK do VIGORA para utilizar essa opção."
      );
      return;
    }

    const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
    if (!webClientId) {
      Alert.alert(
        "Configuração necessária",
        "O Client ID OAuth do tipo Aplicativo da Web ainda não foi configurado nesta build do VIGORA."
      );
      return;
    }

    setLoading(true);
    let signInCancelledCode: string | undefined;
    try {
      // Load the native module only after excluding Expo Go. A static import
      // crashes Expo Go before the authentication screen can even render.
      const googleSignIn = await import(
        "@react-native-google-signin/google-signin"
      ).catch(() => {
        throw new Error(
          "Esta build não contém o módulo nativo do Google Sign-In. Gere um novo APK de preview/produção pelo EAS."
        );
      });
      const { GoogleSignin, statusCodes } = googleSignIn;
      signInCancelledCode = statusCodes.SIGN_IN_CANCELLED;

      GoogleSignin.configure({
        webClientId,
        iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim() || undefined,
        offlineAccess: false,
        scopes: ["openid", "email", "profile"],
      });

      await GoogleSignin.hasPlayServices({
        showPlayServicesUpdateDialog: true,
      });

      const response = await GoogleSignin.signIn();
      if (response.type !== "success") {
        return;
      }

      const idToken = response.data.idToken;
      if (!idToken) {
        throw new Error(
          "O Google não retornou um ID Token. Confira o Client ID OAuth do tipo Aplicativo da Web configurado nesta build."
        );
      }

      if (mode === "register") {
        await signUpWithGoogle(idToken);
      } else {
        await signInWithGoogle(idToken);
      }

      onSuccess();
    } catch (reason) {
      const failure = reason as { code?: string; message?: string };
      if (failure?.code === signInCancelledCode) {
        return;
      }

      const message = reason instanceof AuthApiError
        ? reason.message
        : failure?.message || "Não foi possível autenticar com o Google. Tente novamente.";

      Alert.alert("Não foi possível continuar", message);
    } finally {
      setLoading(false);
    }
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
        accessibilityLabel={mode === "register" ? "Cadastrar com Google" : "Continuar com Google"}
        accessibilityState={{ disabled: loading, busy: loading }}
        disabled={loading}
        onPress={handlePress}
        style={({ pressed }) => [
          styles.button,
          pressed && !loading && styles.pressed,
          loading && styles.buttonDisabled,
        ]}
      >
        {loading ? (
          <ActivityIndicator color={colors.primary} size="small" style={styles.loader} />
        ) : (
          <View style={styles.googleMark}>
            <Text style={styles.googleLetter}>G</Text>
          </View>
        )}
        <Text style={styles.buttonLabel}>
          {loading
            ? "Conectando ao Google..."
            : mode === "register"
              ? "Cadastrar com Google"
              : "Continuar com Google"}
        </Text>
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
    backgroundColor: colors.border,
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
  loader: {
    marginRight: 11,
  },
  buttonLabel: {
    color: colors.text,
    fontSize: 13,
    fontWeight: "700",
  },
  buttonDisabled: {
    opacity: 0.72,
  },
  pressed: {
    opacity: 0.78,
    transform: [{ scale: 0.99 }],
  },
});
