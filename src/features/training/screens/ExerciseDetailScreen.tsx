import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { api, ApiError } from "../../../shared/api/apiClient";
import { ExerciseDetail } from "../../../shared/api/models";
import { MuscleTargetMap } from "../components/MuscleTargetMap";
import { Squat3DViewer } from "../components/Squat3DViewer";
import { AppCard, AppPage, EmptyState, ErrorNotice, LoadingState, PageHeading, ScreenEntrance } from "../../../shared/components/app/AppUi";
import { colors } from "../../../shared/theme/colors";

function supportsSquatDemo(exercise: ExerciseDetail): boolean {
  const terms = [
    exercise.name,
    exercise.slug,
    exercise.category,
    ...(exercise.variations ?? []).flatMap((variation) => [
      variation.name,
      variation.slug,
      variation.description ?? "",
    ]),
  ]
    .join(" ")
    .normalize("NFD")
    .replace(/[\\u0300-\\u036f]/g, "")
    .toLowerCase();

  return terms.includes("agachamento") || terms.includes("squat");
}

export function ExerciseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [exercise, setExercise] = useState<ExerciseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    api.get<ExerciseDetail>("/exercises/" + id)
      .then((result) => { if (active) setExercise(result); })
      .catch((reason) => {
        if (active) setError(reason instanceof ApiError ? reason.message : "Não foi possível abrir este exercício.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  return (
    <AppPage>
      <ScreenEntrance>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backText}>‹  Catálogo de exercícios</Text>
        </Pressable>
        {loading ? <LoadingState label="Carregando exercício..." /> : null}
        {error ? <ErrorNotice message={error} /> : null}
        {exercise ? (
          <>
            <PageHeading
              eyebrow={exercise.category}
              title={exercise.name}
              description={exercise.description || "Consulte as variações e escolha a opção adequada para sua ficha."}
            />
            {supportsSquatDemo(exercise) ? (
              <View style={styles.demoSection}>
                <View style={styles.demoIntro}>
                  <Text style={styles.demoEyebrow}>TÉCNICA EM MOVIMENTO</Text>
                  <Text style={styles.demoTitle}>Veja a execução em 3D</Text>
                  <Text style={styles.demoDescription}>
                    Acompanhe a descida, a posição inferior e o retorno do agachamento com barra.
                  </Text>
                </View>
                <Squat3DViewer />
                <MuscleTargetMap />
              </View>
            ) : null}
            <View style={styles.detailGrid}>
              <AppCard style={styles.detailTile}>
                <Text style={styles.tileValue}>{exercise.variations?.length || 0}</Text>
                <Text style={styles.tileLabel}>VARIAÇÕES</Text>
              </AppCard>
              <AppCard style={styles.detailTile}>
                <Text style={styles.tileValue}>{exercise.difficulty || "—"}</Text>
                <Text style={styles.tileLabel}>NÍVEL</Text>
              </AppCard>
            </View>
            <Text style={styles.sectionTitle}>Variações disponíveis</Text>
            {exercise.variations?.length ? exercise.variations.map((variation, index) => (
              <AppCard key={variation.id} style={styles.variationCard}>
                <View style={styles.variationTop}>
                  <View style={styles.variationIndex}><Text style={styles.variationIndexText}>{String(index + 1).padStart(2, "0")}</Text></View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.variationName}>{variation.name}</Text>
                    <Text style={styles.variationEquipment}>{variation.mainEquipment || "Equipamento não informado"}</Text>
                  </View>
                  {variation.custom ? <Text style={styles.customBadge}>PERSONALIZADO</Text> : null}
                </View>
                {variation.description ? <Text style={styles.variationDescription}>{variation.description}</Text> : null}
                {variation.instructions ? (
                  <View style={styles.instructions}>
                    <Text style={styles.instructionsTitle}>Orientações</Text>
                    <Text style={styles.instructionsText}>{variation.instructions}</Text>
                  </View>
                ) : null}
                {variation.muscleGroups ? (
                  <View style={styles.musclePill}>
                    <Text style={styles.muscleText}>Músculos: {variation.muscleGroups}</Text>
                  </View>
                ) : null}
                <Text style={styles.mediaNote}>
                  {variation.media?.length
                    ? "Demonstração cadastrada; o serviço de entrega de mídia será integrado em uma próxima etapa."
                    : supportsSquatDemo(exercise)
                      ? "Demonstração 3D do agachamento disponível nesta tela."
                      : "Demonstração visual ainda não cadastrada para esta variação."}
                </Text>
              </AppCard>
            )) : (
              <AppCard><EmptyState title="Sem variações cadastradas" description="Este exercício ainda não possui variações disponíveis." /></AppCard>
            )}
          </>
        ) : null}
      </ScreenEntrance>
    </AppPage>
  );
}

const styles = StyleSheet.create({
  demoSection: { gap: 12 },
  demoIntro: { gap: 5, marginTop: 3 },
  demoEyebrow: { color: colors.primary, fontSize: 8, fontWeight: "900", letterSpacing: 1.4 },
  demoTitle: { color: colors.text, fontSize: 17, fontWeight: "900" },
  demoDescription: { color: colors.textMuted, fontSize: 10, lineHeight: 15 },
  backButton: { alignSelf: "flex-start", paddingVertical: 5 },
  backText: { color: colors.primary, fontSize: 12, fontWeight: "800" },
  detailGrid: { flexDirection: "row", gap: 9 },
  detailTile: { flex: 1, alignItems: "center", padding: 13 },
  tileValue: { color: colors.text, fontSize: 16, fontWeight: "900" },
  tileLabel: { color: colors.textSubtle, fontSize: 7, fontWeight: "900", letterSpacing: 1, marginTop: 4 },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: "900" },
  variationCard: { gap: 12 },
  variationTop: { flexDirection: "row", alignItems: "center", gap: 10 },
  variationIndex: { width: 34, height: 34, borderRadius: 11, backgroundColor: colors.primaryMuted, justifyContent: "center", alignItems: "center" },
  variationIndexText: { color: colors.primary, fontSize: 9, fontWeight: "900" },
  variationName: { color: colors.text, fontSize: 12, fontWeight: "900" },
  variationEquipment: { color: colors.textSubtle, fontSize: 9, marginTop: 3 },
  customBadge: { color: colors.primary, fontSize: 7, fontWeight: "900" },
  variationDescription: { color: colors.textMuted, fontSize: 10, lineHeight: 16 },
  instructions: { borderLeftWidth: 2, borderLeftColor: colors.primary, paddingLeft: 10, gap: 4 },
  instructionsTitle: { color: colors.text, fontSize: 9, fontWeight: "900" },
  instructionsText: { color: colors.textMuted, fontSize: 9, lineHeight: 15 },
  musclePill: { borderRadius: 10, backgroundColor: colors.surfaceRaised, padding: 9 },
  muscleText: { color: colors.textMuted, fontSize: 9, lineHeight: 14 },
  mediaNote: { color: colors.textSubtle, fontSize: 8, lineHeight: 13 },
});
