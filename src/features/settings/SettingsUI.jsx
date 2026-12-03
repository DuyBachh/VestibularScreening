import { Children } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, controlHeight, radius, spacing, typography } from '../../constants/theme';

/** @param {{title: string, children: import('react').ReactNode}} props */
export function SettingsGroup({ title, children }) {
  const rows = Children.toArray(children);
  return <View style={styles.group}>
    <Text accessibilityRole="header" style={styles.heading}>{title}</Text>
    <View style={styles.card}>{rows.map((child, index) => <View key={index} style={index ? styles.divider : undefined}>{child}</View>)}</View>
  </View>;
}
/** @param {{title: string, subtitle?: string, onPress: () => void, danger?: boolean, loading?: boolean, disabled?: boolean, expanded?: boolean}} props */
export function SettingsRow({ title, subtitle = '', onPress, danger = false, loading = false, disabled = false, expanded }) {
  const inactive = loading || disabled;
  return <Pressable accessibilityRole="button" accessibilityLabel={`${title}${subtitle ? `. ${subtitle}` : ''}`}
    accessibilityState={{ disabled: inactive, busy: loading, ...(expanded === undefined ? {} : { expanded }) }} disabled={inactive} onPress={onPress}
    style={({ pressed }) => [styles.row, pressed && styles.pressed, inactive && styles.inactive]}>
    <View style={styles.text}><Text style={[styles.title, danger && styles.danger]}>{title}</Text>{subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}</View>
    {loading ? <ActivityIndicator color={danger ? colors.danger : colors.primary} /> : <Text accessible={false} style={[styles.arrow, danger && styles.danger]}>{expanded === undefined ? '›' : expanded ? '−' : '+'}</Text>}
  </Pressable>;
}
const styles = StyleSheet.create({
  group: { gap: spacing.sm }, heading: { color: colors.text, ...typography.body, fontWeight: '600', paddingHorizontal: spacing.xs },
  card: { backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.divider, overflow: 'hidden' },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
  row: { minHeight: controlHeight, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  text: { flex: 1, gap: spacing.xs }, title: { color: colors.text, ...typography.body, fontWeight: '600' }, subtitle: { color: colors.muted, ...typography.label },
  arrow: { color: colors.placeholder, fontSize: 25, lineHeight: 30 }, danger: { color: colors.danger }, pressed: { backgroundColor: colors.tint }, inactive: { opacity: 0.6 },
});
