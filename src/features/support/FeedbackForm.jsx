import { t } from '../language/language.js';
import { useLanguage } from '../language/LanguageProvider';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Image, Keyboard, Linking, Platform, Pressable, Share, StyleSheet, Switch, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as MailComposer from 'expo-mail-composer';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import { useFocusEffect } from 'expo-router';
import Constants from 'expo-constants';
import { AccountField, AccountLink, AccountScreen, accountStyles } from '../auth/AccountUI';
import { useAuth } from '../auth/AuthProvider';
import { Button } from '../../components/Button';
import { Notice } from '../../components/Notice';
import { colors, typography, radius } from '../../constants/theme';
import { buildFeedbackMessage, feedbackErrors, FEEDBACK_LIMITS } from './feedbackData';
import { feedbackMailUrl } from './feedbackMail.js';

const EMPTY = { kind: 'bug', title: '', description: '', steps: '', expected: '' };
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** @param {string} uri */
function removeTemporaryImage(uri) {
  if (!uri) return;
  try { const file = new File(uri); if (file.exists) file.delete(); } catch { /* Cache is temporary. */ }
}

export function FeedbackForm() {
  useLanguage();
  const auth = useAuth();
  const [draft, setDraft] = useState({ ...EMPTY });
  const [errors, setErrors] = useState(/** @type {Record<string, string>} */ ({}));
  const [includeInfo, setIncludeInfo] = useState(true);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [image, setImage] = useState('');
  const imageRef = useRef('');
  const [submitted, setSubmitted] = useState(() => new Set());
  useEffect(() => () => removeTemporaryImage(imageRef.current), []);
  const active = useRef(false);
  const generation = useRef(0);
  const lock = useRef(false);
  useFocusEffect(useCallback(() => {
    active.current = true;
    if (!lock.current) setBusy('');
    return () => { active.current = false; generation.current++; };
  }, []));
  /** @param {string} uri */
  function replaceImage(uri) {
    removeTemporaryImage(imageRef.current);
    imageRef.current = uri;
    setImage(uri);
  }
  async function pickImage() {
    if (lock.current || !active.current) return;
    lock.current = true; setBusy('image'); setError(''); setMessage('');
    const token = generation.current;
    const isCurrent = () => active.current && generation.current === token;
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], exif: false });
      if (picked.canceled || !isCurrent()) return;
      const asset = picked.assets[0];
      const input = new File(asset.uri);
      if (asset.type === 'livePhoto' || (asset.mimeType
        ? !/^image\/(jpeg|png|hei[cf](?:-sequence)?)$/i.test(asset.mimeType)
        : !/\.(jpe?g|png|hei[cf])$/i.test(asset.fileName ?? asset.uri))) {
        setError(t('Chỉ hỗ trợ ảnh JPG, PNG hoặc HEIC.')); return;
      }
      if (!input.exists || !input.size || input.size > MAX_IMAGE_BYTES) {
        setError(t('Chọn ảnh có dung lượng tối đa 5 MB.')); return;
      }
      const output = await (await ImageManipulator.manipulate(asset.uri).renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
      const file = new File(output.uri);
      if (!isCurrent() || !file.size || file.size > MAX_IMAGE_BYTES) {
        removeTemporaryImage(output.uri);
        if (isCurrent()) setError(t('Chọn ảnh có dung lượng tối đa 5 MB.'));
        return;
      }
      replaceImage(output.uri);
    } catch {
      if (isCurrent()) setError(t('Không đọc được ảnh. Kiểm tra quyền hoặc kết nối mạng rồi thử lại.'));
    } finally {
      lock.current = false;
      if (active.current) setBusy('');
    }
  }
  /** @param {string} field @param {string} value */
  function change(field, value) {
    setDraft((previous) => ({ ...previous, [field]: value }));
    setErrors({}); setError(''); setMessage('');
    auth.recordActivity();
  }
  function review() {
    Keyboard.dismiss(); auth.recordActivity();
    const found = feedbackErrors(draft);
    setErrors(found); setError(''); setMessage('');
    if (Object.keys(found).length) { setError(t("Hãy kiểm tra các ô có thông báo bên dưới.")); return; }
    setPreview(buildFeedbackMessage(draft, includeInfo ? { appVersion: Constants.expoConfig?.version, platform: Platform.OS, osVersion: Platform.Version } : null));
  }
  const mailUrl = preview ? feedbackMailUrl(process.env.EXPO_PUBLIC_SUPPORT_EMAIL, draft.title, preview) : null;
  const submissionKey = JSON.stringify([preview, image]);
  const alreadySubmitted = submitted.has(submissionKey);
  /** @param {'share'|'email'} [channel] */
  async function share(channel = 'share') {
    if (lock.current || !preview || !active.current || alreadySubmitted) return;
    if (channel === 'email' && !mailUrl) return;
    lock.current = true; setBusy(channel); setMessage(''); setError(''); auth.recordActivity();
    const token = generation.current;
    const isCurrent = () => active.current && generation.current === token;
    try {
      if (image) {
        if (!mailUrl || !await MailComposer.isAvailableAsync()) {
          if (isCurrent()) setError(t('Cần thiết lập Apple Mail và địa chỉ hỗ trợ để gửi kèm ảnh.'));
          return;
        }
        if (!isCurrent()) return;
        if (!new File(image).exists) throw new Error('Attachment unavailable');
        const result = await MailComposer.composeAsync({
          recipients: [process.env.EXPO_PUBLIC_SUPPORT_EMAIL.trim()],
          subject: draft.title.replace(/[\r\n]+/g, ' ').trim(), body: preview, attachments: [image],
        });
        if (result.status === MailComposer.MailComposerStatus.SENT || result.status === MailComposer.MailComposerStatus.SAVED) {
          setSubmitted(previous => new Set(previous).add(submissionKey));
          if (isCurrent()) setMessage(t('Kiểm tra Thư đi hoặc Bản nháp trong Mail để biết trạng thái. Nếu mất mạng, Mail có thể gửi sau.'));
        } else if (isCurrent()) {
          setError(t('Chưa gửi phản hồi. Nội dung và ảnh vẫn được giữ để thử lại.'));
        }
        return;
      }
      if (channel === 'email' && mailUrl) {
        await Linking.openURL(mailUrl);
        if (isCurrent()) setMessage(t('Đã mở ứng dụng email. Kiểm tra bản nháp và bấm Gửi trong ứng dụng email.'));
        return;
      }
      const result = await Share.share({ title: t("Phản hồi VestibularScreening"), message: preview }, { subject: draft.title.trim(), dialogTitle: t("Chia sẻ phản hồi") });
      if (isCurrent()) setMessage(result.action === Share.dismissedAction ? t("Đã đóng bảng chia sẻ. Nội dung vẫn được giữ để bạn chỉnh sửa.") : t("Đã đóng bảng chia sẻ. Ứng dụng không xác nhận phản hồi đã được gửi hoặc người nhận đã nhận."));
    } catch {
      if (isCurrent()) setError(image ? t('Chưa gửi phản hồi. Nội dung và ảnh vẫn được giữ để thử lại.') : channel === 'email' ? t('Không mở được ứng dụng email. Hãy dùng Chia sẻ phản hồi hoặc sao chép nội dung.') : t("Không mở được bảng chia sẻ. Bạn có thể chạm giữ nội dung để sao chép rồi thử lại."));
    } finally {
      lock.current = false;
      if (active.current) { setBusy(''); auth.recordActivity(); }
    }
  }
  function reset() {
    const token = generation.current;
    Alert.alert(t("Xóa nội dung phản hồi?"), t("Nội dung đang soạn sẽ bị bỏ. Các bản đã sao chép hoặc chia sẻ không thay đổi."), [
      { text: t("Giữ lại"), style: 'cancel' }, { text: t("Xóa nội dung"), style: 'destructive', onPress: () => { if (active.current && generation.current === token && !lock.current) { replaceImage(''); setDraft({ ...EMPTY }); setPreview(''); setErrors({}); setMessage(''); setError(''); setIncludeInfo(true); } } },
    ]);
  }
  if (preview) return <AccountScreen key="review" title={t("Xem lại phản hồi")} subtitle={mailUrl
    ? t('Mở bản nháp đã điền sẵn địa chỉ hỗ trợ, rồi bấm Gửi trong ứng dụng email.')
    : t("Chưa gửi đến đâu. Bạn tự chọn người nhận khi chia sẻ; có thể chạm giữ nội dung để sao chép.")}>
    <Text selectable style={styles.preview}>{preview}</Text>
    {image ? <Image accessibilityLabel={t('Ảnh đính kèm')} source={{ uri: image }} style={styles.image} resizeMode="contain" /> : null}
    <Notice error>{error}</Notice><Notice>{message}</Notice>
    {mailUrl ? <Button disabled={!!busy || alreadySubmitted} loading={busy === 'email'} onPress={() => { void share('email'); }}>{t(busy === 'email' && image ? 'Đang mở Mail…' : 'Gửi qua email')}</Button> : null}
    {image && !mailUrl ? <Notice error>{t('Cần thiết lập Apple Mail và địa chỉ hỗ trợ để gửi kèm ảnh.')}</Notice> : null}
    {!mailUrl && Platform.OS !== 'web' ? <Text style={styles.hint}>{t('Chưa cấu hình địa chỉ hỗ trợ. Bạn có thể dùng Chia sẻ phản hồi và tự chọn người nhận.')}</Text> : null}
    {!image && Platform.OS !== 'web' ? <Button secondary={!!mailUrl} disabled={!!busy} loading={busy === 'share'} onPress={() => { void share(); }}>{t("Chia sẻ phản hồi")}</Button> : null}
    {Platform.OS === 'web' ? <Text style={accountStyles.body}>{t("Chọn nội dung để sao chép. Chia sẻ trực tiếp được hỗ trợ trên điện thoại.")}</Text> : null}
    <Button secondary disabled={!!busy} onPress={() => { setPreview(''); setError(''); setMessage(''); }}>{t("Chỉnh sửa nội dung")}</Button>
    <AccountLink danger disabled={!!busy} onPress={reset}>{t("Xóa nội dung đang soạn")}</AccountLink>
    <Text style={styles.hint}>{t("Nội dung chỉ giữ trong màn hình này, không lưu vào tài khoản. Thoát màn hình hoặc khởi động lại ứng dụng sẽ bỏ bản soạn.")}</Text>
  </AccountScreen>;

  return <AccountScreen key="form" title={t("Báo lỗi và góp ý")} subtitle={t("Mô tả điều bạn gặp để việc kiểm tra và cải thiện ứng dụng dễ hơn.")}>
    <Text style={styles.hint}>{t("Không nhập mật khẩu, mã xác nhận, khóa bí mật hoặc dữ liệu bệnh nhân. Nội dung chỉ giữ trong màn hình này và mất khi thoát; chưa có hộp thư hỗ trợ tự động.")}</Text>
    <View style={styles.options}>{[['bug', t("Báo lỗi")], ['suggestion', t("Góp ý")]].map(([value, label]) => <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: draft.kind === value }} onPress={() => change('kind', value)} style={[styles.option, draft.kind === value && styles.selected]}><Text style={[styles.optionText, draft.kind === value && styles.selectedText]}>{label}</Text></Pressable>)}</View>
    <View style={accountStyles.group}>
      <AccountField label={t("Tiêu đề *")} placeholder={t("Ví dụ: Không mở được báo cáo PDF")} value={draft.title} onChangeText={(value) => change('title', value)} maxLength={FEEDBACK_LIMITS.title} autoCapitalize="sentences" returnKeyType="done" />
      {errors.title ? <Text style={styles.error}>{errors.title}</Text> : null}
      <AccountField label={draft.kind === 'bug' ? t("Điều gì đã xảy ra? *") : t("Nội dung góp ý *")} placeholder={draft.kind === 'bug' ? t("Mô tả hiện tượng hoặc thông báo lỗi bạn thấy") : t("Bạn muốn cải thiện điều gì trong ứng dụng?")} multiline textAlignVertical="top" style={styles.multiline} value={draft.description} onChangeText={(value) => change('description', value)} maxLength={FEEDBACK_LIMITS.description} autoCapitalize="sentences" />
      <Text style={[styles.counter, errors.description && styles.error]}>{draft.description.length}/{FEEDBACK_LIMITS.description}{errors.description ? ` · ${errors.description}` : ''}</Text>
      <AccountField label={draft.kind === 'bug' ? t("Các bước dẫn đến lỗi *") : t("Tình huống sử dụng (không bắt buộc)")} placeholder={t("1. Mở màn hình…\n2. Bấm…\n3. Xuất hiện…")} multiline textAlignVertical="top" style={styles.multiline} value={draft.steps} onChangeText={(value) => change('steps', value)} maxLength={FEEDBACK_LIMITS.steps} autoCapitalize="sentences" />
      <Text style={[styles.counter, errors.steps && styles.error]}>{draft.steps.length}/{FEEDBACK_LIMITS.steps}{errors.steps ? ` · ${errors.steps}` : ''}</Text>
      <AccountField label={t("Kết quả mong đợi / đề xuất (không bắt buộc)")} placeholder={t("Bạn mong ứng dụng hoạt động như thế nào?")} multiline textAlignVertical="top" style={styles.multiline} value={draft.expected} onChangeText={(value) => change('expected', value)} maxLength={FEEDBACK_LIMITS.expected} autoCapitalize="sentences" />
      <Text style={styles.counter}>{draft.expected.length}/{FEEDBACK_LIMITS.expected}</Text>
    </View>
    {Platform.OS === 'ios' ? <View style={accountStyles.group}>
      <Text style={styles.label}>{t('Ảnh đính kèm (không bắt buộc)')}</Text>
      <Text style={styles.hint}>{t('Chỉ hỗ trợ ảnh JPG, PNG hoặc HEIC.')} {t('Chọn ảnh có dung lượng tối đa 5 MB.')} {t('Không đính kèm ảnh chứa dữ liệu bệnh nhân.')}</Text>
      {image ? <Image accessibilityLabel={t('Ảnh đính kèm')} source={{ uri: image }} style={styles.image} resizeMode="contain" /> : null}
      <Button secondary loading={busy === 'image'} disabled={!!busy} onPress={() => { void pickImage(); }}>{t(busy === 'image' ? 'Đang chuẩn bị ảnh…' : image ? 'Thay ảnh' : 'Chọn ảnh')}</Button>
      {image ? <AccountLink danger disabled={!!busy} onPress={() => replaceImage('')}>{t('Xóa ảnh')}</AccountLink> : null}
    </View> : null}
    <View style={styles.info}><View style={styles.infoText}><Text style={styles.label}>{t("Đính kèm thông tin ứng dụng")}</Text><Text style={styles.hint}>{t("Phiên bản ")}{Constants.expoConfig?.version || t("chưa xác định")} · {Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : 'Web'} {Platform.Version}{'\n'}{t("Không kèm email, mã tài khoản, hồ sơ hoặc lịch sử.")}</Text></View><Switch accessibilityLabel={t("Đính kèm phiên bản ứng dụng và hệ điều hành")} value={includeInfo} onValueChange={(value) => { setIncludeInfo(value); auth.recordActivity(); }} /></View>
    <Notice error>{error}</Notice>
    <Button disabled={!!busy} onPress={review}>{t("Xem lại nội dung")}</Button>
    <AccountLink danger disabled={!!busy} onPress={reset}>{t("Xóa nội dung đang soạn")}</AccountLink>
  </AccountScreen>;
}
const styles = StyleSheet.create({
  image: { width: '100%', height: 200, backgroundColor: colors.surface, borderRadius: 12 },
  options: { flexDirection: 'row', gap: 10 }, option: { flex: 1, minHeight: 50, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', padding: 10 },
  selected: { backgroundColor: colors.primary, borderColor: colors.primary }, optionText: { fontSize: 16, fontWeight: '600', color: colors.text }, selectedText: { color: '#FFFFFF' },
  hint: { ...typography.label, color: colors.muted }, multiline: { minHeight: 110, lineHeight: 24 },
  counter: { ...typography.label, color: colors.muted, marginTop: -10 }, error: { color: colors.danger, ...typography.label },
  info: { padding: 14, gap: 12, borderRadius: radius.control, backgroundColor: colors.tint, flexDirection: 'row', alignItems: 'center' }, infoText: { flex: 1, gap: 5 }, label: { color: colors.text, fontSize: 16, lineHeight: 22, fontWeight: '600' },
  preview: { fontSize: 16, lineHeight: 24, color: colors.text, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.control, padding: 16 },
});
