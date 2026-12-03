import { t } from '../features/language/language.js';
import { useLanguage } from '../features/language/LanguageProvider';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing, typography } from '../constants/theme';

/** @param {{ title: string, subtitle?: string, children: import('react').ReactNode }} props */
export function Screen({ title, subtitle = '', children }) {
  useLanguage();
  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" alwaysBounceVertical={false} automaticallyAdjustKeyboardInsets contentInsetAdjustmentBehavior="automatic">
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.body}>{subtitle}</Text> : null}
        </View>
        {children}
        <Text style={styles.footer}>{t("Nguyên mẫu học tập, không phục vụ chẩn đoán y tế. Chỉ sử dụng thông tin bệnh nhân giả lập.")}</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.xl, paddingVertical: spacing.lg, gap: spacing.lg, flexGrow: 1, width: '100%', maxWidth: 640, alignSelf: 'center' },
  heading: { gap: spacing.xs },
  title: { color: colors.text, ...typography.heading, fontWeight: '700' },
  body: { color: colors.muted, ...typography.body },
  footer: { color: colors.muted, ...typography.label },
});
