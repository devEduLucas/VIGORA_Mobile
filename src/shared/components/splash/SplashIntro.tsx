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
} from "./VigoraIntroArtwork";
import type { Track } from "./VigoraIntroArtwork";

interface SplashIntroProps {
  ready: boolean;
  onFinish: () => void;
  onExitStart?: () => void;
}

// 5 s de narrativa + 550 ms de transição: 5,55 s no total.
const DURATION = 5000;
const EXIT_MS = 550;
const REDUCED_DURATION = 1200;

const FOOD = 2100;
const PROGRESS = 3050;
const FINALE = 4050;

const TITLES = [
  { text: "Construa sua força", from: 1100, to: FOOD },
  { text: "Alimente seu corpo", from: FOOD, to: PROGRESS },
  { text: "Veja sua evolução", from: PROGRESS, to: FINALE },
];

const EMBERS = Array.from({ length: 16 }, (_, i) => ({
  left: `${(i * 37 + 7) % 100}%` as const,
  top: `${25 + ((i * 53) % 75)}%` as const,
  size: 2 + (i % 3) * 2,
  rise: 90 + (i % 4) * 90,
}));

export function SplashIntro({ ready, onFinish, onExitStart }: SplashIntroProps) {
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
    t.interpolate({
      inputRange: input,
      outputRange: output as number[],
      extrapolate: "clamp",
    }) as any;

  const reveal = useCallback(() => {
    if (hidden.current) return;
    hidden.current = true;

    requestAnimationFrame(() => {
      SplashScreen.hideAsync()
        .catch(() => undefined)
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

    timeline.start(({ finished }) => {
      if (finished) setDone(true);
    });

    return () => timeline.stop();
  }, [layoutReady, reduceMotion, t]);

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
  const portalScale = (Math.hypot(width, height) / 20) * 2.2;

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
      {/* Luz ambiental em camadas, pulsando durante a narrativa. */}
      {[520, 380, 250].map((size) => (
        <View key={size} pointerEvents="none" style={styles.center}>
          <Animated.View
            style={{
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: GREEN,
              opacity: k([0, 600], [0, 0.028]),
              transform: [
                {
                  scale: k(
                    [0, 600, 900, 1500, FOOD, FOOD + 400, PROGRESS, PROGRESS + 400, FINALE, 4600, DURATION],
                    [0.3, 1, 0.85, 1.15, 0.85, 1.15, 0.85, 1.15, 0.4, 1.3, 1.1]
                  ),
                },
              ],
            }}
          />
        </View>
      ))}

      {EMBERS.map((ember, index) => (
        <Animated.View
          key={index}
          pointerEvents="none"
          style={{
            position: "absolute",
            left: ember.left,
            top: ember.top,
            width: ember.size,
            height: ember.size,
            borderRadius: ember.size,
            backgroundColor: index % 4 === 0 ? WHITE : GREEN,
            opacity: k([0, 500], [0, 0.4]),
            transform: [
              {
                translateY: k([0, DURATION], [0, -ember.rise]),
              },
            ],
          }}
        />
      ))}

      {/* A marca aparece primeiro, em continuidade com a splash nativa. */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.center,
          {
            opacity: k([900, 1100], [1, 0]),
            transform: [
              {
                scale: k([0, 250, 500, 900, 1100], [1, 1.08, 1, 1, 0.3]),
              },
            ],
          },
        ]}
      >
        <Mark k={k} />
        <TickRing k={k} from={100} to={750} radius={108} />
      </Animated.View>

      <Shockwave k={k} start={250} />

      {/* Treino, nutrição e evolução: um único elemento se transforma entre as cenas. */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.center,
          {
            opacity: k([899, 900, FINALE - 1, FINALE], [0, 1, 1, 0]),
            transform: [{ scale: fit }],
          },
        ]}
      >
        <Animated.View
          style={{
            width: 300,
            height: 300,
            transform: [
              {
                translateY: k([1500, 1700, 1900], [0, -40, 0]),
              },
              {
                scale: k(
                  [900, 1100, 1180, FINALE - 250, FINALE],
                  [0.3, 1.08, 1, 1, 0]
                ),
              },
            ],
          }}
        >
          <Animated.View
            style={{
              position: "absolute",
              opacity: k([FOOD - 150, FOOD], [1, 0]),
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
              opacity: k([from, from + 200, to - 150, to], [0, 1, 1, 0]),
              transform: [
                {
                  translateY: k([from, from + 250, to - 150, to], [24, 0, 0, -16]),
                },
              ],
            },
          ]}
        >
          <Text maxFontSizeMultiplier={1.3} style={styles.title}>
            {text}
          </Text>
        </Animated.View>
      ))}

      {/* No encerramento, partículas convergem para a marca oficial. */}
      <Burst k={k} start={FINALE} />

      <Animated.View
        pointerEvents="none"
        style={[
          styles.center,
          {
            opacity: k([FINALE - 1, FINALE], [0, 1]),
          },
        ]}
      >
        <Mark k={k} draw={FINALE} />
      </Animated.View>

      <Shockwave k={k} start={FINALE + 480} />

      {[{ from: 300, to: 950 }, { from: FINALE + 300, to: DURATION + 1 }].map(
        ({ from, to }) => (
          <View
            key={from}
            pointerEvents="none"
            style={[styles.line, styles.word, { top: height / 2 + 120 }]}
          >
            {"VIGORA".split("").map((letter, index) => {
              const start = from + index * 40;

              return (
                <Animated.Text
                  key={index}
                  allowFontScaling={false}
                  style={[
                    styles.letter,
                    {
                      opacity: k(
                        [start, start + 200, to - 150, to],
                        [0, 1, 1, to > DURATION ? 1 : 0]
                      ),
                      transform: [
                        {
                          translateY: k([start, start + 250], [22, 0]),
                        },
                      ],
                    },
                  ]}
                >
                  {letter}
                </Animated.Text>
              );
            })}
          </View>
        )
      )}

      <Animated.View
        pointerEvents="none"
        style={[
          styles.line,
          {
            top: height / 2 + 172,
            opacity: k([FINALE + 550, FINALE + 800], [0, 1]),
          },
        ]}
      >
        <Text maxFontSizeMultiplier={1.3} style={styles.tagline}>
          Treino, nutrição e evolução
        </Text>
      </Animated.View>

      {/* O ponto verde da marca se expande e revela a tela inicial. */}
      {!reduceMotion ? (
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
                    outputRange: [1, portalScale, portalScale],
                  }),
                },
              ],
            },
          ]}
        />
      ) : null}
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
  word: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
  },
  letter: {
    color: WHITE,
    fontSize: 36,
    fontWeight: "900",
  },
  title: {
    color: WHITE,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "900",
    textAlign: "center",
  },
  tagline: {
    color: GREEN,
    fontSize: 14,
    fontWeight: "700",
    letterSpacing: 0.5,
    textAlign: "center",
  },
  portal: {
    position: "absolute",
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: GREEN,
  },
});
