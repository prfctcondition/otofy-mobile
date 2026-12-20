import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, Pressable, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import { useOtofy } from './context';
import { useWave } from './OnlinePanel';
import { searchSource } from './catalogs';
import { type Hit, rank } from './online';
import { durationLabel, rotate } from './mosaic';
import { Art, Button, Icon, Label, Mosaic, Pill, Primary, SquareButton, s } from './ui';

const mixes = {
  weekly:['Discover Weekly','New music picked for you','Новая музыка для вас'],
  daily:['Daily Mix 01','Indie, electronic and more','Инди, электроника и др.'],
  hyperpop:['Hyperpop','Maximal beats, digital emotions and pop in overdrive.','Мощные биты, цифровые эмоции и поп на пределе.'],
  sugar:['Sugar Rush','Hyperpop anthems and cuts','Гимны и находки гиперпопа'],
  glitch:['Glitch Pop','Digitally warped pop & rap','Поп и рэп с глитч-эффектами'],
  night:['Night Drive','After dark, on the road','Ночная музыка в дорогу'],
};
type Mix = keyof typeof mixes;
type Open = (key:string)=>void;
export function isMix(key:string):key is Mix {return Object.hasOwn(mixes,key);}
const contentWidth = (width:number)=>Math.min(width,620)-32;

function Tune({close,artists}:{close:()=>void;artists:string[]}) {
  const {prefs,setPrefs,t,colors} = useOtofy();
  const [value,set] = useState(artists.join(', '));
  const ru = prefs.language==='ru';
  function save(text:string) {
    const waveArtists = Array.from(new Set(text.split(',').map(a=>a.trim()).filter(Boolean))).slice(0,4);
    setPrefs(p=>({...p,waveArtists}));
    close();
  }
  return <Modal transparent statusBarTranslucent animationType={prefs.reducedMotion?'none':'fade'} onRequestClose={close}>
    <View style={[s.grow,s.center,{backgroundColor:'#0009',paddingHorizontal:16}]}>
      <ScrollView keyboardShouldPersistTaps="handled" style={{flexGrow:0,width:'100%',maxWidth:460,borderRadius:24,backgroundColor:colors.sheet}}
        contentContainerStyle={{padding:18,gap:12}}>
        <View style={s.space}><Label size={25} weight="heavy">{t.wave}</Label>
          <Button name="close" label={t.close} press={close}/></View>
        <Label muted>{ru?'До четырёх исполнителей через запятую':'Enter up to four artists, separated by commas'}</Label>
        <TextInput value={value} onChangeText={set} multiline maxLength={220} placeholder={t.artists} placeholderTextColor={colors.muted}
          style={{padding:14,minHeight:72,fontSize:16,color:colors.ink,backgroundColor:colors.raised,borderRadius:14}}/>
        <Primary label={t.save} icon="checkmark" press={()=>save(value)}/>
        <Pressable onPress={()=>save('')} accessibilityRole="button" style={[s.center,{minHeight:48}]}>
          <Label>{ru?'По избранному и истории':'Use likes and history'}</Label>
        </Pressable>
      </ScrollView>
    </View>
  </Modal>;
}

function Hero() {
  const {t,colors,prefs,ready,songs} = useOtofy();
  const {ids,busy,start,artists} = useWave();
  const [tuning,tune] = useState(false);
  const {width,fontScale} = useWindowDimensions();
  const ru = prefs.language==='ru';
  const compact = width<380 || fontScale>1.06;
  const size = Math.floor((contentWidth(width)-20)*.50);
  const covers = useMemo(()=>{
    const unique = new Set<string>();
    for (const artist of artists) {
      const match = ids.find(id=>songs[id]?.artist===artist && songs[id]?.cover);
      if (match) unique.add(songs[match].cover);
    }
    return [...unique];
  },[artists,ids,songs]);
  const actions = <View style={[compact?s.space:s.row,{flexWrap:'wrap'}]}>
    <Pill label={busy?t.cancel:t.listen} press={()=>start()} testID="wave-play" disabled={!ready} icon={busy?'close':'play'}/>
    <View style={[s.row,{minWidth:compact?146:'100%',columnGap:compact?8:0,justifyContent:'space-between',flexWrap:'wrap'}]}>
      <Pressable accessibilityRole="button" onPress={()=>tune(true)} style={[s.row,{gap:4,minHeight:48}]}>
        <Icon name="options-outline" size={17}/><Label size={ru?12:13}>{ru?'Настроить':'Tune'}</Label>
      </Pressable>
      <View style={{height:18,width:1,backgroundColor:colors.muted}}/>
      <Pressable accessibilityRole="button" onPress={()=>start(true)} style={[s.row,{gap:4,minHeight:48}]}>
        <Icon name="repeat-outline" size={18}/><Label size={ru?12:13}>{ru?'Ремикс':'Remix'}</Label>
      </Pressable>
    </View>
  </View>;
  return <View style={{backgroundColor:colors.dark?'#09090a':'#fffffff2',
    backgroundImage:colors.dark?'linear-gradient(120deg, #121214, #0a0a0c, #050507)':undefined,
    borderColor:colors.dark?'#ffffff66':'#ffffff',borderWidth:1.5,borderRadius:14,paddingHorizontal:10,paddingVertical:7,
    marginHorizontal:-2,marginBottom:4,boxShadow:colors.dark?undefined:'0px 7px 20px #1423470c'}}>
    <View style={[s.row,{gap:12}]}>
      <View style={[s.grow,{alignSelf:'stretch',justifyContent:'space-between',paddingLeft:2}]}>
        <Label weight="heavy" size={ru?26:30} style={{lineHeight:34}} adjustsFontSizeToFit minimumFontScale={.78} numberOfLines={compact?2:1}>{t.wave}</Label>
        <Label muted size={13} style={{lineHeight:17,marginTop:3}}>{compact ? (ru?'Микс из любимых песен':'A mix of your favorite songs') : t.waveText}</Label>
        {!compact && actions}
      </View>
      <Mosaic kind="wave" size={size} covers={covers}/>
    </View>
    {compact && actions}
    {tuning && <Tune artists={artists} close={()=>tune(false)}/>}
  </View>;
}

function Pair({keys,open}:{keys:[Mix,Mix];open:Open}) {
  const {prefs} = useOtofy();
  const {width} = useWindowDimensions();
  const size = Math.floor((contentWidth(width)-12)/2);
  return <View style={[s.row,{alignItems:'flex-start',gap:12}]}>
    {keys.map(key=><Pressable key={key} accessibilityRole="button" onPress={()=>open(key)} testID={'mix-'+key}
      style={({pressed})=>({width:size,opacity:pressed ? .7 : 1})}>
      <Mosaic kind={key} size={size} tile/>
      <Label weight="heavy" size={16} style={{marginTop:4}}>{mixes[key][0]}</Label>
      <Label size={12} muted>{mixes[key][prefs.language==='ru'?2:1]}</Label>
    </Pressable>)}
  </View>;
}

export function Shelves({open}:{open:Open}) {
  const {t} = useOtofy();
  return <>
    <Label weight="heavy" size={24} style={{marginTop:16,marginBottom:10}}>{t.genres}</Label>
    <Pair keys={['hyperpop','night']} open={open}/>
  </>;
}

export function Home({open}:{open:Open}) {
  const {t,liked,edit,setMenu,pick,ready} = useOtofy();
  return <>
    <Hero/>
    {(['liked','history'] as const).map(key=><Pressable accessibilityRole="button" key={key} onPress={()=>open(key)}
      testID={'collection-'+key} style={[s.row,{minHeight:48,paddingHorizontal:6,gap:20}]}>
      <Icon name={key==='liked'?'heart-outline':'time-outline'} size={24}/>
      <View style={s.grow}>
        <Label size={18} weight="heavy">{t[key]}</Label>
        <Label size={13} muted>{key==='liked'?t.songCount(liked.length):t.recent}</Label>
      </View>
      <Icon name="chevron-forward" size={18}/>
    </Pressable>)}
    <Label size={25} weight="heavy" style={{marginTop:4,marginBottom:6}}>{t.forYou}</Label>
    <Pair keys={['weekly','daily']} open={open}/>
    <Shelves open={open}/>
    <View style={[s.space,{marginTop:20}]}>
      <Label size={22} weight="heavy">{t.local}</Label>
      <Button name="add" label={t.files} press={pick}/>
    </View>
    <View style={s.row}>
      {(['dawn','dusk'] as const).map((id,i)=><Pressable key={id} disabled={!ready} testID={'track-'+id}
        accessibilityRole="button" style={[s.row,s.grow,{gap:10,minHeight:64}]} onLongPress={()=>setMenu(id)}
        onPress={()=>edit('set',i,['dawn','dusk'])}>
        <Art id={id} size={48}/><Label weight="bold">{i?'Dusk':'Dawn'}</Label>
      </Pressable>)}
    </View>
    <View style={s.space}>
      <Button name="list" label={t.queue} press={()=>setMenu('queue')}/>
      <Pressable onPress={()=>open('songs')} accessibilityRole="button" style={[s.row,{minHeight:48,gap:6}]}>
        <Label>{t.songs}</Label><Icon name="chevron-forward" size={17}/>
      </Pressable>
    </View>
  </>;
}

export function CollectionHero({name,count,duration,play,mix,download,disabled,children}:{
  name:string;count:number;duration:number;play:()=>void;mix:()=>void;download:()=>void;disabled:boolean;
  children:(size:number)=>React.ReactNode;
}) {
  const {t,prefs} = useOtofy();
  const {width} = useWindowDimensions();
  return <View style={[s.center,{marginBottom:10}]}>
    {children(Math.min(240,Math.round(width*.625)))}
    <Label size={34} weight="heavy" style={{textAlign:'center',marginTop:10}}>{name}</Label>
    <Label muted size={14} style={{marginTop:4,marginBottom:9}}>{t.songCount(count)}  ·  {durationLabel(duration,prefs.language==='ru')}</Label>
    <View style={[s.row,s.center,{gap:12,flexWrap:'wrap'}]}>
      <Pill label={t.play} press={play} wide disabled={disabled}/>
      <SquareButton name="shuffle" label={t.shuffle} press={mix} disabled={disabled}/>
      <SquareButton name="download-outline" label={t.downloads} press={download}/>
    </View>
  </View>;
}

const queries = {
  hyperpop:['Charli XCX Unlock It','100 gecs money machine','SOPHIE','A. G. Cook'],
  sugar:['Charli XCX','Hannah Diamond','Slayyyter'],
  glitch:['100 gecs','Dorian Electra','underscores'],
  night:['Mr.Kitty After Dark','Beach House Space Song','Petit Biscuit Sunset Lover'],
};

export function Discover({kind,open,back}:{kind:Mix;open:Open;back:()=>void}) {
  const {prefs,setPrefs,t,songs,history,liked,playOnline,remember,setMenu,colors,ready} = useOtofy();
  const [tracks,setTracks] = useState<Hit[]>([]);
  const [attempt,retry] = useState(0);
  const [loading,setLoading] = useState(true);
  const {width,fontScale} = useWindowDimensions();
  const compact = width<360 || fontScale>1.1;
  const ru = prefs.language==='ru';
  const [name,english,russian] = mixes[kind];
  const genre = kind==='hyperpop';
  const [seeds] = useState(()=>{
    if (kind!=='weekly' && kind!=='daily') return queries[kind];
    const favorites = [...new Set([...(prefs.waveArtists||[]),...[...liked,...history].map(id=>songs[id]?.artist).filter(a=>a && a!=='Otofy')])];
    const day = Math.floor(Date.now()/86400000);
    const period=kind==='daily'?day:Math.floor(day/7);
    const defaults=['The xx','Flume','Charli XCX','ODESZA','Beach House'];
    return [...new Set([...rotate(favorites,period),...rotate(defaults,period)])].slice(0,3);
  });
  useEffect(()=>{
    const c=new AbortController();
    async function load() {
      setLoading(true);
      const groups=await Promise.all(seeds.map(async q=>{
        const hits=await searchSource('YT',q,c.signal).catch(()=>[]);
        return rank(q,hits,false).filter(r=>r.id).slice(0,6);
      }));
      if(c.signal.aborted) return;
      const seen=new Set<string>();
      const ordered=Array.from({length:6},(_,i)=>groups.map(group=>group[i])).flat();
      setTracks(ordered.filter(r=>{
        if (!r?.id || seen.has(r.id)) return false;
        seen.add(r.id); return true;
      }));
      setLoading(false);
    }
    void load();
    return ()=>c.abort();
  },[attempt,seeds]);
  function shuffled() {
    const queue=[...tracks];
    for(let i=queue.length-1;i>0;i--) {
      const j=Math.floor(Math.random()*(i+1));
      [queue[i],queue[j]]=[queue[j],queue[i]];
    }
    playOnline(queue);
  }
  function menu(rows:Hit[],single=false) {
    try {
      const {ids}=remember(rows);
      setMenu(single?ids[0]:{ids,create:true});
    } catch {Alert.alert(t.storage);}
  }
  const disabled=!ready||!tracks.length;
  const size=Math.round(contentWidth(width)*.45);
  return <ScrollView contentContainerStyle={s.content}>
    <View style={[s.space,{minHeight:genre?52:48,marginHorizontal:-10}]}>
      <Button name="arrow-back" label={t.back} press={back}/>
      {genre ? <Button name={prefs.pinnedGenre?'bookmark':'bookmark-outline'} label={prefs.pinnedGenre?t.unpin:t.pin}
        press={()=>setPrefs(p=>({...p,pinnedGenre:!p.pinnedGenre}))}/> :
        <Button name="ellipsis-horizontal" disabled={!tracks.length} label={t.more} press={()=>menu(tracks)}/>}
    </View>
    {genre ? <>
      <View style={{flexDirection:compact?'column-reverse':'row',alignItems:compact?'center':'stretch',gap:10}}>
        <View style={{flex:compact?undefined:1,justifyContent:'space-between',gap:6}}>
          <Label size={34} weight="heavy" numberOfLines={1} adjustsFontSizeToFit>{name}</Label>
          <Label muted size={14} style={{flexGrow:1}}>{ru?russian:english}</Label>
          <View style={[s.row,{gap:8,flexWrap:'wrap'}]}>
            <Pill label={ru?'Волна':'Play Wave'} press={()=>playOnline(tracks)} disabled={disabled}/>
            <SquareButton name="shuffle" label={t.shuffle} press={shuffled} disabled={disabled}/>
          </View>
        </View>
        <Mosaic kind="hyperpop" size={size}/>
      </View>
      <Label size={23} weight="heavy" style={{marginTop:10,marginBottom:8}}>{ru?'Подборки':'Curated playlists'}</Label>
      <Pair keys={['sugar','glitch']} open={open}/>
      <Label size={24} weight="heavy" style={{marginTop:9,marginBottom:2}}>{ru?'Популярные треки':'Top tracks'}</Label>
    </> : <CollectionHero name={name} count={tracks.length} duration={tracks.reduce((n,r)=>n+(r.duration||0),0)}
      play={()=>playOnline(tracks)} mix={shuffled} disabled={disabled}
      download={()=>Alert.alert(t.downloads,ru?'Для треков YouTube Music загрузка недоступна.':'YouTube Music tracks are streaming only.')}>
      {size=><Mosaic kind={kind} size={size}/>}
    </CollectionHero>}
    {loading?<ActivityIndicator color={colors.ink}/>:!tracks.length?<Primary label={t.retry} icon="refresh" press={()=>retry(n=>n+1)}/>:
      tracks.map((track,index)=><View key={track.id} style={[s.row,{minHeight:64}]}>
        <Pressable accessibilityRole="button" disabled={!ready} style={[s.grow,s.row,{gap:12,minHeight:64}]} onPress={()=>playOnline(tracks,index)}>
          {track.cover?<Image source={{uri:track.cover}} style={{width:48,height:48,borderRadius:6}}/>:<Icon name="musical-notes"/>}
          <View style={s.grow}><Label weight="bold" numberOfLines={1}>{track.title}</Label>
            <Label muted size={13} numberOfLines={1}>{track.artist}</Label></View>
        </Pressable>
        <Button name="ellipsis-horizontal" label={t.more+', '+track.title} press={()=>menu([track],true)}/>
      </View>)}
  </ScrollView>;
}
