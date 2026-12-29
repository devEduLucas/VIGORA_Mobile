import { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import * as SplashScreen from "expo-splash-screen";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { VigoraLogo } from "../VigoraLogo";
import type { ThemeColors } from "../../theme/colors";
import { useTheme, useThemedStyles } from "../../theme/ThemeProvider";
import { FinaleScene, LogoScene, MachineScene, NutritionScene, TrainingScene, Track } from "./VigoraIntroArtwork";

interface SplashIntroProps {
  ready: boolean;
  onFinish: () => void;
  onExitStart?: () => void;
}

const DURATION = 8400;
const REDUCED_DURATION = 6000;
const EXIT_MS = 800;
const BAR = 220;

const SCENES = [
  { Art: LogoScene, from: 100, to: 1600, title: "Sua jornada", accent: "começa agora." },
  { Art: TrainingScene, from: 1600, to: 3200, title: "Construa sua", accent: "força." },
  { Art: MachineScene, from: 3200, to: 4600, title: "Supere seus", accent: "limites." },
  { Art: NutritionScene, from: 4600, to: 6300, title: "Alimente sua", accent: "evolução." },
  { Art: FinaleScene, from: 6300, to: DURATION, title: "Tudo em um só lugar.", accent: "Bora começar?" },
];

// Brasas de fundo: posições fixas, sobem junto com a linha do tempo.
const EMBERS = Array.from({ length: 12 }, (_, i) => ({
  left: `${(i * 37 + 7) % 100}%` as const,
  top: `${30 + ((i * 53) % 70)}%` as const,
  size: 3 + (i % 3) * 2,
  rise: 140 + (i % 4) * 110,
}));

export function SplashIntro({ ready, onFinish, onExitStart }: SplashIntroProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [layoutReady, setLayoutReady] = useState(false);
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  const [done, setDone] = useState(false);
  const t = useRef(new Animated.Value(0)).current;
  const exit = useRef(new Animated.Value(0)).current;
  const hidden = useRef(false);
  const callbacks = useRef({ onFinish, onExitStart });
  callbacks.current = { onFinish, onExitStart };

  const k: Track = (input, output) =>
    t.interpolate({ inputRange: input, outputRange: output as number[], extrapolate: "clamp" }) as any;

  const reveal = useCallback(() => {
    if (hidden.current) return;
    hidden.current = true;
    requestAnimationFrame(() => {
      SplashScreen.hideAsync().catch(() => {}).finally(() => setLayoutReady(true));
    });
  }, []);

  useEffect(() => {
    const fallback = setTimeout(reveal, 1500);
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduceMotion)
      .catch(() => setReduceMotion(false));
    return () => clearTimeout(fallback);
  }, [reveal]);

  useEffect(() => {
    if (!layoutReady || reduceMotion === null) return;
    if (reduceMotion) {
      t.setValue(DURATION);
      const timer = setTimeout(() => setDone(true), REDUCED_DURATION);
      return () => clearTimeout(timer);
    }
    const timeline = Animated.timing(t, {
      toValue: DURATION,
      duration: DURATION,
      easing: Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    });
    timeline.start(({ finished }) => finished && setDone(true));
    return () => timeline.stop();
  }, [layoutReady, reduceMotion, t]);

  useEffect(() => {
    if (!done || !ready) return;
    callbacks.current.onExitStart?.();
    const leaving = Animated.timing(exit, {
      toValue: 1,
      duration: EXIT_MS,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    leaving.start(({ finished }) => finished && callbacks.current.onFinish());
    return () => leaving.stop();
  }, [done, ready, exit]);

  const portal = (Math.hypot(width, height) / 100) * 1.1;
  const artScale = Math.max(0.6, Math.min(1, (width - 32) / 300, (height - 330) / 360));

  return (
    <Animated.View
      onLayout={reveal}
      accessibilityViewIsModal
      accessibilityLabel="VIGORA. Treino, nutrição e evolução."
      style={[styles.root, {
        paddingTop: insets.top + 20,
        paddingBottom: insets.bottom + 28,
        opacity: exit.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 1, 0] }),
      }]}
    >
      <Animated.View
        pointerEvents="none"
        style={[styles.glow, {
          transform: [{ scale: k([0, 1600, 3200, 4600, 6300, 7450, DURATION], [0.6, 1.15, 0.85, 1.15, 0.8, 1.6, 1.3]) }],
        }]}
      />

      {EMBERS.map((e, i) => (
        <Animated.View
          key={i}
          pointerEvents="none"
          style={{
            position: "absolute", left: e.left, top: e.top, width: e.size, height: e.size, borderRadius: e.size,
            backgroundColor: colors.primary, opacity: 0.35,
            transform: [{ translateY: k([0, DURATION], [0, -e.rise]) }],
          }}
        />
      ))}

      <Animated.View style={{ opacity: k([1600, 1900, 6100, 6300], [0, 1, 1, 0]) }}>
        <VigoraLogo />
      </Animated.View>

      <View style={styles.middle}>
        <View style={[styles.stage, { transform: [{ scale: artScale }] }]}>
          {SCENES.map(({ Art, from, to }) => (
            <Animated.View
              key={from}
              style={[StyleSheet.absoluteFill, {
                opacity: to === DURATION
                  ? k([from, from + 200], [0, 1])
                  : k([from, from + 200, to - 250, to], [0, 1, 1, 0]),
                transform: [{ scale: to === DURATION ? 1 : k([from, from + 250, to - 250, to], [0.8, 1, 1, 1.25]) }],
              }]}
            >
              <Art k={k} start={from} />
            </Animated.View>
          ))}
        </View>
      </View>

      <View style={styles.copy}>
        {SCENES.map(({ title, accent, from, to }) => (
          <Animated.View
            key={from}
            style={[styles.message, {
              opacity: to === DURATION
                ? k([from, from + 300], [0, 1])
                : k([from, from + 300, to - 250, to], [0, 1, 1, 0]),
              transform: [{ translateY: k([from, from + 350], [30, 0]) }],
            }]}
          >
            <Text style={styles.title}>{title}</Text>
            <Text style={[styles.title, styles.accent]}>{accent}</Text>
          </Animated.View>
        ))}
      </View>

      <View style={styles.track}>
        <Animated.View
          style={[styles.fill, { transform: [{ translateX: k([0, DURATION], [-BAR, 0]) }] }]}
        />
      </View>

      {/* Surpresa: o ponto verde da logo se expande e abre o app. */}
      {!reduceMotion && (
        <Animated.View
          pointerEvents="none"
          style={[styles.portal, {
            top: height / 2 - 50,
            left: width / 2 - 50,
            transform: [{ scale: exit.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, portal, portal] }) }],
          }]}
        />
      )}
    </Animated.View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, zIndex: 1000, elevation: 1000, alignItems: "center", overflow: "hidden", backgroundColor: colors.background },
  portal: { position: "absolute", width: 100, height: 100, borderRadius: 50, backgroundColor: colors.primary },
  glow: { position: "absolute", top: "20%", width: 340, height: 340, borderRadius: 170, backgroundColor: "rgba(168,242,61,0.07)" },
  middle: { flex: 1, justifyContent: "center" },
  stage: { width: 300, height: 360 },
  copy: { alignSelf: "stretch", height: 100, marginBottom: 24 },
  message: { position: "absolute", left: 20, right: 20, alignItems: "center" },
  title: { color: colors.white, fontSize: 32, lineHeight: 40, fontWeight: "900", textAlign: "center" },
  accent: { color: colors.primary },
  track: { width: BAR, height: 4, borderRadius: 2, overflow: "hidden", backgroundColor: "rgba(244,247,242,0.16)" },
  fill: { width: BAR, height: 4, backgroundColor: colors.primary },
});
