import Constants from 'expo-constants';
import { languages,languageNames } from '../src/locales';
import { router } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Alert, Image, Pressable, ScrollView, StyleSheet, Switch, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import player from '../modules/otofy-player';
import { Issue } from '../src/transport';
import { useOtofy } from '../src/context';
import { themes } from '../src/model';
import { Background, Button, Icon, Label, s, type Glyph } from '../src/ui';

function Group({title,children}:{title:string;children:ReactNode}) {
  const {colors}=useOtofy();
  return <View style={{marginTop:22,gap:10}}>
    <Label weight="heavy" size={18} accessibilityRole="header">{title}</Label>
    <View style={{borderRadius:20,backgroundColor:colors.raised,paddingHorizontal:14,paddingVertical:4}}>{children}</View>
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

export default function Settings() {
  const { t, prefs, setPrefs, colors, songs, pick, busy, cloud } = useOtofy();
  const ru=prefs.language==='ru';
  const [cache,setCache]=useState<number>();
  useEffect(()=>{player.listeningCache(false).then(setCache).catch(()=>{});},[]);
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
  const accent=colors.dark?'#b9c9ff':'#2445ae';
  const tint=colors.dark?'#24315a':'#e0e9ff';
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
            backgroundImage:colors.dark?'linear-gradient(115deg, #25335e, #18213c)':'linear-gradient(115deg, #243e84, #172b57)'}]}>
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
              const backgroundColor=theme==='dark'?'#171a25':'#eef2ff';
              const ink=theme==='dark'?'#fff':'#233461';
              return <Pressable key={theme} testID={'theme-'+theme} accessibilityRole="radio" accessibilityLabel={t[theme]}
                accessibilityState={{checked}} onPress={()=>setPrefs(p=>({...p,theme}))}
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
          <View style={[{gap:6,paddingVertical:6,flexDirection:'row',flexWrap:'wrap'}]}>
            {languages.map(language=>{
              const checked=prefs.language===language;
              return <Pressable key={language} testID={'language-'+language} accessibilityRole="radio" accessibilityState={{checked}}
                onPress={()=>setPrefs(p=>({...p,language}))} style={[s.row,s.center,{backgroundColor:checked?tint:'transparent',
                  flexGrow:1,paddingHorizontal:10,minHeight:48,gap:6,borderRadius:14}]}>
                {checked && <Icon name="checkmark" size={17} color={accent}/>}
                <Label weight="bold" size={15} style={{color:checked?accent:colors.ink}}>{languageNames[language]}</Label>
              </Pressable>;
            })}
          </View>
        </Group>
        <Group title={t.library}>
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
        </Group>
        <View style={[s.center,s.row,{gap:8,marginTop:24}]}>
          <Image source={require('../assets/otofy.png')} style={{width:24,height:24}}/>
          <Label muted size={13} weight="bold">Otofy {Constants.expoConfig?.android?.package?.split('.').pop()} · {Constants.nativeAppVersion} ({Constants.nativeBuildVersion})</Label>
        </View>
      </ScrollView>
    </SafeAreaView>
  </View>;
}
const styles=StyleSheet.create({
  row:{minHeight:60,paddingVertical:6,gap:12},
  avatar:{height:54,width:54,borderRadius:18},
});
