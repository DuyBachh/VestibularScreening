import { t } from '../../features/language/language.js';
import { useLanguage } from '../../features/language/LanguageProvider';
import { Tabs } from 'expo-router';
import { ActivityIndicator, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SymbolView } from 'expo-symbols';
import { colors, minimumTouchSize, spacing } from '../../constants/theme';
import { useAuth } from '../../features/auth/AuthProvider';
import { ClinicWorkspaceProvider, useClinicWorkspace } from '../../features/clinic/ClinicWorkspace';

/** @param {{name: import('expo-symbols').SymbolViewProps['name'], color: import('react-native').ColorValue, target?: boolean}} props */
function TabIcon({ name, color, target = false }) {
  useLanguage();
  return <View accessible={false} style={styles.icon}>
    <SymbolView name={name} size={21} weight="regular" tintColor={color} style={styles.symbol} />
    {target ? <View style={[styles.targetDot, { backgroundColor: color }]} /> : null}
  </View>;
}
export default function TabLayout() {
  const auth = useAuth();
  const owner = auth.isSignedIn ? auth.session?.user.id : undefined;
  return <ClinicWorkspaceProvider key={owner ?? 'preview'} owner={owner}><WorkspaceTabs /></ClinicWorkspaceProvider>;
}

function WorkspaceTabs() {
  useLanguage();
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const { clinic, loading } = useClinicWorkspace();
  const admin = clinic?.role === 'admin';
  if (loading) return <View style={styles.loading}><ActivityIndicator color={colors.primary} /><Text>{t('Đang tải…')}</Text></View>;
  return <Tabs screenOptions={{
    tabBarActiveTintColor: colors.primary, tabBarInactiveTintColor: colors.muted, tabBarLabelPosition: 'below-icon',
    tabBarLabel: ({ focused, color, children }) => <Text maxFontSizeMultiplier={1.8} style={[styles.label, { color, fontWeight: focused ? '700' : '400' }]}>{children}</Text>,
    tabBarItemStyle: styles.item,
    tabBarHideOnKeyboard: true,
    headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.text,
    tabBarStyle: { backgroundColor: colors.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider, height: 64 + Math.round(34 * Math.max(0, Math.min(fontScale, 1.8) - 1)) + insets.bottom, paddingTop: spacing.sm, paddingBottom: Math.max(insets.bottom, spacing.sm), elevation: 0, shadowOpacity: 0 },
  }}>
    <Tabs.Screen name="index" options={{ title: t(admin ? 'Tổng quan' : 'Trang chủ'), tabBarIcon: ({ color }) => <TabIcon color={color} name={{ ios: admin ? 'chart.bar' : 'house', android: admin ? 'bar_chart' : 'home', web: 'home' }} /> }} />
    <Tabs.Protected guard={admin}>
      <Tabs.Screen name="clinicians" options={{ title: 'Clinician', tabBarIcon: ({ color }) => <TabIcon color={color} name={{ ios: 'person.crop.circle.badge.checkmark', android: 'badge', web: 'badge' }} /> }} />
    </Tabs.Protected>
    <Tabs.Screen name="patients" options={{ title: t("Bệnh nhân"), headerShown: false, tabBarIcon: ({ color }) => <TabIcon color={color} name={{ ios: 'person.2', android: 'group', web: 'group' }} /> }} />
    <Tabs.Screen name="tests" options={{ href: admin ? null : undefined, title: t("Kiểm tra"), tabBarIcon: ({ color }) => <TabIcon color={color} target name={{ ios: 'viewfinder', android: 'crop_free', web: 'crop_free' }} /> }} />
    <Tabs.Screen name="history" options={{ href: null, title: t("Lịch sử") }} />
    <Tabs.Screen name="workspace-settings" options={{ title: t(admin ? 'Cài đặt' : 'Cá nhân'), tabBarIcon: ({ color }) => <TabIcon color={color} name={{ ios: admin ? 'gearshape' : 'person.crop.circle', android: admin ? 'settings' : 'account_circle', web: 'settings' }} /> }} />
  </Tabs>;
}
const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: colors.background },
  item: { paddingHorizontal: 2, minHeight: minimumTouchSize }, icon: { width: 25, height: 25, alignItems: 'center', justifyContent: 'center' }, symbol: { width: 21, height: 21 },
  targetDot: { position: 'absolute', width: 4, height: 4, borderRadius: 2 },
  label: { fontSize: 12, lineHeight: 17, marginTop: 3, textAlign: 'center' },
});
