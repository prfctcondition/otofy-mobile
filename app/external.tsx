import {getDocumentAsync} from 'expo-document-picker';
import {useLocalSearchParams,router} from 'expo-router';
import {useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,TextInput,View,ScrollView} from 'react-native';
import player from '../modules/otofy-player';
import {Panel,Choice} from '../src/Panel';
import {Label,Primary,s} from '../src/ui';
import {useOtofy} from '../src/context';
import {searchPage,searchSource} from '../src/catalogs';
import {describe,link,rank,type Hit} from '../src/online';
import {playlistUrl,reconcile,spotifyExport,uniqueHits,type Seed} from '../src/external';
import * as library from '../src/library';
import type {Cursor} from '../src/pages';

type Linked={url:string;playlistId:number;snapshot:string};
type Match={seed:Seed;options:Hit[];selected?:Hit};
export default function External(){
  const {t,colors,lists,songs,refresh,cloud}=useOtofy();
  const {url=''}=useLocalSearchParams<{url?:string}>();
  const [target]=useState(library.db);
  const [text,input]=useState(url);
  const [name,rename]=useState('');
  const [files,show]=useState<ReturnType<typeof spotifyExport>>([]);
  const [matches,setMatches]=useState<Match[]>([]);
  const [reviewed,freeze]=useState('');
  const [remote,setRemote]=useState<Hit[]>([]);
  const [key,setKey]=useState('');
  const [progress,set]=useState('');
  const ref=useRef<AbortController|null>(null);
  useEffect(()=>()=>ref.current?.abort(),[]);
  const links=library.db.getAllSync<Linked>('SELECT * FROM externalLists');
  const previous=links.find(row=>row.url===key);
  const local=lists.find(l=>l.id===previous?.playlistId);
  const selected=key?remote:matches.flatMap(m=>m.selected?[m.selected]:[]);
  const ids=selected.map(r=>r.id!);
  const current=local?.items.map(i=>i.trackId)??[];
  const diff=reconcile(previous?JSON.parse(previous.snapshot):[],current,ids);
  function reset(){
    ref.current?.abort();ref.current=null;set('');setMatches([]);setRemote([]);setKey('');show([]);
  }
  async function run(task:(signal:AbortSignal)=>Promise<void>){
    reset();
    const c=ref.current=new AbortController();
    set(t.search);
    try{await task(c.signal);}catch{if(!c.signal.aborted)Alert.alert(t.external,t.noResults);}
    finally{if(ref.current===c){set('');ref.current=null;}}
  }
  async function match(tracks:Seed[],signal:AbortSignal){
    const rows:Match[]=[];
    for(const seed of tracks){
      if(signal.aborted)return;
      set((rows.length+1)+' / '+tracks.length);
      const query=(seed.artist+' - '+seed.title).replace(/^ - /,'');
      const hits=await Promise.all((['YT','SC'] as const).map(src=>searchSource(src,query,signal).catch(()=>[])));
      if(signal.aborted)return;
      const options=uniqueHits(rank(query,hits.flat(),false)).slice(0,4);
      const exact=options.filter(h=>h.title.toLowerCase()===seed.title.toLowerCase()&&h.artist.toLowerCase()===seed.artist.toLowerCase());
      rows.push({seed,options,selected:exact.length===1?exact[0]:undefined});
      setMatches([...rows]);
    }
  }
  function inspect(value:string){
    input(value);
    void run(async signal=>{
      const hit=link(value.trim());
      if(!hit)throw Error();
      if(hit.source==='Spotify' && /\/track\/[a-zA-Z0-9]+/.test(hit.url)){
        const info=await describe(hit,signal);
        if(signal.aborted)return;
        rename(info.title);
        return match([{title:info.title,artist:info.artist===hit.artist?'':info.artist}],signal);
      }
      const canonical=playlistUrl(value.trim());
      if(!canonical || (hit.source!=='YT' && hit.source!=='SC'))throw Error();
      let cursor:Cursor|undefined;
      const rows:Hit[]=[];
      let pages=0;
      do{
        if(++pages>40)throw Error();
        const page=await searchPage(hit.source,canonical,signal,false,cursor,true);
        if(!page.rows.length)throw Error();
        rows.push(...page.rows);
        cursor=page.next;
      }while(cursor&&!signal.aborted);
      if(signal.aborted)return;
      const valid=uniqueHits(rows);
      if(!valid.length)throw Error();
      const old=links.find(l=>l.url===canonical);
      rename(lists.find(l=>l.id===old?.playlistId)?.name||canonical.split(/[=/]/).pop()||hit.source);
      const list=lists.find(l=>l.id===old?.playlistId);
      freeze(JSON.stringify([old?.snapshot,list?.items.map(i=>i.trackId)]));
      setRemote(valid);setKey(canonical);
    });
  }
  function save(remove:boolean){
    if(target!==library.db || !name.trim() || !ids.length)return;
    if(key && reviewed!==JSON.stringify([previous?.snapshot,local?.items.map(i=>i.trackId)])){Alert.alert(t.retry);reset();return;}
    try{
      const merged=key?(remove?diff.merged:[...current,...diff.added]):ids;
      const existing=local??(!key?lists.find(l=>l.name===name.trim()&&JSON.stringify(l.items.map(i=>i.trackId))===JSON.stringify(ids)):undefined);
      if(!key&&existing){Alert.alert(t.already);return;}
      library.saveExternal(selected,merged,name.trim(),local,key,previous?.snapshot);
      refresh();cloud.dirty();router.back();
    }catch{Alert.alert(t.storage);}
  }
  const style={minHeight:54,padding:12,borderRadius:14,backgroundColor:colors.raised,color:colors.ink,fontSize:16};
  return <Panel title={t.external}>
    <Label muted>{t.sourceHint}</Label>
    <TextInput value={text} testID="external-url" accessibilityLabel="URL" placeholder="https://…" autoCapitalize="none"
      placeholderTextColor={colors.muted} style={style} onChangeText={v=>{reset();input(v);}}/>
    <Primary label={t.review} icon="search" disabled={!text.trim()||!!progress} press={()=>inspect(text)}/>
    <Primary label="Spotify · JSON" icon="folder-open-outline" disabled={!!progress} press={()=>run(async signal=>{
      const result=await getDocumentAsync({type:'*/*',copyToCacheDirectory:false});
      if(result.canceled||signal.aborted)return;
      const items=spotifyExport(await player.readTransfer(result.assets[0].uri));
      if(!items.length)throw Error();
      if(!signal.aborted)show(items);
    })}/>
    {files.map((p,i)=><Choice key={i} title={p.name+' · '+p.tracks.length} active={false}
      press={()=>{rename(p.name);void run(signal=>match(p.tracks,signal));}}/>)}
    {!!progress && <View style={s.space}><ActivityIndicator/><Label>{progress}</Label><Choice title={t.cancel} active={false} press={reset}/></View>}
    {!matches.length&&!key&&!progress&&links.map(row=><Choice key={row.url} active={false}
      title={'↻ '+lists.find(l=>l.id===row.playlistId)?.name} press={()=>inspect(row.url)}/>)}
    {(!!key||!!matches.length)&&<>
      <TextInput style={style} value={name} onChangeText={rename} editable={!local} maxLength={128} accessibilityLabel={t.playlistName}/>
      {matches.map((m,i)=><View key={i} style={{gap:6}}>
        <Label weight="bold">{m.seed.artist} · {m.seed.title}</Label>
        {[...m.options,undefined].map(option=><Choice key={option?.id||'-'} active={option===m.selected}
          title={option?option.source+' · '+option.artist+' — '+option.title:t.skip}
          press={()=>!progress&&setMatches(old=>old.map((r,j)=>i===j?{...r,selected:option}:r))}/>)}
      </View>)}
      {!!key&&<>
        <Label weight="heavy">+ {diff.added.length}   − {diff.removed.length}   {t.omitted} · {diff.hidden.length}</Label>
        {diff.conflict&&<Label muted>{t.conflict}</Label>}
        <ScrollView nestedScrollEnabled style={{maxHeight:320}}>
          {diff.removed.map((id,i)=><Label key={i}>− {songs[id]?.title}</Label>)}
          {remote.map(r=><Label key={r.id}>{diff.added.includes(r.id!)?'+ ':diff.hidden.includes(r.id!)?'× ':''}{r.artist} — {r.title}</Label>)}
        </ScrollView>
      </>}
      <Primary icon="save-outline" disabled={!ids.length||!!progress||!name.trim()} label={t.apply+' · '+ids.length} press={()=>save(true)}/>
      {!!diff.removed.length&&<Choice title={t.keep} active={false} press={()=>save(false)}/>}
      <Choice title={t.cancel} active={false} press={reset}/>
    </>}
  </Panel>;
}
