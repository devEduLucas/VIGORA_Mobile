import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo, StyleSheet, Text, View } from "react-native";
import Animated, { Easing, FadeIn, ReduceMotion, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import type { ThemeColors } from "../../../shared/theme/colors";
import { useTheme, useThemedStyles } from "../../../shared/theme/ThemeProvider";

type Props = {
  title: string;
  next: string;
  endsAt: number;
  totalSeconds: number;
  onDone: () => void;
  children: ReactNode;
};

export function Countdown({ title, next, endsAt, totalSeconds, onDone, children }: Props) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  // Baseado no horário final: continua certo depois de o app ir para segundo plano.
  const remainingMs = () => Math.max(0, endsAt - Date.now());
  const [left, setLeft] = useState(() => Math.ceil(remainingMs() / 1000));
  const progress = useSharedValue(1);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const ms = remainingMs();
    progress.value = Math.min(1, ms / (totalSeconds * 1000));
    // A barra é informação, não enfeite: anima mesmo com "reduzir movimento".
    progress.value = withTiming(0, { duration: ms, easing: Easing.linear, reduceMotion: ReduceMotion.Never });
    const timer = setInterval(() => {
      const seconds = Math.ceil(remainingMs() / 1000);
      setLeft(seconds);
      if (seconds === 0) {
        clearInterval(timer);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        done.current();
      }
    }, 200);
    return () => clearInterval(timer);
  }, [endsAt, totalSeconds]);

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(title + ". " + totalSeconds + " segundos. " + next);
  }, [title]);

  const bar = useAnimatedStyle(() => ({ transform: [{ scaleX: progress.value }] }));
  const clock = Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");

  return (
    <Animated.View entering={FadeIn.duration(180)} style={styles.overlay} accessibilityViewIsModal>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.clock} accessibilityRole="timer" accessibilityLabel={left + " segundos restantes"} adjustsFontSizeToFit numberOfLines={1}>
        {clock}
      </Text>
      <View style={styles.track}><Animated.View style={[styles.fill, bar]} /></View>
      <Text style={styles.next}>{next}</Text>
      <View style={styles.actions}>{children}</View>
    </Animated.View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  overlay: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.backgroundElevated, justifyContent: "center", padding: 24, gap: 20 },
  title: { color: colors.primary, fontSize: 16, fontWeight: "900", letterSpacing: 3, textAlign: "center" },
  clock: { color: colors.text, fontSize: 112, fontWeight: "900", textAlign: "center", fontVariant: ["tabular-nums"] },
  track: { height: 10, borderRadius: 5, backgroundColor: colors.surfaceRaised, overflow: "hidden" },
  fill: { height: 10, backgroundColor: colors.primary, transformOrigin: "left" },
  next: { color: colors.text, fontSize: 18, fontWeight: "800", textAlign: "center", lineHeight: 26 },
  actions: { gap: 12 },
});
