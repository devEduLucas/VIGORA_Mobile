import { useEffect, useRef, useState } from "react";
import { Stack, router } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import { getAccessToken, getStoredUser } from "../shared/auth/authService";
import { SplashIntro } from "../shared/components/splash/SplashIntro";
import { colors } from "../shared/theme/colors";

SplashScreen.preventAutoHideAsync().catch(() => {});

function AppStartup() {
  const [startupReady, setStartupReady] = useState(false);
  const [hasLocalSession, setHasLocalSession] = useState(false);
  const [introFinished, setIntroFinished] = useState(false);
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
    router.replace(hasLocalSession ? "/home" : "/");
  }, [startupReady, introFinished, hasLocalSession]);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: "slide_from_right",
          animationDuration: 260,
        }}
      />
      {!introFinished ? (
        <SplashIntro
          ready={startupReady}
          onFinish={() => setIntroFinished(true)}
        />
      ) : null}
    </SafeAreaProvider>
  );
}

export default function RootLayout() {
  return <AppStartup />;
}
