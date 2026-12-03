import { t } from '../../features/language/language.js';
import { useLanguage } from '../../features/language/LanguageProvider';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Link, router, useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import * as SecureStore from 'expo-secure-store';
import { colors, typography, radius, minimumTouchSize, spacing } from '../../constants/theme';
import { useAuth } from '../../features/auth/AuthProvider';
import { SettingsGroup, SettingsRow } from '../../features/settings/SettingsUI';
import { DraftNotice } from '../../features/tests/PendingRunsScreen';
import { useClinicWorkspace } from '../../features/clinic/ClinicWorkspace';
import { AdminOverview } from '../../features/clinic/AdminOverview';
import { Button } from '../../components/Button';
import { Notice } from '../../components/Notice';

export default function HomeScreen() {
  useLanguage();
  const { clinic, failed, retry } = useClinicWorkspace();
  return clinic?.role === 'admin' ? <AdminOverview key={clinic.id} /> : <>
    {failed ? <View style={styles.membershipNotice}>
      <Notice error>{t('Chưa xác minh được quyền phòng khám. Bạn vẫn có thể dùng dữ liệu trên thiết bị.')}</Notice>
      <Button secondary onPress={retry}>{t('Thử lại')}</Button>
    </View> : null}
    <ClinicianHome />
  </>;
}

function ClinicianHome() {
  useLanguage();
  const auth = useAuth();
  const user = auth.session?.user;
  const userId = user?.id;
  useFocusEffect(useCallback(() => {
    if (!userId) return;
    let focused = true;
    const key = 'guide.opened.' + userId;
    async function openFirstGuide() {
      const seen = Platform.OS === 'web' ? globalThis.localStorage.getItem(key) : await SecureStore.getItemAsync(key);
      if (seen || !focused) return;
      router.push({ pathname: '/guide', params: { setup: '1' } });
      if (Platform.OS === 'web') globalThis.localStorage.setItem(key, '1');
      else await SecureStore.setItemAsync(key, '1');
    }
    void openFirstGuide().catch(() => { /* The guide is also accessible from Settings. */ });
    return () => { focused = false; };
  }, [userId]));
  const fullName = String(user?.user_metadata.full_name || '').trim();
  const accountLabel = fullName || user?.email || t("Chế độ xem trước");
  const greetingName = fullName || t("bạn");
  const initials = fullName
    ? fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toLocaleUpperCase('vi')
    : String(user?.email?.[0] || 'VS').toLocaleUpperCase('vi');

  function confirmSignOut() {
    Alert.alert(t("Đăng xuất tài khoản?"), t("Phiên đăng nhập trên thiết bị này sẽ được xóa."), [
      { text: t("Ở lại"), style: 'cancel' },
      { text: t("Đăng xuất"), style: 'destructive', onPress: () => { void auth.signOut(); } },
    ]);
  }

  return <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentInsetAdjustmentBehavior="automatic">
      <View style={styles.accountRow}>
        <Link href={auth.isSignedIn ? '/profile' : '/login'} asChild>
          <Pressable accessibilityRole="button" accessibilityLabel={auth.isSignedIn ? t("Xem thông tin tài khoản") : t("Đăng nhập tài khoản")} style={styles.accountLink}>
            <View style={styles.avatar}><Text style={styles.avatarText}>{initials}</Text></View>
            <View style={styles.accountTextGroup}>
              <Text style={styles.accountName}>{auth.isSignedIn ? accountLabel : t("Tài khoản")}</Text>
              <Text style={styles.accountAction}>{auth.isSignedIn ? t("Thông tin tài khoản") : t("Đăng nhập / Đăng ký")}</Text>
            </View>
            <Text style={styles.accountChevron}>›</Text>
          </Pressable>
        </Link>
        {auth.isSignedIn ? <Pressable accessibilityRole="button" accessibilityLabel={t("Đăng xuất")} onPress={confirmSignOut} style={styles.signOutButton}>
          <Text style={styles.signOutText}>{t("Đăng xuất")}</Text>
        </Pressable> : null}
      </View>

      <View style={styles.headingGroup}>
        <Text accessibilityRole="header" style={styles.title}>{t("Chào, ")}{greetingName}</Text>
      </View>

      {auth.isSignedIn && user?.id ? <DraftNotice key={user.id} ownerId={user.id} /> : null}
      <View style={styles.hero}>
        <Text style={styles.heroTitle}>{t("Chọn bài kiểm tra")}</Text>
        <Text style={styles.heroDescription}>{t("Xem hướng dẫn trước khi bắt đầu từng bài.")}</Text>
        <Link href="/tests" asChild>
          <Pressable accessibilityRole="button" style={styles.heroButton}>
            <Text style={styles.heroButtonText}>{t("Xem tất cả bài kiểm tra")}</Text>
            <Text style={styles.heroArrow}>›</Text>
          </Pressable>
        </Link>
      </View>

      <SettingsGroup title={t("Hồ sơ và kết quả")}>
        <SettingsRow title={t("Hồ sơ bệnh nhân")} subtitle={auth.isSignedIn ? t("Tạo, tìm kiếm và quản lý hồ sơ mẫu") : t("Đăng nhập để quản lý hồ sơ mẫu")} onPress={() => router.push(auth.isSignedIn ? '/patients' : '/login')} />
        <SettingsRow title={t("Lịch sử kiểm tra")} subtitle={auth.isSignedIn ? t("Xem lượt đã lưu, ghi chú và báo cáo PDF") : t("Đăng nhập để xem các lượt đã lưu")} onPress={() => router.push(auth.isSignedIn ? '/history' : '/login')} />
      </SettingsGroup>
      <SettingsGroup title={t("Làm quen và hỗ trợ")}>
        <SettingsRow title={t("Thử Demo")} subtitle={t("Trải nghiệm với hồ sơ mẫu, không lưu tài khoản")} onPress={() => router.push('/demo')} />
        <SettingsRow title={t("Hướng dẫn sử dụng")} subtitle={t("Tìm nhanh cách chạy bài và lưu kết quả")} onPress={() => router.push('/guide')} />
        <SettingsRow title={t("Cài đặt và hỗ trợ")} subtitle={t("Tài khoản, dữ liệu, đăng xuất và góp ý")} onPress={() => router.push('/settings')} />
      </SettingsGroup>
      <Text style={styles.disclaimer}>{t("Nguyên mẫu học tập · Không dùng để chẩn đoán y tế.")}</Text>
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  membershipNotice: { padding: 12, gap: 8, backgroundColor: colors.background },
  safe: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, padding: 20, gap: 20, paddingBottom: 24, width: '100%', maxWidth: 600, alignSelf: 'center' },
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  accountLink: { flex: 1, minWidth: 0, minHeight: 54, paddingHorizontal: 10, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: radius.control, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  avatar: { width: 38, height: 38, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: colors.tint },
  avatarText: { color: colors.primary, ...typography.label, fontWeight: '700' },
  accountTextGroup: { flex: 1, minWidth: 0, gap: 2 },
  accountName: { color: colors.text, ...typography.label, fontWeight: '700' },
  accountAction: { color: colors.primary, ...typography.label, fontWeight: '600' },
  accountChevron: { color: colors.primary, fontSize: 22, lineHeight: 27 },
  signOutButton: { minHeight: minimumTouchSize, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.dangerTint },
  signOutText: { color: colors.danger, ...typography.label, fontWeight: '700' },
  headingGroup: { gap: 5 },
  title: { color: colors.text, fontSize: 28, lineHeight: 35, fontWeight: '700' },
  hero: { padding: spacing.lg, gap: spacing.sm, borderRadius: radius.surface, backgroundColor: colors.tint },
  heroTitle: { color: colors.text, fontSize: 19, lineHeight: 25, fontWeight: '700' },
  heroDescription: { color: colors.muted, ...typography.label },
  heroButton: { minHeight: 48, marginTop: spacing.xs, padding: spacing.md, gap: spacing.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: radius.control, backgroundColor: colors.primary },
  heroButtonText: { flexShrink: 1, color: colors.onPrimary, ...typography.body, fontWeight: '700' },
  heroArrow: { color: colors.onPrimary, fontSize: 24, lineHeight: 28 },
  disclaimer: { color: colors.muted, ...typography.label, textAlign: 'center' },
});
