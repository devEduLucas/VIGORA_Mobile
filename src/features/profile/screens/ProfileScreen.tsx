import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router } from "expo-router";
import {
  ActionButton,
  AppCard,
  AppPage,
  ErrorNotice,
  LoadingState,
  PageHeading,
  ScreenEntrance,
  SectionHeading,
  TopBar,
} from "../../../shared/components/app/AppUi";
import { api, ApiError } from "../../../shared/api/apiClient";
import { getStoredUser, signOut, VigoraUser } from "../../../shared/auth/authService";
import {
  BodyMeasure,
  ProfileUpdate,
  UserObjective,
  UserProfile,
} from "../../../shared/api/models";
import { colors } from "../../../shared/theme/colors";
import { formatActivityLevel, formatDate } from "../../../shared/utils/format";

const ACTIVITY_LEVELS: Array<{ value: ProfileUpdate["activityLevel"]; label: string }> = [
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

export function ProfileScreen() {
  const [user, setUser] = useState<VigoraUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [objectives, setObjectives] = useState<UserObjective[]>([]);
  const [measures, setMeasures] = useState<BodyMeasure[]>([]);
  const [restrictions, setRestrictions] = useState<Restriction[]>([]);
  const [consents, setConsents] = useState<Consent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [profileUnavailable, setProfileUnavailable] = useState(false);
  const [objectivesUnavailable, setObjectivesUnavailable] = useState(false);
  const [measuresUnavailable, setMeasuresUnavailable] = useState(false);
  const [restrictionsUnavailable, setRestrictionsUnavailable] = useState(false);
  const [consentsUnavailable, setConsentsUnavailable] = useState(false);
  const [editVisible, setEditVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [birthDate, setBirthDate] = useState("");
  const [height, setHeight] = useState("");
  const [activityLevel, setActivityLevel] = useState<ProfileUpdate["activityLevel"]>("MODERADO");
  const [signingOut, setSigningOut] = useState(false);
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
        setProfile(results[0].value);
        setBirthDate(results[0].value.dateOfBirth || "");
        setHeight(results[0].value.heightCm ? String(results[0].value.heightCm) : "");
        setActivityLevel((results[0].value.activityLevel as ProfileUpdate["activityLevel"]) || "MODERADO");
      } else {
        setProfile(null);
      }
      setObjectives(results[1].status === "fulfilled" ? results[1].value || [] : []);
      setMeasures(results[2].status === "fulfilled" ? results[2].value.content || [] : []);
      setRestrictions(results[3].status === "fulfilled" ? results[3].value || [] : []);
      setConsents(results[4].status === "fulfilled" ? results[4].value || [] : []);

      if (results.every((result) => result.status === "rejected")) {
        const reason = results[0].status === "rejected" ? results[0].reason : null;
        setError(reason instanceof ApiError ? reason.message : "Não foi possível carregar as informações do perfil.");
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
  }, [load]);

  async function saveProfile() {
    const parsedHeight = height.trim() ? Number(height.replace(",", ".")) : null;
    if (parsedHeight !== null && (!Number.isFinite(parsedHeight) || parsedHeight < 50 || parsedHeight > 300)) {
      setError("Informe uma altura entre 50 e 300 centímetros.");
      return;
    }
    if (birthDate.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(birthDate.trim())) {
      setError("Use o formato de data AAAA-MM-DD.");
      return;
    }

    setSaving(true);
    setError("");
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
      setError(reason instanceof ApiError ? reason.message : "Não foi possível atualizar seu perfil.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    Alert.alert("Sair do VIGORA", "Deseja encerrar sua sessão neste dispositivo?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Sair",
        style: "destructive",
        onPress: async () => {
          setSigningOut(true);
          try {
            await signOut();
          } catch {
            // signOut clears the local session even if the API is unreachable.
          } finally {
            setSigningOut(false);
            router.replace("/");
          }
        },
      },
    ]);
  }

  const fullName = profile?.fullName || user?.nomeCompleto || "Usuário VIGORA";
  const email = profile?.email || user?.email || "E-mail não disponível";

  return (
    <AppPage
      contentStyle={{ gap: 20 }}
      stickyHeader={
        <ScreenEntrance>
          <TopBar firstName={fullName} showProfile={false} />
          <PageHeading
            eyebrow="SUA CONTA VIGORA"
            title="Perfil"
            description="Seus dados, preferências e configurações pessoais."
          />
        </ScreenEntrance>
      }
    >
      {error ? <ErrorNotice message={error} onRetry={load} /> : null}
      {loading ? <LoadingState label="Carregando seu perfil..." /> : (
        <>
          <AppCard style={styles.identityCard}>
            <View style={styles.profileAvatar}><Text style={styles.profileInitial}>{fullName.trim()[0]?.toUpperCase() || "V"}</Text></View>
            <Text style={styles.fullName}>{fullName}</Text>
            <Text style={styles.email}>{email}</Text>
            <View style={styles.rolePill}><Text style={styles.roleText}>MEMBRO VIGORA</Text></View>
            <ActionButton title="Editar informações" onPress={() => setEditVisible(true)} variant="secondary" compact />
          </AppCard>

          <View>
            <SectionHeading title="Informações pessoais" action="Editar" onAction={() => setEditVisible(true)} />
            <AppCard style={styles.infoCard}>
              <InfoRow label="Data de nascimento" value={profileUnavailable ? "Indisponível" : profile?.dateOfBirth ? formatDate(profile.dateOfBirth) : "Não informada"} />
              <InfoRow label="Altura" value={profileUnavailable ? "Indisponível" : profile?.heightCm ? profile.heightCm + " cm" : "Não informada"} />
              <InfoRow label="Nível de atividade" value={profileUnavailable ? "Indisponível" : formatActivityLevel(profile?.activityLevel)} last />
            </AppCard>
          </View>

          <View>
            <SectionHeading title="Seu acompanhamento" />
            <View style={styles.summaryGrid}>
              <AppCard style={styles.summaryTile}>
                <Text style={styles.summaryValue}>{objectivesUnavailable ? "—" : objectives.length}</Text>
                <Text style={styles.summaryLabel}>OBJETIVOS</Text>
              </AppCard>
              <AppCard style={styles.summaryTile}>
                <Text style={styles.summaryValue}>{measuresUnavailable ? "—" : measures.length}</Text>
                <Text style={styles.summaryLabel}>MEDIDAS RECENTES</Text>
              </AppCard>
              <AppCard style={styles.summaryTile}>
                <Text style={styles.summaryValue}>{restrictionsUnavailable ? "—" : restrictions.length}</Text>
                <Text style={styles.summaryLabel}>RESTRIÇÕES</Text>
              </AppCard>
            </View>
          </View>

          <View>
            <SectionHeading title="Privacidade e dados" />
            <AppCard style={styles.privacyCard}>
              <View style={styles.privacyRow}>
                <View style={styles.privacyIcon}><Text style={styles.privacyGlyph}>⌑</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.privacyTitle}>Consentimentos registrados</Text>
                  <Text style={styles.privacyDescription}>{consentsUnavailable ? "Não foi possível carregar os registros" : consents.length + " registros associados à sua conta"}</Text>
                </View>
              </View>
              {consentsUnavailable ? (
                <Text style={styles.privacyFootnote}>Registros de consentimento temporariamente indisponíveis.</Text>
              ) : consents.slice(0, 3).map((consent) => (
                <View key={consent.id} style={styles.consentRow}>
                  <Text style={styles.consentName}>{consent.type}</Text>
                  <Text style={styles.consentStatus}>{consent.accepted && !consent.revokedAt ? "ATIVO" : "REVOGADO"}</Text>
                </View>
              ))}
              <Text style={styles.privacyFootnote}>
                Os documentos legais oficiais e as preferências específicas de tratamento serão exibidos aqui quando publicados.
              </Text>
            </AppCard>
          </View>

          <View>
            <SectionHeading title="Sessão e segurança" />
            <AppCard style={styles.securityCard}>
              <View style={styles.securityMark}><Text style={styles.securityGlyph}>✓</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.securityTitle}>Sessão protegida</Text>
                <Text style={styles.securityDescription}>Seus tokens são armazenados no espaço seguro do dispositivo.</Text>
              </View>
            </AppCard>
          </View>

          <ActionButton title={signingOut ? "Saindo..." : "Sair da conta"} onPress={handleSignOut} variant="ghost" disabled={signingOut} />
          <Text style={styles.versionLine}>VIGORA MOBILE · EXPERIÊNCIA EM DESENVOLVIMENTO</Text>
        </>
      )}

      <Modal visible={editVisible} animationType="slide" transparent onRequestClose={() => setEditVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHandle} />
            <Text style={styles.modalEyebrow}>DADOS DO PERFIL</Text>
            <Text style={styles.modalTitle}>Editar informações</Text>
            <Text style={styles.fieldLabel}>Data de nascimento (AAAA-MM-DD)</Text>
            <TextInput value={birthDate} onChangeText={setBirthDate} placeholder="1998-05-21" placeholderTextColor={colors.placeholder} style={styles.modalInput} />
            <Text style={styles.fieldLabel}>Altura (cm)</Text>
            <TextInput value={height} onChangeText={setHeight} keyboardType="decimal-pad" placeholder="Ex.: 175" placeholderTextColor={colors.placeholder} style={styles.modalInput} />
            <Text style={styles.fieldLabel}>Nível de atividade</Text>
            <View style={styles.activityList}>
              {ACTIVITY_LEVELS.map((level) => (
                <Pressable key={level.value} onPress={() => setActivityLevel(level.value)} style={[styles.activityChip, activityLevel === level.value && styles.activityChipSelected]}>
                  <Text style={[styles.activityChipText, activityLevel === level.value && styles.activityChipTextSelected]}>{level.label}</Text>
                </Pressable>
              ))}
            </View>
            <ActionButton title={saving ? "Salvando..." : "Salvar perfil"} onPress={saveProfile} disabled={saving} />
            <Pressable onPress={() => setEditVisible(false)} style={styles.cancelButton}><Text style={styles.cancelText}>Cancelar</Text></Pressable>
          </View>
        </View>
      </Modal>
    </AppPage>
  );
}

function InfoRow({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.infoRow, !last && styles.infoRowBorder]}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  identityCard: { alignItems: "center", paddingVertical: 23, gap: 7, borderColor: "rgba(168,242,61,0.2)" },
  profileAvatar: { width: 70, height: 70, borderRadius: 35, backgroundColor: colors.primaryMuted, borderWidth: 2, borderColor: colors.primary, alignItems: "center", justifyContent: "center", marginBottom: 5 },
  profileInitial: { color: colors.primary, fontSize: 29, fontWeight: "900" },
  fullName: { color: colors.text, fontSize: 19, fontWeight: "900" },
  email: { color: colors.textMuted, fontSize: 10 },
  rolePill: { marginTop: 5, backgroundColor: colors.primaryMuted, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 9 },
  roleText: { color: colors.primary, fontSize: 8, fontWeight: "900", letterSpacing: 1.3 },
  infoCard: { gap: 0, paddingVertical: 4 },
  infoRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 14 },
  infoRowBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
  infoLabel: { color: colors.textMuted, fontSize: 10 },
  infoValue: { color: colors.text, fontSize: 10, fontWeight: "800" },
  summaryGrid: { flexDirection: "row", gap: 8 },
  summaryTile: { flex: 1, padding: 12, alignItems: "center", borderRadius: 16 },
  summaryValue: { color: colors.text, fontSize: 21, fontWeight: "900" },
  summaryLabel: { color: colors.textSubtle, fontSize: 7, fontWeight: "900", textAlign: "center", marginTop: 4 },
  privacyCard: { gap: 12 },
  privacyRow: { flexDirection: "row", alignItems: "center", gap: 11 },
  privacyIcon: { width: 38, height: 38, borderRadius: 13, backgroundColor: colors.primaryMuted, alignItems: "center", justifyContent: "center" },
  privacyGlyph: { color: colors.primary, fontSize: 22, fontWeight: "900" },
  privacyTitle: { color: colors.text, fontSize: 11, fontWeight: "800" },
  privacyDescription: { color: colors.textSubtle, fontSize: 9, marginTop: 3 },
  consentRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border },
  consentName: { color: colors.textMuted, fontSize: 8, flex: 1 },
  consentStatus: { color: colors.primary, fontSize: 8, fontWeight: "900" },
  privacyFootnote: { color: colors.textSubtle, fontSize: 8, lineHeight: 13 },
  securityCard: { flexDirection: "row", alignItems: "center", gap: 11 },
  securityMark: { width: 36, height: 36, borderRadius: 13, backgroundColor: colors.primaryMuted, alignItems: "center", justifyContent: "center" },
  securityGlyph: { color: colors.primary, fontSize: 19, fontWeight: "900" },
  securityTitle: { color: colors.text, fontSize: 11, fontWeight: "800" },
  securityDescription: { color: colors.textMuted, fontSize: 9, lineHeight: 14, marginTop: 3 },
  versionLine: { color: colors.textSubtle, textAlign: "center", fontSize: 7, letterSpacing: 1.3, fontWeight: "800" },
  modalBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.74)" },
  modalCard: { backgroundColor: colors.backgroundElevated, borderTopLeftRadius: 27, borderTopRightRadius: 27, borderWidth: 1, borderColor: colors.border, padding: 21, paddingBottom: 30, gap: 10 },
  modalHandle: { width: 42, height: 4, borderRadius: 4, backgroundColor: colors.borderStrong, alignSelf: "center", marginBottom: 5 },
  modalEyebrow: { color: colors.primary, fontSize: 8, fontWeight: "900", letterSpacing: 1.5 },
  modalTitle: { color: colors.text, fontSize: 22, fontWeight: "900", marginBottom: 2 },
  fieldLabel: { color: colors.textMuted, fontSize: 9, fontWeight: "800", marginTop: 3 },
  modalInput: { minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: colors.borderStrong, backgroundColor: colors.surface, color: colors.text, paddingHorizontal: 13, fontSize: 11 },
  activityList: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 4 },
  activityChip: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  activityChipSelected: { borderColor: colors.primary, backgroundColor: colors.primaryMuted },
  activityChipText: { color: colors.textMuted, fontSize: 8, fontWeight: "800" },
  activityChipTextSelected: { color: colors.primary },
  cancelButton: { alignItems: "center", paddingVertical: 8 },
  cancelText: { color: colors.textSubtle, fontSize: 11, fontWeight: "800" },
});
