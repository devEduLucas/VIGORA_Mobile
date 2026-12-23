import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { LoginScreen } from "../features/identity/screens/LoginScreen";
import { VigoraLogo } from "../shared/components/VigoraLogo";
import { restoreSession } from "../shared/auth/authService";
import { colors } from "../shared/theme/colors";

export default function IndexRoute() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;

    restoreSession()
      .then((hasSession) => {
        if (!active) return;
        if (hasSession) {
          router.replace("/home");
          return;
        }
        setReady(true);
      })
      .catch(() => {
        if (active) setReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  if (!ready) {
    return (
      <View style={styles.loading}>
        <VigoraLogo />
        <ActivityIndicator color={colors.primary} style={styles.indicator} />
      </View>
    );
  }

  return <LoginScreen />;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  indicator: { marginTop: 24 },
});
