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
import {
  BG,
  GREEN,
  WHITE,
  Barbell,
  Burst,
  Disc,
  Mark,
  Shockwave,
  TickRing,
  Track,
} from "./VigoraIntroArtwork";

interface SplashIntroProps {
  ready: boolean;
  onFinish: () => void;
  onExitStart?: () => void;
}

// Cinco segundos de animação + 450 ms de saída: cerca de 5,45 s.
const DURATION = 5000;
const EXIT_MS = 450;
const REDUCED_DURATION = 1200;

const FOOD = 2150;
const PROGRESS = 3300;
const FINALE = 4350;

const TITLES = [
  { text: "Construa sua força", from: 1000, to: FOOD + 150 },
  { text: "Alimente seu corpo", from: FOOD - 150, to: PROGRESS + 150 },
  { text: "Veja sua evolução", from: PROGRESS - 150, to: FINALE },
];

const EMBERS = Array.from({ length: 8 }, (_, i) => ({
  left: ((i * 37 + 7) % 100) + "%",
  top: 25 + ((i * 53) % 75) + "%",
  size: 2 + (i % 3) * 2,
  rise: 100 + (i % 4) * 75,
}));

export function SplashIntro({ ready, onFinish, onExitStart }: SplashIntroProps) {
  const { width, height } = useWindowDimensions();
  const [layoutReady, setLayoutReady] = useState(false);
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  const [done, setDone] = useState(false);
  const timeline = useRef(new Animated.Value(0)).current;
  const exit = useRef(new Animated.Value(0)).current;
  const hidden = useRef(false);
  const callbacks = useRef({ onFinish, onExitStart });
  callbacks.current = { onFinish, onExitStart };

  const k: Track = (input, output) =>
    timeline.interpolate({
      inputRange: input,
      outputRange: output as number[],
      extrapolate: "clamp",
    }) as any;

  const reveal = useCallback(() => {
    if (hidden.current) return;
    hidden.current = true;
    requestAnimationFrame(() => {
      SplashScreen.hideAsync()
        .catch(() => {})
        .finally(() => setLayoutReady(true));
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
      timeline.setValue(DURATION);
      const timer = setTimeout(() => setDone(true), REDUCED_DURATION);
      return () => clearTimeout(timer);
    }

    const animation = Animated.timing(timeline, {
      toValue: DURATION,
      duration: DURATION,
      easing: Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    });

    animation.start(({ finished }) => {
      if (finished) setDone(true);
    });

    return () => animation.stop();
  }, [layoutReady, reduceMotion, timeline]);

  useEffect(() => {
    if (!done || !ready) return;

    callbacks.current.onExitStart?.();

    const leaving = Animated.timing(exit, {
      toValue: 1,
      duration: EXIT_MS,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
    });

    leaving.start(({ finished }) => {
      if (finished) callbacks.current.onFinish();
    });

    return () => leaving.stop();
  }, [done, ready, exit]);

  const fit = Math.max(0.65, Math.min(1, width / 390, height / 700));
  const portal = (Math.hypot(width, height) / 20) * 2.2;
  const progressWidth = Math.min(320, Math.max(180, width - 56));

  return (
    <Animated.View
      onLayout={reveal}
      accessibilityViewIsModal
      accessibilityLabel="VIGORA. Treino, nutrição e evolução."
      style={[
        styles.root,
        {
          opacity: exit.interpolate({
            inputRange: [0, 0.6, 1],
            outputRange: [1, 1, 0],
          }),
        },
      ]}
    >
      {/* Um único halo suave substitui as três camadas de luz sobrepostas. */}
      <View style={styles.center} pointerEvents="none">
        <View
          style={{
            width: 380,
            height: 380,
            borderRadius: 190,
            backgroundColor: GREEN,
            opacity: 0.035,
          }}
        />
      </View>

      {EMBERS.map((ember, i) => (
        <Animated.View
          key={i}
          pointerEvents="none"
          style={{
            position: "absolute",
            left: ember.left,
            top: ember.top,
            width: ember.size,
            height: ember.size,
            borderRadius: ember.size,
            backgroundColor: i % 4 ? GREEN : WHITE,
            opacity: k([0, 500], [0, 0.35]),
            transform: [{ translateY: k([0, DURATION], [0, -ember.rise]) }],
          }}
        />
      ))}

      {/* Abertura: a marca surge dentro de um anel que se acende. */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.center,
          {
            opacity: k([900, 1100], [1, 0]),
            transform: [{ scale: k([0, 250, 500, 900, 1100], [1, 1.08, 1, 1, 0.3]) }],
          },
        ]}
      >
        <Mark k={k} />
        <TickRing k={k} from={100} to={750} radius={108} />
      </Animated.View>
      <Shockwave k={k} start={250} />

      {/* Treino → alimentação → evolução, com crossfades entre as cenas. */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.center,
          {
            opacity: k([820, 1050, FINALE - 250, FINALE], [0, 1, 1, 0]),
            transform: [{ scale: fit }],
          },
        ]}
      >
        <Animated.View
          style={{
            width: 300,
            height: 300,
            transform: [
              { translateY: k([1450, 1750, 1950], [0, -24, 0]) },
              {
                scale: k(
                  [820, 1050, 1180, FINALE - 250, FINALE],
                  [0.94, 1.03, 1, 1, 0.94],
                ),
              },
            ],
          }}
        >
          <Animated.View
            style={{
              position: "absolute",
              opacity: k([FOOD - 250, FOOD], [1, 0]),
            }}
          >
            <Barbell k={k} start={1000} />
          </Animated.View>
          <Disc k={k} food={FOOD} progress={PROGRESS} end={FINALE} />
        </Animated.View>
      </Animated.View>

      <Shockwave k={k} start={1350} />
      <Shockwave k={k} start={FOOD} />
      <Shockwave k={k} start={PROGRESS} />

      {TITLES.map(({ text, from, to }) => (
        <Animated.View
          key={from}
          style={[
            styles.line,
            {
              top: height / 2 + 180 * fit,
              opacity: k([from, from + 240, to - 240, to], [0, 1, 1, 0]),
              transform: [
                { translateY: k([from, from + 280, to - 200, to], [20, 0, 0, -12]) },
              ],
            },
          ]}
        >
          <Text maxFontSizeMultiplier={1.3} style={styles.title}>
            {text}
          </Text>
        </Animated.View>
      ))}

      {/* Encerramento: menos partículas, com movimento mais limpo. */}
      <Burst k={k} start={FINALE} />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.center,
          { opacity: k([FINALE - 1, FINALE], [0, 1]) },
        ]}
      >
        <Mark k={k} draw={FINALE} />
      </Animated.View>

      <Animated.Text
        pointerEvents="none"
        allowFontScaling={false}
        style={[
          styles.wordmark,
          {
            top: height / 2 + 120,
            opacity: k([300, 560, 850, 1100], [0, 1, 1, 0]),
            transform: [{ translateY: k([300, 560], [18, 0]) }],
          },
        ]}
      >
        VIGORA
      </Animated.Text>

      <Animated.Text
        pointerEvents="none"
        allowFontScaling={false}
        style={[
          styles.wordmark,
          {
            top: height / 2 + 120,
            opacity: k([FINALE + 150, FINALE + 450], [0, 1]),
            transform: [
              { translateY: k([FINALE + 150, FINALE + 430], [18, 0]) },
            ],
          },
        ]}
      >
        VIGORA
      </Animated.Text>

      <Animated.View
        pointerEvents="none"
        style={[
          styles.line,
          {
            top: height / 2 + 172,
            opacity: k([FINALE + 250, FINALE + 520], [0, 1]),
          },
        ]}
      >
        <Text maxFontSizeMultiplier={1.3} style={styles.tagline}>
          Treino, nutrição e evolução
        </Text>
      </Animated.View>

      {/* Progresso nativo: cresce da esquerda para a direita sem trabalho por frame no JS. */}
      <View
        pointerEvents="none"
        style={[
          styles.progressTrack,
          {
            width: progressWidth,
            left: (width - progressWidth) / 2,
            bottom: height < 680 ? 24 : 36,
          },
        ]}
      >
        <Animated.View
          style={[
            styles.progressFill,
            {
              width: progressWidth,
              transform: [
                { scaleX: k([0, DURATION], [0, 1]) },
                { translateX: k([0, DURATION], [-progressWidth / 2, 0]) },
              ],
            },
          ]}
        />
      </View>

      {/* O detalhe verde da marca se expande e revela o aplicativo. */}
      {!reduceMotion && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.portal,
            {
              top: height / 2 - 62,
              left: width / 2 + 40,
              opacity: exit.interpolate({
                inputRange: [0, 0.01],
                outputRange: [0, 1],
                extrapolate: "clamp",
              }),
              transform: [
                {
                  scale: exit.interpolate({
                    inputRange: [0, 0.6, 1],
                    outputRange: [1, portal, portal],
                  }),
                },
              ],
            },
          ]}
        />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    zIndex: 1000,
    elevation: 1000,
    overflow: "hidden",
    backgroundColor: BG,
  },
  center: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
  line: {
    position: "absolute",
    left: 20,
    right: 20,
    alignItems: "center",
  },
  wordmark: {
    position: "absolute",
    left: 20,
    right: 20,
    color: WHITE,
    fontSize: 36,
    fontWeight: "900",
    letterSpacing: 5,
    textAlign: "center",
  },
  title: {
    color: WHITE,
    fontSize: 28,
    fontWeight: "900",
    textAlign: "center",
  },
  tagline: {
    color: GREEN,
    fontSize: 14,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  progressTrack: {
    position: "absolute",
    height: 3,
    borderRadius: 2,
    overflow: "hidden",
    backgroundColor: "#26372D",
  },
  progressFill: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: 2,
    backgroundColor: GREEN,
  },
  portal: {
    position: "absolute",
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: GREEN,
  },
});
