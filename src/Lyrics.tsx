import { Reveal } from './Motion';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getDocumentAsync } from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { useOtofy, positionStore } from './context';
import { lrc, request } from './online';
import { chooseLyrics, currentLine, lyricLines, type Line, type LyricsResult } from './lyricModel';
import * as library from './library';
import { Art, Button, Icon, Label, s } from './ui';
import { Issue } from './transport';

function Verse({lines,full}:{lines:Line[];full:boolean}) {
  const {send,prefs,colors}=useOtofy();
  const current=useSyncExternalStore(positionStore.subscribe,()=>currentLine(lines,positionStore.get().position));
  const [manual,setManual]=useState(false);
  const scroll=useRef<React.ComponentRef<typeof ScrollView>>(null);
  const offsets=useRef<number[]>([]);
  const [layout,setLayout]=useState(0);
  const [height,setHeight]=useState(0);
  const timed=lines[0]?.at>=0;
  useEffect(()=>{
    if (full && !manual && current>=0 && height && layout) {
      scroll.current?.scrollTo({y:Math.max(0,(offsets.current[current] ?? 0)-height*.34),animated:!prefs.reducedMotion && current>0});
    }
  },[full,current,manual,height,layout,prefs.reducedMotion]);
  const start=full?0:Math.max(0,Math.min(current,lines.length-4));
  const content=(full?lines:lines.slice(start,start+4)).map(({at,text},n)=>{
    const i=n+start, active=timed && i===current;
    const label=<Label size={full?26:21} weight="heavy" style={{
      color:!timed || active ? colors.ink : colors.dark?'#d4d7e4':'#414d67',
      lineHeight:full?35:29,letterSpacing:full?-.8:-.55,
    }}>{text}</Label>;
    return <View key={i} onLayout={e=>{offsets.current[i]=e.nativeEvent.layout.y;}}>
      {timed ? <Pressable accessibilityRole="button" accessibilityState={{selected:active}} testID={'lyric-'+i}
        style={{minHeight:48,paddingVertical:full?10:5,justifyContent:'center',paddingLeft:active?13:0}}
        onPress={()=>{send('seek',at);setManual(false);}}>
        {active && <View style={{position:'absolute',left:0,top:11,bottom:11,width:4,borderRadius:2,backgroundColor:colors.ink}}/>}
        {active ? <Reveal offset={6} duration={260}>{label}</Reveal> : label}
      </Pressable> : <View style={{paddingVertical:6}}>{label}</View>}
    </View>;
  });
  if (!full) return <View>{content}</View>;
  return <View style={s.grow}>
    <ScrollView ref={scroll} showsVerticalScrollIndicator={false} onScrollBeginDrag={()=>setManual(true)}
      onContentSizeChange={(_,h)=>setLayout(h)} onLayout={e=>setHeight(e.nativeEvent.layout.height)} contentContainerStyle={{paddingBottom:96}}>
      {content}
    </ScrollView>
    {manual && timed && current>=0 && <Pressable accessibilityRole="button" onPress={()=>setManual(false)}
      style={[s.center,{backgroundColor:colors.primary,borderRadius:24,minHeight:48,paddingHorizontal:18,alignSelf:'center'}]}>
      <Label weight="bold" size={14} style={{color:colors.onPrimary}}>{prefs.language==='ru'?'К текущей строке':'Current line'}</Label>
    </Pressable>}
  </View>;
}

type Props={id:string;expanded:boolean;expand:(show:boolean)=>void;children:ReactNode};

export function Lyrics({id,expanded,expand,children}:Props) {
  const {songs,prefs,t,colors}=useOtofy();
  const song=songs[id], ru=prefs.language==='ru';
  const [body,replace]=useState(()=>library.localLyrics(id));
  const [result,set]=useState<{key:string;rows:Line[];error:boolean}>();
  const [search,showSearch]=useState(false);
  const [term,type]=useState('');
  const [query,lookup]=useState({text:'',attempt:0});
  const online=/^(YT:|SC:)/.test(id);
  const localOnly=!online && !query.attempt && !body;
  const title=song?.title,artist=song?.artist,duration=song?.duration;
  const key=JSON.stringify([title,artist,duration,query]);
  const matching=result?.key===key ? result : undefined;
  const localRows=useMemo(()=>body ? lyricLines(body,lrc) : [],[body]);
  const rows=body ? localRows : matching?.rows || [];
  const busy=!body && !localOnly && !!title && !matching;
  const error=!body && matching?.error;
  const heading=ru?'Текст песни':'Lyrics';
  const bg=colors.dark?'#262e48':'#dbe3ff';

  useEffect(()=>{
    if (body || localOnly || !title) return;
    const c=new AbortController();
    const timer=setTimeout(async()=>{
      try {
        const params=query.text?'q='+encodeURIComponent(query.text):
          'track_name='+encodeURIComponent(title)+'&artist_name='+encodeURIComponent(artist || '');
        const hits:LyricsResult[]=JSON.parse(await request('https://lrclib.net/api/search?'+params,c.signal));
        const text=chooseLyrics(hits,duration || positionStore.get().duration);
        if (!c.signal.aborted) set({key,rows:lyricLines(text,lrc),error:false});
      } catch {
        if (!c.signal.aborted) set({key,rows:[],error:true});
      }
    },280);
    return ()=>{clearTimeout(timer);c.abort();};
  },[key,body,localOnly,title,artist,duration,query]);

  async function pick() {
    const target=library.db;
    try {
      const result=await getDocumentAsync({type:'*/*',copyToCacheDirectory:true});
      if (result.canceled) return;
      const asset=result.assets[0],file=new File(asset.uri);
      try {
        if (!/\.(lrc|txt)$/i.test(asset.name) || file.size>262144) throw Error();
        const text=await file.text();
        if (!lyricLines(text,lrc).length || target!==library.db) throw Error();
        library.replaceLyrics(id,text);
        replace(text);
        showSearch(false);
      } finally {if (file.uri.startsWith(Paths.cache.uri.replace(/\/$/,'')+'/') && file.exists) file.delete();}
    } catch {Alert.alert(heading,ru?'Выберите текстовый файл UTF-8 в формате LRC или TXT до 256 КБ.':'Choose a UTF-8 LRC or TXT file up to 256 KB.');}
  }
  function submit() {
    const text=term.trim();
    if (!text) return;
    showSearch(false);
    lookup({text,attempt:query.attempt+1});
  }
  const empty=busy?<ActivityIndicator style={{marginVertical:16}} color={colors.ink}/>:
    <Pressable accessibilityRole="button" style={[s.row,{minHeight:56,gap:12}]}
      onPress={()=>error?lookup({...query,attempt:query.attempt+1}):expand(true)}>
      <Label style={s.grow} size={15}>{error?t.retry:localOnly?(ru?'Найти текст или выбрать файл':'Find lyrics or select file'):
        (ru?'Текст не найден. Попробовать другой запрос':'No lyrics found. Try another search')}</Label>
      <Icon name={error?'refresh':'search'} size={20}/>
    </Pressable>;
  const source=body?t.local:'LRCLIB';

  return <>
    <View style={{marginTop:10,borderRadius:18,backgroundColor:bg,overflow:'hidden'}}>
      {!!song?.cover && <Image source={{uri:song.cover}} blurRadius={55} style={[StyleSheet.absoluteFill,{opacity:colors.dark ? .22 : .16}]}/>}
      <View style={{paddingHorizontal:18,paddingTop:6,paddingBottom:16}}>
        <Pressable accessibilityRole="button" testID="lyrics-expand" onPress={()=>expand(true)} style={[s.space,{minHeight:52,gap:10}]}>
          <Label weight="heavy" size={18} style={s.grow}>{heading}</Label>
          <View style={[s.center,{height:32,width:32,borderRadius:16,backgroundColor:colors.dark?'#0004':'#fff9'}]}>
            <Icon name="expand" size={17}/>
          </View>
        </Pressable>
        {rows.length && !busy?<Verse lines={rows} full={false}/>:empty}
        <Label size={12} weight="bold" style={{marginTop:10}}>{source}</Label>
      </View>
    </View>
    <Modal visible={expanded} animationType={prefs.reducedMotion?'none':'slide'} onRequestClose={()=>expand(false)}>
      <SafeAreaView style={{flex:1,backgroundColor:bg}}>
        {!!song?.cover && <Image source={{uri:song.cover}} blurRadius={60}
          style={[StyleSheet.absoluteFill,{opacity:colors.dark ? .19 : .13}]}/>}
        <View style={[s.content,{flex:1,paddingHorizontal:20,paddingBottom:12}]}>
          <View style={[s.row,{gap:10,minHeight:68,marginLeft:-12}]}>
            <Button testID="lyrics-close" name="chevron-down" label={t.back} press={()=>expand(false)}/>
            <Art id={id} size={40}/>
            <View style={s.grow}><Label weight="heavy" numberOfLines={1}>{title}</Label>
              <Label size={13} numberOfLines={1}>{artist || t.unknown}</Label></View>
            <Button name="document-attach-outline" label={ru?'Выбрать LRC или TXT':'Choose LRC or TXT'} press={pick}/>
          </View>
          <View style={s.space}>
            <Label weight="bold" size={13} style={s.grow}>{source}</Label>
            {body?<Button name="trash-outline" label={t.remove} press={()=>Alert.alert(t.remove,heading,[
              {text:t.cancel},{text:t.remove,onPress:()=>{library.replaceLyrics(id);replace(undefined);}}
            ])}/>:<Button name="search" label={t.search} press={()=>{type([artist,title].filter(Boolean).join(' '));showSearch(!search);}}/>}
          </View>
          {search && !body && <View style={[s.row,{paddingLeft:14,borderRadius:14,backgroundColor:colors.raised}]}>
            <TextInput value={term} onChangeText={type} onSubmitEditing={submit} returnKeyType="search" autoFocus
              accessibilityLabel={t.search} maxLength={256} style={{color:colors.ink,minHeight:48,flex:1}}/>
            <Button name="arrow-forward" label={t.search} press={submit}/>
          </View>}
          <Issue/>
          {rows.length && !busy ? <Verse lines={rows} full/> : <View style={[s.grow,s.center]}>
            {busy?<ActivityIndicator color={colors.ink}/>:<>
              <Label weight="heavy" size={20}>{error?t.failure:localOnly?heading:t.noResults}</Label>
              <Pressable accessibilityRole="button" style={[s.row,{minHeight:48,gap:8}]}
                onPress={()=>lookup({...query,attempt:query.attempt+1})}>
                <Icon name="search" size={19}/><Label>{error?t.retry:ru?'Поиск в LRCLIB':'Search LRCLIB'}</Label>
              </Pressable>
              <Pressable accessibilityRole="button" style={[s.row,{minHeight:48,gap:8}]} onPress={pick}>
                <Icon name="document-text-outline" size={19}/><Label>{ru?'Выбрать LRC или TXT':'Choose LRC or TXT'}</Label>
              </Pressable>
            </>}
          </View>}
          {children}
        </View>
      </SafeAreaView>
    </Modal>
  </>;
}
