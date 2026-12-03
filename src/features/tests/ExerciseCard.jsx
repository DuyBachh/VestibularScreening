import { t } from '../language/language.js';
import { useLanguage } from '../language/LanguageProvider';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, typography } from '../../constants/theme';
import { testInstructionTitle } from './testPresentation';

/** @param {{test: {id: string, name: string}, selected: boolean, onSelect: () => void}} props */
export function ExerciseCard({ test, selected, onSelect }) {
  useLanguage();
  const description = test.id === 'npc' ? t('Đo hội tụ gần') : testInstructionTitle(test.id);
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }}
    accessibilityLabel={[test.name, description].join('. ')} onPress={onSelect}
    style={({ pressed }) => [styles.card, selected && styles.selected, pressed && styles.pressed]}>
    <View style={styles.names}>
      <Text style={styles.title}>{test.name}</Text>
      <Text style={styles.translation}>{description}</Text>
    </View>
    <Text accessible={false} style={[styles.arrow, selected && styles.check]}>{selected ? '✓' : '›'}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  card: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 16 },
  names: { flex: 1, gap: 2 },
  title: { color: colors.text, fontSize: 18, lineHeight: 25, fontWeight: '600' },
  translation: { color: colors.muted, ...typography.body },
  arrow: { width: 26, textAlign: 'center', color: colors.muted, fontSize: 23 },
  selected: { backgroundColor: colors.tint }, check: { color: colors.primary, fontWeight: '700' },
  pressed: { backgroundColor: '#D2E8EB' },
});
