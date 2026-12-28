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
  // Modal no topo com altura definida: o teclado fica abaixo dele e nada encolhe a zero.
  return (
    <Modal visible={visible} animationType="fade" transparent statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <View style={[styles.backdrop, { paddingTop: insets.top + 12 }]}>
        <View style={[styles.card, { height: height * 0.5 }]}>
          <View style={styles.head}>
            <Text style={styles.title}>{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Fechar" hitSlop={10} onPress={onClose}>
              <Ionicons name="close" size={24} color={colors.textMuted} />
            </Pressable>
          </View>
          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} keyboardShouldPersistTaps="handled">
            {error ? <ErrorNotice message={error} /> : null}
            {children}
          </ScrollView>
          {footer}
        </View>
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
  backdrop: { flex: 1, paddingHorizontal: 16, backgroundColor: "rgba(0,0,0,0.72)" },
  card: { padding: 20, gap: 14, borderRadius: 24, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.backgroundElevated },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { color: colors.text, fontSize: 20, fontWeight: "900" },
  body: { flex: 1 },
  bodyContent: { gap: 12 },
  empty: { alignItems: "center", gap: 10, paddingVertical: 40, paddingHorizontal: 16 },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: "800", textAlign: "center" },
  emptyText: { color: colors.textMuted, fontSize: 13, lineHeight: 19, textAlign: "center" },
});
