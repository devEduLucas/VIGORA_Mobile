import { useEffect, useRef, useState } from "react";
import { Stack, router } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar, StyleSheet, View } from "react-native";
import * as SplashScreen from "expo-splash-screen";
import { hasStoredSession, restoreSession } from "../shared/auth/authService";
import { onSessionExpired } from "../shared/auth/sessionEvents";
import { SplashIntro } from "../shared/components/splash/SplashIntro";
import { colors } from "../shared/theme/colors";

SplashScreen.preventAutoHideAsync().catch(() => {});

function AppStartup() {
  const [startupReady, setStartupReady] = useState(false);
  const [hasLocalSession, setHasLocalSession] = useState(false);
  const [introFinished, setIntroFinished] = useState(false);
  const [navigationRevealed, setNavigationRevealed] = useState(false);
  const redirected = useRef(false);
  const handledSessionExpiry = useRef(0);
  const [sessionExpiryCount, setSessionExpiryCount] = useState(0);

  useEffect(() => {
    let active = true;

    async function restoreLocalState() {
      try {
        // A navegação depende apenas da leitura local. A validação remota roda em
        // paralelo para não prender a splash se a API estiver fria ou indisponível.
        const hasSession = await hasStoredSession();
        if (active) setHasLocalSession(hasSession);
        void restoreSession().catch(() => {
          // Falhas transitórias mantêm a sessão local; o cliente HTTP tentará novamente.
        });
      } catch {
        if (active) setHasLocalSession(false);
      } finally {
        if (active) setStartupReady(true);
      }
    }

    const unsubscribe = onSessionExpired(() => {
      if (active) setSessionExpiryCount((count) => count + 1);
    });

    restoreLocalState();
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!startupReady || !introFinished) return;

    if (sessionExpiryCount > handledSessionExpiry.current) {
      handledSessionExpiry.current = sessionExpiryCount;
      redirected.current = false;
      router.replace("/");
      return;
    }

    if (redirected.current) return;
    redirected.current = true;
    if (hasLocalSession) router.replace("/home");
    // Sem sessão, a rota inicial "/" já é a tela de login.
  }, [startupReady, introFinished, hasLocalSession, sessionExpiryCount]);

  return (
    <SafeAreaProvider>
      <View style={styles.root}>
        <StatusBar barStyle="light-content" />
        {/* Expo Router exige o navegador raiz montado desde a primeira renderização. */}
        <View
          style={[
            styles.navigationLayer,
            !navigationRevealed && styles.navigationHidden,
          ]}
          pointerEvents={navigationRevealed ? "auto" : "none"}
        >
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
            ready={startupReady}
            onExitStart={() => setNavigationRevealed(true)}
            onFinish={() => setIntroFinished(true)}
          />
        ) : null}
      </View>
    </SafeAreaProvider>
  );
}

export default function RootLayout() {
  return <AppStartup />;
}

const styles = StyleSheet.create({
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
});
