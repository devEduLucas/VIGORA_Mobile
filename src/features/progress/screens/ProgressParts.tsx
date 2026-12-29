import { useEffect, useState } from "react";
import type { ComponentProps } from "react";
import { Platform, Pressable, StyleSheet, Text, Vibration, View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from "react-native-reanimated";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { ActionButton } from "../../../shared/components/app/AppUi";
import type { ThemeColors } from "../../../shared/theme/colors";
import { useTheme, useThemedStyles } from "../../../shared/theme/ThemeProvider";
import { formatDate } from "../../../shared/utils/format";
import { PressableScale } from "../../home/screens/HomeParts";

export type IconName = ComponentProps<typeof Ionicons>["name"];

const tap = () => {
  if (Platform.OS === "android") Vibration.vibrate(8);
};

export function Segmented({ options, value, onChange }: { options: readonly string[]; value: number; onChange: (i: number) => void }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.segments}>
      {options.map((label, i) => (
        <PressableScale
          key={label}
          accessibilityRole="tab"
          accessibilityState={{ selected: i === value }}
          onPress={() => { tap(); onChange(i); }}
          style={[styles.segment, i === value && styles.segmentOn]}
        >
          <Text style={[styles.segmentText, i === value && styles.onPrimary]}>{label}</Text>
        </PressableScale>
      ))}
    </View>
  );
}

function Column({ ratio, delay, selected }: { ratio: number; delay: number; selected: boolean }) {
  const styles = useThemedStyles(makeStyles);
  const grow = useSharedValue(0);
  useEffect(() => {
    grow.value = withDelay(delay, withTiming(ratio, { duration: 500 }));
  }, [ratio, delay, grow]);
  const fill = useAnimatedStyle(() => ({ height: (grow.value * 100) + "%" }));
  return (
    <View style={styles.column}>
      <Animated.View style={[styles.columnFill, !selected && styles.dim, fill]} />
    </View>
  );
}

export function ActivityChart({ bars, days }: { bars: { from: number; count: number }[]; days: number }) {
  const styles = useThemedStyles(makeStyles);
  const [picked, setPicked] = useState(bars.length - 1);
  const max = Math.max(1, ...bars.map((b) => b.count));
  const date = (t: number) => new Date(t).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const describe = (b: { from: number; count: number }) =>
    (days === 1 ? date(b.from) : "Semana de " + date(b.from)) + ": " + b.count + " " + (b.count === 1 ? "treino" : "treinos");
  return (
    <View style={styles.gap}>
      <Text style={styles.strong}>{describe(bars[picked])}</Text>
      <View style={styles.columns}>
        {bars.map((bar, i) => (
          <Pressable key={bar.from} accessibilityRole="button" accessibilityLabel={describe(bar)} onPress={() => { tap(); setPicked(i); }} style={styles.columnTouch}>
            <Column ratio={bar.count / max} delay={i * 35} selected={i === picked} />
          </Pressable>
        ))}
      </View>
      <View style={styles.between}>
        <Text style={styles.muted}>{date(bars[0].from)}</Text>
        <Text style={styles.muted}>{days === 1 ? "Hoje" : "Esta semana"}</Text>
      </View>
    </View>
  );
}

const HEIGHT = 130;
const PAD = 16;

export function TrendChart({ points, unit }: { points: { value: number; at: string }[]; unit: string }) {
  const styles = useThemedStyles(makeStyles);
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.value = withTiming(width, { duration: 700 });
  }, [width, shown]);
  const clip = useAnimatedStyle(() => ({ width: shown.value }));
  const min = Math.min(...points.map((p) => p.value));
  const range = Math.max(...points.map((p) => p.value)) - min;
  const xy = points.map((p, i) => ({
    x: points.length === 1 ? width / 2 : PAD + (i * (width - 2 * PAD)) / (points.length - 1),
    y: range ? HEIGHT - PAD - ((p.value - min) / range) * (HEIGHT - 2 * PAD) : HEIGHT / 2,
  }));
  const index = Math.min(picked ?? points.length - 1, points.length - 1);
  const describe = (p: { value: number; at: string }) => p.value.toLocaleString("pt-BR") + " " + unit + " em " + formatDate(p.at);
  return (
    <View style={styles.gap}>
      <Text style={styles.strong}>{describe(points[index])}</Text>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: HEIGHT }}>
        <Animated.View style={[styles.clip, clip]}>
          <View style={{ width, height: HEIGHT }}>
            {xy.slice(1).map((b, i) => {
              const a = xy[i];
              const length = Math.hypot(b.x - a.x, b.y - a.y);
              return (
                <View key={i} style={[styles.line, { width: length, left: (a.x + b.x - length) / 2, top: (a.y + b.y) / 2 - 1.5, transform: [{ rotate: Math.atan2(b.y - a.y, b.x - a.x) + "rad" }] }]} />
              );
            })}
            {xy.map((p, i) => (
              <Pressable key={i} accessibilityRole="button" accessibilityLabel={describe(points[i])} onPress={() => { tap(); setPicked(i); }} style={[styles.hit, { left: p.x - 18, top: p.y - 18 }]}>
                <View style={[styles.dot, i === index && styles.dotOn]} />
              </Pressable>
            ))}
          </View>
        </Animated.View>
      </View>
    </View>
  );
}

export function Empty({ icon, title, description, action, onAction }: { icon: IconName; title: string; description: string; action?: string; onAction?: () => void }) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.empty}>
      <View style={styles.badge}><Ionicons name={icon} size={26} color={colors.primary} /></View>
      <Text style={[styles.strong, styles.center]}>{title}</Text>
      <Text style={[styles.muted, styles.center]}>{description}</Text>
      {action && onAction ? <ActionButton title={action} onPress={onAction} /> : null}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  segments: { flexDirection: "row", gap: 6, padding: 4, borderRadius: 14, backgroundColor: colors.primaryMuted },
  segment: { flex: 1, minHeight: 44, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  segmentOn: { backgroundColor: colors.primary },
  segmentText: { color: colors.text, fontSize: 13, fontWeight: "700" },
  onPrimary: { color: colors.backgroundElevated },
  gap: { gap: 12 },
  strong: { color: colors.text, fontSize: 15, fontWeight: "800" },
  muted: { color: colors.textMuted, fontSize: 13, lineHeight: 19 },
  center: { textAlign: "center" },
  columns: { flexDirection: "row", gap: 4, height: 130 },
  columnTouch: { flex: 1, alignItems: "center" },
  column: { flex: 1, width: "80%", maxWidth: 24, borderRadius: 8, overflow: "hidden", justifyContent: "flex-end", backgroundColor: colors.primaryMuted },
  columnFill: { width: "100%", borderRadius: 8, backgroundColor: colors.primary },
  dim: { opacity: 0.55 },
  between: { flexDirection: "row", justifyContent: "space-between" },
  clip: { overflow: "hidden", height: HEIGHT },
  line: { position: "absolute", height: 3, borderRadius: 2, backgroundColor: colors.primary },
  hit: { position: "absolute", width: 36, height: 36, alignItems: "center", justifyContent: "center" },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  dotOn: { width: 18, height: 18, borderRadius: 9, borderWidth: 4, borderColor: colors.primary, backgroundColor: colors.backgroundElevated },
  empty: { alignItems: "center", gap: 10, paddingVertical: 12 },
  badge: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryMuted },
});
