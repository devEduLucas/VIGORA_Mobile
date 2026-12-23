import { Tabs } from "expo-router";
import { FloatingTabBar } from "../../../shared/components/app/FloatingTabBar";
import { colors } from "../../../shared/theme/colors";

export default function MainTabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        lazy: true,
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
