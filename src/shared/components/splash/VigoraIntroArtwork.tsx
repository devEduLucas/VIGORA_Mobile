import { Animated, StyleSheet, Text, View, ViewStyle } from "react-native";
import type { ThemeColors } from "../../theme/colors";
import { useTheme, useThemedStyles } from "../../theme/ThemeProvider";

export type Track = <T extends number | string>(input: number[], output: T[]) => Animated.AnimatedInterpolation<T>;
type Scene = { k: Track; start: number };

const GREEN = "#A8F23D";
const at = (left: number, top: number, width: number, height: number, color: string, radius = 8): ViewStyle => ({
  position: "absolute", left, top, width, height, backgroundColor: color, borderRadius: radius,
});
const pop = (k: Track, s: number) => ({
  opacity: k([s, s + 150], [0, 1]),
  transform: [{ scale: k([s, s + 250, s + 400], [0, 1.18, 1]) }],
});

function Shockwave({ k, start }: Scene) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <Animated.View
      style={[styles.ring, {
        opacity: k([start - 1, start, start + 700], [0, 0.8, 0]),
        transform: [{ scale: k([start, start + 700], [0.3, 1.6]) }],
      }]}
    />
  );
}

export function LogoScene({ k, start: s }: Scene) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const stroke = (side: -1 | 1) => ({
    opacity: k([s, s + 200], [0, 1]),
    transform: [
      { translateX: k([s, s + 450, s + 600], [side * 190, side * -6, 0]) },
      { rotate: `${side * 23}deg` },
      { translateX: side * 18 },
    ],
  });
  return (
    <View style={styles.stage}>
      <Shockwave k={k} start={s + 500} />
      <View style={styles.mark}>
        <Animated.View style={[styles.stroke, { backgroundColor: GREEN }, stroke(-1)]} />
        <Animated.View style={[styles.stroke, { backgroundColor: colors.white }, stroke(1)]} />
        <Animated.View
          style={[at(100, 0, 20, 20, GREEN, 10), {
            opacity: k([s, s + 100], [0, 1]),
            transform: [{ translateY: k([s, s + 350, s + 450, s + 550], [-300, 0, -24, 0]) }],
          }]}
        />
      </View>
      <View style={styles.row}>
        {"VIGORA".split("").map((letter, i) => {
          const from = s + 600 + i * 70;
          return (
            <Animated.Text
              key={i}
              style={[styles.letter, {
                opacity: k([from, from + 250], [0, 1]),
                transform: [{ translateY: k([from, from + 250], [24, 0]) }],
              }]}
            >
              {letter}
            </Animated.Text>
          );
        })}
      </View>
    </View>
  );
}

const PLATES = [
  { x: 22, h: 84, side: -1, delay: 300 },
  { x: 51, h: 120, side: -1, delay: 120 },
  { x: 223, h: 120, side: 1, delay: 120 },
  { x: 252, h: 84, side: 1, delay: 300 },
];

export function TrainingScene({ k, start: s }: Scene) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.stage}>
      <Shockwave k={k} start={s + 600} />
      <Animated.View
        style={[styles.box, {
          transform: [
            { translateY: k([s + 650, s + 850, s + 1050, s + 1250, s + 1450], [0, -55, 0, -55, 0]) },
            { rotate: k([s, s + 500], ["-25deg", "0deg"]) },
          ],
        }]}
      >
        <View style={at(14, 143, 272, 14, "#C9D6CB")} />
        {PLATES.map((p) => (
          <Animated.View
            key={p.x}
            style={[at(p.x, 150 - p.h / 2, 26, p.h, p.h > 100 ? GREEN : "#2F4A37"), {
              transform: [{ translateX: k([s + p.delay, s + p.delay + 300], [p.side * 220, 0]) }],
            }]}
          />
        ))}
        <View style={at(122, 139, 56, 22, "#718276", 6)} />
      </Animated.View>
    </View>
  );
}

// Aparelho: polia gira enquanto a pilha de pesos sobe.
export function MachineScene({ k, start: s }: Scene) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const reps = [s + 450, s + 700, s + 900, s + 1100, s + 1300];
  return (
    <View style={styles.stage}>
      <View style={styles.box}>
        <View style={at(62, 30, 14, 260, "#2F4A37")} />
        <View style={at(224, 30, 14, 260, "#2F4A37")} />
        <View style={at(62, 30, 176, 14, "#2F4A37")} />
        <View style={at(148, 70, 4, 130, "#C9D6CB", 2)} />
        <Animated.View style={[styles.pulley, { transform: [{ rotate: k(reps, ["0deg", "240deg", "0deg", "240deg", "0deg"]) }] }]}>
          <View style={at(18, 0, 4, 40, GREEN, 2)} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY: k(reps, [0, -62, 0, -62, 0]) }] }]}>
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <Animated.View
              key={i}
              style={[at(96, 174 + i * 19, 108, 16, i < 3 ? GREEN : "#718276", 4), {
                transform: [{ translateX: k([s + i * 50, s + 300 + i * 50], [i % 2 ? 240 : -240, 0]) }],
              }]}
            />
          ))}
        </Animated.View>
      </View>
    </View>
  );
}

const FOODS = [
  at(98, 75, 90, 58, "#D48C55", 30),
  at(74, 150, 80, 66, "#E7D19B", 34),
  at(152, 138, 76, 86, "#6C9B4B", 40),
  at(178, 88, 52, 46, "#9BC66A", 24),
  at(76, 105, 36, 36, "#D76F4C", 18),
];

export function NutritionScene({ k, start: s }: Scene) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const cutlery = (side: -1 | 1) => ({ transform: [{ translateY: k([s + 200, s + 600], [side * 320, 0]) }] });
  return (
    <View style={styles.stage}>
      <View style={styles.box}>
        <Animated.View style={[at(2, 80, 9, 140, "#C9D6CB"), cutlery(-1)]} />
        <Animated.View style={[at(289, 80, 9, 140, "#C9D6CB"), cutlery(1)]} />
        <Animated.View
          style={[StyleSheet.absoluteFill, {
            transform: [
              { scale: k([s, s + 350, s + 500], [0.2, 1.06, 1]) },
              { rotate: k([s, s + 600], ["-180deg", "0deg"]) },
            ],
          }]}
        >
          <View style={at(42, 42, 216, 216, "#E6ECE2", 108)} />
          <View style={at(60, 60, 180, 180, "#263D2B", 90)} />
          {FOODS.map((food, i) => (
            <Animated.View key={i} style={[food, pop(k, s + 400 + i * 130)]} />
          ))}
        </Animated.View>
      </View>
      <View style={styles.row}>
        {["PROTEÍNA", "CARBOIDRATO", "VEGETAIS"].map((label, i) => (
          <Animated.View key={label} style={[styles.pill, pop(k, s + 800 + i * 150)]}>
            <Text style={styles.pillText}>{label}</Text>
          </Animated.View>
        ))}
      </View>
    </View>
  );
}

const ICONS = [
  <>
    <View style={at(8, 27, 48, 9, "#C9D6CB")} />
    <View style={at(8, 14, 12, 36, GREEN, 4)} />
    <View style={at(44, 14, 12, 36, GREEN, 4)} />
  </>,
  <>
    <View style={at(6, 6, 52, 52, "#E6ECE2", 26)} />
    <View style={at(14, 14, 36, 36, "#6C9B4B", 18)} />
  </>,
  <>
    <View style={at(10, 36, 11, 20, GREEN, 3)} />
    <View style={at(27, 24, 11, 32, GREEN, 3)} />
    <View style={at(44, 8, 11, 48, GREEN, 3)} />
  </>,
];

// Treino, nutrição e evolução orbitam, colidem e viram a logo.
export function FinaleScene({ k, start: s }: Scene) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.stage}>
      <Animated.View style={[styles.center, { transform: [{ rotate: k([s, s + 900], ["0deg", "300deg"]) }] }]}>
        {ICONS.map((icon, i) => {
          const angle = (i * 2 * Math.PI) / 3;
          const path = (v: number) => k([s, s + 250, s + 600, s + 900], [v * 190, v * 115, v * 115, 0]);
          return (
            <Animated.View
              key={i}
              style={[styles.icon, {
                opacity: k([s, s + 150, s + 800, s + 950], [0, 1, 1, 0]),
                transform: [{ translateX: path(Math.cos(angle)) }, { translateY: path(Math.sin(angle)) }],
              }]}
            >
              {icon}
            </Animated.View>
          );
        })}
      </Animated.View>
      {Array.from({ length: 16 }, (_, i) => {
        const angle = (i * Math.PI) / 8;
        const far = i % 2 ? 130 : 185;
        const path = (v: number) => k([s + 1150, s + 1800], [0, v * far]);
        return (
          <Animated.View
            key={i}
            style={[styles.particle, {
              backgroundColor: i % 2 ? colors.white : GREEN,
              opacity: k([s + 1149, s + 1150, s + 1800], [0, 1, 0]),
              transform: [{ translateX: path(Math.cos(angle)) }, { translateY: path(Math.sin(angle)) }],
            }]}
          />
        );
      })}
      <LogoScene k={k} start={s + 700} />
    </View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  stage: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  center: { position: "absolute", alignItems: "center", justifyContent: "center" },
  box: { width: 300, height: 300 },
  ring: { position: "absolute", width: 240, height: 240, borderRadius: 120, borderWidth: 3, borderColor: GREEN },
  mark: { width: 120, height: 110, alignItems: "center", justifyContent: "center" },
  stroke: { position: "absolute", width: 26, height: 100, borderRadius: 13 },
  row: { flexDirection: "row", gap: 8, marginTop: 16 },
  letter: { color: colors.white, fontSize: 36, fontWeight: "900" },
  pulley: { position: "absolute", left: 130, top: 50, width: 40, height: 40, borderRadius: 20, borderWidth: 4, borderColor: "#C9D6CB" },
  pill: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 14, borderWidth: 1, borderColor: GREEN },
  pillText: { color: colors.white, fontSize: 9, fontWeight: "900", letterSpacing: 1 },
  icon: { position: "absolute", width: 64, height: 64 },
  particle: { position: "absolute", width: 9, height: 9, borderRadius: 5 },
});
