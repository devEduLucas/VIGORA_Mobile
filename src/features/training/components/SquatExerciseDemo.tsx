import { useVideoPlayer, VideoView } from "expo-video";
import { StyleSheet, View } from "react-native";

const squatVideo = require("../../../../assets/exercises/squat-barbell.mp4");

export function SquatExerciseDemo() {
  const player = useVideoPlayer(squatVideo, (instance) => {
    instance.loop = true;
    instance.muted = true;
    instance.play();
  });

  return (
    <View accessible accessibilityLabel="Demonstração do agachamento com barra, vista de lado e de frente: posição inicial, descida em 3 segundos, pausa de 1 segundo com coxas na paralela e subida em 2 segundos. Joelhos na direção dos pés e coluna neutra." style={styles.frame}>
      {/* Expo Web narrows the prop to its concrete class; useVideoPlayer returns the cross-platform interface. */}
      <VideoView player={player as never} style={styles.video} contentFit="contain" nativeControls={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: "100%",
    maxWidth: 560, // limita pela largura: maxHeight quebrava o quadrado em telas largas
    alignSelf: "center",
    aspectRatio: 1,
    backgroundColor: "#080D0A",
    borderRadius: 18,
    overflow: "hidden",
  },
  video: { width: "100%", height: "100%" },
});
