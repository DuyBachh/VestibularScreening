import { Text } from 'react-native';
import { colors } from '../../constants/theme';
import { referenceAssessment } from './referenceRanges';

const statusColors = {
  within: colors.success,
  borderline: '#795300',
  outside: colors.danger,
  missing: colors.muted,
};

/** @param {{status: ReturnType<typeof import('./referenceRanges').compareWithReference>, language: string}} props */
export function ReferenceAssessment({ status, language }) {
  return <Text accessibilityLiveRegion="polite" style={{ color: statusColors[status], fontSize: 16, lineHeight: 22, fontWeight: '700' }}>
    {referenceAssessment(status, language)}
  </Text>;
}
