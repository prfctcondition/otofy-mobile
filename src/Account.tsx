import { AvatarCrop } from './AvatarCrop';
import { getDocumentAsync } from 'expo-document-picker';
import { useState } from 'react';
import { Alert, Image, Keyboard, TextInput, View } from 'react-native';
import { useOtofy } from './context';
import { Button, Icon, Label, Primary, s } from './ui';

export function Account() {
  const { cloud, colors, prefs, busy, ready, job } = useOtofy();
  const [photo,selectPhoto]=useState<string>();
  const [editing, setEditing] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [name, setName] = useState('');
  const [register, setRegister] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState('');
  const ru = prefs.language === 'ru';
  const disabled = cloud.loading || !ready || busy || !!job;
  const panel = { backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.border, borderRadius: 20, padding: 16, gap: 12 };
  const input = {
    flexGrow: 1, color: colors.ink, backgroundColor: colors.chip, borderWidth: 1, borderColor: colors.border,
    borderRadius: 14, paddingHorizontal: 14, minHeight: 50,
  };
  const avatar = cloud.avatarUrl?.startsWith('https://') ? cloud.avatarUrl : undefined;
  const passwordMismatch = register && confirm.length > 0 && password !== confirm;

  async function submit() {
    Keyboard.dismiss();
    setNotice('');
    const result = await cloud.change(email, password, register ? {username:name.trim()} : undefined);
    if (!result) return;
    setPassword('');
    setConfirm('');
    if (result === 'confirm_email') {
      setRegister(false);
      setNotice(ru ? 'Проверьте почту. После подтверждения адреса войдите в аккаунт.' :
        'Check your inbox. After confirming your address, sign in to your account.');
    } else {
      setEmail('');
      setRegister(false);
    }
  }

  return <View style={panel}>
    <View style={[s.row, { gap: 12 }]}>
      <Icon name="cloud-outline" />
      <Label weight="heavy" size={20}>Otofy Cloud</Label>
    </View>
    {cloud.profile ? <>
      <View style={[s.row, { gap: 12 }]}>
        {avatar ? <Image source={{ uri: avatar }} style={{ width: 48, height: 48, borderRadius: 12 }} /> :
          <Icon name="person-circle-outline" size={46} />}
        <View style={s.grow}>
          <Label weight="bold">{cloud.name}</Label>
          {(cloud.badge==='creator' || cloud.badge==='crimson') &&
            <Label weight="heavy" size={13} style={{color:cloud.badge==='crimson'?'#ed4167':colors.ink}}>{cloud.badge.toUpperCase()}</Label>}
          {!!cloud.email && <Label muted size={14}>{cloud.email}</Label>}
        </View>
        <Button name={editing?'close':'pencil'} label={ru?'Изменить профиль':'Edit profile'} press={()=>{
          setDisplayName(cloud.name || '');
          setEditing(!editing);
        }}/>
      </View>
      {editing && <>
        <TextInput value={displayName} onChangeText={setDisplayName} maxLength={32} style={input}
          accessibilityLabel={ru?'Имя':'Display name'} />
        <Primary icon="checkmark" label={ru?'Сохранить имя':'Save name'} disabled={disabled || displayName.trim().length<2}
          press={async()=>{if(await cloud.update({username:displayName.trim()})) setEditing(false);}}/>
        <Primary icon="image-outline" label={ru?'Выбрать фото':'Choose photo'} disabled={disabled} press={async()=>{
          try {
            const result=await getDocumentAsync({type:'image/*',copyToCacheDirectory:false});
            if(!result.canceled) selectPhoto(result.assets[0].uri);
          } catch { Alert.alert(ru?'Не удалось открыть фото':'Could not open photo'); }
        }}/>
        {photo && <AvatarCrop uri={photo} close={()=>selectPhoto(undefined)}/>}
        {avatar && <Primary icon="trash-outline" disabled={disabled} label={ru?'Удалить фото':'Remove photo'}
          press={()=>Alert.alert(ru?'Удалить фото профиля?':'Remove profile photo?',undefined,[
            {text:ru?'Отмена':'Cancel',style:'cancel'},
            {text:ru?'Удалить':'Remove',style:'destructive',onPress:()=>{void cloud.update({removeAvatar:true});}}
          ])}/>}
      </>}
      <View style={[s.row,{gap:8}]}>
        <Icon name={cloud.connected?'cloud-done-outline':'cloud-offline-outline'} size={18}/>
        <Label muted size={14} style={s.grow}>{cloud.connected ? (ru?'Подключено':'Connected') :
          (ru?'Ожидание подключения':'Waiting for connection')}</Label>
      </View>
      <Label muted accessibilityLiveRegion="polite">
        {cloud.loading ? (ru ? 'Синхронизация…' : 'Syncing…') :
          cloud.pendingChanges ? (ru?'Изменения ожидают отправки':'Changes pending') :
          cloud.last ? (ru ? 'Обновлено в ' : 'Updated at ') + cloud.last :
          (ru ? 'Синхронизация плейлистов и избранного' : 'Playlist and likes sync')}
      </Label>
      <Primary icon="sync" disabled={disabled} label={ru ? 'Синхронизировать' : 'Sync now'} press={cloud.sync} />
      <Primary icon="log-out-outline" disabled={disabled} label={ru ? 'Выйти' : 'Sign out'} press={()=>{
        if(!cloud.pendingChanges) {void cloud.change();return;}
        Alert.alert(ru?'Изменения ещё не отправлены':'Changes haven’t synced yet',
          ru?'Можно отправить их перед выходом или оставить в профиле на этом устройстве.':
            'Sync before signing out or keep the changes in this profile on this device.',[
          {text:ru?'Отмена':'Cancel',style:'cancel'},
          {text:ru?'Оставить на устройстве':'Keep on device',onPress:()=>void cloud.change()},
          {text:ru?'Синхронизировать и выйти':'Sync and sign out',onPress:async()=>{if(await cloud.sync()) await cloud.change();}}
        ]);
      }} />
    </> : <>
      <Label muted>{ru ? 'Войдите с аккаунтом Otofy с ПК, чтобы синхронизировать плейлисты и избранное.' :
        'Sign in with your desktop Otofy account to sync playlists and likes.'}</Label>
      {register && <TextInput testID="cloud-name" style={input} placeholder={ru ? 'Имя' : 'Display name'}
        placeholderTextColor={colors.muted} maxLength={32} editable={!cloud.loading} value={name} onChangeText={setName} />}
      <TextInput testID="cloud-email" style={input} placeholder={ru ? 'Почта' : 'Email'}
        placeholderTextColor={colors.muted} value={email} onChangeText={setEmail} editable={!cloud.loading}
        keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" />
      <View style={s.row}>
        <TextInput testID="cloud-password" style={[input, s.grow]} placeholder={ru ? 'Пароль' : 'Password'}
          placeholderTextColor={colors.muted} maxLength={128} editable={!cloud.loading}
          secureTextEntry={!showPassword} autoComplete={register ? 'new-password' : 'current-password'}
          value={password} onChangeText={setPassword} />
        <Button name={showPassword ? 'eye-off-outline' : 'eye-outline'}
          label={showPassword ? (ru ? 'Скрыть пароль' : 'Hide password') : (ru ? 'Показать пароль' : 'Show password')}
          press={() => setShowPassword(value => !value)} />
      </View>
      {register && <TextInput testID="cloud-confirm" style={input} placeholder={ru ? 'Повторите пароль' : 'Confirm password'}
        placeholderTextColor={colors.muted} secureTextEntry={!showPassword} autoComplete="new-password"
        maxLength={128} editable={!cloud.loading} value={confirm} onChangeText={setConfirm} />}
      {passwordMismatch && <Label muted>{ru ? 'Пароли не совпадают.' : 'Passwords do not match.'}</Label>}
      {!!notice && <Label accessibilityLiveRegion="polite">{notice}</Label>}
      <Primary icon="log-in-outline" testID="cloud-submit"
        disabled={disabled || !email.trim() || !password || (register && (password.length < 6 || password !== confirm))}
        label={cloud.loading ? (ru ? 'Подключение…' : 'Connecting…') :
          register ? (ru ? 'Создать аккаунт' : 'Create account') : (ru ? 'Войти' : 'Sign in')}
        press={submit} />
      <Primary icon={register ? 'arrow-back' : 'person-add-outline'} testID="cloud-mode" disabled={cloud.loading}
        label={register ? (ru ? 'Ко входу' : 'Back to sign in') : (ru ? 'Регистрация' : 'Register')}
        press={() => {
          cloud.clearError();
          setRegister(value => !value);
          setConfirm('');
          setNotice('');
          setShowPassword(false);
        }} />
    </>}
    {!!cloud.error && <Label accessibilityLiveRegion="polite">{cloud.error}</Label>}
  </View>;
}
