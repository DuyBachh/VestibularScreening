import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../constants/theme';

/** @param {{ title: string, children: import('react').ReactNode }} props */
export function Card({ title, children }) {
  return <View style={styles.card}><Text style={styles.title}>{title}</Text><Text style={styles.body}>{children}</Text></View>;
}
const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider, borderRadius: radius.surface, padding: spacing.lg, gap: spacing.sm },
  title: { fontSize: 18, lineHeight: 26, fontWeight: '700', color: colors.text },
  body: { ...typography.body, color: colors.muted },
});
