import { useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import * as SplashScreen from "expo-splash-screen";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { VigoraLogo } from "../VigoraLogo";
import WorkoutScene from "./WorkoutScene";
import { colors } from "../../theme/colors";

interface SplashIntroProps {
  ready: boolean;
  onFinish: () => void;
  onExitStart?: () => void;
}

// O movimento principal dura pouco mais de oito segundos, sem contar o fade de saída.
const MINIMUM_INTRO_MS = 8200;
const EXIT_MS = 620;
const NATIVE_SPLASH_FALLBACK_MS = 1500;
const SCENE_READY_FALLBACK_MS = 2600;
const PROGRESS_WIDTH = 218;

export function SplashIntro({ ready, onFinish, onExitStart }: SplashIntroProps) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [layoutReady, setLayoutReady] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  const [minimumReached, setMinimumReached] = useState(false);
  const [replayKey, setReplayKey] = useState(0);
  const exitStarted = useRef(false);
  const hiddenNativeSplash = useRef(false);
  const finishRef = useRef(onFinish);
  const exitStartRef = useRef(onExitStart);
  finishRef.current = onFinish;
  exitStartRef.current = onExitStart;

  const opacity = useRef(new Animated.Value(1)).current;
  const brandOpacity = useRef(new Animated.Value(0)).current;
  const brandY = useRef(new Animated.Value(16)).current;
  const sceneOpacity = useRef(new Animated.Value(0)).current;
  const sceneScale = useRef(new Animated.Value(0.94)).current;
  const headlineOpacity = useRef(new Animated.Value(0)).current;
  const headlineY = useRef(new Animated.Value(24)).current;
  const halo = useRef(new Animated.Value(0)).current;
  const progress = useRef(new Animated.Value(0)).current;
  const replayOpacity = useRef(new Animated.Value(0)).current;

  const revealIntro = useCallback(() => {
    if (hiddenNativeSplash.current) return;
    hiddenNativeSplash.current = true;

    requestAnimationFrame(() => {
      SplashScreen.hideAsync()
        .catch(() => {})
        .finally(() => setLayoutReady(true));
    });
  }, []);

  // Se o evento de layout atrasar, o splash nativo não fica preso indefinidamente.
  useEffect(() => {
    const timeout = setTimeout(revealIntro, NATIVE_SPLASH_FALLBACK_MS);
    return () => clearTimeout(timeout);
  }, [revealIntro]);

  // Evita travar a abertura em aparelhos que demorem a inicializar o contexto gráfico.
  useEffect(() => {
    const timeout = setTimeout(() => setSceneReady(true), SCENE_READY_FALLBACK_MS);
    return () => clearTimeout(timeout);
  }, []);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduceMotion(enabled);
      })
      .catch(() => {
        if (active) setReduceMotion(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!layoutReady || !sceneReady || reduceMotion === null) return;

    if (reduceMotion) {
      brandOpacity.setValue(1);
      brandY.setValue(0);
      sceneOpacity.setValue(1);
      sceneScale.setValue(1);
      headlineOpacity.setValue(1);
      headlineY.setValue(0);
      replayOpacity.setValue(1);
      progress.setValue(1);
      setMinimumReached(true);
      return;
    }

    const entrance = Animated.parallel([
      Animated.sequence([
        Animated.delay(120),
        Animated.parallel([
          Animated.spring(brandOpacity, {
            toValue: 1,
            speed: 16,
            bounciness: 3,
            useNativeDriver: true,
          }),
          Animated.spring(brandY, {
            toValue: 0,
            speed: 16,
            bounciness: 3,
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.sequence([
        Animated.delay(380),
        Animated.parallel([
          Animated.timing(sceneOpacity, {
            toValue: 1,
            duration: 1050,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.spring(sceneScale, {
            toValue: 1,
            speed: 10,
            bounciness: 2,
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.sequence([
        Animated.delay(1450),
        Animated.parallel([
          Animated.timing(headlineOpacity, {
            toValue: 1,
            duration: 720,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.spring(headlineY, {
            toValue: 0,
            speed: 13,
            bounciness: 2,
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.sequence([
        Animated.delay(2200),
        Animated.timing(replayOpacity, {
          toValue: 1,
          duration: 520,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(progress, {
        toValue: 0.93,
        duration: MINIMUM_INTRO_MS,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: false,
      }),
    ]);

    const haloPulse = Animated.loop(
      Animated.sequence([
        Animated.timing(halo, {
          toValue: 1,
          duration: 1650,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(halo, {
          toValue: 0,
          duration: 1650,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    entrance.start(({ finished }) => {
      if (finished) setMinimumReached(true);
    });
    haloPulse.start();

    return () => {
      entrance.stop();
      haloPulse.stop();
    };
  }, [
    layoutReady,
    sceneReady,
    reduceMotion,
    brandOpacity,
    brandY,
    sceneOpacity,
    sceneScale,
    headlineOpacity,
    headlineY,
    replayOpacity,
    progress,
    halo,
  ]);

  useEffect(() => {
    if (!minimumReached || !ready || exitStarted.current) return;
    exitStarted.current = true;

    // Revela o navegador por baixo enquanto a intro começa a desaparecer.
    exitStartRef.current?.();

    const exit = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: reduceMotion ? 180 : EXIT_MS,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(progress, {
        toValue: 1,
        duration: reduceMotion ? 120 : 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
    ]);

    exit.start(({ finished }) => {
      if (finished) finishRef.current();
    });

    return () => exit.stop();
  }, [minimumReached, ready, reduceMotion, opacity, progress]);

  const progressWidth = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, PROGRESS_WIDTH],
    extrapolate: "clamp",
  });
  const haloScale = halo.interpolate({
    inputRange: [0, 1],
    outputRange: [0.86, 1.16],
  });
  const sceneTop = Math.max(insets.top, 24) + 74;
  const sceneHeight = Math.min(height * 0.59, 520);

  return (
    <Animated.View
      onLayout={revealIntro}
      accessibilityViewIsModal
      accessibilityLabel="VIGORA. Uma experiência de treino em três dimensões."
      style={[styles.root, { opacity }]}
    >
      <View pointerEvents="none" style={styles.backgroundBase} />
      <View pointerEvents="none" style={styles.ambientGlow} />

      <Animated.View
        pointerEvents="none"
        style={[
          styles.halo,
          {
            top: sceneTop + 34,
            left: (width - 310) / 2,
            transform: [{ scale: haloScale }],
          },
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.orbit,
          {
            top: sceneTop + sceneHeight * 0.22,
            left: (width - 284) / 2,
            transform: [{ rotate: "-18deg" }, { scale: haloScale }],
          },
        ]}
      />

      <Animated.View
        style={[
          styles.brand,
          {
            top: Math.max(insets.top, 22) + 7,
            opacity: brandOpacity,
            transform: [{ translateY: brandY }],
          },
        ]}
      >
        <VigoraLogo />
      </Animated.View>

      <Animated.View
        style={[
          styles.sceneFrame,
          {
            top: sceneTop,
            height: sceneHeight,
            opacity: sceneOpacity,
            transform: [{ scale: sceneScale }],
          },
        ]}
      >
        <WorkoutScene
          replayKey={replayKey}
          onReady={() => setSceneReady(true)}
        />
      </Animated.View>

      <View style={[styles.movementBadge, { top: sceneTop + 4 }]}>
        <View style={styles.liveDot} />
        <Text style={styles.movementBadgeText}>MOVIMENTO 01</Text>
        <View style={styles.badgeDivider} />
        <Text style={styles.movementBadgeAccent}>AGACHAMENTO</Text>
      </View>

      <Animated.View
        style={[
          styles.message,
          {
            bottom: Math.max(insets.bottom, 18) + 139,
            opacity: headlineOpacity,
            transform: [{ translateY: headlineY }],
          },
        ]}
      >
        <Text style={styles.eyebrow}>FORÇA EM MOVIMENTO</Text>
        <Text style={styles.headline}>O próximo nível</Text>
        <Text style={styles.headlineAccent}>começa agora.</Text>
        <Text style={styles.description}>
          Cada repetição constrói a sua evolução.
        </Text>
      </Animated.View>

      <Animated.View
        style={[
          styles.replayContainer,
          {
            bottom: Math.max(insets.bottom, 18) + 83,
            opacity: replayOpacity,
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Repetir animação do agachamento"
          onPress={() => setReplayKey((value) => value + 1)}
          style={({ pressed }) => [
            styles.replayButton,
            pressed && styles.replayButtonPressed,
          ]}
        >
          <View style={styles.replayIcon}>
            <Text style={styles.replayIconText}>↻</Text>
          </View>
          <Text style={styles.replayText}>REPETIR MOVIMENTO</Text>
        </Pressable>
      </Animated.View>

      <View
        style={[
          styles.footer,
          { bottom: Math.max(insets.bottom, 18) + 24 },
        ]}
      >
        <View style={styles.progressLabels}>
          <Text style={styles.loadingLabel}>
            {ready ? "PREPARANDO SUA EXPERIÊNCIA" : "PREPARANDO SEU ESPAÇO"}
          </Text>
          <Text style={styles.loadingPercent}>VIGORA</Text>
        </View>
        <View style={styles.progressTrack}>
          <Animated.View style={[styles.progressFill, { width: progressWidth }]} />
        </View>
        <Text style={styles.footerTagline}>
          FORÇA PARA COMEÇAR. CONSISTÊNCIA PARA EVOLUIR.
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 1000,
    elevation: 1000,
    backgroundColor: colors.background,
    overflow: "hidden",
  },
  backgroundBase: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#07100B",
  },
  ambientGlow: {
    position: "absolute",
    top: "16%",
    left: "-28%",
    width: 430,
    height: 430,
    borderRadius: 215,
    backgroundColor: "rgba(72,137,76,0.11)",
  },
  halo: {
    position: "absolute",
    width: 310,
    height: 310,
    borderRadius: 155,
    backgroundColor: "rgba(168,242,61,0.075)",
  },
  orbit: {
    position: "absolute",
    width: 284,
    height: 284,
    borderRadius: 142,
    borderWidth: 1,
    borderColor: "rgba(168,242,61,0.15)",
  },
  brand: {
    position: "absolute",
    alignSelf: "center",
    zIndex: 5,
    alignItems: "center",
  },
  sceneFrame: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 2,
  },
  movementBadge: {
    position: "absolute",
    left: 24,
    zIndex: 6,
    height: 31,
    borderRadius: 17,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(17,31,21,0.86)",
    borderWidth: 1,
    borderColor: "rgba(168,242,61,0.24)",
    gap: 7,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  movementBadgeText: {
    color: "rgba(244,247,242,0.62)",
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1.05,
  },
  badgeDivider: {
    width: 1,
    height: 12,
    backgroundColor: "rgba(244,247,242,0.22)",
  },
  movementBadgeAccent: {
    color: colors.primary,
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1.05,
  },
  message: {
    position: "absolute",
    left: 20,
    right: 20,
    zIndex: 7,
    alignItems: "center",
  },
  eyebrow: {
    color: colors.primary,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 2.6,
    textAlign: "center",
    marginBottom: 8,
  },
  headline: {
    color: colors.white,
    fontSize: 32,
    lineHeight: 37,
    fontWeight: "900",
    letterSpacing: -1.05,
    textAlign: "center",
  },
  headlineAccent: {
    color: colors.primary,
    fontSize: 34,
    lineHeight: 39,
    fontWeight: "900",
    letterSpacing: -1.2,
    textAlign: "center",
  },
  description: {
    color: "rgba(244,247,242,0.76)",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    marginTop: 9,
  },
  replayContainer: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 8,
    alignItems: "center",
  },
  replayButton: {
    minHeight: 35,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(168,242,61,0.28)",
    backgroundColor: "rgba(168,242,61,0.07)",
  },
  replayButtonPressed: {
    backgroundColor: "rgba(168,242,61,0.18)",
    transform: [{ scale: 0.97 }],
  },
  replayIcon: {
    width: 17,
    height: 17,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 9,
    backgroundColor: "rgba(168,242,61,0.14)",
  },
  replayIconText: {
    color: colors.primary,
    fontSize: 15,
    lineHeight: 17,
    fontWeight: "900",
  },
  replayText: {
    color: colors.white,
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1.25,
  },
  footer: {
    position: "absolute",
    left: 26,
    right: 26,
    zIndex: 9,
    alignItems: "center",
    gap: 9,
  },
  progressLabels: {
    width: PROGRESS_WIDTH,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  loadingLabel: {
    color: "rgba(244,247,242,0.65)",
    fontSize: 7,
    fontWeight: "900",
    letterSpacing: 1.1,
  },
  loadingPercent: {
    color: "rgba(168,242,61,0.88)",
    fontSize: 7,
    fontWeight: "900",
    letterSpacing: 1.4,
  },
  progressTrack: {
    width: PROGRESS_WIDTH,
    height: 3,
    borderRadius: 3,
    backgroundColor: "rgba(244,247,242,0.16)",
    overflow: "hidden",
  },
  progressFill: {
    height: 3,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  footerTagline: {
    color: "rgba(244,247,242,0.38)",
    fontSize: 7,
    fontWeight: "800",
    letterSpacing: 1.05,
    textAlign: "center",
  },
});
