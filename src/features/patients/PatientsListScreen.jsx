import { t, genderLabel } from '../language/language.js';
import { useLanguage } from '../language/LanguageProvider';
import { memo, useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Screen } from '../../components/Screen';
import { Card } from '../../components/Card';
import { Button } from '../../components/Button';
import { Notice } from '../../components/Notice';
import { colors, controlHeight, minimumTouchSize, radius, spacing, typography } from '../../constants/theme';
import { useAuth } from '../auth/AuthProvider';
import { listClinicPatients, listClinicianPatients } from '../../services/clinicPatients';
import { normalizeSearch, listPatients } from '../../services/patientDatabase';
import { useClinicWorkspace } from '../clinic/ClinicWorkspace';

/** @typedef {import('../../services/patientDatabase').PatientRecord & {owner_label?:string, shared?:boolean}} PatientRecord */

/** @param {string} value */
function displayBirthDate(value) {
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}

/** @param {{ patient: PatientRecord }} props */
function PatientRowContent({ patient }) {
  useLanguage();
  return <Link href={{ pathname: "/patients/[id]", params: { id: patient.id, scope: patient.shared ? "clinic" : "device" } }} asChild>
    <Pressable accessibilityRole="button" accessibilityLabel={t("{0}, mã {1}, chạm để mở hồ sơ", [patient.name, patient.code])} style={styles.patientCard}>
      <View style={styles.rowTop}>
        <View style={styles.avatar}><Text style={styles.avatarText}>{patient.name.trim().slice(0, 1).toLocaleUpperCase('vi')}</Text></View>
        <View style={styles.nameGroup}>
          <Text style={styles.patientName}>{patient.name}</Text>
          <Text style={styles.patientCode}>{t("Mã hồ sơ · ")}{patient.code}</Text>
        </View>
        <Text style={styles.chevron}>›</Text>
      </View>
      <View style={styles.rowDetails}>
        <Text style={styles.patientMeta}>{patient.birth_date ? t("Ngày sinh {0}", [displayBirthDate(patient.birth_date)]) : t("Chưa có ngày sinh")}</Text>
        <View style={styles.genderBadge}><Text style={styles.genderBadgeText}>{patient.gender ? genderLabel(patient.gender) : t("Chưa chọn")}</Text></View>
      </View>
      {patient.owner_label ? <Text style={styles.patientMeta}>{t("Phụ trách")} · {patient.owner_label}</Text> : null}
      {patient.notes ? <Text numberOfLines={1} style={styles.patientNotes}>{patient.notes}</Text> : null}
    </Pressable>
  </Link>;
}

const PatientRow = memo(PatientRowContent);
const EMPTY_PATIENTS = /** @type {PatientRecord[]} */ ([]);

/** @param {{ item: PatientRecord }} info */
function renderPatientItem({ item }) {
  return <PatientRow patient={item} />;
}

function Separator() {
  return <View style={styles.separator} />;
}

/** @param {PatientRecord} item */
const patientKey = item => (item.shared ? 'clinic-' : 'device-') + item.id;

export default function PatientsListScreen() {
  useLanguage();
  const auth = useAuth();
  const ownerId = auth.session?.user.id;
  const { clinic } = useClinicWorkspace();
  const admin = clinic?.role === 'admin';
  const params = useLocalSearchParams();
  const clinician = typeof params.clinician === 'string' ? params.clinician : '';
  const deviceOnly = !clinician && params.scope === 'device';
  const showLocal = !clinician && (!admin || deviceOnly);
  const [remote,setRemote] = useState(/** @type {{owner:string,clinician:string,items:PatientRecord[],failed:boolean}|null} */(null));
  useFocusEffect(useCallback(() => {
    if (!ownerId || deviceOnly || !auth.isSignedIn) return;
    const request = new AbortController();
    const { signal } = request;
    async function load() {
      try {
        const rows = clinician ? await listClinicianPatients(ownerId || '', clinician, signal) : await listClinicPatients(ownerId || '', signal);
        if (!signal.aborted && ownerId) setRemote({owner:ownerId,clinician,items:rows.map(/** @param {PatientRecord} row */ row => ({...row,shared:true})),failed:false});
      } catch { if (!signal.aborted && ownerId) setRemote({owner:ownerId,clinician,items:[],failed:true}); }
    }
    void load();
    return () => { request.abort(); };
  },[auth.isSignedIn,ownerId,deviceOnly,clinician]));
  const [search, setSearch] = useState('');
  const [patientData, setPatientData] = useState(/** @type {{ ownerId: string | undefined, items: PatientRecord[] }} */ ({ ownerId: undefined, items: [] }));
  const request = useRef(0);
  const [loading, setLoading] = useState(Boolean(ownerId));
  const [error, setError] = useState('');

  const loadPatients = useCallback(async (query = search) => {
    if (!ownerId || !auth.isSignedIn || !showLocal) return;
    const token = ++request.current;
    setLoading(true);
    setError('');
    try {
      const items = await listPatients(ownerId, query);
      if (request.current === token) setPatientData({ ownerId, items });
    } catch {
      if (request.current === token) setError(t("Chưa đọc được hồ sơ trên thiết bị. Hãy thử tải lại màn hình."));
    } finally {
      if (request.current === token) setLoading(false);
    }
  }, [ownerId, auth.isSignedIn, search, showLocal]);

  useFocusEffect(useCallback(() => {
    if (!auth.isSignedIn || !showLocal) return undefined;
    const timer = setTimeout(() => { void loadPatients(search); }, search ? 180 : 0);
    return () => { clearTimeout(timer); request.current++; };
  }, [auth.isSignedIn, loadPatients, search, showLocal]));

  const local = showLocal && patientData.ownerId === ownerId ? patientData.items : EMPTY_PATIENTS;
  const cloud = !deviceOnly && remote && remote.owner === ownerId && remote.clinician === clinician ? remote : null;
  const query = normalizeSearch(search);
  const remoteItems = cloud?.items ?? EMPTY_PATIENTS;
  const indexed = useMemo(() => remoteItems.map(row => ({
    row, searchKey: normalizeSearch(row.name + ' ' + row.code + ' ' + row.id),
  })), [remoteItems]);
  const patients = useMemo(() => [...local, ...indexed.filter(entry => entry.searchKey.includes(query)).map(entry => entry.row)], [local, indexed, query]);
  const isLoading = auth.isSignedIn && ((showLocal && loading) || (!deviceOnly && !cloud));
  if (!auth.isSignedIn) {
    return <Screen title={t("Hồ sơ bệnh nhân")} subtitle={t("Hồ sơ mẫu chỉ được mở trong phiên đăng nhập.")}>
      <Notice>{t("Chế độ xem trước không đọc hoặc lưu hồ sơ. Đăng nhập để quản lý dữ liệu giả lập.")}</Notice>
      <Link href="/login" asChild><Pressable accessibilityRole="button" style={styles.loginButton}><Text style={styles.loginButtonText}>{t("Đăng nhập")}</Text></Pressable></Link>
      <Card title={t("Riêng tư")}>{t("Không nhập thông tin nhận dạng thật. SQLite trên thiết bị chưa được mã hóa và dữ liệu không đồng bộ lên Supabase.")}</Card>
    </Screen>;
  }

  const emptyContent = isLoading
    ? <View style={styles.emptyState}><ActivityIndicator size="large" color={colors.primary} /><Text style={styles.emptyDescription}>{t("Đang tải hồ sơ…")}</Text></View>
    : error
      ? <View style={styles.emptyState}><Notice error>{error}</Notice><Button secondary onPress={() => { void loadPatients(search); }}>{t("Tải lại danh sách")}</Button></View>
      : <View style={styles.emptyState}>
        <View style={styles.emptyIcon}><Text style={styles.emptyIconText}>{search ? '⌕' : '+'}</Text></View>
        <Text style={styles.emptyTitle}>{search ? t("Không tìm thấy hồ sơ") : t("Danh sách đang trống")}</Text>
        <Text style={styles.emptyDescription}>{search ? t("Thử một phần tên hoặc mã khác.") : clinician ? t("Clinician này chưa có hồ sơ bệnh nhân trong phòng khám.") : t("Chạm “Thêm” để tạo hồ sơ giả lập đầu tiên.")}</Text>
      </View>;

  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
    <View style={styles.page}>
      <View style={styles.fixedHeader}>
        <View style={styles.titleRow}>
          <View style={styles.headingGroup}>
            <Text accessibilityRole="header" style={styles.title}>{t("Hồ sơ bệnh nhân")}</Text>
          </View>
          {!clinician ? <Link href={{ pathname: "/patients/new", params: { scope: deviceOnly || !clinic ? "device" : "clinic" } }} asChild>
            <Pressable accessibilityRole="button" style={styles.addButton}>
              <Text style={styles.addButtonText}><Text style={styles.plus}>＋ </Text>{t("Thêm")}</Text>
            </Pressable>
          </Link> : null}
        </View>
        <View style={styles.searchGroup}>
          <Text style={styles.searchLabel}>{t("Tìm nhanh")}</Text>
          <View style={styles.searchField}>
            <TextInput
              accessibilityLabel={t("Tìm hồ sơ theo tên hoặc mã")}
              value={search}
              onChangeText={setSearch}
              placeholder={t("Nhập tên hoặc mã hồ sơ")}
              placeholderTextColor={colors.placeholder}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              clearButtonMode="never"
              style={styles.searchInput}
            />
            {search ? <Pressable accessibilityRole="button" accessibilityLabel={t("Xóa nội dung tìm kiếm")} onPress={() => setSearch('')} style={styles.clearSearch}><Text style={styles.clearSearchText}>{t("×")}</Text></Pressable> : null}
          </View>
        </View>
      </View>

      <FlatList
        style={styles.list}
        data={patients}
        keyExtractor={patientKey}
        renderItem={renderPatientItem}
        ItemSeparatorComponent={Separator}
        ListHeaderComponent={<View style={styles.listHeader}>
          <Text style={styles.privacyHint}>{t("Chỉ dùng dữ liệu bệnh nhân giả lập")}</Text>
          <View style={styles.listActions}>
            <Link href="/patients/trash" asChild><Pressable accessibilityRole="link" style={styles.listAction}><Text style={styles.listActionText}>{t("Thùng rác · Khôi phục hồ sơ →")}</Text></Pressable></Link>
            {admin && !deviceOnly ? <Pressable accessibilityRole="button" style={styles.listAction} onPress={() => router.push('/clinicians')}><Text style={styles.listActionText}>{t('Lọc theo Clinician')}</Text></Pressable> : null}
            {admin && clinician ? <Pressable accessibilityRole="button" style={styles.listAction} onPress={() => router.setParams({ clinician: '' })}><Text style={styles.listActionText}>{t('Xóa bộ lọc Clinician')}</Text></Pressable> : null}
          </View>
          {cloud?.failed ? <Notice>{t("Chưa tải được hồ sơ từ phòng khám.")}</Notice> : null}
          <View style={styles.listHeading}>
            <Text style={styles.listTitle}>{isLoading ? t("Đang tìm…") : error ? t("Danh sách") : search ? t("{0} kết quả", [patients.length]) : t("Danh sách hồ sơ")}</Text>
            {!isLoading && !error && local.length >= 200 ? <Text style={styles.resultLimit}>{t("Tối đa 200 hồ sơ trên máy")}</Text> : null}
          </View>
        </View>}
        ListEmptyComponent={emptyContent}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets
        alwaysBounceVertical={false}
        initialNumToRender={10}
        maxToRenderPerBatch={8}
        windowSize={5}
      />
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  page: { flex: 1 },
  fixedHeader: { paddingHorizontal: spacing.xl, paddingVertical: spacing.sm, gap: spacing.sm, backgroundColor: colors.background, borderBottomWidth: 1, borderBottomColor: colors.divider },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headingGroup: { flex: 1, gap: 3 },
  title: { color: colors.text, fontSize: 26, lineHeight: 33, fontWeight: '700' },
  addButton: { minHeight: 48, minWidth: 94, paddingHorizontal: 13, borderRadius: 12, backgroundColor: colors.primary, justifyContent: 'center', alignItems: 'center' },
  addButtonText: { color: '#FFFFFF', fontSize: 17, lineHeight: 23, fontWeight: '700' },
  plus: { color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  privacyHint: { color: colors.muted, ...typography.label },
  searchGroup: { gap: 6 },
  searchLabel: { color: colors.text, ...typography.label, fontWeight: '700' },
  searchField: { minHeight: controlHeight, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: radius.control, backgroundColor: colors.surface },
  searchInput: { flex: 1, minWidth: 0, minHeight: minimumTouchSize, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, color: colors.text, ...typography.body },
  clearSearch: { width: minimumTouchSize, minHeight: minimumTouchSize, alignItems: 'center', justifyContent: 'center' },
  clearSearchText: { color: colors.muted, fontSize: 28, lineHeight: 32 },
  listHeader: { paddingVertical: spacing.sm, gap: spacing.xs },
  listActions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg },
  listAction: { minHeight: minimumTouchSize, justifyContent: 'center', maxWidth: '100%' },
  listActionText: { color: colors.primary, ...typography.label, fontWeight: '700' },
  listHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  listTitle: { color: colors.text, fontSize: 17, lineHeight: 23, fontWeight: '700' },
  resultLimit: { color: colors.muted, ...typography.label },
  list: { flex: 1 },
  listContent: { flexGrow: 1, paddingHorizontal: spacing.xl, paddingTop: 2, paddingBottom: 22 },
  separator: { height: 11 },
  patientCard: { padding: 15, borderRadius: 15, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, gap: 11 },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.primary, fontSize: 20, lineHeight: 26, fontWeight: '700' },
  nameGroup: { flex: 1, minWidth: 0, gap: 2 },
  patientName: { color: colors.text, fontSize: 17, lineHeight: 23, fontWeight: '700' },
  patientCode: { color: colors.muted, ...typography.label },
  chevron: { color: colors.primary, fontSize: 26, lineHeight: 30, fontWeight: '600' },
  rowDetails: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  patientMeta: { flex: 1, color: colors.muted, ...typography.label },
  genderBadge: { minWidth: 48, paddingHorizontal: 10, paddingVertical: 4, alignItems: 'center', backgroundColor: colors.tint, borderRadius: radius.surface },
  genderBadgeText: { color: colors.primary, ...typography.label, fontWeight: '700' },
  patientNotes: { color: colors.muted, ...typography.label },
  emptyState: { flexGrow: 1, minHeight: 190, justifyContent: 'center', alignItems: 'center', gap: 9, padding: 24 },
  emptyIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' },
  emptyIconText: { color: colors.primary, fontSize: 28, lineHeight: 34, fontWeight: '500' },
  emptyTitle: { color: colors.text, fontSize: 18, lineHeight: 25, fontWeight: '700', textAlign: 'center' },
  emptyDescription: { color: colors.muted, fontSize: 16, lineHeight: 22, textAlign: 'center' },
  loginButton: { minHeight: 54, padding: 15, borderRadius: 12, backgroundColor: colors.primary, justifyContent: 'center', alignItems: 'center' },
  loginButtonText: { color: '#FFFFFF', ...typography.body, fontWeight: '700' },
});
