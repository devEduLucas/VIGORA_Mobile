import { useEffect } from "react";
import type { ComponentProps, ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { PressableProps, StyleProp, ViewStyle } from "react-native";
import Animated, {
  FadeInDown,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import type { ThemeColors } from "../../../shared/theme/colors";
import { useTheme, useThemedStyles } from "../../../shared/theme/ThemeProvider";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function Reveal({ index, children }: { index: number; children: ReactNode }) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const entering = FadeInDown.delay(index * 70)
    .duration(350)
    .reduceMotion(ReduceMotion.System);

  return <Animated.View entering={entering}>{children}</Animated.View>;
}

type PressableScaleProps = Omit<PressableProps, "style"> & { style?: StyleProp<ViewStyle> };

export function PressableScale({ style, onPressIn, onPressOut, ...props }: PressableScaleProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <AnimatedPressable
      accessibilityRole="button"
      {...props}
      onPressIn={(event) => {
        scale.value = withTiming(0.97, { duration: 90 });
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        scale.value = withTiming(1, { duration: 140 });
        onPressOut?.(event);
      }}
      style={[style, animated]}
    />
  );
}

export function QuickAction({ icon, label, onPress }: {
  icon: ComponentProps<typeof Ionicons>["name"];
  label: string;
  onPress: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <PressableScale accessibilityLabel={label} onPress={onPress} style={styles.action}>
      <Ionicons name={icon} size={24} color={colors.primary} />
      <Text style={styles.actionLabel}>{label}</Text>
    </PressableScale>
  );
}

export function CalorieSummary({ calories, goal }: { calories: number; goal: number | null }) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const percent = goal && goal > 0 ? Math.round((calories / goal) * 100) : null;
  const progress = useSharedValue(0);

  useEffect(() => {
    const ratio = Math.max(0, Math.min(percent ?? 0, 100)) / 100;
    progress.value = withTiming(ratio, { duration: 700 });
  }, [percent, progress]);

  const fill = useAnimatedStyle(() => ({ transform: [{ scaleX: progress.value }] }));
  const total = Math.round(calories).toLocaleString("pt-BR");
  const goalText = goal && goal > 0
    ? `Meta de ${Math.round(goal).toLocaleString("pt-BR")} kcal`
    : "Nenhuma meta diária definida";

  return (
    <View
      accessible
      accessibilityLabel={`${total} quilocalorias consumidas. ${goalText}.${percent === null ? "" : ` ${percent} por cento da meta.`}`}
      style={styles.calories}
    >
      <View style={styles.calorieRow}>
        <Text style={styles.value}>{total} <Text style={styles.unit}>kcal</Text></Text>
        {percent === null ? null : <Text style={styles.percent}>{percent}%</Text>}
      </View>
      {percent === null ? null : (
        <View style={styles.track}>
          <Animated.View style={[styles.fill, fill]} />
        </View>
      )}
      <Text style={styles.unit}>{goalText}</Text>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  action: { flex: 1, minHeight: 80, padding: 8, gap: 8, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.primaryMuted, alignItems: "center", justifyContent: "center" },
  actionLabel: { color: colors.text, fontSize: 12, fontWeight: "700", textAlign: "center" },
  calories: { gap: 8, marginBottom: 8 },
  calorieRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", flexWrap: "wrap" },
  value: { color: colors.text, fontSize: 32, fontWeight: "900" },
  unit: { color: colors.textMuted, fontSize: 13, fontWeight: "600" },
  percent: { color: colors.primary, fontSize: 20, fontWeight: "900" },
  track: { height: 10, borderRadius: 5, overflow: "hidden", backgroundColor: colors.primaryMuted },
  fill: { height: "100%", width: "100%", backgroundColor: colors.primary, transformOrigin: "left" },
});