import { Stack } from "expo-router";
import { StyleSheet } from "react-native";
import type { ThemeColors } from "../../shared/theme/colors";
import { useTheme, useThemedStyles } from "../../shared/theme/ThemeProvider";

export default function AppLayout() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: [styles.screen, { backgroundColor: colors.background }],
        animation: "slide_from_right",
        animationDuration: 240,
      }}
    >
      <Stack.Screen name="(tabs)" options={{ animation: "fade" }} />
      <Stack.Screen name="workout/[id]" options={{ animation: "slide_from_right" }} />
      <Stack.Screen name="exercise/[id]" options={{ animation: "slide_from_right" }} />
      <Stack.Screen name="session/[id]" options={{ animation: "slide_from_right" }} />
    </Stack>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  screen: { backgroundColor: colors.background },
});
