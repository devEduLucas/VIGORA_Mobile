import { useCallback, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";
import { api, toQuery, ApiError } from "../../../shared/api/apiClient";
import type {
  ApiPage,
  NutritionDailySummary,
  SessionSummary,
  UserProfile,
  WorkoutSummary,
} from "../../../shared/api/models";
import { getStoredUser } from "../../../shared/auth/authService";
import type { VigoraUser } from "../../../shared/auth/authService";

type HomeData = {
  user: VigoraUser | null;
  profile: UserProfile | null;
  workouts: WorkoutSummary[] | null;
  sessions: SessionSummary[] | null;
  nutrition: NutritionDailySummary | null;
};

const initial: HomeData = { user: null, profile: null, workouts: null, sessions: null, nutrition: null };

export function useHomeData() {
  const [data, setData] = useState(initial);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const latest = useRef(0);
  const hasLoaded = useRef(false);

  const load = useCallback(async () => {
    const request = ++latest.current;
    setRefreshing(true);
    if (!hasLoaded.current) setLoading(true);
    setError("");

    try {
      const [user, profile, workouts, sessions, nutrition] = await Promise.allSettled([
        getStoredUser(),
        api.get<UserProfile>("/users/me/profile"),
        api.get<ApiPage<WorkoutSummary>>("/workouts" + toQuery({ page: 0, size: 20 })),
        api.get<ApiPage<SessionSummary>>("/training-sessions" + toQuery({ page: 0, size: 5 })),
        api.get<NutritionDailySummary>("/nutrition/summary/daily"),
      ]);

      if (request !== latest.current) return;

      setData((prev) => ({
        user: user.status === "fulfilled" ? user.value : prev.user,
        profile: profile.status === "fulfilled" ? profile.value : prev.profile,
        workouts: workouts.status === "fulfilled" ? workouts.value.content || [] : prev.workouts,
        sessions: sessions.status === "fulfilled" ? sessions.value.content || [] : prev.sessions,
        nutrition: nutrition.status === "fulfilled" ? nutrition.value : prev.nutrition,
      }));

      const failures = [workouts, sessions, nutrition].filter(
        (result): result is PromiseRejectedResult => result.status === "rejected",
      );

      if (failures.length) {
        const reason = failures[0].reason;
        setError(
          failures.length === 3 && reason instanceof ApiError
            ? reason.message
            : "Parte do painel não foi atualizada.",
        );
      }

      hasLoaded.current = true;
    } catch (reason) {
      if (request === latest.current) {
        setError(reason instanceof ApiError ? reason.message : "Não foi possível atualizar o painel.");
      }
    } finally {
      if (request === latest.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  // Recarrega ao voltar para a aba.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return { ...data, loading, refreshing, error, load };
}