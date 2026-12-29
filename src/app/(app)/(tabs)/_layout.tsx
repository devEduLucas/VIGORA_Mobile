import { Tabs } from "expo-router";
import { FloatingTabBar } from "../../../shared/components/app/FloatingTabBar";
import { useTheme } from "../../../shared/theme/ThemeProvider";

export default function MainTabsLayout() {
  const { colors } = useTheme();
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        lazy: true,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Início", tabBarAccessibilityLabel: "Início" }} />
      <Tabs.Screen name="training" options={{ title: "Treinos", tabBarAccessibilityLabel: "Treinamento" }} />
      <Tabs.Screen name="nutrition" options={{ title: "Nutrição", tabBarAccessibilityLabel: "Nutrição" }} />
      <Tabs.Screen name="progress" options={{ title: "Evolução", tabBarAccessibilityLabel: "Evolução" }} />
      <Tabs.Screen name="profile" options={{ title: "Perfil", tabBarAccessibilityLabel: "Perfil" }} />
    </Tabs>
  );
}
