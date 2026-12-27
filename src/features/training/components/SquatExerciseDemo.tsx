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
    <View accessible accessibilityLabel="Demonstração animada do agachamento com barra" style={styles.frame}>
      {/* Expo Web narrows the prop to its concrete class; useVideoPlayer returns the cross-platform interface. */}
      <VideoView player={player as never} style={styles.video} contentFit="contain" nativeControls={false} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: "100%",
    aspectRatio: 1,
    maxHeight: 340,
    backgroundColor: "#000000",
    borderRadius: 18,
    overflow: "hidden",
  },
  video: { width: "100%", height: "100%" },
});
