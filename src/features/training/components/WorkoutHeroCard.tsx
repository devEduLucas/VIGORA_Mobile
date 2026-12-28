import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { api } from "../../../shared/api/apiClient";
import { WorkoutDetail, WorkoutSummary } from "../../../shared/api/models";
import { colors } from "../../../shared/theme/colors";

export function WorkoutHeroCard({ workout }: { workout: WorkoutSummary }) {
  const [detail, setDetail] = useState<WorkoutDetail | null>(null);
  const [dayId, setDayId] = useState("");

  useFocusEffect(useCallback(() => {
    let alive = true;
    // Sem o detalhe, o card continua abrindo a ficha.
    api.get<WorkoutDetail>("/workouts/" + workout.id).then((result) => { if (alive) setDetail(result); }).catch(() => {});
    return () => { alive = false; };
  }, [workout.id]));

  const days = detail?.days ?? [];
  const day = days.find((item) => item.id === dayId) ?? days[0];
  const total = days.reduce((sum, item) => sum + item.exercises.length, 0);
  const ready = Boolean(day?.exercises.length);
  const open = () => router.push({ pathname: "/(app)/workout/[id]", params: { id: workout.id } });

  return (
    <View style={[styles.card, !workout.active && styles.cardOff]}>
      <Ionicons name="barbell" size={170} color={colors.primary} style={styles.watermark} />
      <Pressable accessibilityRole="button" accessibilityLabel={"Abrir ficha " + workout.name} onPress={open} style={({ pressed }) => [styles.head, pressed && styles.pressed]}>
        <View style={styles.flex}>
          <Text style={styles.status}>{workout.active ? "● ATIVA" : "ARQUIVADA"}</Text>
          <Text style={styles.name}>{workout.name}</Text>
          <Text style={styles.meta}>
            {detail ? days.length + (days.length === 1 ? " dia · " : " dias · ") + total + (total === 1 ? " exercício · " : " exercícios · ") : ""}Versão {detail?.version ?? workout.version}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={22} color={colors.primary} />
      </Pressable>

      {day ? (
        <>
          <View style={styles.days}>
            {days.map((item) => (
              <Pressable key={item.id} accessibilityRole="tab" accessibilityState={{ selected: item.id === day.id }} onPress={() => setDayId(item.id)} style={[styles.day, item.id === day.id && styles.dayActive]}>
                <Text style={[styles.dayText, item.id === day.id && styles.dayTextActive]}>{item.order}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.dayName}>{day.name}</Text>
        </>
      ) : null}

      <Pressable
        accessibilityRole="button"
        onPress={() => ready ? router.push({ pathname: "/(app)/session/[id]", params: { id: workout.id, dayId: day.id } }) : open()}
        style={({ pressed }) => [styles.cta, pressed && styles.pressed]}
      >
        <Ionicons name={ready ? "play" : "add"} size={18} color={colors.background} />
        <Text style={styles.ctaText}>{ready ? "Treinar agora" : "Montar treino"}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { overflow: "hidden", padding: 20, gap: 14, borderRadius: 26, borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.surfaceRaised },
  cardOff: { borderColor: colors.borderStrong },
  watermark: { position: "absolute", right: -30, top: -20, opacity: 0.07, transform: [{ rotate: "-25deg" }] },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  flex: { flex: 1, gap: 6 },
  pressed: { opacity: 0.75, transform: [{ scale: 0.985 }] },
  status: { color: colors.primary, fontSize: 11, fontWeight: "900", letterSpacing: 1.5 },
  name: { color: colors.text, fontSize: 30, lineHeight: 35, fontWeight: "900", fontStyle: "italic", textTransform: "uppercase" },
  meta: { color: colors.textMuted, fontSize: 12 },
  days: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  day: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.borderStrong },
  dayActive: { backgroundColor: colors.primaryMuted, borderColor: colors.primary },
  dayText: { color: colors.textMuted, fontSize: 14, fontWeight: "900" },
  dayTextActive: { color: colors.primary },
  dayName: { color: colors.text, fontSize: 14, fontWeight: "700" },
  cta: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 52, borderRadius: 16, backgroundColor: colors.primary },
  ctaText: { color: colors.background, fontSize: 15, fontWeight: "900" },
});
