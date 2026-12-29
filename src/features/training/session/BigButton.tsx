import { Pressable, StyleProp, StyleSheet, Text, ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import type { ThemeColors } from "../../../shared/theme/colors";
import { useTheme, useThemedStyles } from "../../../shared/theme/ThemeProvider";

type Props = {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary";
  hint?: string;
  accessibilityLabel?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

// O ActionButton do app é baixo demais para uso durante a série.
export function BigButton({ label, onPress, variant = "primary", hint, accessibilityLabel, disabled, style }: Props) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const primary = variant === "primary";
  return (
    <Animated.View style={[animated, style]}>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        onPressIn={() => { scale.value = withSpring(0.96); }}
        onPressOut={() => { scale.value = withSpring(1); }}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || label}
        accessibilityHint={hint}
        accessibilityState={{ disabled: !!disabled }}
        style={[styles.base, primary ? styles.primary : styles.secondary, disabled && styles.disabled]}
      >
        <Text style={[styles.text, primary && styles.textPrimary]}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  base: { minHeight: 60, borderRadius: 18, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  primary: { backgroundColor: colors.primary, minHeight: 76 },
  secondary: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong },
  disabled: { opacity: 0.35 },
  text: { color: colors.text, fontSize: 16, fontWeight: "900", textAlign: "center" },
  textPrimary: { color: "#122218", fontSize: 20 },
});
