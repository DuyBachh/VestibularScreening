import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';
import { colors, controlHeight, radius, spacing, typography } from '../constants/theme';

/** @param {{ href: import('expo-router').Href, children: import('react').ReactNode }} props */
export function RouteButton({ href, children }) {
  return <Link href={href} asChild><Pressable accessibilityRole="button" style={styles.button}><Text style={styles.text}>{children}</Text></Pressable></Link>;
}
const styles = StyleSheet.create({
  button: { minHeight: controlHeight, padding: spacing.lg, borderRadius: radius.control, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  text: { color: colors.onPrimary, ...typography.body, fontWeight: '700', textAlign: 'center' },
});
