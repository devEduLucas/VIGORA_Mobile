import { useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import * as SplashScreen from "expo-splash-screen";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { VigoraLogo } from "../VigoraLogo";
import { colors } from "../../theme/colors";
import { IntroScene, VigoraIntroArtwork } from "./VigoraIntroArtwork";

interface SplashIntroProps {
  ready: boolean;
  onFinish: () => void;
  onExitStart?: () => void;
}

const INTRO_DURATION_MS = 7200;
const EXIT_MS = 560;
const NATIVE_SPLASH_FALLBACK_MS = 1500;
const PROGRESS_WIDTH = 218;

const SCENES: Record<IntroScene, {
  index: string;
  label: string;
  eyebrow: string;
  title: string;
  accent: string;
  description: string;
}> = {
  training: {
    index: "01",
    label: "TREINO",
    eyebrow: "MAIS FORÇA A CADA DIA",
    title: "Supere seus",
    accent: "limites.",
    description: "Treine com intenção. Evolua a cada repetição.",
  },
  nutrition: {
    index: "02",
    label: "NUTRIÇÃO",
    eyebrow: "EQUILÍBRIO QUE NUTRE",
    title: "Cuide do que",
    accent: "te move.",
    description: "Alimente sua rotina com escolhas conscientes.",
  },
  progress: {
    index: "03",
    label: "EVOLUÇÃO",
    eyebrow: "SEU CAMINHO, SEU RITMO",
    title: "Sua evolução",
    accent: "em foco.",
    description: "Acompanhe sua jornada, um dia de cada vez.",
  },
};

export function SplashIntro({ ready, onFinish, onExitStart }: SplashIntroProps) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [layoutReady, setLayoutReady] = useState(false);
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  const [minimumReached, setMinimumReached] = useState(false);
  const [scene, setScene] = useState<IntroScene>("training");
  const exitStarted = useRef(false);
  const hiddenNativeSplash = useRef(false);
  const finishRef = useRef(onFinish);
  const exitStartRef = useRef(onExitStart);
  finishRef.current = onFinish;
  exitStartRef.current = onExitStart;

  const opacity = useRef(new Animated.Value(1)).current;
  const brandOpacity = useRef(new Animated.Value(0)).current;
  const brandY = useRef(new Animated.Value(14)).current;
  const visualOpacity = useRef(new Animated.Value(0)).current;
  const visualScale = useRef(new Animated.Value(0.88)).current;
  const visualY = useRef(new Animated.Value(18)).current;
  const copyOpacity = useRef(new Animated.Value(0)).current;
  const copyY = useRef(new Animated.Value(18)).current;
  const halo = useRef(new Animated.Value(0)).current;
  const progress = useRef(new Animated.Value(0)).current;

  const revealIntro = useCallback(() => {
    if (hiddenNativeSplash.current) return;
    hiddenNativeSplash.current = true;

    requestAnimationFrame(() => {
      SplashScreen.hideAsync()
        .catch(() => {})
        .finally(() => setLayoutReady(true));
    });
  }, []);

  useEffect(() => {
    const timeout = setTimeout(revealIntro, NATIVE_SPLASH_FALLBACK_MS);
    return () => clearTimeout(timeout);
  }, [revealIntro]);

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
    if (!layoutReady || reduceMotion === null) return;

    if (reduceMotion) {
      brandOpacity.setValue(1);
      brandY.setValue(0);
      visualOpacity.setValue(1);
      visualScale.setValue(1);
      visualY.setValue(0);
      copyOpacity.setValue(1);
      copyY.setValue(0);
      progress.setValue(1);
      setMinimumReached(true);
      return;
    }

    const initialEntrance = Animated.parallel([
      Animated.sequence([
        Animated.delay(100),
        Animated.parallel([
          Animated.timing(brandOpacity, {
            toValue: 1,
            duration: 620,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.spring(brandY, {
            toValue: 0,
            speed: 15,
            bounciness: 2,
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.sequence([
        Animated.delay(360),
        Animated.parallel([
          Animated.timing(visualOpacity, {
            toValue: 1,
            duration: 720,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.spring(visualScale, {
            toValue: 1,
            speed: 11,
            bounciness: 3,
            useNativeDriver: true,
          }),
          Animated.timing(visualY, {
            toValue: 0,
            duration: 760,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.sequence([
        Animated.delay(560),
        Animated.parallel([
          Animated.timing(copyOpacity, {
            toValue: 1,
            duration: 620,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.spring(copyY, {
            toValue: 0,
            speed: 14,
            bounciness: 2,
            useNativeDriver: true,
          }),
        ]),
      ]),
    ]);

    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(halo, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(halo, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    const transitionTo = (nextScene: IntroScene) => {
      Animated.parallel([
        Animated.timing(visualOpacity, {
          toValue: 0,
          duration: 280,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(visualScale, {
          toValue: 0.91,
          duration: 320,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(copyOpacity, {
          toValue: 0,
          duration: 220,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(copyY, {
          toValue: 10,
          duration: 260,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (!finished) return;
        setScene(nextScene);
        visualY.setValue(15);
        copyY.setValue(12);
        Animated.parallel([
          Animated.spring(visualScale, {
            toValue: 1,
            speed: 12,
            bounciness: 2,
            useNativeDriver: true,
          }),
          Animated.timing(visualOpacity, {
            toValue: 1,
            duration: 520,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(visualY, {
            toValue: 0,
            duration: 540,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(copyOpacity, {
            toValue: 1,
            duration: 430,
            delay: 100,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(copyY, {
            toValue: 0,
            duration: 470,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]).start();
      });
    };

    const firstTransition = setTimeout(() => transitionTo("nutrition"), 2360);
    const secondTransition = setTimeout(() => transitionTo("progress"), 4660);
    const progressAnimation = Animated.timing(progress, {
      toValue: 0.94,
      duration: INTRO_DURATION_MS,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: false,
    });

    initialEntrance.start();
    pulse.start();
    progressAnimation.start(({ finished }) => {
      if (finished) setMinimumReached(true);
    });

    return () => {
      clearTimeout(firstTransition);
      clearTimeout(secondTransition);
      initialEntrance.stop();
      pulse.stop();
      progressAnimation.stop();
      visualOpacity.stopAnimation();
      visualScale.stopAnimation();
      visualY.stopAnimation();
      copyOpacity.stopAnimation();
      copyY.stopAnimation();
    };
  }, [
    layoutReady,
    reduceMotion,
    brandOpacity,
    brandY,
    visualOpacity,
    visualScale,
    visualY,
    copyOpacity,
    copyY,
    halo,
    progress,
  ]);

  useEffect(() => {
    if (!minimumReached || !ready || exitStarted.current) return;
    exitStarted.current = true;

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
    outputRange: [0.92, 1.08],
  });
  const activeCopy = SCENES[scene];
  const artworkTop = Math.max(insets.top, 22) + 94;
  const artworkHeight = Math.min(height * 0.43, 350);

  return (
    <Animated.View
      onLayout={revealIntro}
      accessibilityViewIsModal
      accessibilityLabel="VIGORA. Treino, nutrição e evolução em movimento."
      style={[styles.root, { opacity }]}
    >
      <View pointerEvents="none" style={styles.backgroundBase} />
      <View pointerEvents="none" style={styles.ambientGlowTop} />
      <View pointerEvents="none" style={styles.ambientGlowBottom} />

      <Animated.View
        pointerEvents="none"
        style={[
          styles.halo,
          {
            top: artworkTop + 22,
            left: (width - 292) / 2,
            transform: [{ scale: haloScale }],
          },
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.orbit,
          {
            top: artworkTop + 18,
            left: (width - 278) / 2,
            transform: [{ rotate: "-16deg" }, { scale: haloScale }],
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

      <View
        style={[
          styles.stageBadge,
          { top: artworkTop - 12 },
        ]}
      >
        <View style={styles.stageLiveDot} />
        <Text style={styles.stageNumber}>{activeCopy.index}</Text>
        <View style={styles.stageDivider} />
        <Text style={styles.stageLabel}>{activeCopy.label}</Text>
      </View>

      <Animated.View
        style={[
          styles.artworkFrame,
          {
            top: artworkTop,
            height: artworkHeight,
            opacity: visualOpacity,
            transform: [{ scale: visualScale }, { translateY: visualY }],
          },
        ]}
      >
        <VigoraIntroArtwork scene={scene} />
      </Animated.View>

      <Animated.View
        style={[
          styles.message,
          {
            bottom: Math.max(insets.bottom, 18) + 139,
            opacity: copyOpacity,
            transform: [{ translateY: copyY }],
          },
        ]}
      >
        <Text style={styles.eyebrow}>{activeCopy.eyebrow}</Text>
        <Text style={styles.headline}>{activeCopy.title}</Text>
        <Text style={styles.headlineAccent}>{activeCopy.accent}</Text>
        <Text style={styles.description}>{activeCopy.description}</Text>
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
    ...StyleSheet.absoluteFill,
    backgroundColor: "#07100B",
  },
  ambientGlowTop: {
    position: "absolute",
    top: "10%",
    left: "-38%",
    width: 440,
    height: 440,
    borderRadius: 220,
    backgroundColor: "rgba(72,137,76,0.12)",
  },
  ambientGlowBottom: {
    position: "absolute",
    bottom: "-18%",
    right: "-35%",
    width: 360,
    height: 360,
    borderRadius: 180,
    backgroundColor: "rgba(168,242,61,0.055)",
  },
  halo: {
    position: "absolute",
    width: 292,
    height: 292,
    borderRadius: 146,
    backgroundColor: "rgba(168,242,61,0.055)",
  },
  orbit: {
    position: "absolute",
    width: 278,
    height: 278,
    borderRadius: 139,
    borderWidth: 1,
    borderColor: "rgba(168,242,61,0.16)",
  },
  brand: {
    position: "absolute",
    alignSelf: "center",
    zIndex: 5,
    alignItems: "center",
  },
  stageBadge: {
    position: "absolute",
    alignSelf: "center",
    zIndex: 6,
    height: 29,
    borderRadius: 16,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(17,31,21,0.9)",
    borderWidth: 1,
    borderColor: "rgba(168,242,61,0.22)",
    gap: 8,
  },
  stageLiveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  stageNumber: {
    color: "rgba(244,247,242,0.52)",
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1.2,
  },
  stageDivider: { width: 1, height: 11, backgroundColor: "rgba(244,247,242,0.2)" },
  stageLabel: {
    color: colors.primary,
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1.25,
  },
  artworkFrame: {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 3,
    alignItems: "center",
    justifyContent: "center",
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
    letterSpacing: 2.4,
    textAlign: "center",
    marginBottom: 8,
  },
  headline: {
    color: colors.white,
    fontSize: 31,
    lineHeight: 37,
    fontWeight: "900",
    letterSpacing: -1.1,
    textAlign: "center",
  },
  headlineAccent: {
    color: colors.primary,
    fontSize: 34,
    lineHeight: 39,
    fontWeight: "900",
    letterSpacing: -1.25,
    textAlign: "center",
  },
  description: {
    color: "rgba(244,247,242,0.74)",
    fontSize: 11,
    lineHeight: 17,
    textAlign: "center",
    marginTop: 9,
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
  progressFill: { height: 3, borderRadius: 3, backgroundColor: colors.primary },
  footerTagline: {
    color: "rgba(244,247,242,0.38)",
    fontSize: 7,
    fontWeight: "800",
    letterSpacing: 1.05,
    textAlign: "center",
  },
});
