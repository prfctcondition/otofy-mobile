import {useEffect,useMemo,useState} from 'react';
import {ActivityIndicator,Alert,Image,Pressable,ScrollView,TextInput,View} from 'react-native';
import {genres} from './catalogData';
import {useOtofy} from './context';
import {searchPage} from './catalogs';
import {rotate} from './mosaic';
import {type Hit,rank,waveTracks} from './online';
import {uniqueHits} from './external';
import {Button,Heading,Icon,Label,Primary,s} from './ui';
import {Choice} from './Panel';

const moods=[
  ['Trending','popular songs this week','new music charts'],
  ['Focus','instrumental study beats','ambient piano'],
  ['Energy','workout dance','drum and bass workout'],
  ['Chill','chillout lounge','lofi chill'],
  ['Late Night','night drive synthwave','dream pop']
];
const daily=['Indie pop','Electronic','Alternative rock','Hip hop','Dance'];
type Open=(id:string)=>void;
export function MoreMixes({open}:{open:Open}){
  const {t,colors,prefs}=useOtofy();
  return <>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:10,paddingVertical:14}}>
      {daily.map((label,i)=>i===0?null:<Pressable key={label} accessibilityRole="button" onPress={()=>open('daily:'+i)}
        style={{backgroundColor:['#37319c','#036659','#952b4c','#61409c','#954109'][i],width:156,padding:14,borderRadius:16,gap:6}}>
        <Icon name="disc-outline" color="white" size={32}/><Label weight="heavy" style={{color:'white'}}>Daily Mix 0{i+1}</Label>
        <Label size={13} style={{color:'white'}}>{label}</Label>
      </Pressable>)}
    </ScrollView>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>
      {moods.map(([label],i)=><Choice title={label} key={label} active={false} press={()=>open('mood:'+i)}/>)}
    </ScrollView>
    <Pressable testID="genres" accessibilityRole="button" onPress={()=>open('genres')}
      style={[s.row,{backgroundColor:colors.raised,padding:16,marginTop:12,gap:12,borderRadius:16}]}>
      <Icon name="grid-outline"/><Label weight="heavy" style={s.grow}>{t.genres} · {genres.length}</Label><Icon name="chevron-forward"/>
    </Pressable>
    {genres.filter(g=>prefs.pins?.includes(g.id)).map(g=><Choice key={g.id} title={g.name} active={false} press={()=>open('genre:'+g.id)}/>)}
  </>;
}

export function Genres({open,back}:{open:Open;back:()=>void}){
  const {colors,t}=useOtofy();
  const [query,find]=useState('');
  const [category,choose]=useState('');
  return <ScrollView contentContainerStyle={[s.content,{gap:12}]} keyboardShouldPersistTaps="handled">
    <View style={s.row}><Button name="arrow-back" label={t.back} press={back}/><Heading>{t.genres}</Heading></View>
    <TextInput testID="genre-filter" style={{backgroundColor:colors.raised,color:colors.ink,minHeight:52,borderRadius:14,padding:12}}
      placeholder={t.search} placeholderTextColor={colors.muted} value={query} onChangeText={find}/>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>
      {['',...new Set(genres.map(g=>g.category))].map(c=><Choice key={c} title={c||t.all} active={category===c} press={()=>choose(c)}/>)}
    </ScrollView>
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:10}}>
      {genres.filter(g=>(!category||g.category===category)&&[g.name,...g.tags].join(' ').toLowerCase().includes(query.trim().toLowerCase())).map(g=>
        <Pressable accessibilityRole="button" key={g.id} onPress={()=>open('genre:'+g.id)} style={{width:'48%',minHeight:110,padding:14,borderRadius:16,
          justifyContent:'space-between',gap:12,backgroundColor:'#15152d',backgroundImage:'linear-gradient(130deg,'+g.accentColor+'99,#15152d)'}}>
          <Label weight="heavy" size={17} style={{color:'white'}}>{g.name}</Label>
          <Label size={12} style={{color:'#ffffffde'}}>{g.tags.slice(0,2).join(' · ')}</Label>
        </Pressable>)}
    </View>
  </ScrollView>;
}

export function Scene({id,back}:{id:string;back:()=>void}){
  const {t,songs,prefs,setPrefs,history,liked,playOnline,remember,setMenu,ready,colors}=useOtofy();
  const [kind,part]=id.split(':');
  const g=genres.find(g=>g.id===part);
  const title=g?.name??(kind==='daily'?'Daily Mix 0'+(Number(part)+1):moods[Number(part)][0]);
  const [attempt,retry]=useState(0);
  const [source,filter]=useState('');
  const [rows,show]=useState<Hit[]>([]);
  const [loading,set]=useState(true);
  const [seed]=useState(()=>[...new Set([...(prefs.waveArtists||[]),...[...liked,...history].map(k=>songs[k]?.artist).filter(Boolean)])]);
  const [day]=useState(()=>Math.floor(Date.now()/86400000));
  const queries=useMemo(()=>{
    if(g)return g.searchQueries;
    if(kind==='mood')return moods[Number(part)].slice(1);
    return [...rotate(seed,day+Number(part)*2+attempt).slice(0,2),daily[Number(part)]];
  },[attempt,g,kind,part,seed,day]);
  useEffect(()=>{
    const c=new AbortController();
    const tasks=queries.flatMap(q=>(['YT','SC'] as const).map(async provider=>{
      const page=await searchPage(provider,q,c.signal,false,undefined,attempt>0).catch(()=>null);
      return rank(q,page?.rows||[],false).slice(0,10);
    }));
    Promise.all(tasks).then(groups=>{
      if(c.signal.aborted)return;
      show(uniqueHits(rotate(Array.from({length:10},(_,i)=>groups.flatMap(r=>r.slice(i,i+1))).flat(),attempt)));
      set(false);
    });
    return ()=>c.abort();
  },[queries,attempt]);
  const tracks=rows.filter(r=>!source||r.source===source);
  const pins=prefs.pins||[];
  const pinned=!!g&&pins.includes(g.id);
  const disabled=!ready||!tracks.length;
  function save(list:Hit[],single=false){
    try{const {ids}=remember(list);setMenu(single?ids[0]:{ids,create:true});}catch{Alert.alert(t.storage);}
  }
  return <ScrollView contentContainerStyle={[s.content,{gap:12}]}>
    <View style={s.row}>
      <Button name="arrow-back" label={t.back} press={back}/><View style={s.grow}/>
      {g&&<Button name={pinned?'bookmark':'bookmark-outline'} label={pinned?t.unpin:t.pin}
        press={()=>setPrefs(p=>({...p,pins:pinned?pins.filter(k=>k!==g.id):[...pins,g.id]}))}/>}
      <Button name="refresh" label={t.retry} press={()=>{show([]);set(true);retry(n=>n+1);}}/>
      <Button name="add" label={t.add} disabled={disabled} press={()=>save(tracks)}/>
    </View>
    <View style={[s.row,{gap:12}]}>
      <View style={s.grow}><Label size={27} weight="heavy">{title}</Label>
        <Label size={13} muted>{g?g.tags.join(' · '):queries.join(' · ')}</Label></View>
      <View style={{width:112,height:112,borderRadius:14,overflow:'hidden',backgroundColor:g?.accentColor||colors.raised,flexWrap:'wrap',flexDirection:'row'}}>
        {rows.filter(r=>r.cover).slice(0,4).map(r=><Image key={r.id} source={{uri:r.cover}} style={{width:56,height:56}}/>)}
      </View>
    </View>
    <ScrollView horizontal contentContainerStyle={{gap:8}}>
      {['','YT','SC'].map(x=><Choice key={x} title={x||t.all} active={x===source} press={()=>filter(x)}/>)}
    </ScrollView>
    <View style={[s.row,{gap:6,flexWrap:'wrap'}]}>
      <Primary icon="play" label={t.play} press={()=>playOnline(tracks)} disabled={disabled}/>
      <Button name="shuffle" label={t.shuffle} disabled={disabled} press={()=>{
        const mix=[...tracks];for(let i=mix.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[mix[i],mix[j]]=[mix[j],mix[i]];}
        playOnline(mix);
      }}/>
      <Primary icon="radio-outline" label={t.wave} disabled={disabled}
        press={()=>playOnline(waveTracks([tracks.filter((_,i)=>i%4!==1)],tracks.filter((_,i)=>i%4===1)))}/>
    </View>
    {loading?<ActivityIndicator color={colors.ink}/>:!tracks.length?<Label>{t.noResults}</Label>:null}
    {tracks.map((r,i)=><View key={r.id} style={s.row}>
      <Pressable accessibilityRole="button" onPress={()=>playOnline(tracks,i)} style={[s.row,s.grow,{minHeight:62,gap:12}]}>
        {r.cover&&<Image source={{uri:r.cover}} style={{width:46,height:46,borderRadius:8}}/>}
        <View style={s.grow}><Label weight="bold" numberOfLines={1}>{r.title}</Label><Label muted size={13} numberOfLines={1}>{r.source} · {r.artist}</Label></View>
      </Pressable>
      <Button name="ellipsis-horizontal" label={t.more} press={()=>save([r],true)}/>
    </View>)}
  </ScrollView>;
}
