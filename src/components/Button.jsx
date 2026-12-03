import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { colors, controlHeight, radius, spacing, typography } from '../constants/theme';

/** @param {{ children: import('react').ReactNode, onPress: () => void, loading?: boolean, disabled?: boolean, secondary?: boolean }} props */
export function Button({ children, onPress, loading = false, disabled = false, secondary = false }) {
  const inactive = loading || disabled;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [styles.button, secondary && styles.secondary, inactive && styles.disabled, pressed && styles.pressed]}
    >
      {loading ? <ActivityIndicator color={secondary ? colors.primary : colors.onPrimary} /> : null}
      <Text style={[styles.label, secondary && styles.secondaryLabel]}>{children}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: controlHeight, padding: spacing.lg, borderRadius: radius.control, backgroundColor: colors.primary, flexDirection: 'row', gap: 10, justifyContent: 'center', alignItems: 'center' },
  secondary: { backgroundColor: colors.tint, borderWidth: 1, borderColor: colors.divider },
  label: { color: colors.onPrimary, ...typography.body, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  secondaryLabel: { color: colors.primary },
  disabled: { opacity: 0.6 },
  pressed: { opacity: 0.8 },
});
