import { useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from "react-native";
import type { ThemeColors } from "../../theme/colors";
import { useTheme, useThemedStyles } from "../../theme/ThemeProvider";

type IconKind = "mail" | "lock" | "user";

interface AuthFieldProps extends Omit<TextInputProps, "style"> {
  label: string;
  icon: IconKind;
  password?: boolean;
  error?: string;
}

function FieldGlyph({ kind }: { kind: IconKind }) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  if (kind === "mail") {
    return (
      <View style={styles.mailIcon}>
        <View style={styles.mailDiagonalLeft} />
        <View style={styles.mailDiagonalRight} />
      </View>
    );
  }

  if (kind === "lock") {
    return (
      <View style={styles.lockIcon}>
        <View style={styles.lockShackle} />
        <View style={styles.lockBody}>
          <View style={styles.lockDot} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.userIcon}>
      <View style={styles.userHead} />
      <View style={styles.userShoulders} />
    </View>
  );
}

export function AuthField({
  label,
  icon,
  password = false,
  error,
  ...inputProps
}: AuthFieldProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={[
          styles.inputShell,
          focused && styles.inputShellFocused,
          error && styles.inputShellError,
        ]}
      >
        <View style={styles.iconSlot}>
          <FieldGlyph kind={icon} />
        </View>
        <TextInput
          {...inputProps}
          style={styles.input}
          placeholderTextColor={colors.placeholder}
          secureTextEntry={password && !visible}
          autoCorrect={false}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          selectionColor={colors.primary}
        />
        {password ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={visible ? "Ocultar senha" : "Mostrar senha"}
            onPress={() => setVisible((current) => !current)}
            hitSlop={10}
            style={styles.visibilityButton}
          >
            <Text style={styles.visibilityText}>{visible ? "OCULTAR" : "MOSTRAR"}</Text>
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  field: { marginBottom: 17 },
  label: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.5,
    marginBottom: 8,
    textTransform: "uppercase",
  },
  inputShell: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surfaceInput,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 17,
    paddingHorizontal: 15,
  },
  inputShellFocused: {
    borderColor: colors.primary,
    backgroundColor: colors.surfaceInput,
  },
  inputShellError: { borderColor: colors.danger },
  iconSlot: {
    width: 26,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 9,
  },
  input: {
    flex: 1,
    minWidth: 0,
    color: colors.text,
    fontSize: 15,
    paddingVertical: 15,
  },
  visibilityButton: { paddingLeft: 8, paddingVertical: 10 },
  visibilityText: {
    color: colors.textSubtle,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.7,
  },
  errorText: { color: colors.danger, fontSize: 11, marginTop: 6, marginLeft: 3 },
  mailIcon: {
    width: 19,
    height: 14,
    borderWidth: 1.6,
    borderColor: colors.textMuted,
    borderRadius: 3,
    overflow: "hidden",
  },
  mailDiagonalLeft: {
    position: "absolute",
    left: 1,
    top: 1,
    width: 11,
    height: 1.5,
    backgroundColor: colors.textMuted,
    transform: [{ rotate: "34deg" }],
  },
  mailDiagonalRight: {
    position: "absolute",
    right: 1,
    top: 1,
    width: 11,
    height: 1.5,
    backgroundColor: colors.textMuted,
    transform: [{ rotate: "-34deg" }],
  },
  lockIcon: { width: 20, height: 22, alignItems: "center", justifyContent: "flex-end" },
  lockShackle: {
    position: "absolute",
    top: 0,
    width: 12,
    height: 12,
    borderWidth: 1.6,
    borderColor: colors.textMuted,
    borderTopLeftRadius: 7,
    borderTopRightRadius: 7,
    borderBottomWidth: 0,
  },
  lockBody: {
    width: 20,
    height: 14,
    borderWidth: 1.6,
    borderColor: colors.textMuted,
    borderRadius: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  lockDot: { width: 3, height: 3, borderRadius: 3, backgroundColor: colors.textMuted },
  userIcon: { width: 20, height: 21, alignItems: "center", justifyContent: "flex-end" },
  userHead: {
    position: "absolute",
    top: 0,
    width: 8,
    height: 8,
    borderWidth: 1.6,
    borderColor: colors.textMuted,
    borderRadius: 8,
  },
  userShoulders: {
    width: 18,
    height: 10,
    borderWidth: 1.6,
    borderColor: colors.textMuted,
    borderBottomWidth: 0,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
  },
});
