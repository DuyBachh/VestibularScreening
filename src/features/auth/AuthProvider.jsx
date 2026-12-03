import { t } from '../language/language.js';
import { useLanguage } from '../language/LanguageProvider';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { isSessionIdle, restoredSessionAccess } from './sessionPolicy';
import { signupNeedsConfirmation } from './validation';
import { activityDatabase } from '../../services/activityDatabase';
import { accountData } from '../../services/accountData';
import {
  activityStorageKey, checkPasswordAccount, isAuthConfigured, recoveryStorageKey,
  requireSupabase, sessionStorage, sessionStorageKey, supabase,
} from '../../services/supabase';

const AuthContext = createContext(/** @type {ReturnType<typeof useAuthState> | null} */ (null));

function useAuthState() {
  const [passwordOwner,setPasswordOwner] = useState('');
  const [session, setSession] = useState(/** @type {import('@supabase/supabase-js').Session | null} */ (null));
  const [loading, setLoading] = useState(isAuthConfigured);
  const [endingSession, setEndingSession] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [locked, setLocked] = useState(false);
  const [preview, setPreview] = useState(false);
  const [notice, setNotice] = useState('');
  const lastActivity = useRef(0);
  const lastWrite = useRef(0);
  const closing = useRef(false);
  const currentOwner = useRef('');
  useEffect(() => { currentOwner.current = session?.user.id || ''; }, [session]);

  const signOut = useCallback(/** @param {string} message @param {{clearLocalOwner?: string}} options */ async (message = '', options = {}) => {
    if (closing.current) return false;
    const departingOwner = currentOwner.current;
    closing.current = true;
    setEndingSession(true);
    setPasswordOwner('');
    if (options.clearLocalOwner !== undefined) {
      try {
        const owner = options.clearLocalOwner;
        await accountData.clear(owner, () => !!owner && currentOwner.current === owner);
      } catch {
        closing.current = false;
        setEndingSession(false);
        return false;
      }
    }
    setLocked(true);
    setPreview(false);
    try {
      await sessionStorage.setItem(recoveryStorageKey, 'locked');
      const result = await supabase?.auth.signOut({ scope: 'local' });
      if (result?.error) {
        setNotice(t("{0}Đã khóa phiên trên thiết bị. Chưa xác nhận được việc thu hồi phiên trên máy chủ; hãy kết nối mạng rồi đăng nhập lại.", [options.clearLocalOwner ? t("Đã xóa dữ liệu cục bộ. ") : '']));
      } else {
        setNotice(message);
        if (departingOwner && !options.clearLocalOwner) await activityDatabase.appendAccount(departingOwner, 'signed_out').catch(() => console.warn('Account activity unavailable'));
      }
      await sessionStorage.removeItem(sessionStorageKey);
      await sessionStorage.removeItem(activityStorageKey);
    } catch {
      setNotice(t("{0}Phiên đã bị khóa. Không thể hoàn tất xóa phiên trên thiết bị; vui lòng thử đăng xuất lại khi có kết nối.", [options.clearLocalOwner ? t("Đã xóa dữ liệu cục bộ. ") : '']));
    } finally {
      setSession(null);
      setRecovery(false);
      closing.current = false;
      setEndingSession(false);
    }
    return true;
  }, []);

  const recordActivity = useCallback(() => {
    const now = Date.now();
    if (session && !locked && isSessionIdle(lastActivity.current, now)) {
      void signOut(t("Phiên đã hết hạn sau 15 phút không hoạt động. Vui lòng đăng nhập lại."));
      return;
    }
    lastActivity.current = now;
    if (session && !locked && now - lastWrite.current > 10_000) {
      lastWrite.current = now;
      void sessionStorage.setItem(activityStorageKey, String(now)).catch(() => {
        setNotice(t("Không thể lưu thời điểm hoạt động. Vui lòng đăng xuất rồi đăng nhập lại."));
      });
    }
  }, [session, locked, signOut]);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      currentOwner.current = nextSession?.user.id || '';
      setSession(nextSession);
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      if (event === 'SIGNED_OUT') { setRecovery(false); setLocked(true); setPreview(false); }
      // Do not start token refreshes inside token-refresh event callbacks.
    });
    async function restoreSession() {
      try {
        const [result, marker, activity] = await Promise.all([
          requireSupabase().auth.getSession(),
          sessionStorage.getItem(recoveryStorageKey),
          sessionStorage.getItem(activityStorageKey),
        ]);
        if (!active) return;
        if (result.error) throw result.error;
        const access = restoredSessionAccess(result.data.session, marker, activity, Date.now());
        setSession(result.data.session);
        setRecovery(access.recovery);
        setLocked(access.locked);
        lastActivity.current = access.lastActivity || Date.now();
        if (access.expired) await signOut(t("Phiên đã hết hạn sau 15 phút không hoạt động. Vui lòng đăng nhập lại."));
      } catch {
        if (active) { setLocked(true); setNotice(t("Không thể khôi phục phiên đã lưu. Vui lòng đăng nhập lại.")); }
      } finally { if (active) setLoading(false); }
    }
    void restoreSession();
    if (AppState.currentState === 'active') supabase.auth.startAutoRefresh();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') supabase?.auth.startAutoRefresh();
      else supabase?.auth.stopAutoRefresh();
    });
    return () => {
      active = false;
      subscription.unsubscribe();
      appState.remove();
      supabase?.auth.stopAutoRefresh();
    };
  }, [signOut]);

  useEffect(() => {
    if (!session || loading || locked) return;
    function checkTimeout() {
      if (isSessionIdle(lastActivity.current, Date.now())) {
        void signOut(t("Phiên đã hết hạn sau 15 phút không hoạt động. Vui lòng đăng nhập lại."));
      }
    }
    const timer = setInterval(checkTimeout, 5_000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') checkTimeout();
      else void sessionStorage.setItem(activityStorageKey, String(lastActivity.current)).catch(() => {});
    });
    return () => { clearInterval(timer); subscription.remove(); };
  }, [session, loading, locked, signOut]);

  /** @param {string} email @param {string} password */
  async function signIn(email, password) {
    setLocked(true);
    const { data, error } = await requireSupabase().auth.signInWithPassword({ email, password });
    if (error) throw error;
    await sessionStorage.removeItem(recoveryStorageKey);
    await sessionStorage.setItem(activityStorageKey, String(Date.now()));
    lastActivity.current = Date.now();
    setPasswordOwner(data.session?.user.id || '');
    setSession(data.session); setLocked(false); setRecovery(false); setPreview(false); setNotice('');
    if (data.session) await activityDatabase.appendAccount(data.session.user.id, 'signed_in').catch(() => console.warn('Account activity unavailable'));
  }

  /** @param {string} email @param {string} password @param {string} name */
  async function registerAccount(email, password, name) {
    setLocked(true);
    if (await checkPasswordAccount(email)) throw { code: 'user_already_exists' };
    const { data, error } = await requireSupabase().auth.signUp({ email, password, options: { data: { full_name: name } } });
    if (error) throw error;
    const needsConfirmation = signupNeedsConfirmation(data);
    if (!needsConfirmation) await signOut();
    return needsConfirmation;
  }

  /** @param {string} email @param {string} token */
  async function verifySignup(email, token) {
    setLocked(true);
    const { data, error } = await requireSupabase().auth.verifyOtp({ email, token, type: 'email' });
    if (error) throw error;
    await sessionStorage.removeItem(recoveryStorageKey);
    await sessionStorage.setItem(activityStorageKey, String(Date.now()));
    lastActivity.current = Date.now();
    setSession(data.session); setLocked(false); setPreview(false); setNotice('');
    if (data.session) await activityDatabase.appendAccount(data.session.user.id, 'signed_in').catch(() => console.warn('Account activity unavailable'));
  }

  /** @param {string} email @param {string} token */
  function verifyRecovery(email, token) {
    return beginRecovery({ email, token, type: 'recovery' });
  }

  /** @param {string} tokenHash */
  function verifyRecoveryLink(tokenHash) {
    return beginRecovery({ token_hash: tokenHash, type: 'recovery' });
  }

  /** @param {import('@supabase/supabase-js').VerifyOtpParams} parameters */
  async function beginRecovery(parameters) {
    setLocked(true);
    await sessionStorage.setItem(recoveryStorageKey, 'recovery-pending');
    const { data, error } = await requireSupabase().auth.verifyOtp(parameters);
    if (error) { await sessionStorage.setItem(recoveryStorageKey, 'locked'); throw error; }
    if (!data.session) { await sessionStorage.setItem(recoveryStorageKey, 'locked'); throw new Error(t('Liên kết khôi phục không hợp lệ hoặc đã hết hạn.')); }
    await sessionStorage.setItem(activityStorageKey, String(Date.now()));
    await sessionStorage.setItem(recoveryStorageKey, `recovery:${data.session.user.id}`);
    lastActivity.current = Date.now();
    setSession(data.session); setRecovery(true); setLocked(false);
  }

  /** @param {string} password */
  async function updatePassword(password) {
    if (!recovery || !session) throw new Error('No recovery session');
    const { error } = await requireSupabase().auth.updateUser({ password });
    if (error) throw error;
    await signOut(t("Mật khẩu đã được cập nhật. Vui lòng đăng nhập bằng mật khẩu mới."));
  }

  return {
    session, loading, endingSession, recovery, preview, notice, isConfigured: isAuthConfigured,
    passwordOwner,
    isSignedIn: Boolean(session?.user.email_confirmed_at) && !locked && !recovery,
    signIn, signOut, registerAccount, verifySignup, verifyRecovery, verifyRecoveryLink, updatePassword, recordActivity,
    enterPreview: () => { setPreview(true); setNotice(''); },
    exitPreview: () => { setPreview(false); },
  };
}

/** @param {{ children: import('react').ReactNode }} props */
export function AuthProvider({ children }) {
  useLanguage();
  const value = useAuthState();
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('AuthProvider is required');
  return context;
}
