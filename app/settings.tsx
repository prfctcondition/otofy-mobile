import Constants from 'expo-constants';
import { languages,languageNames } from '../src/locales';
import { router } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Alert, Image, Linking, Pressable, ScrollView, StyleSheet, Switch, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import player from '../modules/otofy-player';
import { Issue } from '../src/transport';
import { useOtofy } from '../src/context';
import { themes } from '../src/model';
import { Background, Button, Icon, Label, s, type Glyph } from '../src/ui';

function Group({title,children}:{title:string;children:ReactNode}) {
  const {colors}=useOtofy();
  return <View style={{marginTop:20,gap:8}}>
    <Label weight="heavy" size={13} muted style={{letterSpacing:0.8,textTransform:'uppercase',paddingHorizontal:4}} accessibilityRole="header">{title}</Label>
    <View style={{borderRadius:20,backgroundColor:colors.panel,borderWidth:1,borderColor:colors.border,paddingHorizontal:14,paddingVertical:4}}>{children}</View>
  </View>;
}

function Row({icon,label,onPress,hint,disabled,testID}:{testID?:string;icon:Glyph;label:string;onPress:()=>void;hint?:string;disabled?:boolean}) {
  const {colors}=useOtofy();
  return <Pressable testID={testID} accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={({pressed})=>[s.row,styles.row,{opacity:pressed||disabled ? .5 : 1}]}>
    <Icon name={icon} size={21}/><View style={s.grow}>
      <Label weight="bold" size={15}>{label}</Label>
      {!!hint && <Label muted size={13}>{hint}</Label>}
    </View><Icon name="chevron-forward" color={colors.muted} size={17}/>
  </Pressable>;
}

const GITHUB_REPO_URL = 'https://github.com/prfctcondition/otofy-mobile/';
const GITHUB_RELEASES_API = 'https://api.github.com/repos/prfctcondition/otofy-mobile/releases/latest';

function isNewerVersion(remote: string, current: string): boolean {
  const parse = (v: string) =>
    v
      .replace(/^v/i, '')
      .split('-')[0]
      .split('.')
      .map(n => parseInt(n, 10) || 0);
  const r = parse(remote);
  const c = parse(current);
  const len = Math.max(r.length, c.length);
  for (let i = 0; i < len; i++) {
    const rv = r[i] ?? 0;
    const cv = c[i] ?? 0;
    if (rv > cv) return true;
    if (rv < cv) return false;
  }
  return false;
}

export default function Settings() {
  const { t, prefs, setPrefs, switchTheme, colors, songs, pick, busy, cloud, lanConnect } = useOtofy();
  const ru=prefs.language==='ru';
  const appVersion = Constants.nativeAppVersion || Constants.expoConfig?.version || '0.2.5';
  const [cache,setCache]=useState<number>();
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<{ version: string; url: string; notes: string } | null>(null);
  useEffect(()=>{player.listeningCache(false).then(setCache).catch(()=>{});},[]);

  async function checkUpdates(silent = false) {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    try {
      const res = await fetch(GITHUB_RELEASES_API, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (res.status === 404) {
        setAvailableUpdate(null);
        if (!silent) {
          Alert.alert(
            ru ? 'Обновления' : 'Updates',
            ru ? `У вас установлена актуальная версия Otofy (v${appVersion}).` : `You are on the latest version of Otofy (v${appVersion}).`
          );
        }
        return;
      }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = (await res.json()) as {
        tag_name?: string;
        html_url?: string;
        body?: string;
        assets?: { name?: string; browser_download_url?: string }[];
      };
      const latestTag = (data.tag_name || '').trim();
      const apkAsset = data.assets?.find(a => /\.apk$/i.test(a.name || '') && a.browser_download_url);
      const downloadUrl = apkAsset?.browser_download_url || data.html_url || GITHUB_REPO_URL;
      if (latestTag && isNewerVersion(latestTag, appVersion)) {
        const cleanTag = latestTag.replace(/^v/i, '');
        const notes = (data.body || '').trim().slice(0, 320);
        setAvailableUpdate({ version: cleanTag, url: downloadUrl, notes });
        if (!silent) {
          Alert.alert(
            ru ? `Доступно обновление v${cleanTag}` : `Update v${cleanTag} available`,
            notes || (ru ? 'Вышла новая версия Otofy для Android.' : 'A new version of Otofy for Android is available.'),
            [
              { text: t.cancel, style: 'cancel' },
              {
                text: ru ? 'Скачать APK' : 'Download APK',
                onPress: () => void Linking.openURL(downloadUrl),
              },
            ]
          );
        }
      } else {
        setAvailableUpdate(null);
        if (!silent) {
          Alert.alert(
            ru ? 'Обновления' : 'Updates',
            ru ? `У вас установлена последняя версия Otofy (v${appVersion}).` : `You are on the latest version of Otofy (v${appVersion}).`
          );
        }
      }
    } catch {
      if (!silent) {
        Alert.alert(
          ru ? 'Ошибка проверки' : 'Update check failed',
          ru ? 'Не удалось проверить обновления. Проверьте подключение к интернету.' : 'Could not check for updates. Check your internet connection.'
        );
      }
    } finally {
      setCheckingUpdate(false);
    }
  }

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const res = await fetch(GITHUB_RELEASES_API, {
          headers: { Accept: 'application/vnd.github+json' },
        });
        if (!res.ok || !active) return;
        const data = (await res.json()) as {
          tag_name?: string;
          html_url?: string;
          body?: string;
          assets?: { name?: string; browser_download_url?: string }[];
        };
        const latestTag = (data.tag_name || '').trim();
        const apkAsset = data.assets?.find(a => /\.apk$/i.test(a.name || '') && a.browser_download_url);
        const downloadUrl = apkAsset?.browser_download_url || data.html_url || GITHUB_REPO_URL;
        if (active && latestTag && isNewerVersion(latestTag, appVersion)) {
          setAvailableUpdate({
            version: latestTag.replace(/^v/i, ''),
            url: downloadUrl,
            notes: (data.body || '').trim().slice(0, 320),
          });
        }
      } catch {
        /* silent background check */
      }
    })();
    return () => {
      active = false;
    };
  }, [appVersion]);
  const cacheLabel=ru?'Кэш треков':'Track cache';
  function clearCache(){
    Alert.alert(cacheLabel,ru?'Очистить кэш прослушивания? Скачанные вручную треки останутся.':
      'Clear the listening cache? Manual downloads will be kept.',[
      {text:t.cancel,style:'cancel'},
      {text:ru?'Очистить':'Clear',style:'destructive',onPress:()=>{
        player.listeningCache(true).then(setCache).catch(()=>Alert.alert(t.failed,t.storage));
      }}
    ]);
  }
  const {width,fontScale}=useWindowDimensions();
  const stacked=width/fontScale<335;
  const accent=colors.ink;
  const tint=colors.dark?'rgba(255,255,255,0.10)':'rgba(20,35,71,0.08)';
  const usage=useMemo(()=>Object.values(songs).reduce((n,item)=>n+item.bytes,0),[songs]);
  const status=cloud.pendingChanges?(ru?'Есть несохранённые изменения':'Changes pending'):
    cloud.connected?(ru?'Подключено':'Connected'):(ru?'Ожидание сети':'Waiting for network');
  return <View style={s.grow}>
    <Background/>
    <SafeAreaView style={s.grow}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[s.content,{paddingHorizontal:18}]}>
        <View style={[s.row,{marginLeft:-12,minHeight:68,gap:4}]}>
          <Button name="chevron-back" label={t.back} press={()=>router.back()}/>
          <Label size={28} weight="heavy" style={s.grow} accessibilityRole="header">{t.settings}</Label>
        </View>
        <Issue/>
        <Pressable accessibilityRole="button" testID="cloud-settings" onPress={()=>router.navigate('/account')}
          style={({pressed})=>[s.row,{gap:14,borderRadius:22,padding:18,opacity:pressed ? .78 : 1,
            borderWidth:1,borderColor:colors.border,
            backgroundColor:colors.dark?'#0e0e0e':'#1c3061'}]}>
          {cloud.avatarUrl?.startsWith('https://')?<Image source={{uri:cloud.avatarUrl}} style={styles.avatar}/>:
            <View style={[s.center,styles.avatar,{backgroundColor:'#ffffff24'}]}><Icon name="cloud-outline" color="white" size={28}/></View>}
          <View style={[s.grow,{gap:4}]}>
            <Label weight="heavy" size={19} style={{color:'#fff'}} numberOfLines={2}>{cloud.name || 'Otofy Cloud'}</Label>
            <Label size={13} style={{color:'#e4ecff'}}>{cloud.profile?status:ru?'Войти и синхронизировать музыку':'Sign in to sync your library'}</Label>
          </View>
          <Icon name="chevron-forward" size={20} color="white"/>
        </Pressable>

        <Group title={ru?'Оформление':'Appearance'}>
          <View style={{flexDirection:stacked?'column':'row',gap:6,paddingVertical:10}}>
            {themes.map(theme=>{
              const checked=prefs.theme===theme;
              const backgroundColor=theme==='dark'?'#000000':'#eef2f7';
              const ink=theme==='dark'?'#ffffff':'#142347';
              return <Pressable key={theme} testID={'theme-'+theme} accessibilityRole="radio" accessibilityLabel={t[theme]}
                accessibilityState={{checked}} onPress={e=>switchTheme(theme,{x:e.nativeEvent.pageX,y:e.nativeEvent.pageY})}
                style={[stacked?s.row:s.center,{padding:6,flex:stacked?undefined:1,gap:8,minHeight:54,
                  borderRadius:14,backgroundColor:checked?tint:'transparent'}]}>
                <View importantForAccessibility="no-hide-descendants" style={{width:stacked?52:'100%',height:stacked?36:54,overflow:'hidden',
                  borderRadius:9,borderWidth:1,borderColor:checked?accent:colors.rail,backgroundColor,padding:7,gap:5}}>
                  <View style={{width:18,height:stacked?9:19,backgroundColor:'#788dde',borderRadius:4}}/>
                  <View style={{width:'80%',height:3,backgroundColor:ink,borderRadius:2}}/>
                  {!stacked && <View style={{width:'48%',height:3,backgroundColor:ink,opacity:.45,borderRadius:2}}/>}
                  {theme==='system' && <View style={{position:'absolute',right:0,width:'50%',height:60,backgroundColor:'#1a223a'}}/>}
                  {checked && !stacked && <View style={[s.center,{position:'absolute',top:5,right:5,borderRadius:12,backgroundColor:colors.primary,width:19,height:19}]}>
                    <Icon name="checkmark" size={14} color={colors.onPrimary}/></View>}
                </View>
                <Label size={13} weight="bold" style={{color:checked?accent:colors.ink,flex:stacked?1:undefined}}>{t[theme]}</Label>
                {stacked && checked && <Icon name="checkmark" color={accent}/>}
              </Pressable>;
            })}
          </View>
          <View style={[s.row,styles.row,{borderTopWidth:StyleSheet.hairlineWidth,borderColor:colors.rail}]}>
            <Icon name="sparkles-outline" size={21}/><Label size={15} style={s.grow} weight="bold">{t.motion}</Label>
            <Switch style={{minHeight:48}} accessibilityLabel={t.motion} value={prefs.reducedMotion} trackColor={{true:'#5872cd'}}
              onValueChange={reducedMotion=>setPrefs(p=>({...p,reducedMotion}))}/>
          </View>
        </Group>
        <Group title={t.language}>
          <View style={{gap:6,paddingVertical:8,flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between'}}>
            {languages.map(language=>{
              const checked=prefs.language===language;
              return <Pressable key={language} testID={'language-'+language} accessibilityRole="radio" accessibilityState={{checked}}
                onPress={()=>setPrefs(p=>({...p,language}))} style={[s.row,s.center,{backgroundColor:checked?tint:'transparent',
                  width:'48.5%',paddingHorizontal:10,minHeight:44,gap:6,borderRadius:12}]}>
                {checked && <Icon name="checkmark" size={16} color={accent}/>}
                <Label weight="bold" size={14} numberOfLines={1} style={{color:checked?accent:colors.ink}}>{languageNames[language]}</Label>
              </Pressable>;
            })}
          </View>
        </Group>
        <Group title={t.library}>
          <Row
            testID="lan-connect"
            icon="wifi"
            label={ru ? 'Otofy Connect (ПК ↔ Телефон)' : 'Otofy Connect (PC ↔ Phone)'}
            hint={
              lanConnect.connected && lanConnect.saved
                ? (ru ? 'Подключено: ' : 'Connected: ') + lanConnect.saved.serverName
                : lanConnect.saved
                  ? (ru ? 'Ожидание: ' : 'Waiting: ') + lanConnect.saved.serverName
                  : ru
                    ? 'Управление музыкой по Wi-Fi и передача звука'
                    : 'Wi-Fi remote control & seamless handoff'
            }
            onPress={() => router.navigate('/connect')}
          />
          <Row testID="sound" icon="options-outline" label={t.sound} onPress={()=>router.navigate('/sound')}/>
          <Row icon="stats-chart-outline" label={t.stats} onPress={()=>router.navigate('/stats')}/>
          <Row icon="sync-outline" label={t.external} onPress={()=>router.navigate('/external')}/>
          <Row icon="folder-open-outline" label={ru?'Импорт с устройства':'Import from device'} disabled={busy}
            hint={t.songCount(Object.keys(songs).length)+' · '+(usage/1048576).toFixed(1)+' MB'} onPress={pick}/>
          <Row testID="track-cache" icon="layers-outline" label={cacheLabel} onPress={clearCache}
            hint={(cache===undefined?'…':(cache/1048576).toFixed(1))+(ru?' из 512 МиБ · Очистить':' of 512 MiB · Clear')}/>
          <Row icon="swap-horizontal" label={t.transfer} onPress={()=>router.navigate('/transfer')}/>
          <Row icon="pulse-outline" label={ru?'Сетевой отчёт':'Network report'} onPress={()=>
            Alert.alert(ru?'Буферизация и трафик приложения':'Buffering and app traffic',
              player.networkReport() || (ru?'Запустите трек из сети':'Play an online track'))}/>
          <Row icon="sparkles-outline" label={ru?'Мастер настройки (Онбординг)':'Setup Wizard (Onboarding)'} onPress={()=>{
            setPrefs(p=>({...p,welcome:true}));
            router.replace('/');
          }}/>
          <Row
            testID="check-updates"
            icon="cloud-download-outline"
            label={ru ? 'Проверить обновления' : 'Check for updates'}
            disabled={checkingUpdate}
            hint={
              checkingUpdate
                ? ru ? 'Проверка GitHub…' : 'Checking GitHub…'
                : availableUpdate
                  ? ru ? `Доступна новая версия v${availableUpdate.version}` : `New version v${availableUpdate.version} available`
                  : ru ? `Текущая версия v${appVersion}` : `Current version v${appVersion}`
            }
            onPress={() => void checkUpdates(false)}
          />
        </Group>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="Otofy GitHub"
          onPress={() => void Linking.openURL(GITHUB_REPO_URL)}
          style={({ pressed }) => [s.center, s.row, { gap: 8, marginTop: 24, paddingVertical: 8, opacity: pressed ? 0.6 : 1 }]}
        >
          <Image source={require('../assets/otofy.png')} style={{width:24,height:24}}/>
          <Label muted size={13} weight="bold">Otofy · {appVersion}</Label>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  </View>;
}
const styles=StyleSheet.create({
  row:{minHeight:60,paddingVertical:6,gap:12},
  avatar:{height:54,width:54,borderRadius:18},
});
