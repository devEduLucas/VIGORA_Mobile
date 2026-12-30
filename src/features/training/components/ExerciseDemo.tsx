import { useVideoPlayer, VideoView } from "expo-video";
import { StyleSheet, View } from "react-native";

const EXERCISE_DEMO_VIDEOS = {
  "agachamento": require("../../../../assets/exercises/squat-barbell.mp4"),
  "supino-reto": require("../../../../assets/exercises/supino-reto.mp4"),
  "supino-inclinado": require("../../../../assets/exercises/supino-inclinado.mp4"),
  "crucifixo": require("../../../../assets/exercises/crucifixo.mp4"),
  "desenvolvimento-ombros": require("../../../../assets/exercises/desenvolvimento-ombros.mp4"),
  "elevacao-lateral": require("../../../../assets/exercises/elevacao-lateral.mp4"),
  "triceps-polia": require("../../../../assets/exercises/triceps-polia.mp4"),
  "puxada-alta": require("../../../../assets/exercises/puxada-alta.mp4"),
  "remada-baixa": require("../../../../assets/exercises/remada-baixa.mp4"),
  "remada-curvada": require("../../../../assets/exercises/remada-curvada.mp4"),
  "rosca-direta": require("../../../../assets/exercises/rosca-direta.mp4"),
  "rosca-martelo": require("../../../../assets/exercises/rosca-martelo.mp4"),
  "leg-press": require("../../../../assets/exercises/leg-press.mp4"),
  "cadeira-extensora": require("../../../../assets/exercises/cadeira-extensora.mp4"),
  "mesa-flexora": require("../../../../assets/exercises/mesa-flexora.mp4"),
  "stiff": require("../../../../assets/exercises/stiff.mp4"),
  "elevacao-panturrilhas": require("../../../../assets/exercises/elevacao-panturrilhas.mp4"),
  "abdominal": require("../../../../assets/exercises/abdominal.mp4"),
  "corrida": require("../../../../assets/exercises/corrida.mp4"),
  "bicicleta-ergometrica": require("../../../../assets/exercises/bicicleta-ergometrica.mp4"),
} as const;

const ACCESSIBILITY_LABELS: Record<keyof typeof EXERCISE_DEMO_VIDEOS, string> = {
  "agachamento": "Demonstração contínua do agachamento com barra, com descida controlada, amplitude segura e subida.",
  "supino-reto": "Demonstração do supino reto: descida controlada da barra até o peito e extensão dos cotovelos.",
  "supino-inclinado": "Demonstração do supino inclinado em banco inclinado, com descida e extensão controladas.",
  "crucifixo": "Demonstração do crucifixo: abertura e fechamento dos braços com cotovelos levemente flexionados.",
  "desenvolvimento-ombros": "Demonstração do desenvolvimento de ombros, elevando os pesos acima da cabeça.",
  "elevacao-lateral": "Demonstração da elevação lateral, elevando os braços até a linha dos ombros.",
  "triceps-polia": "Demonstração da extensão de tríceps na polia, mantendo os cotovelos próximos ao tronco.",
  "puxada-alta": "Demonstração da puxada alta, trazendo a barra em direção à parte superior do peito.",
  "remada-baixa": "Demonstração da remada baixa, trazendo o pegador em direção ao abdômen.",
  "remada-curvada": "Demonstração da remada curvada, puxando a barra em direção ao tronco com quadril inclinado.",
  "rosca-direta": "Demonstração da rosca direta, flexionando os cotovelos sem movimentar os braços.",
  "rosca-martelo": "Demonstração da rosca martelo com pegada neutra e flexão controlada dos cotovelos.",
  "leg-press": "Demonstração do leg press, flexionando e estendendo os joelhos sem travá-los.",
  "cadeira-extensora": "Demonstração da cadeira extensora, estendendo os joelhos e retornando com controle.",
  "mesa-flexora": "Demonstração da mesa flexora, aproximando os calcanhares dos glúteos e retornando.",
  "stiff": "Demonstração do stiff, levando o quadril para trás com coluna neutra e halteres próximos às pernas.",
  "elevacao-panturrilhas": "Demonstração da elevação de panturrilhas, subindo e descendo os calcanhares com controle.",
  "abdominal": "Demonstração do abdominal na máquina, flexionando o tronco e retornando de forma controlada.",
  "corrida": "Demonstração de corrida na esteira, com passadas alternadas e movimento contínuo.",
  "bicicleta-ergometrica": "Demonstração da bicicleta ergométrica, pedalando continuamente com postura estável.",
};

export type ExerciseDemoSlug = keyof typeof EXERCISE_DEMO_VIDEOS;

export function hasExerciseDemo(slug: string): slug is ExerciseDemoSlug {
  return Object.prototype.hasOwnProperty.call(EXERCISE_DEMO_VIDEOS, slug);
}

export function ExerciseDemo({ slug }: { slug: string }) {
  if (!hasExerciseDemo(slug)) {
    return (
      <View
        accessible
        accessibilityLabel="Área reservada para a futura demonstração deste exercício."
        style={styles.frame}
      />
    );
  }

  return (
    <ExerciseVideo
      key={slug}
      source={EXERCISE_DEMO_VIDEOS[slug]}
      label={ACCESSIBILITY_LABELS[slug]}
    />
  );
}

function ExerciseVideo({ source, label }: { source: number; label: string }) {
  const player = useVideoPlayer(source, (instance) => {
    instance.loop = true;
    instance.muted = true;
    instance.play();
  });

  return (
    <View accessible accessibilityLabel={label} style={styles.frame}>
      <VideoView player={player as never} style={styles.video} contentFit="contain" nativeControls={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: "100%",
    maxWidth: 560,
    alignSelf: "center",
    aspectRatio: 1,
    backgroundColor: "#080D0A",
    borderRadius: 18,
    overflow: "hidden",
  },
  video: { width: "100%", height: "100%" },
});
