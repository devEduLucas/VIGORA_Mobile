import { useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import * as SplashScreen from "expo-splash-screen";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { VigoraLogo } from "../VigoraLogo";
import { colors } from "../../theme/colors";

interface SplashIntroProps {
  ready: boolean;
  onFinish: () => void;
  onExitStart?: () => void;
}

// A intro permanece visível por tempo suficiente para a marca ser percebida.
const MINIMUM_INTRO_MS = 3200;
const EXIT_MS = 520;
const NATIVE_SPLASH_FALLBACK_MS = 1500;

export function SplashIntro({ ready, onFinish, onExitStart }: SplashIntroProps) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [layoutReady, setLayoutReady] = useState(false);
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  const [minimumReached, setMinimumReached] = useState(false);
  const exitStarted = useRef(false);
  const hiddenNativeSplash = useRef(false);
  const finishRef = useRef(onFinish);
  const exitStartRef = useRef(onExitStart);
  finishRef.current = onFinish;
  exitStartRef.current = onExitStart;

  const opacity = useRef(new Animated.Value(1)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const logoY = useRef(new Animated.Value(15)).current;
  const headlineOpacity = useRef(new Animated.Value(0)).current;
  const headlineY = useRef(new Animated.Value(22)).current;
  const heroOpacity = useRef(new Animated.Value(0)).current;
  const heroScale = useRef(new Animated.Value(1.045)).current;
  const halo = useRef(new Animated.Value(0)).current;
  const progress = useRef(new Animated.Value(0)).current;

  // Esconde o splash nativo somente depois que o overlay JS já recebeu layout.
  // A proteção contra chamadas duplicadas também cobre o fallback de segurança.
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
      logoOpacity.setValue(1);
      logoY.setValue(0);
      headlineOpacity.setValue(1);
      headlineY.setValue(0);
      heroOpacity.setValue(1);
      heroScale.setValue(1);
      progress.setValue(1);
      setMinimumReached(true);
      return;
    }

    const entrance = Animated.parallel([
      Animated.sequence([
        Animated.delay(140),
        Animated.parallel([
          Animated.spring(logoOpacity, {
            toValue: 1,
            speed: 17,
            bounciness: 2,
            useNativeDriver: true,
          }),
          Animated.spring(logoY, {
            toValue: 0,
            speed: 17,
            bounciness: 3,
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.sequence([
        Animated.delay(520),
        Animated.parallel([
          Animated.timing(heroOpacity, {
            toValue: 1,
            duration: 900,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.spring(heroScale, {
            toValue: 1,
            speed: 11,
            bounciness: 1,
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.sequence([
        Animated.delay(760),
        Animated.parallel([
          Animated.timing(headlineOpacity, {
            toValue: 1,
            duration: 620,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.spring(headlineY, {
            toValue: 0,
            speed: 15,
            bounciness: 2,
            useNativeDriver: true,
          }),
        ]),
      ]),
      Animated.timing(progress, {
        toValue: 0.9,
        duration: MINIMUM_INTRO_MS,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: false,
      }),
    ]);

    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(halo, {
          toValue: 1,
          duration: 1500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(halo, {
          toValue: 0,
          duration: 1500,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    entrance.start(({ finished }) => {
      if (finished) setMinimumReached(true);
    });
    pulse.start();

    return () => {
      entrance.stop();
      pulse.stop();
    };
  }, [
    layoutReady,
    reduceMotion,
    logoOpacity,
    logoY,
    headlineOpacity,
    headlineY,
    heroOpacity,
    heroScale,
    progress,
    halo,
  ]);

  useEffect(() => {
    if (!minimumReached || !ready || exitStarted.current) return;
    exitStarted.current = true;
    // Monta a navegação atrás da intro, apenas quando a transição já vai começar.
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
        duration: reduceMotion ? 120 : 360,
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
    outputRange: [0, 188],
    extrapolate: "clamp",
  });

  const haloScale = halo.interpolate({
    inputRange: [0, 1],
    outputRange: [0.88, 1.13],
  });

  return (
    <Animated.View
      onLayout={revealIntro}
      accessibilityViewIsModal
      accessibilityLabel="VIGORA. Fitness, nutrição, evolução e treino."
      style={[styles.root, { opacity }]}
    >
      <View pointerEvents="none" style={styles.base} />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.halo,
          {
            top: Math.max(22, insets.top - 2),
            left: (width - 280) / 2,
            transform: [{ scale: haloScale }],
          },
        ]}
      />

      <Animated.View
        pointerEvents="none"
        style={[
          styles.heroFrame,
          {
            height: Math.min(height * 0.63, 590),
            opacity: heroOpacity,
            transform: [{ scale: heroScale }],
          },
        ]}
      >
        <Image
          source={require("../../../../assets/images/vigora-auth-hero.webp")}
          resizeMode="cover"
          style={StyleSheet.absoluteFill}
          accessibilityIgnoresInvertColors
        />
        <View style={styles.heroShade} />
        <View style={styles.heroBottomShade} />
        <View style={styles.heroTopLine} />
      </Animated.View>

      <View style={[styles.content, { paddingTop: Math.max(insets.top, 22) + 16, paddingBottom: Math.max(insets.bottom, 18) + 16 }]}>
        <Animated.View
          style={[
            styles.brand,
            {
              opacity: logoOpacity,
              transform: [{ translateY: logoY }],
            },
          ]}
        >
          <VigoraLogo />
        </Animated.View>

        <Animated.View
          style={[
            styles.message,
            {
              opacity: headlineOpacity,
              transform: [{ translateY: headlineY }],
            },
          ]}
        >
          <Text style={styles.eyebrow}>SUA JORNADA COMEÇA AQUI</Text>
          <Text style={styles.headline}>O próximo nível</Text>
          <Text style={styles.headlineAccent}>começa agora.</Text>
          <Text style={styles.description}>
            Treino. Nutrição. Evolução. Tudo no seu ritmo.
          </Text>
        </Animated.View>

        <View style={styles.footer}>
          <View style={styles.progressLabels}>
            <Text style={styles.loadingLabel}>
              {ready ? "PREPARANDO SUA EXPERIÊNCIA" : "RESTAURANDO SEU ESPAÇO"}
            </Text>
            <View style={styles.loadingPulse} />
          </View>
          <View style={styles.progressTrack}>
            <Animated.View style={[styles.progressFill, { width: progressWidth }]} />
          </View>
          <Text style={styles.footerTagline}>FORÇA PARA COMEÇAR. CONSISTÊNCIA PARA EVOLUIR.</Text>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
    elevation: 1000,
    backgroundColor: colors.background,
    overflow: "hidden",
  },
  base: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.background,
  },
  halo: {
    position: "absolute",
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: "rgba(168,242,61,0.075)",
  },
  heroFrame: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    overflow: "hidden",
    backgroundColor: "#132219",
  },
  heroShade: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(4,12,7,0.40)",
  },
  heroBottomShade: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: "72%",
    backgroundColor: "rgba(7,16,11,0.74)",
  },
  heroTopLine: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    height: 1,
    backgroundColor: "rgba(168,242,61,0.22)",
  },
  content: {
    flex: 1,
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 25,
  },
  brand: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 66,
  },
  message: {
    width: "100%",
    alignItems: "center",
    marginTop: -16,
  },
  eyebrow: {
    color: colors.primary,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 2.3,
    textAlign: "center",
    marginBottom: 13,
  },
  headline: {
    color: colors.white,
    fontSize: 34,
    lineHeight: 39,
    fontWeight: "900",
    letterSpacing: -1.1,
    textAlign: "center",
  },
  headlineAccent: {
    color: colors.primary,
    fontSize: 35,
    lineHeight: 41,
    fontWeight: "900",
    letterSpacing: -1.2,
    textAlign: "center",
  },
  description: {
    color: "rgba(244,247,242,0.82)",
    fontSize: 12,
    lineHeight: 19,
    textAlign: "center",
    marginTop: 14,
    maxWidth: 290,
  },
  footer: {
    alignItems: "center",
    width: "100%",
    gap: 12,
  },
  progressLabels: {
    width: 188,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  loadingLabel: {
    color: "rgba(244,247,242,0.72)",
    fontSize: 8,
    fontWeight: "900",
    letterSpacing: 1.3,
  },
  loadingPulse: {
    width: 6,
    height: 6,
    borderRadius: 6,
    backgroundColor: colors.primary,
  },
  progressTrack: {
    width: 188,
    height: 3,
    borderRadius: 3,
    backgroundColor: "rgba(244,247,242,0.2)",
    overflow: "hidden",
  },
  progressFill: {
    height: 3,
    backgroundColor: colors.primary,
    borderRadius: 3,
  },
  footerTagline: {
    color: "rgba(244,247,242,0.46)",
    fontSize: 7,
    fontWeight: "900",
    letterSpacing: 1.15,
    textAlign: "center",
    marginTop: 5,
  },
});
