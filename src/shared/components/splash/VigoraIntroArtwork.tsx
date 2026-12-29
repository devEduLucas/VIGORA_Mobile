import { Animated, StyleSheet, View } from "react-native";
import type { ViewStyle } from "react-native";

export type Track = <T extends number | string>(
  input: number[],
  output: T[]
) => Animated.AnimatedInterpolation<T>;

type Props = { k: Track };

const GREEN = "#A8F23D";
const WHITE = "#F4F7F2";
const BG = "#07100B";

const at = (
  left: number,
  top: number,
  width: number,
  height: number,
  color: string,
  radius = 8
): ViewStyle => ({
  position: "absolute",
  left,
  top,
  width,
  height,
  backgroundColor: color,
  borderRadius: radius,
});

const pop = (k: Track, start: number) => ({
  transform: [
    {
      scale: k([start, start + 180, start + 280], [0, 1.15, 1]),
    },
  ],
});

const ringXY = (index: number, count: number, radius: number) => {
  const angle = (index / count) * 2 * Math.PI - Math.PI / 2;
  return {
    x: Math.cos(angle) * radius,
    y: Math.sin(angle) * radius,
  };
};

/** Anel de traços que se acende em sequência, sem depender de SVG. */
export function TickRing({
  k,
  from,
  to,
  radius,
  count = 36,
}: Props & { from: number; to: number; radius: number; count?: number }) {
  return (
    <View pointerEvents="none" style={styles.center}>
      {Array.from({ length: count }, (_, index) => {
        const { x, y } = ringXY(index, count, radius);
        const start = from + ((to - from) * index) / count;
        const angle = (index / count) * 360;

        return (
          <Animated.View
            key={index}
            style={{
              position: "absolute",
              width: 3,
              height: 10,
              borderRadius: 2,
              backgroundColor: GREEN,
              opacity: k([start, start + 120], [0, 1]),
              transform: [
                { translateX: x },
                { translateY: y },
                { rotate: `${angle}deg` },
              ],
            }}
          />
        );
      })}
    </View>
  );
}

export function Shockwave({ k, start }: Props & { start: number }) {
  return (
    <View pointerEvents="none" style={styles.center}>
      <Animated.View
        style={{
          width: 240,
          height: 240,
          borderRadius: 120,
          borderWidth: 2,
          borderColor: GREEN,
          opacity: k([start - 1, start, start + 650], [0, 0.7, 0]),
          transform: [{ scale: k([start, start + 650], [0.3, 1.8]) }],
        }}
      />
    </View>
  );
}

export function Burst({ k, start }: Props & { start: number }) {
  return (
    <View pointerEvents="none" style={styles.center}>
      {Array.from({ length: 20 }, (_, index) => {
        const { x, y } = ringXY(index, 20, index % 2 ? 130 : 190);

        return (
          <Animated.View
            key={index}
            style={{
              position: "absolute",
              width: index % 3 ? 5 : 9,
              height: index % 3 ? 5 : 9,
              borderRadius: 5,
              backgroundColor: index % 2 ? WHITE : GREEN,
              opacity: k([start - 1, start, start + 600], [0, 1, 0]),
              transform: [
                { translateX: k([start, start + 600], [0, x]) },
                { translateY: k([start, start + 600], [0, y]) },
              ],
            }}
          />
        );
      })}
    </View>
  );
}

/** Geometria da marca, compartilhada com o símbolo usado na splash nativa. */
function Stroke({
  k,
  side,
  color,
  draw,
}: {
  k: Track;
  side: -1 | 1;
  color: string;
  draw?: number;
}) {
  const start = (draw ?? 0) + (side === 1 ? 150 : 0);

  return (
    <View
      style={{
        position: "absolute",
        left: 88 + side * 17 - 13,
        top: 38,
        width: 26,
        height: 100,
        borderRadius: 13,
        overflow: "hidden",
        transform: [{ rotate: `${side * 23}deg` }],
      }}
    >
      <Animated.View
        style={{
          width: 26,
          height: 100,
          borderRadius: 13,
          backgroundColor: color,
          transform: [
            {
              translateY:
                draw === undefined
                  ? 0
                  : k([start, start + 280], [-100, 0]),
            },
          ],
        }}
      />
    </View>
  );
}

/** Sem draw, mostra a marca estática; com draw, desenha o símbolo na tela. */
export function Mark({ k, draw }: Props & { draw?: number }) {
  return (
    <View pointerEvents="none" style={{ width: 176, height: 176 }}>
      <Stroke k={k} side={-1} color={GREEN} draw={draw} />
      <Stroke k={k} side={1} color={WHITE} draw={draw} />
      <Animated.View
        style={[
          at(128, 26, 20, 20, GREEN, 10),
          draw === undefined
            ? null
            : {
                opacity: k([draw + 299, draw + 300], [0, 1]),
                transform: [
                  {
                    translateY: k(
                      [draw + 300, draw + 480, draw + 560, draw + 640],
                      [-120, 0, -14, 0]
                    ),
                  },
                ],
              },
        ]}
      />
    </View>
  );
}

const PLATES = [
  { x: -170, height: 76 },
  { x: -146, height: 112 },
  { x: 124, height: 112 },
  { x: 152, height: 76 },
];

/** Barra atravessa o centro; as anilhas entram pelas laterais e assentam. */
export function Barbell({ k, start }: Props & { start: number }) {
  return (
    <View style={styles.stage}>
      <Animated.View
        style={[
          at(-30, 143, 360, 14, "#C9D6CB", 7),
          {
            transform: [{ scaleX: k([start, start + 260], [0, 1]) }],
          },
        ]}
      />

      {PLATES.map((plate, index) => {
        const direction = plate.x < 0 ? -1 : 1;
        const begins = start + 120 + (index === 0 || index === 3 ? 120 : 0);

        return (
          <Animated.View
            key={plate.x}
            style={[
              at(
                150 + plate.x,
                150 - plate.height / 2,
                20,
                plate.height,
                plate.height > 100 ? GREEN : "#3B5C43",
                7
              ),
              {
                opacity: k([begins, begins + 80], [0, 1]),
                transform: [
                  {
                    translateX: k(
                      [begins, begins + 250, begins + 320, begins + 380],
                      [direction * 260, 0, direction * 8, 0]
                    ),
                  },
                ],
              },
            ]}
          />
        );
      })}
    </View>
  );
}

function Anilha() {
  return (
    <View style={styles.disc}>
      <View
        style={[
          styles.ringIn,
          {
            left: 10,
            top: 10,
            width: 210,
            height: 210,
            borderRadius: 105,
            borderWidth: 6,
            borderColor: GREEN,
          },
        ]}
      />
      <View
        style={[
          styles.ringIn,
          {
            left: 50,
            top: 50,
            width: 130,
            height: 130,
            borderRadius: 65,
            borderWidth: 2,
            borderColor: "#3B5C43",
          },
        ]}
      />
      <View
        style={[
          styles.ringIn,
          {
            left: 89,
            top: 89,
            width: 52,
            height: 52,
            borderRadius: 26,
            borderWidth: 9,
            borderColor: "#C9D6CB",
            backgroundColor: BG,
          },
        ]}
      />
    </View>
  );
}

const FOODS = [
  at(52, 62, 82, 56, "#D48C55", 28),
  at(46, 128, 74, 62, "#E7D19B", 31),
  at(124, 116, 68, 76, "#6C9B4B", 34),
  at(140, 60, 46, 46, GREEN, 23),
  at(112, 180, 26, 26, "#D76F4C", 13),
];

function Prato({ k, start }: Props & { start: number }) {
  return (
    <View style={[styles.disc, { backgroundColor: WHITE }]}>
      <View style={at(18, 18, 194, 194, "#1C3323", 97)} />
      {FOODS.map((food, index) => (
        <Animated.View
          key={index}
          style={[food, pop(k, start + index * 80)]}
        />
      ))}
    </View>
  );
}

const BARS = [34, 52, 68, 92];

function Progresso({ k, start }: Props & { start: number }) {
  return (
    <View style={styles.disc}>
      <TickRing k={k} from={start} to={start + 600} radius={104} />

      {BARS.map((height, index) => {
        const begins = start + 80 + index * 100;

        return (
          <Animated.View
            key={height}
            style={[
              at(
                57 + index * 32,
                165 - height,
                20,
                height,
                index === 3 ? GREEN : "#3B5C43",
                5
              ),
              {
                transform: [
                  {
                    translateY: k(
                      [begins, begins + 250],
                      [height / 2, 0]
                    ),
                  },
                  {
                    scaleY: k([begins, begins + 250], [0.01, 1]),
                  },
                ],
              },
            ]}
          />
        );
      })}

      <Animated.View
        style={[
          at(52, 76, 124, 5, WHITE, 3),
          {
            opacity: k([start + 380, start + 420], [0, 1]),
            transform: [
              {
                rotate: "-27deg",
              },
              {
                scaleX: k([start + 400, start + 650], [0.01, 1]),
              },
            ],
          },
        ]}
      />
      <Animated.View
        style={[
          at(162, 41, 18, 18, "transparent", 0),
          {
            borderTopWidth: 5,
            borderRightWidth: 5,
            borderColor: WHITE,
          },
          pop(k, start + 620),
        ]}
      />
    </View>
  );
}

/** O disco se transforma: anilha → prato equilibrado → gráfico de evolução. */
export function Disc({
  k,
  food,
  progress,
  end,
}: Props & { food: number; progress: number; end: number }) {
  const face = (from: number, to: number) => ({
    opacity: k([from - 1, from, to, to + 1], [0, 1, 1, 0]),
    transform: [
      {
        scaleX: k([from, from + 140, to - 140, to], [0.02, 1, 1, 0.02]),
      },
    ],
  });

  return (
    <View style={styles.stage}>
      <Animated.View style={[styles.face, face(900, food)]}>
        <Anilha />
      </Animated.View>

      <Animated.View style={[styles.face, face(food + 1, progress)]}>
        <Prato k={k} start={food + 120} />
      </Animated.View>

      <Animated.View style={[styles.face, face(progress + 1, end)]}>
        <Progresso k={k} start={progress + 80} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
  stage: {
    width: 300,
    height: 300,
  },
  face: {
    position: "absolute",
    left: 35,
    top: 35,
  },
  disc: {
    width: 230,
    height: 230,
    borderRadius: 115,
    backgroundColor: "#12241A",
    overflow: "hidden",
  },
  ringIn: {
    position: "absolute",
  },
});
