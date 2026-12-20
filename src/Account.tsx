import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { useOtofy } from './context';
import { Heading, Label, Primary } from './ui';

export function Account() {
  const {cloud,colors,prefs,busy,ready,job,t} = useOtofy();
  const [email,setEmail] = useState('');
  const [password,setPassword] = useState('');
  const ru = prefs.language==='ru';
  const disabled = cloud.loading || !ready || busy || !!job;
  const input = {color:colors.ink,backgroundColor:colors.raised,borderRadius:12,paddingHorizontal:14,minHeight:52};
  return <>
    <Heading>Otofy Cloud</Heading>
    <View style={{gap:10}}>
      {cloud.name ? <>
        <Label weight="bold">{cloud.name}</Label>
        <Label muted>{cloud.last ? (ru?'Синхронизация · ':'Synced · ')+cloud.last :
          (ru?'Избранное и плейлисты':'Likes and playlists')}</Label>
        <Primary icon="sync" disabled={disabled} label={cloud.loading?'…':ru?'Синхронизировать':'Sync now'} press={cloud.sync}/>
        <Primary icon="log-out-outline" disabled={disabled} label={ru?'Выйти в гостевой профиль':'Return to guest'}
          press={()=>cloud.change()}/>
      </> : <>
        <Label muted>{ru?'Войдите с аккаунтом Otofy с ПК. Гостевая библиотека останется на устройстве отдельно.':'Sign in with your desktop Otofy account. Your guest library stays separate.'}</Label>
        <TextInput style={input} placeholder="Email" placeholderTextColor={colors.muted} value={email} onChangeText={setEmail}
          keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email"/>
        <TextInput style={input} placeholder={ru?'Пароль':'Password'} placeholderTextColor={colors.muted}
          secureTextEntry autoComplete="current-password" value={password} onChangeText={setPassword}/>
        <Primary icon="log-in-outline" disabled={disabled || !email.trim() || !password}
          label={cloud.loading?'…':ru?'Войти':'Sign in'} press={()=>{void cloud.change(email,password);setEmail('');setPassword('');}}/>
      </>}
      {!!cloud.error && <Label accessibilityLiveRegion="polite">{cloud.error} · {t.retry}</Label>}
    </View>
  </>;
}
