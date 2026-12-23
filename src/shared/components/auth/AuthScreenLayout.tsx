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
  const translateY = useRef(new Animated.Value(14)).current;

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
        bounciness: 3,
        useNativeDriver: true,
      }),
    ]);

    entrance.start();
    return () => entrance.stop();
  }, [opacity, translateY]);

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <Animated.View
            style={[
              styles.screen,
              { opacity, transform: [{ translateY }] },
            ]}
          >
            <View style={[styles.hero, compactHero && styles.compactHero]}>
              <Image
                source={require("../../../../assets/images/vigora-auth-hero.webp")}
                style={StyleSheet.absoluteFill}
                resizeMode="cover"
                accessibilityLabel="Atleta treinando com halteres em uma academia"
              />
              <View pointerEvents="none" style={styles.heroShade} />
              <View pointerEvents="none" style={styles.heroBottomShade} />

              <View style={styles.heroContent}>
                <VigoraLogo />
                <View style={styles.heroCopy}>
                  <Text style={styles.heroEyebrow}>SUA JORNADA, SEU RITMO</Text>
                  <Text style={styles.heroTitle}>{title}</Text>
                  <Text style={styles.heroSubtitle}>{subtitle}</Text>
                </View>
              </View>
              <View pointerEvents="none" style={styles.heroAccent} />
            </View>

            <View style={styles.formContent}>
              {children}
              {footer ? <View style={styles.footer}>{footer}</View> : null}
              <Text style={styles.brandLine}>
                FORÇA PARA COMEÇAR. CONSISTÊNCIA PARA EVOLUIR.
              </Text>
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
    padding: 0,
  },
  screen: {
    flexGrow: 1,
    width: "100%",
    backgroundColor: colors.backgroundElevated,
  },
  hero: {
    alignSelf: "stretch",
    height: 306,
    marginTop: 12,
    marginHorizontal: 15,
    paddingHorizontal: 25,
    paddingTop: 25,
    paddingBottom: 28,
    justifyContent: "space-between",
    overflow: "hidden",
    backgroundColor: "#15251A",
    borderRadius: 42,
    borderWidth: 1,
    borderColor: "rgba(168,242,61,0.20)",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.28,
    shadowRadius: 22,
    elevation: 10,
  },
  compactHero: {
    height: 278,
    borderRadius: 40,
  },
  heroShade: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(3,10,5,0.20)",
  },
  heroBottomShade: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 160,
    backgroundColor: "rgba(4,10,6,0.55)",
  },
  heroAccent: {
    position: "absolute",
    top: -62,
    right: -46,
    width: 190,
    height: 190,
    borderRadius: 95,
    borderWidth: 1,
    borderColor: "rgba(168,242,61,0.20)",
  },
  heroContent: {
    flex: 1,
    alignItems: "center",
    justifyContent: "space-between",
  },
  heroCopy: {
    width: "100%",
    alignItems: "center",
    gap: 8,
  },
  heroEyebrow: {
    color: colors.primary,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 2.1,
    textAlign: "center",
  },
  heroTitle: {
    color: colors.white,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "900",
    letterSpacing: -0.85,
    textAlign: "center",
  },
  heroSubtitle: {
    maxWidth: 310,
    color: "rgba(244,247,242,0.92)",
    fontSize: 13,
    lineHeight: 20,
    textAlign: "center",
  },
  formContent: {
    flexGrow: 1,
    paddingHorizontal: 25,
    paddingTop: 25,
    paddingBottom: 26,
    backgroundColor: colors.backgroundElevated,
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
