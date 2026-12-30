import {useEffect,useState} from 'react';
import {AppState,ScrollView,View,Switch} from 'react-native';
import player from '../modules/otofy-player';
import {useOtofy} from '../src/context';
import {presets} from '../src/catalogData';
import {Panel,Choice} from '../src/Panel';
import {Button,GlassCard,Label,s} from '../src/ui';

export default function AudioSettings(){
  const {prefs,setPrefs,t,colors,status}=useOtofy();
  const sound=prefs.sound??{bands:presets[0].bands,mono:false,normalize:false,fade:1};
  const change=(patch:Partial<typeof sound>)=>setPrefs(p=>({...p,sound:{...sound,...patch}}));
  const [levels,set]=useState<number[]>([]);
  useEffect(()=>{
    let live=true;
    const timer=setInterval(()=>{
      if(AppState.currentState!=='active') return;
      player.spectrum(true).then(next=>{if(live)set(next);}).catch(()=>{});
    },140);
    const sub=AppState.addEventListener('change',state=>{if(state!=='active')void player.spectrum(false);});
    return ()=>{live=false;clearInterval(timer);sub.remove();void player.spectrum(false);};
  },[]);
  const adjust=(label:string,value:number,low:number,high:number,update:(value:number)=>void,unit:string)=>
    <View style={s.row} key={label}>
      <Label size={15} style={s.grow}>{label}</Label>
      <Button name="remove" label={label+' −'} disabled={value<=low} press={()=>update(Math.max(low,value-1))}/>
      <Label weight="mono" size={13} style={{minWidth:72,textAlign:'center'}}>{value}{unit}</Label>
      <Button name="add" label={label+' +'} disabled={value>=high} press={()=>update(Math.min(high,value+1))}/>
    </View>;
  return <Panel title={t.sound}>
    <GlassCard style={{padding:14,gap:4}}>
      {(['mono','normalize'] as const).map(key=><View style={[s.row,{minHeight:48}]} key={key}>
        <Label weight="bold" style={s.grow}>{t[key]}</Label>
        <Switch accessibilityLabel={t[key]} value={sound[key]} onValueChange={v=>change({[key]:v})}/>
      </View>)}
      {adjust(t.fade,sound.fade,0,12,fade=>change({fade}),' s')}
    </GlassCard>
    <GlassCard style={{padding:14,gap:12}}>
      <Label weight="heavy" size={19}>{t.eq}</Label>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>
        {presets.map(p=><Choice key={p.name} title={p.name} active={p.bands.every((v,i)=>sound.bands[i]===v)}
          press={()=>change({bands:p.bands})}/>)}
      </ScrollView>
      {!prefs.reducedMotion && <View style={{height:72,flexDirection:'row',alignItems:'flex-end',gap:6,paddingTop:6}}>
        {sound.bands.map((_,i)=><View key={i} style={{flex:1,borderRadius:6,backgroundColor:colors.ink,
          height:status?.playing?Math.max(3,Math.min(72,Math.sqrt(levels[i]||0)*100)):3}}/>)}
      </View>}
      <View style={{gap:2}}>
        {['32','64','125','250','500','1k','2k','4k','8k','16k'].map((hz,i)=>
          adjust(hz+' Hz',sound.bands[i],-12,12,v=>change({bands:sound.bands.map((old,j)=>j===i?v:old)}),' dB'))}
      </View>
    </GlassCard>
  </Panel>;
}
