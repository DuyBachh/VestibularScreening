import { Alert } from 'react-native';
import { router } from 'expo-router';
import { Screen } from '../../components/Screen';
import { Card } from '../../components/Card';
import { useAuth } from '../../features/auth/AuthProvider';
import { useClinicWorkspace } from '../../features/clinic/ClinicWorkspace';
import { useLanguage } from '../../features/language/LanguageProvider';
import { LanguageSettings } from '../../features/language/LanguageSettings';
import { t } from '../../features/language/language.js';
import { SettingsGroup, SettingsRow } from '../../features/settings/SettingsUI';
import SettingsScreen from '../settings';

export default function WorkspaceSettings() {
  useLanguage();
  const { clinic } = useClinicWorkspace();
  const auth = useAuth();
  if (clinic?.role !== 'admin') return <SettingsScreen />;
  const user = auth.session?.user;
  return <Screen title={t('Cài đặt')} subtitle={clinic.name}>
    <Card title={String(user?.user_metadata.full_name || t('Tài khoản của tôi'))}>{'Admin\n'}{user?.email ?? ''}</Card>
    <SettingsGroup title={t('Thông tin cá nhân')}>
      <SettingsRow title={t('Thông tin tài khoản')} onPress={() => router.push('/profile')} />
    </SettingsGroup>
    <LanguageSettings />
    <SettingsGroup title={t('Phòng khám và đám mây')}>
      <SettingsRow title={t('Phòng khám và đám mây')} onPress={() => router.push('/clinic-cloud')} />
      <SettingsRow title={t('Nhật ký hoạt động')} onPress={() => router.push('/activity')} />
      <SettingsRow title={t('Báo lỗi và góp ý')} onPress={() => router.push('/feedback')} />
    </SettingsGroup>
    <SettingsGroup title={t('Đăng xuất')}>
      <SettingsRow title={t('Đăng xuất')} disabled={auth.endingSession} onPress={() => Alert.alert(
        t('Đăng xuất tài khoản?'), t('Phiên đăng nhập trên thiết bị này sẽ được xóa.'), [
          { text: t('Ở lại'), style: 'cancel' },
          { text: t('Đăng xuất'), style: 'destructive', onPress: () => { void auth.signOut(); } },
        ],
      )} />
    </SettingsGroup>
  </Screen>;
}
