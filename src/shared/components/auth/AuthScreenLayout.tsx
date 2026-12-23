import { useEffect, useRef, ReactNode } from "react";
import {
  Animated,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { VigoraLogo } from "../VigoraLogo";
import { colors } from "../../theme/colors";

interface AuthScreenLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
  compactHero?: boolean;
}

export function AuthScreenLayout({
  title,
  subtitle,
  children,
  footer,
  compactHero = false,
}: AuthScreenLayoutProps) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(16)).current;

  useEffect(() => {
    const entrance = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 420,
        useNativeDriver: true,
      }),
      Animated.spring(translateY, {
        toValue: 0,
        speed: 18,
        bounciness: 4,
        useNativeDriver: true,
      }),
    ]);

    entrance.start();
    return () => entrance.stop();
  }, [opacity, translateY]);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      <StatusBar style="light" />
      <View pointerEvents="none" style={styles.glowTop} />
      <View pointerEvents="none" style={styles.glowBottom} />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View
            style={[
              styles.card,
              compactHero && styles.compactCard,
              { opacity, transform: [{ translateY }] },
            ]}
          >
            <View style={[styles.hero, compactHero && styles.compactHero]}>
              <Image
                source={require("../../../../assets/images/vigora-auth-hero.webp")}
                style={StyleSheet.absoluteFill}
                resizeMode="cover"
                accessibilityLabel="Atleta treinando em uma academia"
              />
              <View style={styles.heroShade} />
              <View style={styles.heroBottomShade} />

              <View style={styles.heroContent}>
                <VigoraLogo />
                <View style={styles.heroCopy}>
                  <Text style={styles.heroEyebrow}>SUA JORNADA, SEU RITMO</Text>
                  <Text style={styles.heroTitle}>{title}</Text>
                  <Text style={styles.heroSubtitle}>{subtitle}</Text>
                </View>
              </View>
            </View>

            <View style={styles.formContent}>
              {children}
              {footer ? <View style={styles.footer}>{footer}</View> : null}
              <Text style={styles.brandLine}>FORÇA PARA COMEÇAR. CONSISTÊNCIA PARA EVOLUIR.</Text>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: 17,
    paddingTop: 12,
    paddingBottom: 24,
  },
  glowTop: {
    position: "absolute",
    width: 280,
    height: 280,
    borderRadius: 280,
    top: -150,
    right: -120,
    backgroundColor: "#285A24",
    opacity: 0.20,
  },
  glowBottom: {
    position: "absolute",
    width: 260,
    height: 260,
    borderRadius: 260,
    bottom: -160,
    left: -130,
    backgroundColor: "#244B2E",
    opacity: 0.18,
  },
  card: {
    width: "100%",
    maxWidth: 470,
    alignSelf: "center",
    overflow: "hidden",
    backgroundColor: colors.backgroundElevated,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: "rgba(168,242,61,0.12)",
    shadowColor: "#000000",
    shadowOpacity: 0.34,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 18 },
    elevation: 12,
  },
  compactCard: { maxWidth: 440 },
  hero: {
    height: 236,
    padding: 22,
    justifyContent: "space-between",
    overflow: "hidden",
    backgroundColor: "#15251A",
  },
  compactHero: { height: 208 },
  heroShade: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(3,10,5,0.34)",
  },
  heroBottomShade: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 130,
    backgroundColor: "rgba(4,10,6,0.52)",
  },
  heroContent: {
    flex: 1,
    justifyContent: "space-between",
  },
  heroCopy: { gap: 6 },
  heroEyebrow: {
    color: colors.primary,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 2.1,
  },
  heroTitle: {
    color: colors.white,
    fontSize: 27,
    fontWeight: "900",
    letterSpacing: -0.6,
  },
  heroSubtitle: {
    maxWidth: 270,
    color: "rgba(244,247,242,0.84)",
    fontSize: 13,
    lineHeight: 19,
  },
  formContent: {
    paddingHorizontal: 22,
    paddingTop: 23,
    paddingBottom: 20,
  },
  footer: {
    alignItems: "center",
    justifyContent: "center",
    marginTop: 18,
    paddingTop: 18,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.07)",
  },
  brandLine: {
    color: colors.textSubtle,
    fontSize: 8,
    fontWeight: "800",
    letterSpacing: 1.3,
    textAlign: "center",
    marginTop: 20,
  },
});
