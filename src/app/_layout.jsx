import { t } from '../features/language/language.js';
import { useLanguage, LanguageProvider } from '../features/language/LanguageProvider';
import { useEffect, useRef } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ActivityIndicator, Alert, AppState, Platform, StyleSheet, Text, View } from 'react-native';
import { patientTrash } from '../services/patientDatabase';
import { registerPatientTrashCleanup } from '../services/patientTrashBackground';
import { cleanInterruptedCameraVideosOnLaunch } from '../services/cameraTrialFiles';
import { verifyActivity } from '../services/activityDatabase';
import { AuthProvider, useAuth } from '../features/auth/AuthProvider';
import { BiometricGate } from '../features/auth/BiometricAccess';
import { colors } from '../constants/theme';

export default function RootLayout() {
  useLanguage();
  useEffect(() => {
    void registerPatientTrashCleanup().catch(() => {
      // The foreground sweep still runs when background scheduling is unavailable.
    });
  }, []);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    try { cleanInterruptedCameraVideosOnLaunch(); }
    catch { /* The camera screen retries any recorded pending deletion. */ }
  }, []);
  return <LanguageProvider><SafeAreaProvider><AuthProvider><AppNavigator /></AuthProvider></SafeAreaProvider></LanguageProvider>;
}

function AppNavigator() {
  useLanguage();
  const auth = useAuth();
  const owner = auth.isSignedIn && !auth.recovery && !auth.endingSession ? auth.session?.user.id : undefined;
  const warnedOwner = useRef('');
  useEffect(() => {
    if (Platform.OS === 'web') return;
    /** @type {ReturnType<typeof setInterval> | undefined} */
    let timer;
    let running = false;
    function clean() {
      if (running) return;
      running = true;
      void patientTrash.purgeExpiredOnDevice().catch(() => {
        // A later foreground check retries database failures.
      }).finally(() => { running = false; });
    }
    /** @param {string} state */
    function update(state) {
      clearInterval(timer);
      if (state !== 'active') return;
      clean();
      timer = setInterval(clean, 60_000);
    }
    update(AppState.currentState ?? 'active');
    const subscription = AppState.addEventListener('change', update);
    return () => { clearInterval(timer); subscription.remove(); };
  }, []);
  useEffect(() => {
    if (!owner || Platform.OS === 'web') return;
    let active = true;
    let running = false;
    /** @param {string} state */
    async function check(state) {
      if (state !== 'active' || running || !owner) return;
      running = true;
      try {
        const status = await verifyActivity(owner);
        if (!active || (AppState.currentState ?? 'active') !== 'active') return;
        if ((status === 'verified' || status === 'created') && warnedOwner.current === owner) warnedOwner.current = '';
        if (status !== 'changed' || warnedOwner.current === owner) return;
        warnedOwner.current = owner;
        Alert.alert(t('Cần kiểm tra nhật ký'), t('Nhật ký đã kiểm tra trước đây có bản ghi bị thay đổi hoặc bị mất.'));
      } catch { /* The journal screen can show when verification is unavailable. */ }
      finally { running = false; }
    }
    void check(AppState.currentState ?? 'active');
    const subscription = AppState.addEventListener('change', state => { void check(state); });
    return () => { active = false; subscription.remove(); };
  }, [owner]);
  if (auth.loading) {
    return <View style={styles.loading}><ActivityIndicator color={colors.primary} size="large" /><Text style={styles.loadingText}>{t("Đang kiểm tra phiên đăng nhập…")}</Text></View>;
  }
  return <BiometricGate key={owner || 'guest'} owner={owner || ''}><View style={styles.root} onTouchStart={auth.recordActivity}>
    <StatusBar style="dark" />
    <View style={styles.root} pointerEvents={auth.endingSession ? 'none' : 'auto'} accessibilityElementsHidden={auth.endingSession}>
      <Stack screenOptions={{ headerTransparent: false, headerTintColor: colors.text, headerStyle: { backgroundColor: colors.background }, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Protected guard={(auth.isSignedIn || auth.preview) && !auth.recovery} redirectTo="/login">
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="settings" options={{ title: t("Cài đặt") }} />
        <Stack.Screen name="feedback" options={{ title: t("Báo lỗi và góp ý"), headerShadowVisible: false, headerStyle: { backgroundColor: '#FAFCFD' } }} />
        <Stack.Screen name="guide" options={{ title: t("Hướng dẫn sử dụng") }} />
        <Stack.Screen name="npc" options={{ title: t('Đo hội tụ gần') }} />
        <Stack.Screen name="demo" options={{ title: t("Demo không lưu dữ liệu") }} />
        <Stack.Screen name="analysis" options={{ title: t('Mô phỏng theo dõi mắt') }} />
        <Stack.Screen name="eye-camera-test" options={{ title: t('Thử theo dõi mắt trong Expo Go') }} />
        <Stack.Screen name="tests/[id]" options={{ title: t("Thông tin bài kiểm tra") }} />
        <Stack.Screen name="battery" options={{ title: t("Chuỗi 6 bài") }} />
      </Stack.Protected>
      <Stack.Protected guard={auth.isSignedIn} redirectTo="/login">
        <Stack.Screen name="reference-groups" options={{ title: t('Nhóm tham chiếu') }} />
        <Stack.Screen name="profile" options={{ title: t("Tài khoản của tôi"), headerShadowVisible: false, headerStyle: { backgroundColor: '#FAFCFD' } }} />
        <Stack.Screen name="patients/new" options={{ title: t("Thêm bệnh nhân") }} />
        <Stack.Screen name="patients/trash" options={{ title: t("Thùng rác") }} />
        <Stack.Screen name="patients/[id]" options={{ title: t("Hồ sơ bệnh nhân") }} />
        <Stack.Screen name="patient-history/[id]" options={{ title: t("Lịch sử bệnh nhân") }} />
        <Stack.Screen name="sessions/[id]" options={{ title: t("Chi tiết lượt kiểm tra") }} />
        <Stack.Screen name="compare" options={{ title: t("So sánh lượt kiểm tra") }} />
        <Stack.Screen name="activity" options={{ title: t('Nhật ký hoạt động') }} />
        <Stack.Screen name="clinic-cloud" options={{ title: t('Phòng khám và đám mây') }} />
        <Stack.Screen name="drafts" options={{ title: t('Bản nháp chưa lưu') }} />
        <Stack.Screen name="battery-history" options={{ title: t('Lịch sử chuỗi 6 bài') }} />
        <Stack.Screen name="battery-results/[id]" options={{ title: t('Tổng hợp chuỗi đã lưu') }} />
      </Stack.Protected>
      </Stack>
    </View>
    {auth.endingSession ? <View style={styles.overlay}><ActivityIndicator size="large" color={colors.primary} /><Text style={styles.loadingText}>{t("Đang kết thúc phiên…")}</Text></View> : null}
  </View></BiometricGate>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 16, padding: 24, backgroundColor: colors.background },
  loadingText: { fontSize: 17, color: colors.text },
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center', gap: 16 },
});
