import { router } from 'expo-router';
import player from '../modules/otofy-player';
import { Alert, Pressable, ScrollView, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Issue } from '../src/transport';
import { useOtofy } from '../src/context';
import { themes } from '../src/model';
import { Background, Button, Heading, Icon, Primary, Label, s } from '../src/ui';

export default function Settings() {
  const { t, prefs, setPrefs, colors, songs, pick, busy, cloud } = useOtofy();
  const panel = { backgroundColor: colors.panel, borderRadius: 16, padding: 8 };
  return <View style={s.grow}>
    <Background />
    <SafeAreaView style={s.grow}>
      <ScrollView contentContainerStyle={s.content}>
        <View style={s.row}>
          <Button name="arrow-back" label={t.back} press={() => router.back()} />
          <Label size={26} weight="heavy" style={s.grow}>{t.settings}</Label>
        </View>
        <Issue />
        <View style={[panel, { marginTop: 10 }]}>
          <Primary icon="cloud-outline" testID="cloud-settings" label={prefs.language === 'ru' ?
            'Аккаунт и синхронизация' : 'Account & Cloud Sync'} press={() => router.navigate('/account')} />
          {!!cloud.name && <Label muted style={{ padding: 8 }}>{cloud.name}</Label>}
        </View>
        <Heading>{t.theme}</Heading>
        <View style={panel}>
          {themes.map(theme => (
            <Pressable key={theme} testID={'theme-' + theme} accessibilityRole="radio"
              accessibilityState={{ checked: prefs.theme === theme }}
              style={[s.row, { minHeight: 54, gap: 14, paddingHorizontal: 10 }]}
              onPress={() => setPrefs(p => ({ ...p, theme }))}>
              <Icon name={theme === 'system' ? 'phone-portrait-outline' : theme === 'light' ? 'sunny-outline' : 'moon-outline'} />
              <Label style={s.grow}>{t[theme]}</Label>
              {prefs.theme === theme && <Icon name="checkmark-circle" />}
            </Pressable>
          ))}
        </View>
        <Heading>{t.language}</Heading>
        <View style={panel}>
          {(['ru', 'en'] as const).map(language => (
            <Pressable key={language} testID={'language-' + language} accessibilityRole="radio"
              accessibilityState={{ checked: prefs.language === language }}
              style={[s.space, { minHeight: 54, paddingHorizontal: 10 }]}
              onPress={() => setPrefs(p => ({ ...p, language }))}>
              <Label>{language === 'ru' ? 'Русский' : 'English'}</Label>
              {prefs.language === language && <Icon name="checkmark-circle" />}
            </Pressable>
          ))}
        </View>
        <View style={[s.row, panel, { minHeight: 64, paddingHorizontal: 18, marginVertical: 22 }]}>
          <Label style={s.grow}>{t.motion}</Label>
          <Switch accessibilityLabel={t.motion} value={prefs.reducedMotion}
            onValueChange={reducedMotion => setPrefs(p => ({ ...p, reducedMotion }))} />
        </View>
        <Primary label={t.transfer} icon="swap-horizontal" press={() => router.navigate('/transfer')} />
        <Primary icon="pulse-outline" label={prefs.language==='ru'?'Сетевой отчёт':'Network report'} press={()=>{
          const ru = prefs.language==='ru';
          Alert.alert(ru?'Буферизация и трафик приложения':'Buffering and app traffic',
            player.networkReport() || (ru?'Запустите трек из сети':'Play an online track'));
        }}/>
        <Heading>{t.space}</Heading>
        <Label muted style={{ marginBottom: 16 }}>{t.songCount(Object.keys(songs).length)} · {(Object.values(songs).reduce((n, item) => n + item.bytes, 0) / 1048576).toFixed(1)} MB</Label>
        <Primary label={t.files} icon="folder-open-outline" press={pick} disabled={busy} />
        <Label muted style={{ marginTop: 16 }} size={13}>{t.release} · 0.2.0</Label>
      </ScrollView>
    </SafeAreaView>
  </View>;
}
