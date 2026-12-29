import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import type { ThemeColors } from "../../theme/colors";
import { useTheme, useThemedStyles } from "../../theme/ThemeProvider";

interface LegalAcceptanceProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
}

function showDraftNotice(documentName: string) {
  Alert.alert(
    documentName,
    "O conteúdo oficial deste documento ainda precisa ser publicado e revisado antes do lançamento público do VIGORA. Este link é provisório para a etapa de desenvolvimento."
  );
}

export function LegalAcceptance({
  checked,
  onChange,
  error,
}: LegalAcceptanceProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked }}
          accessibilityLabel="Aceitar os Termos de Uso e confirmar a leitura da Política de Privacidade"
          onPress={() => onChange(!checked)}
          hitSlop={5}
          style={[styles.checkbox, checked && styles.checkboxChecked, error && styles.checkboxError]}
        >
          {checked ? <Text style={styles.checkmark}>✓</Text> : null}
        </Pressable>

        <View style={styles.copy}>
          <Text style={styles.description}>
            Li e aceito os{" "}
            <Text
              accessibilityRole="link"
              onPress={() => showDraftNotice("Termos de Uso")}
              style={styles.link}
            >
              Termos de Uso
            </Text>
            {" "}e confirmo que li a{" "}
            <Text
              accessibilityRole="link"
              onPress={() => showDraftNotice("Política de Privacidade")}
              style={styles.link}
            >
              Política de Privacidade
            </Text>
            .
          </Text>
        </View>
      </View>

      <Text style={styles.note}>
        O aceite é necessário para criar sua conta. Preferências de marketing não são obrigatórias.
      </Text>

      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  container: {
    marginTop: 2,
    marginBottom: 15,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 11,
  },
  checkbox: {
    width: 21,
    height: 21,
    marginTop: 1,
    borderRadius: 6,
    borderWidth: 1.4,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  checkboxChecked: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  checkboxError: {
    borderColor: colors.danger,
  },
  checkmark: {
    color: colors.background,
    fontSize: 14,
    fontWeight: "900",
    lineHeight: 17,
  },
  copy: {
    flex: 1,
  },
  description: {
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 18,
  },
  link: {
    color: colors.primary,
    fontWeight: "800",
    textDecorationLine: "underline",
  },
  note: {
    color: colors.textSubtle,
    fontSize: 9,
    lineHeight: 14,
    marginTop: 8,
    marginLeft: 32,
  },
  error: {
    color: colors.danger,
    fontSize: 10,
    marginTop: 6,
    marginLeft: 32,
  },
});
