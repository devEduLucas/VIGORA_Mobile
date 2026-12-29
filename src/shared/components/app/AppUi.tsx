import { useEffect, useRef } from "react";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { VigoraLogo } from "../VigoraLogo";
import type { ThemeColors } from "../../theme/colors";
import { useTheme, useThemedStyles } from "../../theme/ThemeProvider";

export function AppPage({
  children,
  contentStyle,
  scroll = true,
  stickyHeader,
}: {
  children: ReactNode;
  contentStyle?: ViewStyle;
  scroll?: boolean;
  stickyHeader?: ReactNode;
}) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const content = (
    <View
      style={[
        styles.pageContent,
        stickyHeader ? styles.pageContentBelowHeader : null,
        contentStyle,
      ]}
    >
      {children}
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      {stickyHeader ? (
        <View style={styles.stickyHeader}>
          {stickyHeader}
        </View>
      ) : null}
      {scroll ? (
        <ScrollView
          style={styles.scrollView}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scrollContent}
        >
          {content}
        </ScrollView>
      ) : content}
    </SafeAreaView>
  );
}

export function AppScreenHeader({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View>
      <View style={styles.topBar}>
        <VigoraLogo compact />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Abrir perfil"
          onPress={() => router.navigate("/(app)/(tabs)/profile")}
          style={({ pressed }) => [styles.screenHeaderAvatar, pressed && styles.pressed]}
        >
          <Ionicons name="person-outline" size={20} color={colors.primary} />
        </Pressable>
      </View>
      <Text accessibilityRole="header" style={styles.screenHeaderTitle}>{title}</Text>
      {children}
    </View>
  );
}

export function TopBar({
  firstName,
  showProfile = true,
}: {
  firstName?: string;
  showProfile?: boolean;
}) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const initial = firstName?.trim()?.[0]?.toUpperCase() || "V";

  return (
    <View style={styles.topBar}>
      <VigoraLogo compact />
      {showProfile ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Abrir perfil"
          onPress={() => router.navigate("/(app)/(tabs)/profile")}
          style={({ pressed }) => [styles.avatar, pressed && styles.pressed]}
        >
          <Text style={styles.avatarText}>{initial}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function PageHeading({
  eyebrow,
  title,
  description,
  right,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  right?: ReactNode;
}) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.headingRow}>
      <View style={styles.headingCopy}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text style={styles.pageTitle}>{title}</Text>
        {description ? <Text style={styles.pageDescription}>{description}</Text> : null}
      </View>
      {right}
    </View>
  );
}

export function SectionHeading({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.sectionHeading}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={styles.sectionAction}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function AppCard({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return <View style={[styles.card, style]}>{children}</View>;
}

export function ActionButton({
  title,
  onPress,
  variant = "primary",
  disabled = false,
  compact = false,
}: {
  title: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "ghost";
  disabled?: boolean;
  compact?: boolean;
}) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        variant === "primary" && styles.buttonPrimary,
        variant === "secondary" && styles.buttonSecondary,
        variant === "ghost" && styles.buttonGhost,
        disabled && styles.buttonDisabled,
        pressed && !disabled && styles.pressed,
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          variant === "primary" ? styles.buttonTextPrimary : styles.buttonTextSecondary,
          compact && styles.buttonTextCompact,
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

export function MetricBar({
  label,
  value,
  goal,
  unit = "g",
  color,
}: {
  label: string;
  value: number;
  goal?: number | null;
  unit?: string;
  color?: string;
}) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const progress = useRef(new Animated.Value(0)).current;
  const ratio = goal && goal > 0 ? Math.min(value / goal, 1) : 0;

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: ratio,
      duration: 650,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, ratio]);

  const width = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ["0%", "100%"],
  });

  return (
    <View style={styles.metricBar}>
      <View style={styles.metricHeader}>
        <Text style={styles.metricLabel}>{label}</Text>
        <Text style={styles.metricValue}>
          {Math.round(value)}{unit}{goal ? " / " + Math.round(goal) + unit : ""}
        </Text>
      </View>
      <View style={styles.track}>
        <Animated.View style={[styles.fill, { width, backgroundColor: color ?? colors.primary }]} />
      </View>
    </View>
  );
}

export function EmptyState({
  title,
  description,
  action,
  onAction,
}: {
  title: string;
  description: string;
  action?: string;
  onAction?: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.emptyState}>
      <View style={styles.emptyMark}>
        <Text style={styles.emptySymbol}>✦</Text>
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyDescription}>{description}</Text>
      {action && onAction ? <ActionButton title={action} onPress={onAction} compact /> : null}
    </View>
  );
}

export function LoadingState({ label = "Carregando seus dados..." }: { label?: string }) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={colors.primary} size="small" />
      <Text style={styles.loadingText}>{label}</Text>
    </View>
  );
}

export function ErrorNotice({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.errorNotice}>
      <Text style={styles.errorNoticeText}>{message}</Text>
      {onRetry ? (
        <Pressable onPress={onRetry}>
          <Text style={styles.retryText}>Tentar novamente</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function ScreenEntrance({ children }: { children: ReactNode }) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(12)).current;

  useEffect(() => {
    const animation = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 360, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, speed: 18, bounciness: 2, useNativeDriver: true }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [opacity, translateY]);

  return <Animated.View style={{ opacity, transform: [{ translateY }] }}>{children}</Animated.View>;
}

export function InfoPill({ text }: { text: string }) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.infoPill}>
      <View style={styles.infoDot} />
      <Text style={styles.infoText}>{text}</Text>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  stickyHeader: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 14,
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(58,81,64,0.52)",
    zIndex: 10,
    elevation: 4,
    shadowColor: "#000000",
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
  },
  scrollView: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  pageContent: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 132, gap: 20 },
  pageContentBelowHeader: { paddingTop: 16 },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 42 },
  screenHeaderAvatar: {
    width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center",
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
  },
  screenHeaderTitle: {
    color: colors.text, fontSize: 30, fontWeight: "900", letterSpacing: -0.8, marginTop: 14,
  },
  avatar: {
    width: 39, height: 39, borderRadius: 20, alignItems: "center", justifyContent: "center",
    backgroundColor: colors.primaryMuted, borderWidth: 1, borderColor: "rgba(168,242,61,0.34)",
  },
  avatarText: { color: colors.primary, fontSize: 15, fontWeight: "900" },
  headingRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12 },
  headingCopy: { flex: 1, gap: 5 },
  eyebrow: { color: colors.primary, fontSize: 9, fontWeight: "900", letterSpacing: 1.8 },
  pageTitle: { color: colors.text, fontSize: 28, fontWeight: "900", letterSpacing: -0.7 },
  pageDescription: { color: colors.textMuted, fontSize: 12, lineHeight: 18, maxWidth: 320 },
  sectionHeading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: "800", letterSpacing: -0.2 },
  sectionAction: { color: colors.primary, fontSize: 11, fontWeight: "800" },
  card: { backgroundColor: colors.surface, borderRadius: 21, borderWidth: 1, borderColor: colors.border, padding: 17 },
  button: { minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 15, paddingHorizontal: 17 },
  buttonCompact: { minHeight: 39, paddingHorizontal: 14, borderRadius: 12 },
  buttonPrimary: { backgroundColor: colors.primary },
  buttonSecondary: { backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.borderStrong },
  buttonGhost: { backgroundColor: "transparent", borderWidth: 1, borderColor: colors.border },
  buttonText: { fontWeight: "900", fontSize: 13 },
  buttonTextCompact: { fontSize: 11 },
  buttonTextPrimary: { color: colors.background },
  buttonTextSecondary: { color: colors.text },
  buttonDisabled: { opacity: 0.45 },
  pressed: { opacity: 0.8, transform: [{ scale: 0.985 }] },
  metricBar: { gap: 7, marginTop: 13 },
  metricHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  metricLabel: { color: colors.textMuted, fontSize: 11, fontWeight: "700" },
  metricValue: { color: colors.text, fontSize: 10, fontWeight: "800" },
  track: { height: 7, borderRadius: 8, backgroundColor: "#253329", overflow: "hidden" },
  fill: { height: 7, borderRadius: 8 },
  emptyState: { alignItems: "center", paddingVertical: 22, paddingHorizontal: 12, gap: 9 },
  emptyMark: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryMuted, marginBottom: 2 },
  emptySymbol: { color: colors.primary, fontSize: 22, fontWeight: "900" },
  emptyTitle: { color: colors.text, fontSize: 15, fontWeight: "800", textAlign: "center" },
  emptyDescription: { color: colors.textMuted, fontSize: 11, lineHeight: 17, textAlign: "center", maxWidth: 270 },
  loading: { minHeight: 150, alignItems: "center", justifyContent: "center", gap: 10 },
  loadingText: { color: colors.textMuted, fontSize: 12 },
  errorNotice: { padding: 13, borderRadius: 13, backgroundColor: colors.dangerBackground, borderWidth: 1, borderColor: "rgba(255,119,119,0.22)", gap: 7 },
  errorNoticeText: { color: colors.danger, fontSize: 11, lineHeight: 17 },
  retryText: { color: colors.text, fontSize: 11, fontWeight: "900" },
  infoPill: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.primaryMuted, borderRadius: 20, paddingVertical: 6, paddingHorizontal: 9 },
  infoDot: { width: 5, height: 5, borderRadius: 5, backgroundColor: colors.primary },
  infoText: { color: colors.primary, fontSize: 9, fontWeight: "800" },
});
