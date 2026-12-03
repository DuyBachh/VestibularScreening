import { useLocalSearchParams } from 'expo-router';
import { SessionHistoryScreen } from '../../features/tests/SessionHistoryScreen';
export default function PatientHistoryRoute() {
  const { id } = useLocalSearchParams();
  return <SessionHistoryScreen patientId={typeof id === 'string' ? id : 'invalid'} />;
}
