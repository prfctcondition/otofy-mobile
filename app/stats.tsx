import {useState,useEffect,useMemo} from 'react';
import {Alert,Pressable,ScrollView,View} from 'react-native';
import {router} from 'expo-router';
import player from '../modules/otofy-player';
import {useOtofy} from '../src/context';
import * as library from '../src/library';
import {summarize,type Listening} from '../src/stats';
import {Panel,Choice} from '../src/Panel';
import {Heading,Label,Primary,s} from '../src/ui';

function Bars({data}:{data:[string,number][]}){
  const {colors}=useOtofy();
  const max=data.reduce((m,r)=>Math.max(m,r[1]),1);
  return <ScrollView horizontal showsHorizontalScrollIndicator={false}>
    {data.map(([label,ms])=><View key={label} accessible accessibilityLabel={label+' · '+Math.round(ms/1000)+' s'}
      style={{width:label.length>5?62:34,alignItems:'center',justifyContent:'flex-end',height:116,gap:6}}>
      <View style={{height:Math.max(2,ms/max*78),width:18,borderRadius:6,backgroundColor:ms?colors.primary:colors.rail}}/>
      <Label size={11} muted>{label.slice(-5)}</Label>
    </View>)}
  </ScrollView>;
}
export default function Stats(){
  const {songs,t,edit}=useOtofy();
  const [period,choose]=useState(7);
  const [asOf,refresh]=useState(()=>Date.now());
  const [artist,select]=useState('');
  useEffect(()=>{
    const target=library.db;
    player.flushTime().then(()=>target===library.db?library.collect():undefined)
      .then(()=>refresh(Date.now())).catch(()=>Alert.alert(t.storage));
  },[t]);
  const data=useMemo(()=>{
    const date=new Date(asOf);
    date.setHours(0,0,0,0);
    date.setDate(date.getDate()-period+1);
    const rows=library.db.getAllSync<Listening>('SELECT trackId,time,ms FROM listening WHERE time>=?',period?date.getTime():0);
    return summarize(rows.filter(r=>!artist||songs[r.trackId]?.artist===artist),id=>songs[id]?.artist||'');
  },[period,songs,asOf,artist]);
  return <Panel title={t.stats}>
    <ScrollView horizontal contentContainerStyle={{gap:6}}>
      {[7,30,365,0].map((n,i)=><Choice key={n} title={[t.week,t.month,t.year,t.all][i]} active={period===n} press={()=>choose(n)}/>)}
    </ScrollView>
    {!!artist && <Choice title={artist+' ×'} active press={()=>select('')}/>}
    <Label weight="heavy" size={34}>{Math.floor(data.total/3600000)} h {Math.floor(data.total/60000)%60} min {Math.floor(data.total/1000)%60} s</Label>
    <Label>{t.plays} · {data.plays}   {t.peak} · {data.total?data.peak+':00':'—'}</Label>
    {!!data.days.length && <><Heading>{t.days}</Heading><Bars data={data.days}/>
      <Heading>{t.hours}</Heading><Bars data={data.hours.map((ms,i)=>[String(i),ms])}/></>}
    <Heading>{t.songs}</Heading>
    {data.tracks.map(([id,n])=><Pressable accessibilityRole="button" key={id} style={[s.space,{minHeight:52}]}
      onPress={()=>{if(songs[id]?.uri){edit('set',0,[id]);router.navigate('/player');}else Alert.alert(t.unavailable);}}>
      <Label style={s.grow}>{songs[id]?.title||t.unavailable}</Label><Label muted>{n}</Label>
    </Pressable>)}
    <Heading>{t.artists}</Heading>
    {data.artists.map(([name,n])=><Pressable accessibilityRole="button" key={name} style={[s.space,{minHeight:52}]} onPress={()=>select(name)}>
      <Label style={s.grow}>{name}</Label><Label muted>{n}</Label>
    </Pressable>)}
    <Primary label={t.clearStats} icon="trash-outline" press={()=>Alert.alert(t.clearStats+'?',undefined,[
      {text:t.cancel},{text:t.delete,style:'destructive',onPress:()=>{try{library.db.runSync('DELETE FROM listening');refresh(Date.now());}catch{Alert.alert(t.storage);}}}
    ])}/>
  </Panel>;
}
