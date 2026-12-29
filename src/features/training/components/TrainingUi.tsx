import type { ComponentProps, ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { ActionButton, ErrorNotice } from "../../../shared/components/app/AppUi";
import type { ThemeColors } from "../../../shared/theme/colors";
import { useTheme, useThemedStyles } from "../../../shared/theme/ThemeProvider";

export function BottomSheet({ visible, title, error, onClose, children, footer }: {
  visible: boolean; title: string; error: string; onClose: () => void; children: ReactNode; footer: ReactNode;
}) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <Text style={styles.title}>{title}</Text>
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.bodyContent}
          >
            {error ? <ErrorNotice message={error} /> : null}
            {children}
          </ScrollView>
          {footer}
          <Pressable accessibilityRole="button" onPress={onClose} style={styles.cancelButton}>
            <Text style={styles.cancelText}>Cancelar</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

export function EmptyBlock({ icon, title, description, action, onAction }: {
  icon: ComponentProps<typeof Ionicons>["name"]; title: string; description: string; action?: string; onAction?: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={32} color={colors.primary} />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{description}</Text>
      {action && onAction ? <ActionButton title={action} onPress={onAction} compact /> : null}
    </View>
  );
}

export function inputStyle(colors: ThemeColors) {
  return {
    minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: colors.borderStrong,
    backgroundColor: colors.surface, color: colors.text, paddingHorizontal: 15, fontSize: 15,
  } as const;
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.74)" },
  sheet: { maxHeight: "93%", padding: 21, paddingBottom: 30, gap: 12, borderTopLeftRadius: 27, borderTopRightRadius: 27, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.backgroundElevated },
  handle: { width: 42, height: 4, borderRadius: 4, alignSelf: "center", marginBottom: 4, backgroundColor: colors.borderStrong },
  title: { color: colors.text, fontSize: 22, fontWeight: "900" },
  bodyContent: { gap: 12, paddingBottom: 8 },
  cancelButton: { alignItems: "center", paddingVertical: 6 },
  cancelText: { color: colors.textSubtle, fontSize: 11, fontWeight: "800" },
  empty: { alignItems: "center", gap: 10, paddingVertical: 40, paddingHorizontal: 16 },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: "800", textAlign: "center" },
  emptyText: { color: colors.textMuted, fontSize: 13, lineHeight: 19, textAlign: "center" },
});
