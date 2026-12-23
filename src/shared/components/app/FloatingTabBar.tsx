import { useEffect, useRef, useState } from "react";
import { Animated, LayoutChangeEvent, Pressable, StyleSheet, Text, View } from "react-native";
import type { ComponentProps } from "react";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "../../theme/colors";

type TabsProps = ComponentProps<typeof Tabs>;
type TabBarProps = Parameters<NonNullable<TabsProps["tabBar"]>>[0];

const TAB_META: Record<string, { label: string; glyph: string }> = {
  index: { label: "Início", glyph: "⌂" },
  training: { label: "Treinos", glyph: "✣" },
  nutrition: { label: "Nutrição", glyph: "◉" },
  progress: { label: "Evolução", glyph: "↗" },
  profile: { label: "Perfil", glyph: "○" },
};

export function FloatingTabBar({ state, descriptors, navigation }: TabBarProps) {
  const insets = useSafeAreaInsets();
  const [barWidth, setBarWidth] = useState(0);
  const animatedIndex = useRef(new Animated.Value(state.index)).current;
  const itemWidth = barWidth > 0 ? barWidth / state.routes.length : 0;

  useEffect(() => {
    const animation = Animated.spring(animatedIndex, {
      toValue: state.index,
      speed: 20,
      bounciness: 5,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [animatedIndex, state.index]);

  function handleLayout(event: LayoutChangeEvent) {
    setBarWidth(event.nativeEvent.layout.width);
  }

  const translateX = animatedIndex.interpolate({
    inputRange: state.routes.map((_, index) => index),
    outputRange: state.routes.map((_, index) => index * itemWidth + 5),
  });

  return (
    <View pointerEvents="box-none" style={[styles.positioner, { bottom: Math.max(insets.bottom, 10) + 5 }]}>
      <View onLayout={handleLayout} style={styles.bar}>
        {barWidth > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.activePill,
              { width: Math.max(0, itemWidth - 10), transform: [{ translateX }] },
            ]}
          />
        ) : null}

        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const meta = TAB_META[route.name] || { label: route.name, glyph: "·" };
          const options = descriptors[route.key]?.options;
          const accessibilityLabel = options?.tabBarAccessibilityLabel || meta.label;

          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={focused ? { selected: true } : {}}
              accessibilityLabel={accessibilityLabel}
              onPress={() => {
                const event = navigation.emit({
                  type: "tabPress",
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
              }}
              onLongPress={() => navigation.emit({ type: "tabLongPress", target: route.key })}
              style={styles.tab}
            >
              <Animated.Text style={[styles.glyph, focused && styles.glyphFocused]}>{meta.glyph}</Animated.Text>
              <Text numberOfLines={1} style={[styles.label, focused && styles.labelFocused]}>{meta.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  positioner: { position: "absolute", left: 18, right: 18, alignItems: "center" },
  bar: {
    width: "100%", height: 67, borderRadius: 23, backgroundColor: "#142019",
    borderWidth: 1, borderColor: "#314438", flexDirection: "row", alignItems: "center",
    paddingHorizontal: 5, shadowColor: "#000", shadowOpacity: 0.38, shadowRadius: 18,
    shadowOffset: { width: 0, height: 9 }, elevation: 15, overflow: "hidden",
  },
  activePill: {
    position: "absolute", top: 6, bottom: 6, left: 0, borderRadius: 18,
    backgroundColor: colors.primaryMuted, borderWidth: 1, borderColor: "rgba(168,242,61,0.22)",
  },
  tab: { flex: 1, minWidth: 0, height: "100%", alignItems: "center", justifyContent: "center", gap: 2, zIndex: 1 },
  glyph: { color: colors.textSubtle, fontSize: 21, fontWeight: "700", lineHeight: 24 },
  glyphFocused: { color: colors.primary, transform: [{ scale: 1.12 }] },
  label: { color: colors.textSubtle, fontSize: 8, fontWeight: "700" },
  labelFocused: { color: colors.primary, fontWeight: "900" },
});
