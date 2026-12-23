import { useEffect, useRef, useState } from "react";
import { Stack, router } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { StyleSheet, View } from "react-native";
import * as SplashScreen from "expo-splash-screen";
import { getAccessToken, getStoredUser } from "../shared/auth/authService";
import { SplashIntro } from "../shared/components/splash/SplashIntro";
import { colors } from "../shared/theme/colors";

SplashScreen.preventAutoHideAsync().catch(() => {});

function AppStartup() {
  const [startupReady, setStartupReady] = useState(false);
  const [hasLocalSession, setHasLocalSession] = useState(false);
  const [introFinished, setIntroFinished] = useState(false);
  const [navigationRevealed, setNavigationRevealed] = useState(false);
  const redirected = useRef(false);

  useEffect(() => {
    let active = true;

    async function restoreLocalState() {
      try {
        // Só acessa o SecureStore. Não depende do back-end para abrir o aplicativo.
        const [accessToken, storedUser] = await Promise.all([
          getAccessToken(),
          getStoredUser(),
        ]);

        if (!active) return;
        setHasLocalSession(Boolean(accessToken && storedUser));
      } catch {
        if (active) setHasLocalSession(false);
      } finally {
        if (active) setStartupReady(true);
      }
    }

    restoreLocalState();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!startupReady || !introFinished || redirected.current) return;

    redirected.current = true;
    if (hasLocalSession) router.replace("/home");
    // Sem sessão, a rota inicial "/" já é a tela de login.
  }, [startupReady, introFinished, hasLocalSession]);

  return (
    <SafeAreaProvider>
      <View style={styles.root}>
        <StatusBar style="light" />
        {navigationRevealed ? (
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.background },
              animation: "slide_from_right",
              animationDuration: 260,
            }}
          />
        ) : null}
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
});
