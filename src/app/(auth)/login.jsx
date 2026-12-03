import { t } from '../../features/language/language.js';
import { useLanguage } from '../../features/language/LanguageProvider';
import { useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, typography, radius, spacing } from '../../constants/theme';
import { Redirect, useRouter } from 'expo-router';
import { AccountField, AccountLink, AccountScreen, accountStyles } from '../../features/auth/AccountUI';
import { Button } from '../../components/Button';
import { Notice } from '../../components/Notice';
import { useAuth } from '../../features/auth/AuthProvider';
import { useAuthForm } from '../../features/auth/useAuthForm';
import { normalizeEmail, validateEmail } from '../../features/auth/validation';

export default function LoginScreen() {
  useLanguage();
  const auth = useAuth();
  const router = useRouter();
  const form = useAuthForm();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  /** @type {import('react').RefObject<import('react').ComponentRef<typeof import('react-native').TextInput> | null>} */
  const passwordInput = useRef(null);
  if (auth.recovery) return <Redirect href="/reset-password" />;
  if (auth.isSignedIn) return <Redirect href="/" />;

  function submit() {
    if (form.busy || !auth.isConfigured) return;
    const error = validateEmail(email) || (!password ? t("Vui lòng nhập mật khẩu.") : '');
    if (error) { form.setError(error); return; }
    Keyboard.dismiss();
    void form.run(async () => { await auth.signIn(normalizeEmail(email), password); setPassword(''); });
  }

  /** @param {'/demo' | '/guide' | '/'} path */
  function openPreview(path) {
    if (form.busy) return;
    Keyboard.dismiss();
    auth.enterPreview();
    router.replace(path);
  }

  return <AccountScreen entry title={t("Đăng nhập")} subtitle={t("Tiếp tục với hồ sơ và lịch sử của bạn.")}>
    {!auth.isConfigured ? <Notice>{t("Đăng nhập hiện chưa sẵn sàng. Bạn có thể trải nghiệm ứng dụng bằng Demo bên dưới.")}</Notice> : null}
    <Notice>{auth.notice}</Notice>
    <View style={accountStyles.form}>
      <AccountField label="Email" value={email} onChangeText={value => { setEmail(value); form.setError(''); }}
        keyboardType="email-address" autoComplete="username" textContentType="username" placeholder="ban@example.com"
        editable={!form.busy} returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => passwordInput.current?.focus()} />
      <AccountField label={t("Mật khẩu")} password inputRef={passwordInput} value={password}
        onChangeText={value => { setPassword(value); form.setError(''); }} autoComplete="current-password"
        textContentType="password" placeholder={t("Nhập mật khẩu")} editable={!form.busy} returnKeyType="go" onSubmitEditing={submit} />
      <View style={styles.forgot}>
        <AccountLink disabled={form.busy} onPress={() => router.push('/forgot-password')}>{t("Quên mật khẩu?")}</AccountLink>
      </View>
      <Notice error>{form.error}</Notice>
      <Button onPress={submit} loading={form.busy} disabled={!auth.isConfigured}>{t("Đăng nhập")}</Button>
    </View>
    <View style={styles.register}>
      <Text style={accountStyles.body}>{t("Chưa có tài khoản?")}</Text>
      <AccountLink disabled={form.busy} onPress={() => router.push('/register')}>{t("Đăng ký")}</AccountLink>
    </View>
    <View style={accountStyles.divider} />
    <Pressable accessibilityRole="button" disabled={form.busy} accessibilityState={{ disabled: form.busy }}
      onPress={() => openPreview('/demo')} style={({ pressed }) => [styles.demo, (pressed || form.busy) && styles.dim]}>
      <View style={styles.demoText}>
        <Text style={accountStyles.section}>{t("Thử demo")}</Text>
        <Text style={accountStyles.body}>{t("Không cần tài khoản · Không lưu dữ liệu")}</Text>
      </View>
      <Text style={styles.arrow} aria-hidden>›</Text>
    </Pressable>
    <View style={styles.links}>
      <AccountLink disabled={form.busy} onPress={() => openPreview('/guide')}>{t("Hướng dẫn sử dụng")}</AccountLink>
      <AccountLink disabled={form.busy} onPress={() => openPreview('/')}>{t("Xem trước trang chủ")}</AccountLink>
    </View>
  </AccountScreen>;
}

const styles = StyleSheet.create({
  forgot: { alignSelf: 'flex-end' },
  register: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', columnGap: spacing.sm },
  demo: { backgroundColor: colors.tint, borderRadius: radius.surface, borderCurve: 'continuous', padding: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  demoText: { flex: 1, gap: spacing.xs },
  arrow: { color: colors.primary, ...typography.heading },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: spacing.lg },
  dim: { opacity: 0.65 },
});
