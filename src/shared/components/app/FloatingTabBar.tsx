import { useEffect, useRef, useState } from "react";
import type { ComponentProps } from "react";
import { Animated, Platform, Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import * as Haptics from "expo-haptics";
import { Tabs, useNavigation } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ThemeColors } from "../../theme/colors";
import { useTheme, useThemedStyles } from "../../theme/ThemeProvider";

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];
type IconName = ComponentProps<typeof Ionicons>["name"];
type TabNavigation = {
  emit: (event: { type: "tabPress"; target: string; canPreventDefault: true }) => { defaultPrevented?: boolean };
  navigate: (name: string, params?: object) => void;
};

const TAB_META: Record<string, { label: string; icon: IconName; activeIcon: IconName }> = {
  index: { label: "Início", icon: "home-outline", activeIcon: "home" },
  training: { label: "Treinos", icon: "barbell-outline", activeIcon: "barbell" },
  nutrition: { label: "Nutrição", icon: "restaurant-outline", activeIcon: "restaurant" },
  progress: { label: "Evolução", icon: "stats-chart-outline", activeIcon: "stats-chart" },
  profile: { label: "Perfil", icon: "person-outline", activeIcon: "person" },
};

function spring(value: Animated.Value, toValue: number) {
  return Animated.spring(value, {
    toValue,
    speed: 22,
    bounciness: 5,
    useNativeDriver: true,
  });
}

export function FloatingTabBar({ state, descriptors }: TabBarProps) {
  const navigation = useNavigation() as unknown as TabNavigation;
  const insets = useSafeAreaInsets();
  const styles = useThemedStyles(makeStyles);
  const [barWidth, setBarWidth] = useState(0);
  const selectedIndex = useRef(new Animated.Value(state.index)).current;
  const itemWidth = barWidth / Math.max(state.routes.length, 1);

  useEffect(() => {
    const animation = spring(selectedIndex, state.index);
    animation.start();
    return () => animation.stop();
  }, [selectedIndex, state.index]);

  const indicatorX = Animated.add(Animated.multiply(selectedIndex, itemWidth), 4);

  return (
    <View pointerEvents="box-none" style={[styles.positioner, { bottom: Math.max(insets.bottom, 10) + 5 }]}>
      <View
        style={styles.bar}
        onLayout={(event) => setBarWidth(Math.max(0, event.nativeEvent.layout.width - 12))}
      >
        {barWidth > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[styles.indicator, {
              width: Math.max(0, itemWidth - 8),
              transform: [{ translateX: indicatorX }],
            }]}
          />
        ) : null}

        {state.routes.map((route, index) => {
          const item = TAB_META[route.name];
          if (!item) return null;
          const focused = state.index === index;
          const accessibilityLabel = descriptors[route.key]?.options.tabBarAccessibilityLabel || item.label;

          return (
            <TabItem
              key={route.key}
              {...item}
              focused={focused}
              accessibilityLabel={accessibilityLabel}
              onPress={() => {
                const event = navigation.emit({
                  type: "tabPress",
                  target: route.key,
                  canPreventDefault: true,
                });
                if (focused || event.defaultPrevented) return;
                if (Platform.OS !== "web") Haptics.selectionAsync().catch(() => undefined);
                navigation.navigate(route.name, route.params);
              }}
            />
          );
        })}
      </View>
    </View>
  );
}

function TabItem({
  label,
  icon,
  activeIcon,
  focused,
  accessibilityLabel,
  onPress,
}: {
  label: string;
  icon: IconName;
  activeIcon: IconName;
  focused: boolean;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const active = useRef(new Animated.Value(focused ? 1 : 0)).current;
  const pressed = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const animation = spring(active, focused ? 1 : 0);
    animation.start();
    return () => animation.stop();
  }, [active, focused]);

  const inactiveOpacity = active.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const activeOpacity = active.interpolate({ inputRange: [0, 1], outputRange: [0, 1] });
  const iconScale = active.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      onPressIn={() => spring(pressed, 0.92).start()}
      onPressOut={() => spring(pressed, 1).start()}
      style={styles.tab}
    >
      <Animated.View style={[styles.tabContent, { transform: [{ scale: pressed }] }]}>
        <Animated.View style={[styles.iconSlot, { transform: [{ scale: iconScale }] }]}>
          <Animated.View style={[styles.iconLayer, { opacity: inactiveOpacity }]}>
            <Ionicons name={icon} size={25} color={colors.textSubtle} />
          </Animated.View>
          <Animated.View style={[styles.iconLayer, { opacity: activeOpacity }]}>
            <Ionicons name={activeIcon} size={25} color={colors.primary} />
          </Animated.View>
        </Animated.View>
        <Animated.Text
          numberOfLines={1}
          maxFontSizeMultiplier={1.25}
          style={[styles.label, { color: colors.textSubtle }, focused && styles.labelFocused]}
        >
          {label}
        </Animated.Text>
      </Animated.View>
    </Pressable>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  positioner: { position: "absolute", left: 14, right: 14, alignItems: "center" },
  bar: {
    width: "100%",
    maxWidth: 560,
    height: 72,
    borderRadius: 25,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    backgroundColor: colors.navBackground,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOpacity: 0.22,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 14,
  },
  indicator: {
    position: "absolute",
    left: 5,
    top: 6,
    bottom: 6,
    borderRadius: 19,
    backgroundColor: colors.primaryMuted,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
  },
  tab: { flex: 1, minWidth: 0, height: "100%", zIndex: 1 },
  tabContent: { flex: 1, alignItems: "center", justifyContent: "center", gap: 3 },
  iconSlot: { width: 28, height: 28, alignItems: "center", justifyContent: "center" },
  iconLayer: { position: "absolute", alignItems: "center", justifyContent: "center" },
  label: { fontSize: 10, fontWeight: "700" },
  labelFocused: { color: colors.primary, fontWeight: "900" },
});
