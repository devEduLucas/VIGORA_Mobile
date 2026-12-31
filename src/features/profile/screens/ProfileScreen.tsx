import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ComponentProps } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router } from "expo-router";
import Constants from "expo-constants";
import { Ionicons } from "@react-native-vector-icons/ionicons";
import {
  ActionButton,
  AppCard,
  AppPage,
  ErrorNotice,
  LoadingState,
  ScreenEntrance,
  SectionHeading,
} from "../../../shared/components/app/AppUi";
import { api, ApiError } from "../../../shared/api/apiClient";
import { clearSession, getStoredUser, signOut, VigoraUser } from "../../../shared/auth/authService";
import type { BodyMeasure, ProfileUpdate, UserObjective, UserProfile } from "../../../shared/api/models";
import { darkColors, lightColors } from "../../../shared/theme/colors";
import type { ThemeColors } from "../../../shared/theme/colors";
import { useTheme, useThemedStyles } from "../../../shared/theme/ThemeProvider";
import { formatActivityLevel, formatDate } from "../../../shared/utils/format";
import { UI_PREVIEW_MODE } from "../../../shared/preview/uiPreview";

const ACTIVITY_LEVELS: Array<{ value: NonNullable<ProfileUpdate["activityLevel"]>; label: string }> = [
  { value: "SEDENTARIO", label: "Sedentário" },
  { value: "LEVE", label: "Leve" },
  { value: "MODERADO", label: "Moderado" },
  { value: "ALTO", label: "Alto" },
  { value: "MUITO_ALTO", label: "Muito alto" },
];

interface Restriction {
  id: string;
  type: string;
  description: string;
  notes: string | null;
}

interface Consent {
  id: string;
  type: string;
  termsVersion: string;
  purpose: string;
  accepted: boolean;
  acceptedAt: string;
  revokedAt: string | null;
  source: string | null;
}

type ThemeOption = "light" | "dark";

export function ProfileScreen() {
  const styles = useThemedStyles(makeStyles);
  const { colors, name: theme, setTheme } = useTheme();
  const [user, setUser] = useState<VigoraUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [objectives, setObjectives] = useState<UserObjective[]>([]);
  const [measures, setMeasures] = useState<BodyMeasure[]>([]);
  const [restrictions, setRestrictions] = useState<Restriction[]>([]);
  const [consents, setConsents] = useState<Consent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [profileUnavailable, setProfileUnavailable] = useState(false);
  const [objectivesUnavailable, setObjectivesUnavailable] = useState(false);
  const [measuresUnavailable, setMeasuresUnavailable] = useState(false);
  const [restrictionsUnavailable, setRestrictionsUnavailable] = useState(false);
  const [consentsUnavailable, setConsentsUnavailable] = useState(false);
  const [editVisible, setEditVisible] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [height, setHeight] = useState("");
  const [activityLevel, setActivityLevel] = useState<ProfileUpdate["activityLevel"]>("MODERADO");
  const loadSequence = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++loadSequence.current;
    setLoading(true);
    setError("");
    try {
      const localUser = await getStoredUser();
      if (requestId !== loadSequence.current) return;
      setUser(localUser);

      const results = await Promise.allSettled([
        api.get<UserProfile>("/users/me/profile"),
        api.get<UserObjective[]>("/users/me/objectives"),
        api.get<{ content: BodyMeasure[] }>("/users/me/measures?page=0&size=5"),
        api.get<Restriction[]>("/users/me/restrictions"),
        api.get<Consent[]>("/users/me/consents"),
      ]);
      if (requestId !== loadSequence.current) return;

      setProfileUnavailable(results[0].status === "rejected");
      setObjectivesUnavailable(results[1].status === "rejected");
      setMeasuresUnavailable(results[2].status === "rejected");
      setRestrictionsUnavailable(results[3].status === "rejected");
      setConsentsUnavailable(results[4].status === "rejected");

      if (results[0].status === "fulfilled") {
        const loaded = results[0].value;
        setProfile(loaded);
        setBirthDate(loaded.dateOfBirth || "");
        setHeight(loaded.heightCm != null ? String(loaded.heightCm) : "");
        setActivityLevel((loaded.activityLevel as ProfileUpdate["activityLevel"]) || "MODERADO");
      } else {
        setProfile(null);
      }
      setObjectives(results[1].status === "fulfilled" ? results[1].value || [] : []);
      setMeasures(results[2].status === "fulfilled" ? results[2].value.content || [] : []);
      setRestrictions(results[3].status === "fulfilled" ? results[3].value || [] : []);
      setConsents(results[4].status === "fulfilled" ? results[4].value || [] : []);

      if (results.every((result) => result.status === "rejected")) {
        const reason = results[0].status === "rejected" ? results[0].reason : null;
        setError(reason instanceof ApiError ? reason.message : "Não foi possível carregar seu perfil.");
      }
    } catch (reason) {
      if (requestId === loadSequence.current) {
        setError(reason instanceof ApiError ? reason.message : "Não foi possível atualizar seu perfil.");
      }
    } finally {
      if (requestId === loadSequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    return () => { loadSequence.current++; };
  }, [load]);

  const fullName = profile?.fullName || user?.nomeCompleto || "Usuário VIGORA";
  const email = profile?.email || user?.email || "E-mail não disponível";
  const canEdit = !loading && !!profile;
  const activityIndex = ACTIVITY_LEVELS.findIndex((item) => item.value === profile?.activityLevel);

  const weightMeasures = useMemo(
    () => measures.filter((measure) => measure.weightKg != null)
      .sort((a, b) => a.measuredAt.localeCompare(b.measuredAt))
      .slice(-5),
    [measures],
  );
  const minWeight = weightMeasures.length ? Math.min(...weightMeasures.map((m) => m.weightKg as number)) : 0;
  const weightRange = weightMeasures.length
    ? Math.max(...weightMeasures.map((m) => m.weightKg as number)) - minWeight || 1
    : 1;

  function openEdit() {
    if (!profile) return;
    setBirthDate(profile.dateOfBirth || "");
    setHeight(profile.heightCm != null ? String(profile.heightCm) : "");
    setActivityLevel((profile.activityLevel as ProfileUpdate["activityLevel"]) || "MODERADO");
    setFormError("");
    setEditVisible(true);
  }

  async function saveProfile() {
    const parsedHeight = height.trim() ? Number(height.replace(",", ".")) : null;
    if (parsedHeight !== null && (!Number.isFinite(parsedHeight) || parsedHeight < 50 || parsedHeight > 300)) {
      setFormError("Informe uma altura entre 50 e 300 centímetros.");
      return;
    }
    if (birthDate.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(birthDate.trim())) {
      setFormError("Use o formato de data AAAA-MM-DD.");
      return;
    }
    setSaving(true);
    setFormError("");
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Sao_Paulo";
      const updated = await api.put<UserProfile>("/users/me/profile", {
        dateOfBirth: birthDate.trim() || null,
        heightCm: parsedHeight,
        activityLevel,
        timeZone: timezone,
      });
      setProfile(updated);
      setEditVisible(false);
    } catch (reason) {
      setFormError(reason instanceof ApiError ? reason.message : "Não foi possível atualizar seu perfil.");
    } finally {
      setSaving(false);
    }
  }

  async function submitAccountDeletion(password?: string, googleIdToken?: string) {
    setDeletingAccount(true);
    setDeleteError("");
    try {
      await api.delete<void>("/users/me", {
        password: password || null,
        googleIdToken: googleIdToken || null,
      });
      await clearSession();
      router.replace("/");
    } catch (reason) {
      setDeleteError(reason instanceof ApiError ? reason.message : "Não foi possível excluir sua conta.");
    } finally {
      setDeletingAccount(false);
    }
  }

  async function handleDeleteWithGoogle() {
    if (Platform.OS === "web") {
      setDeleteError("A confirmação com Google está disponível no aplicativo Android. Use sua senha para excluir a conta pelo navegador.");
      return;
    }
    if (Constants.expoGoConfig != null) {
      setDeleteError("A confirmação com Google exige o APK de preview. Use sua senha no Expo Go.");
      return;
    }

    setDeletingAccount(true);
    setDeleteError("");
    try {
      const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
      if (!webClientId) {
        throw new Error("O Client ID OAuth do tipo Aplicativo da Web não está configurado nesta build.");
      }
      const { GoogleSignin } = await import("@react-native-google-signin/google-signin");
      GoogleSignin.configure({
        webClientId,
        iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim() || undefined,
        offlineAccess: false,
        scopes: ["openid", "email", "profile"],
      });
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const result = await GoogleSignin.signIn();
      if (!result.idToken) throw new Error("O Google não retornou um ID Token para confirmar sua identidade.");
      await api.delete<void>("/users/me", { password: null, googleIdToken: result.idToken });
      await clearSession();
      router.replace("/");
    } catch (reason) {
      setDeleteError(reason instanceof ApiError ? reason.message : reason instanceof Error
        ? reason.message
        : "Não foi possível confirmar sua identidade com o Google.");
    } finally {
      setDeletingAccount(false);
    }
  }

  async function handleSignOut() {
    setConfirmVisible(false);
    if (UI_PREVIEW_MODE) {
      setError("A visualização está em modo somente leitura. Você permanece nesta sessão demonstrativa.");
      return;
    }
    setSigningOut(true);
    try {
      await signOut();
    } catch {
      // signOut always clears local credentials, even when the API is unreachable.
    } finally {
      setSigningOut(false);
      router.replace("/");
    }
  }

  return (
    <AppPage contentStyle={{ gap: 20 }}>
      {error ? <ErrorNotice message={error} onRetry={load} /> : null}
      {loading ? <LoadingState label="Carregando seu perfil..." /> : (
        <ScreenEntrance>
          <View style={styles.stack}>
            <View style={styles.hero}>
              <View style={styles.cover}>
                <View style={styles.coverRing} />
                <View style={styles.coverRingSmall} />
                <Text style={styles.coverLabel}>SUA JORNADA, SEU RITMO</Text>
              </View>
              <View style={styles.heroBody}>
                <View style={styles.avatar}>
                  <Ionicons name="person-outline" size={38} color={colors.primary} />
                </View>
                <Text style={styles.eyebrow}>MEMBRO VIGORA</Text>
                <Text style={styles.name}>{fullName}</Text>
                <Text style={styles.muted}>{email}</Text>
                <View style={styles.stats}>
                  <Stat label="ALTURA" value={profile?.heightCm != null ? profile.heightCm + " cm" : "—"} />
                  <Stat label="PESO" value={profile?.latestWeightKg != null ? profile.latestWeightKg.toLocaleString("pt-BR") + " kg" : "—"} />
                  <Stat label="IMC" value={profile?.bodyMassIndex != null ? profile.bodyMassIndex.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : "—"} />
                </View>
                <ActionButton title="Editar informações" onPress={openEdit} disabled={!canEdit} />
              </View>
            </View>

            <View>
              <SectionHeading title="Informações pessoais" action={canEdit ? "Editar" : undefined} onAction={openEdit} />
              <AppCard style={styles.card}>
                <InfoRow icon="calendar-outline" label="Data de nascimento" value={profileUnavailable ? "Indisponível" : profile?.dateOfBirth ? formatDate(profile.dateOfBirth) : "Não informada"} />
                <InfoRow icon="resize-outline" label="Altura" value={profileUnavailable ? "Indisponível" : profile?.heightCm != null ? profile.heightCm + " cm" : "Não informada"} />
                <InfoRow icon="pulse-outline" label="Nível de atividade" value={profileUnavailable ? "Indisponível" : formatActivityLevel(profile?.activityLevel)} last />
                <View style={styles.activityScale}>
                  {ACTIVITY_LEVELS.map((item, index) => (
                    <View key={item.value} style={[styles.activitySegment, index <= activityIndex && activityIndex >= 0 && styles.activitySegmentActive]} />
                  ))}
                </View>
                <Text style={styles.scaleCaption}>Nível de atividade atual</Text>
              </AppCard>
            </View>

            <View>
              <SectionHeading title={"Objetivos" + (objectivesUnavailable ? "" : " · " + objectives.length)} />
              <AppCard style={styles.card}>
                {objectives.length ? objectives.slice(0, 3).map((item) => (
                  <RecordRow key={item.id} icon="flag-outline" title={item.description || humanize(item.type)} detail={humanize(item.category) + " · " + humanize(item.status)} />
                )) : <EmptyText message={objectivesUnavailable ? "Objetivos temporariamente indisponíveis." : "Nenhum objetivo registrado."} />}
              </AppCard>
            </View>

            <View>
              <SectionHeading title={"Medidas recentes" + (measuresUnavailable ? "" : " · " + measures.length)} />
              <AppCard style={styles.card}>
                {weightMeasures.length ? (
                  <>
                    <View style={styles.chart}>
                      {weightMeasures.map((measure) => {
                        const weight = measure.weightKg as number;
                        const heightValue = 28 + 54 * ((weight - minWeight) / weightRange);
                        return (
                          <View key={measure.id} style={styles.chartColumn}>
                            <Text style={styles.chartValue}>{weight.toLocaleString("pt-BR")}</Text>
                            <View style={[styles.chartBar, { height: heightValue }]} />
                            <Text style={styles.chartDate}>{formatDate(measure.measuredAt)}</Text>
                          </View>
                        );
                      })}
                    </View>
                    <Text style={styles.chartCaption}>Registros de peso (kg)</Text>
                  </>
                ) : <EmptyText message={measuresUnavailable ? "Medidas temporariamente indisponíveis." : "Nenhum registro de peso encontrado."} />}
              </AppCard>
            </View>

            <View>
              <SectionHeading title={"Restrições" + (restrictionsUnavailable ? "" : " · " + restrictions.length)} />
              <AppCard style={styles.card}>
                {restrictions.length ? restrictions.slice(0, 4).map((item) => (
                  <RecordRow key={item.id} icon="alert-circle-outline" title={item.description} detail={humanize(item.type) + (item.notes ? " · " + item.notes : "")} />
                )) : <EmptyText message={restrictionsUnavailable ? "Restrições temporariamente indisponíveis." : "Nenhuma restrição registrada."} />}
              </AppCard>
            </View>

            <View>
              <SectionHeading title="Aparência" />
              <View style={styles.themeOptions}>
                {(["dark", "light"] as const).map((option) => {
                  const preview = option === "light" ? lightColors : darkColors;
                  const selected = theme === option;
                  return (
                    <Pressable
                      key={option}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                      accessibilityLabel={option === "light" ? "Selecionar tema claro" : "Selecionar tema escuro"}
                      onPress={() => setTheme(option)}
                      style={({ pressed }) => [styles.themeOption, selected && styles.themeOptionSelected, pressed && styles.pressed]}
                    >
                      <View style={[styles.themePreview, { backgroundColor: preview.background }]}>
                        <View style={[styles.previewHeader, { backgroundColor: preview.surface, borderColor: preview.border }]}>
                          <View style={[styles.previewDot, { backgroundColor: preview.primary }]} />
                          <View style={[styles.previewLine, { backgroundColor: preview.textSubtle }]} />
                        </View>
                        <View style={[styles.previewCard, { backgroundColor: preview.surface, borderColor: preview.border }]}>
                          <View style={[styles.previewAccent, { backgroundColor: preview.primary }]} />
                        </View>
                      </View>
                      <View style={styles.themeOptionFooter}>
                        <View style={styles.themeOptionTitle}>
                          <Ionicons name={option === "light" ? "sunny-outline" : "moon-outline"} size={16} color={colors.textMuted} />
                          <Text style={styles.themeLabel}>{option === "light" ? "Claro" : "Escuro"}</Text>
                        </View>
                        <Ionicons name={selected ? "checkmark-circle" : "ellipse-outline"} size={20} color={selected ? colors.primary : colors.textSubtle} />
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.preferenceHint}>Sua preferência é salva neste dispositivo e aplicada em todo o aplicativo.</Text>
            </View>

            <View>
              <SectionHeading title="Privacidade e dados" />
              <AppCard style={styles.card}>
                <RecordRow icon="document-text-outline" title="Consentimentos registrados" detail={consentsUnavailable ? "Registros temporariamente indisponíveis." : consents.length + " registros associados à sua conta"} />
                {consents.slice(0, 3).map((item) => (
                  <InfoRow key={item.id} label={item.type} value={item.accepted && !item.revokedAt ? "ATIVO" : "REVOGADO"} />
                ))}
                <Text style={styles.note}>Os documentos legais oficiais e as preferências específicas de tratamento serão exibidos aqui quando publicados.</Text>
              </AppCard>
            </View>

            <View>
              <SectionHeading title="Sessão e segurança" />
              <AppCard style={styles.card}>
                <RecordRow icon="shield-checkmark-outline" title="Sessão protegida" detail="Seus tokens são armazenados no espaço seguro do dispositivo." />
                <ActionButton title={signingOut ? "Saindo..." : "Sair da conta"} onPress={() => setConfirmVisible(true)} variant="ghost" disabled={signingOut} />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => { setDeleteError(""); setDeletePassword(""); setDeleteVisible(true); }}
                  disabled={deletingAccount}
                  style={({ pressed }) => [styles.deleteAccountButton, pressed && styles.pressed]}
                >
                  <Ionicons name="person-remove-outline" size={17} color={colors.danger} />
                  <Text style={styles.deleteAccountText}>Excluir conta</Text>
                </Pressable>
              </AppCard>
            </View>

            <Text style={styles.version}>VIGORA MOBILE · EXPERIÊNCIA EM DESENVOLVIMENTO</Text>
          </View>
        </ScreenEntrance>
      )}

      <Modal visible={editVisible} animationType="slide" transparent onRequestClose={() => setEditVisible(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHandle} />
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.modalContent}>
              <Text style={styles.modalEyebrow}>DADOS DA CONTA</Text>
              <Text style={styles.modalTitle}>Editar informações</Text>
              {formError ? <ErrorNotice message={formError} /> : null}
              <Text style={styles.fieldLabel}>Data de nascimento (AAAA-MM-DD)</Text>
              <TextInput accessibilityLabel="Data de nascimento" value={birthDate} onChangeText={setBirthDate} placeholder="1998-05-21" placeholderTextColor={colors.placeholder} style={styles.input} />
              <Text style={styles.fieldLabel}>Altura (cm)</Text>
              <TextInput accessibilityLabel="Altura em centímetros" value={height} onChangeText={setHeight} keyboardType="decimal-pad" placeholder="Ex.: 175" placeholderTextColor={colors.placeholder} style={styles.input} />
              <Text style={styles.fieldLabel}>Nível de atividade</Text>
              <View style={styles.activityChoices}>
                {ACTIVITY_LEVELS.map((item) => (
                  <Pressable key={item.value} accessibilityRole="radio" accessibilityState={{ checked: activityLevel === item.value }} onPress={() => setActivityLevel(item.value)} style={[styles.activityChoice, activityLevel === item.value && styles.activityChoiceActive]}>
                    <Text style={[styles.activityChoiceText, activityLevel === item.value && styles.activityChoiceTextActive]}>{item.label}</Text>
                  </Pressable>
                ))}
              </View>
              <ActionButton title={saving ? "Salvando..." : "Salvar alterações"} onPress={saveProfile} disabled={saving} />
              <ActionButton title="Cancelar" onPress={() => setEditVisible(false)} variant="ghost" disabled={saving} />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={deleteVisible} animationType="fade" transparent onRequestClose={() => { if (!deletingAccount) setDeleteVisible(false); }}>
        <View style={[styles.modalBackdrop, styles.confirmBackdrop]}>
          <View style={styles.confirmSheet}>
            <View style={styles.confirmIcon}>
              <Ionicons name="person-remove-outline" size={25} color={colors.danger} />
            </View>
            <Text style={styles.modalTitle}>Excluir sua conta?</Text>
            <Text style={styles.confirmDescription}>
              Esta ação é permanente. Seus dados pessoais, fichas, exercícios particulares, refeições e demais registros associados à conta serão excluídos.
            </Text>
            {deleteError ? <ErrorNotice message={deleteError} /> : null}
            <Text style={styles.fieldLabel}>Confirme com sua senha</Text>
            <TextInput
              accessibilityLabel="Senha para confirmar a exclusão da conta"
              value={deletePassword}
              onChangeText={setDeletePassword}
              placeholder="Digite sua senha"
              placeholderTextColor={colors.placeholder}
              secureTextEntry
              autoCapitalize="none"
              style={styles.input}
              editable={!deletingAccount}
            />
            <ActionButton
              title={deletingAccount ? "Excluindo..." : "Confirmar e excluir conta"}
              onPress={() => submitAccountDeletion(deletePassword)}
              disabled={deletingAccount || !deletePassword}
            />
            <Pressable
              accessibilityRole="button"
              onPress={handleDeleteWithGoogle}
              disabled={deletingAccount}
              style={({ pressed }) => [styles.googleDeleteButton, pressed && styles.pressed, deletingAccount && styles.disabled]}
            >
              <Text style={styles.googleDeleteText}>Confirmar com Google</Text>
            </Pressable>
            <ActionButton title="Cancelar" onPress={() => setDeleteVisible(false)} variant="ghost" disabled={deletingAccount} />
          </View>
        </View>
      </Modal>

      <Modal visible={confirmVisible} animationType="fade" transparent onRequestClose={() => setConfirmVisible(false)}>
        <View style={[styles.modalBackdrop, styles.confirmBackdrop]}>
          <View style={styles.confirmSheet}>
            <View style={styles.confirmIcon}><Ionicons name="log-out-outline" size={25} color={colors.danger} /></View>
            <Text style={styles.modalTitle}>Sair do VIGORA?</Text>
            <Text style={styles.confirmDescription}>Deseja encerrar sua sessão neste dispositivo?</Text>
            <ActionButton title={signingOut ? "Saindo..." : "Sair da conta"} onPress={handleSignOut} disabled={signingOut} />
            <ActionButton title="Continuar conectado" onPress={() => setConfirmVisible(false)} variant="ghost" disabled={signingOut} />
          </View>
        </View>
      </Modal>
    </AppPage>
  );
}

function humanize(value: string): string {
  const text = value.replace(/_/g, " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function Stat({ label, value }: { label: string; value: string }) {
  const styles = useThemedStyles(makeStyles);
  return <View style={styles.stat}><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View>;
}

function InfoRow({ icon, label, value, last = false }: { icon?: ComponentProps<typeof Ionicons>["name"]; label: string; value: string; last?: boolean }) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View style={[styles.infoRow, !last && styles.infoRowDivider]}>
      {icon ? <Ionicons name={icon} size={17} color={colors.textSubtle} /> : null}
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

function RecordRow({ icon, title, detail }: { icon: ComponentProps<typeof Ionicons>["name"]; title: string; detail: string }) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <View style={styles.recordRow}>
      <View style={styles.recordIcon}><Ionicons name={icon} size={19} color={colors.primary} /></View>
      <View style={styles.recordCopy}>
        <Text style={styles.recordTitle}>{title}</Text>
        <Text style={styles.recordDetail}>{detail}</Text>
      </View>
    </View>
  );
}

function EmptyText({ message }: { message: string }) {
  const styles = useThemedStyles(makeStyles);
  return <Text style={styles.emptyText}>{message}</Text>;
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  stack: { gap: 23 },
  hero: { borderRadius: 26, overflow: "hidden", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  cover: { height: 104, backgroundColor: colors.hero, overflow: "hidden", justifyContent: "flex-end", padding: 16 },
  coverRing: { position: "absolute", right: -26, top: -76, width: 190, height: 190, borderRadius: 95, borderWidth: 28, borderColor: colors.primaryMuted },
  coverRingSmall: { position: "absolute", right: 58, top: 12, width: 56, height: 56, borderRadius: 28, borderWidth: 9, borderColor: colors.primaryBorder },
  coverLabel: { color: colors.text, fontSize: 9, fontWeight: "900", letterSpacing: 2 },
  heroBody: { padding: 18, gap: 5 },
  avatar: { width: 82, height: 82, borderRadius: 41, marginTop: -26, marginBottom: 4, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  eyebrow: { color: colors.primary, fontSize: 9, fontWeight: "900", letterSpacing: 1.8, marginTop: 3 },
  name: { color: colors.text, fontSize: 22, fontWeight: "900", letterSpacing: -0.5 },
  muted: { color: colors.textMuted, fontSize: 12, lineHeight: 18 },
  stats: { flexDirection: "row", marginVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.divider },
  stat: { flex: 1, paddingVertical: 12, gap: 3 },
  statValue: { color: colors.text, fontSize: 18, fontWeight: "900" },
  statLabel: { color: colors.textSubtle, fontSize: 8, fontWeight: "800", letterSpacing: 1 },
  card: { gap: 13 },
  infoRow: { minHeight: 34, flexDirection: "row", alignItems: "center", gap: 9 },
  infoRowDivider: { paddingBottom: 9, marginBottom: 2, borderBottomWidth: 1, borderBottomColor: colors.divider },
  infoLabel: { flex: 1, color: colors.textMuted, fontSize: 11 },
  infoValue: { color: colors.text, fontSize: 11, fontWeight: "800" },
  activityScale: { flexDirection: "row", gap: 5, marginTop: 4 },
  activitySegment: { flex: 1, height: 6, borderRadius: 4, backgroundColor: colors.track },
  activitySegmentActive: { backgroundColor: colors.primary },
  scaleCaption: { color: colors.textSubtle, fontSize: 9 },
  recordRow: { flexDirection: "row", alignItems: "center", gap: 11 },
  recordIcon: { width: 38, height: 38, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: colors.primaryMuted },
  recordCopy: { flex: 1, gap: 2 },
  recordTitle: { color: colors.text, fontSize: 12, fontWeight: "800" },
  recordDetail: { color: colors.textSubtle, fontSize: 10, lineHeight: 15 },
  emptyText: { color: colors.textMuted, fontSize: 11, lineHeight: 17, paddingVertical: 6 },
  chart: { minHeight: 125, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 10 },
  chartColumn: { flex: 1, alignItems: "center", justifyContent: "flex-end", gap: 6 },
  chartValue: { color: colors.text, fontSize: 10, fontWeight: "800" },
  chartBar: { width: "72%", maxWidth: 34, borderRadius: 8, backgroundColor: colors.primary },
  chartDate: { color: colors.textSubtle, fontSize: 8 },
  chartCaption: { color: colors.textMuted, fontSize: 9, marginTop: 8 },
  themeOptions: { flexDirection: "row", gap: 12 },
  themeOption: { flex: 1, minWidth: 0, padding: 9, gap: 10, borderRadius: 18, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface },
  themeOptionSelected: { borderColor: colors.primary },
  themePreview: { height: 78, borderRadius: 11, padding: 8, gap: 6 },
  previewHeader: { height: 22, borderRadius: 6, borderWidth: 1, flexDirection: "row", alignItems: "center", paddingHorizontal: 7, gap: 6 },
  previewDot: { width: 7, height: 7, borderRadius: 4 },
  previewLine: { width: "42%", height: 5, borderRadius: 4 },
  previewCard: { flex: 1, borderRadius: 7, borderWidth: 1, padding: 6, justifyContent: "center" },
  previewAccent: { width: "42%", height: 5, borderRadius: 3 },
  themeOptionFooter: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  themeOptionTitle: { flexDirection: "row", alignItems: "center", gap: 6 },
  themeLabel: { color: colors.text, fontSize: 11, fontWeight: "800" },
  preferenceHint: { color: colors.textSubtle, fontSize: 9, lineHeight: 14, marginTop: 7 },
  note: { color: colors.textSubtle, fontSize: 9, lineHeight: 14 },
  version: { color: colors.textSubtle, textAlign: "center", fontSize: 8, letterSpacing: 1.2, fontWeight: "800" },
  pressed: { opacity: 0.82, transform: [{ scale: 0.985 }] },
  modalBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: colors.overlay },
  modalSheet: { maxHeight: "88%", padding: 20, paddingBottom: 28, backgroundColor: colors.backgroundElevated, borderTopLeftRadius: 26, borderTopRightRadius: 26, borderWidth: 1, borderColor: colors.border },
  modalContent: { gap: 11, paddingBottom: 8 },
  modalHandle: { width: 42, height: 4, borderRadius: 4, backgroundColor: colors.borderStrong, alignSelf: "center", marginBottom: 16 },
  modalEyebrow: { color: colors.primary, fontSize: 9, fontWeight: "900", letterSpacing: 1.5 },
  modalTitle: { color: colors.text, fontSize: 21, fontWeight: "900" },
  fieldLabel: { color: colors.textMuted, fontSize: 11, fontWeight: "800", marginTop: 3 },
  input: { minHeight: 48, borderRadius: 13, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surfaceInput, color: colors.text, paddingHorizontal: 13, fontSize: 14 },
  activityChoices: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginBottom: 5 },
  activityChoice: { paddingHorizontal: 11, paddingVertical: 9, borderRadius: 11, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  activityChoiceActive: { borderColor: colors.primary, backgroundColor: colors.primaryMuted },
  activityChoiceText: { color: colors.textMuted, fontSize: 10, fontWeight: "800" },
  activityChoiceTextActive: { color: colors.primary },
  confirmBackdrop: { justifyContent: "center", padding: 22 },
  confirmSheet: { padding: 22, gap: 13, borderRadius: 23, backgroundColor: colors.backgroundElevated, borderWidth: 1, borderColor: colors.border },
  confirmIcon: { width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: colors.dangerBackground },
  confirmDescription: { color: colors.textMuted, fontSize: 12, lineHeight: 18 },
  deleteAccountButton: { minHeight: 46, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: 14, borderWidth: 1, borderColor: colors.danger, backgroundColor: colors.dangerBackground },
  deleteAccountText: { color: colors.danger, fontSize: 13, fontWeight: "800" },
  googleDeleteButton: { minHeight: 44, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.borderStrong, borderRadius: 14, backgroundColor: colors.surface },
  googleDeleteText: { color: colors.text, fontSize: 12, fontWeight: "800" },
  disabled: { opacity: 0.55 },
});