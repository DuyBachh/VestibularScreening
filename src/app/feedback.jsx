import { FeedbackForm } from '../features/support/FeedbackForm';
import { useAuth } from '../features/auth/AuthProvider';
export default function FeedbackScreen() {
  const auth = useAuth();
  return <FeedbackForm key={auth.isSignedIn ? auth.session?.user.id : 'preview'} />;
}
