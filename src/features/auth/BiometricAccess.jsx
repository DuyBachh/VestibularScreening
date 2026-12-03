import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, Text, View } from 'react-native';
import { Button } from '../../components/Button';
import { useAuth } from './AuthProvider';
import { t } from '../language/language';
import { SettingsRow } from '../settings/SettingsUI';

const enabledOwners = new Set();
const nativeIOS = Platform.OS === 'ios' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;
/** @param {string} owner */
const preference = owner => 'biometric.enabled.' + owner;
/** @param {string} owner */
const proof = owner => 'biometric.proof.' + owner;
const options = () => ({
  requireAuthentication: true,
  authenticationPrompt: t('Mở khóa bằng Face ID / Touch ID'),
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
});

/** @param {{owner:string}} props */
export function BiometricSetting({ owner }) {
  const [enabled,setEnabled] = useState(false);
  const [ready,setReady] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState(false);
  useEffect(() => {
    let live = true;
    if (nativeIOS) void SecureStore.getItemAsync(preference(owner)).then(value => {
      if (live) { setEnabled(value === 'on'); setReady(true); }
    }).catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [owner]);
  async function toggle() {
    setBusy(true); setError(false);
    try {
      if (!enabled) {
        await SecureStore.setItemAsync(proof(owner),owner,options());
        if (await SecureStore.getItemAsync(proof(owner),options()) !== owner) throw new Error();
        await SecureStore.setItemAsync(preference(owner),'on');
        enabledOwners.add(owner);
      } else {
        if (await SecureStore.getItemAsync(proof(owner),options()) !== owner) throw new Error();
        await SecureStore.deleteItemAsync(preference(owner));
        enabledOwners.delete(owner);
        await SecureStore.deleteItemAsync(proof(owner));
      }
      setEnabled(!enabled);
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  if (Platform.OS !== 'ios') return null;
  const available = nativeIOS && SecureStore.canUseBiometricAuthentication();
  const subtitle = !nativeIOS ? t('Cần bản iOS cài riêng để dùng sinh trắc học.')
    : !available ? t('Hãy thiết lập sinh trắc học trong Cài đặt iPhone.')
    : error ? t('Chưa xác thực được. Hãy thử lại.') : enabled ? t('Đang bật') : t('Đang tắt');
  return <SettingsRow title="Face ID / Touch ID" subtitle={subtitle} loading={busy} disabled={!available || !ready} onPress={toggle} />;
}

/** @param {{owner:string,children:import('react').ReactNode}} props */
export function BiometricGate({owner,children}) {
  const auth = useAuth();
  const [state,setState] = useState('checking');
  const [busy,setBusy] = useState(false);
  const generation = useRef(0);
  const fresh = useRef(auth.passwordOwner === owner);
  useEffect(() => {
    let alive = true;
    async function check() {
      const token = ++generation.current;
      try {
        const required = await SecureStore.getItemAsync(preference(owner)) === 'on';
        if (alive && token === generation.current) {
          if (required) enabledOwners.add(owner);
          else enabledOwners.delete(owner);
          setState(required && !fresh.current ? 'locked' : 'open');
        }
      } catch { if (alive && token === generation.current) setState('locked'); }
    }
    if (!owner || !nativeIOS) return;
    void check();
    const sub = AppState.addEventListener('change', next => {
      if (next === 'background' && enabledOwners.has(owner)) {
        fresh.current = false;
        generation.current++;
        setState('checking');
      }
      if (next === 'active' && enabledOwners.has(owner) && !fresh.current) void check();
    });
    return () => { alive = false; sub.remove(); };
  },[owner]);
  async function unlock() {
    setBusy(true);
    try {
      if (await SecureStore.getItemAsync(proof(owner),options()) === owner && AppState.currentState !== 'background') {
        generation.current++;
        fresh.current = true;
        auth.recordActivity();
        setState('open');
      }
    } catch { setState('locked'); }
    finally { setBusy(false); }
  }
  if (!owner || !nativeIOS || state === 'open') return children;
  return <View style={{flex:1,justifyContent:'center',padding:24,gap:16}}>
    {state === 'checking' ? <ActivityIndicator /> : <>
      <Text accessibilityRole="header">{t('Mở khóa phiên đăng nhập')}</Text>
      <Button loading={busy} onPress={unlock}>{t('Mở khóa bằng Face ID / Touch ID')}</Button>
      <Button secondary disabled={busy} onPress={() => { void auth.signOut(); }}>{t('Đăng nhập bằng mật khẩu')}</Button>
    </>}
  </View>;
}
