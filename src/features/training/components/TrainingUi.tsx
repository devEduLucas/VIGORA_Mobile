import type { ComponentProps, ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import { ActionButton, ErrorNotice } from "../../../shared/components/app/AppUi";
import { colors } from "../../../shared/theme/colors";

export function BottomSheet({ visible, title, error, onClose, children, footer }: {
  visible: boolean; title: string; error: string; onClose: () => void; children: ReactNode; footer: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  // Campos no topo: o teclado nunca os cobre, então não há altura para recalcular.
  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={[styles.sheet, { paddingTop: insets.top + 12 }]}>
        <View style={styles.head}>
          <Text style={styles.title}>{title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Fechar" hitSlop={10} onPress={onClose}>
            <Ionicons name="close" size={26} color={colors.textMuted} />
          </Pressable>
        </View>
        <ScrollView
          contentContainerStyle={[styles.bodyContent, { paddingBottom: height / 2 }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {error ? <ErrorNotice message={error} /> : null}
          {children}
          {footer}
        </ScrollView>
      </View>
    </Modal>
  );
}

export function EmptyBlock({ icon, title, description, action, onAction }: {
  icon: ComponentProps<typeof Ionicons>["name"]; title: string; description: string; action?: string; onAction?: () => void;
}) {
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={32} color={colors.primary} />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{description}</Text>
      {action && onAction ? <ActionButton title={action} onPress={onAction} compact /> : null}
    </View>
  );
}

export const inputStyle = {
  minHeight: 52, borderRadius: 14, borderWidth: 1, borderColor: colors.borderStrong,
  backgroundColor: colors.surface, color: colors.text, paddingHorizontal: 15, fontSize: 15,
} as const;

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 20, gap: 20 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { color: colors.text, fontSize: 24, fontWeight: "900" },
  bodyContent: { gap: 12 },
  empty: { alignItems: "center", gap: 10, paddingVertical: 40, paddingHorizontal: 16 },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: "800", textAlign: "center" },
  emptyText: { color: colors.textMuted, fontSize: 13, lineHeight: 19, textAlign: "center" },
});
