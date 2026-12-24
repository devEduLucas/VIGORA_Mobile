import { Stack } from "expo-router";
import { colors } from "../../shared/theme/colors";

export default function AppLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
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
