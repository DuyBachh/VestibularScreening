import { StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing, typography } from '../constants/theme';

/** @param {{ children?: string, error?: boolean }} props */
export function Notice({ children, error = false }) {
  if (!children) return null;
  return <View accessibilityRole={error ? 'alert' : 'text'} accessibilityLiveRegion="polite" style={[styles.box, error && styles.errorBox]}><Text style={[styles.text, error && styles.errorText]}>{children}</Text></View>;
}
const styles = StyleSheet.create({
  box: { backgroundColor: colors.tint, borderRadius: radius.control, padding: spacing.lg, borderLeftWidth: 4, borderLeftColor: colors.primary },
  text: { ...typography.body, color: colors.text },
  errorBox: { backgroundColor: colors.dangerTint, borderLeftColor: colors.danger },
  errorText: { color: colors.danger },
});
