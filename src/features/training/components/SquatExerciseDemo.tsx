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
    <View accessible accessibilityLabel="Demonstração contínua do agachamento com barra, em vistas lateral e frontal. Descida controlada em 3 segundos, transição inferior breve de 0,2 segundo e subida em 2 segundos, com joelhos alinhados aos pés e coluna neutra." style={styles.frame}>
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
    transform: [{ scale: 1.02}]
  },
  video: { width: "100%", height: "100%" },
});
