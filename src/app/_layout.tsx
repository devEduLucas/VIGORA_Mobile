import { useEffect, useRef, useState } from "react";
import { Stack, router } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar, StyleSheet, Text, View } from "react-native";
import * as SplashScreen from "expo-splash-screen";
import { restoreSession } from "../shared/auth/authService";
import { UI_PREVIEW_MODE } from "../shared/preview/uiPreview";
import {
  onEmailVerificationRequired,
  onSessionExpired,
} from "../shared/auth/sessionEvents";
import { SplashIntro } from "../shared/components/splash/SplashIntro";
import type { ThemeColors } from "../shared/theme/colors";
import { ThemeProvider, useTheme, useThemedStyles } from "../shared/theme/ThemeProvider";

SplashScreen.preventAutoHideAsync().catch(() => {});

function AppStartup() {
  const styles = useThemedStyles(makeStyles);
  const { colors, name, ready: themeReady } = useTheme();
  const [startupReady, setStartupReady] = useState(false);
  const [hasLocalSession, setHasLocalSession] = useState(false);
  const [introFinished, setIntroFinished] = useState(false);
  const [navigationRevealed, setNavigationRevealed] = useState(false);
  const redirected = useRef(false);
  const verificationRedirected = useRef(false);
  const handledSessionExpiry = useRef(0);
  const [sessionExpiryCount, setSessionExpiryCount] = useState(0);

  useEffect(() => {
    let active = true;

    async function restoreLocalState() {
      try {
        // A restauração é local e não prende a splash aguardando uma requisição de rede.
        const hasSession = await restoreSession();
        if (active) setHasLocalSession(hasSession);
      } catch {
        if (active) setHasLocalSession(false);
      } finally {
        if (active) setStartupReady(true);
      }
    }

    const unsubscribe = onSessionExpired(() => {
      if (active) setSessionExpiryCount((count) => count + 1);
    });
    const unsubscribeEmailVerification = onEmailVerificationRequired((email) => {
      if (!active || verificationRedirected.current) return;
      verificationRedirected.current = true;
      router.replace(
        email
          ? { pathname: "/verify-email", params: { email } }
          : "/verify-email",
      );
    });

    if (UI_PREVIEW_MODE) {

      setHasLocalSession(true);

      setStartupReady(true);

    } else {

      restoreLocalState();

    }

    return () => {
      active = false;
      unsubscribe();
      unsubscribeEmailVerification();
    };
  }, []);

  useEffect(() => {
    // Resolve a rota antes de revelar o navegador; a splash continua cobrindo a tela.
    // Assim, uma sessão restaurada abre diretamente em /home, sem flash do Login.
    if (!startupReady) return;

    if (sessionExpiryCount > handledSessionExpiry.current) {
      handledSessionExpiry.current = sessionExpiryCount;
      redirected.current = true;
      setHasLocalSession(false);
      router.replace("/");
      return;
    }

    // Uma exigência de verificação de e-mail tem precedência sobre o redirecionamento inicial.
    if (redirected.current || verificationRedirected.current) return;
    redirected.current = true;
    if (hasLocalSession) router.replace("/home");
    // Sem sessão, a rota inicial "/" permanece na tela de login.
  }, [startupReady, hasLocalSession, sessionExpiryCount]);

  return (
    <SafeAreaProvider>
      <View style={styles.root}>
        <StatusBar
          barStyle={!introFinished || name === "dark" ? "light-content" : "dark-content"}
        />
        <View
          style={[
            styles.navigationLayer,
            !navigationRevealed && styles.navigationHidden,
          ]}
          pointerEvents={navigationRevealed ? "auto" : "none"}
        >
          {UI_PREVIEW_MODE && introFinished ? (
            <View style={[styles.previewBanner, { backgroundColor: colors.primaryMuted, borderBottomColor: colors.primaryBorder }]}>
              <Text style={[styles.previewBannerText, { color: colors.primary }]}>
                MODO VISUALIZAÇÃO · DADOS FICTÍCIOS · SOMENTE LEITURA
              </Text>
            </View>
          ) : null}
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.background },
              animation: "slide_from_right",
              animationDuration: 260,
            }}
          />
        </View>

        {!introFinished ? (
          <SplashIntro
            ready={startupReady && themeReady}
            onExitStart={() => setNavigationRevealed(true)}
            onFinish={() => setIntroFinished(true)}
          />
        ) : null}
      </View>
    </SafeAreaProvider>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <AppStartup />
    </ThemeProvider>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    navigationLayer: {
      flex: 1,
    },
    navigationHidden: {
      opacity: 0,
    },
    previewBanner: {
      minHeight: 27,
      alignItems: "center",
      justifyContent: "center",
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    previewBannerText: {
      fontSize: 9,
      fontWeight: "900",
      letterSpacing: 1.1,
    },
  });
