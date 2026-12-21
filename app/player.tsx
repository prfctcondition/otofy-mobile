import { Reveal } from '../src/Motion';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Share, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOtofy } from '../src/context';
import { Lyrics } from '../src/Lyrics';
import { DownloadStatus, useWave } from '../src/OnlinePanel';
import { DownloadTrack, Issue, Like, Progress } from '../src/transport';
import { Art, Button, Icon, Label, s } from '../src/ui';

function PlayerArt({id,cover,size}:{id:string;cover?:string;size:number}) {
  const {prefs}=useOtofy();
  const [unavailable,fail]=useState(false);
  const large=cover && /^https:\/\/(?:lh[0-9]+|yt[0-9]+)\.googleusercontent\.com\//i.test(cover)
    ? cover.replace(/=w\d+-h\d+(?=-|$)/,'=w720-h720') : cover;
  return <View style={[styles.art,{width:size,height:size,overflow:'hidden'}]}>
    <Art id={id} size={size}/>
    {large && large!==cover && !unavailable && <Image source={{uri:large}} style={StyleSheet.absoluteFill}
      onError={()=>fail(true)} fadeDuration={prefs.reducedMotion?0:160}/>}
  </View>;
}

function Controls({small=false}:{small?:boolean}) {
  const { status, t, colors, toggle, send, ready, edit, queue } = useOtofy();
  if (!status) return null;
  const size=small?54:68;
  const active=colors.dark?'#ff7793':'#b11649';
  return <View style={s.space}>
    <Pressable style={s.icon} accessibilityRole="button" accessibilityLabel={t.shuffle}
      accessibilityState={{selected:status.shuffle}} onPress={()=>edit('shuffle')}>
      <Icon name="shuffle" size={25} color={status.shuffle?active:colors.muted}/>
      {status.shuffle && <View style={[styles.dot,{backgroundColor:active}]}/>}
    </Pressable>
    <Button name="play-skip-back" size={31} label={t.previous} press={()=>send('previous')} disabled={!ready}/>
    <Pressable testID="player-toggle" accessibilityLabel={status.playing?t.pause:t.play} accessibilityRole="button"
      accessibilityState={{disabled:!ready,busy:status.buffering}} disabled={!ready} onPress={toggle}
      style={({pressed})=>[s.center,{backgroundColor:colors.primary,height:size,width:size,borderRadius:size/2,opacity:pressed ? .7 : 1}]}>
      {status.buffering ? <ActivityIndicator color={colors.onPrimary}/> :
        <View style={{marginLeft:status.playing?0:3}}><Icon name={status.playing?'pause':'play'} size={small?28:34} color={colors.onPrimary}/></View>}
    </Pressable>
    <Button name="play-skip-forward" size={31} label={t.next} press={()=>send('next')}
      disabled={!ready || (status.index>=queue.length-1 && status.repeat!==2)}/>
    <Pressable style={s.icon} accessibilityRole="button" accessibilityLabel={t.repeat[status.repeat]}
      accessibilityState={{selected:!!status.repeat}} onPress={()=>edit('repeat')}>
      <Icon name="repeat" size={26} color={status.repeat?active:colors.muted}/>
      {status.repeat===1 && <Label size={11} weight="heavy" style={{position:'absolute',right:4,top:1,color:active}}>1</Label>}
      {!!status.repeat && <View style={[styles.dot,{backgroundColor:active}]}/>}
    </Pressable>
  </View>;
}

function Actions({id}:{id:string}) {
  const {t,prefs,colors,setMenu,songs} = useOtofy();
  const {start,busy}=useWave(id);
  const title=busy?t.cancel:prefs.language==='ru'?'Радио трека':'Track radio';
  const song=songs[id];
  const url=/^YT:[\w-]{11}$/.test(id)?'https://music.youtube.com/watch?v='+id.slice(3):'';
  return <View style={[s.row,{marginTop:8,marginHorizontal:-6}]}>
    <Pressable testID="track-radio" accessibilityRole="button" accessibilityLabel={title} onPress={()=>start()}
      style={[s.row,s.grow,{minHeight:48,gap:8,paddingLeft:6}]}>
      <Icon name={busy?'close-circle':'radio-outline'} size={22} color={colors.muted}/>
      <Label muted weight="bold" size={14} numberOfLines={1} style={{flexShrink:1}}>{title}</Label>
    </Pressable>
    <DownloadTrack id={id}/>
    <Button name="share-social-outline" label={t.share} size={21} color={colors.muted} disabled={!song}
      press={()=>void Share.share({message:[song.title,song.artist].filter(Boolean).join(' — ')+(url?'\n'+url:'')}).catch(()=>{})}/>
    <Button name="list" label={t.queue} testID="player-queue" size={26} press={()=>setMenu('queue')}/>
  </View>;
}

function UpNext() {
  const {status,queue,songs,t,prefs,colors,setMenu,edit}=useOtofy();
  if (!status) return null;
  const next=queue[status.index+1] ?? (status.repeat===2?queue[0]:undefined);
  return <View style={[styles.card,{backgroundColor:colors.raised}]}>
    <Pressable accessibilityRole="button" onPress={()=>setMenu('queue')} style={[s.space,{minHeight:52}]}>
      <Label weight="heavy" size={18} style={s.grow}>{next?(prefs.language==='ru'?'Далее':'Up next'):t.queue}</Label>
      <Label size={13} muted>{status.index+1} / {queue.length}</Label><Icon name="chevron-forward" size={18}/>
    </Pressable>
    {next && <Pressable accessibilityRole="button" onPress={()=>edit('jump',next.key)}
      style={[s.row,{gap:12,paddingBottom:16}]}>
      <Art id={next.id} size={48}/>
      <View style={s.grow}>
        <Label weight="bold" numberOfLines={1}>{songs[next.id]?.title || next.id}</Label>
        <Label muted size={14} numberOfLines={1}>{songs[next.id]?.artist || t.unknown}</Label>
      </View>
      <Icon name="play" size={20}/>
    </Pressable>}
  </View>;
}

export default function Player() {
  const {status,t,colors,setMenu,songs}=useOtofy();
  const {width,height,fontScale}=useWindowDimensions();
  const [expanded,expand]=useState(false);
  const pad=width<360?18:24;
  const size=Math.round(Math.min(width-2*pad,height*(fontScale>1.25 ? .35 : .416),408));
  const song=status && songs[status.id];
  const source=song?.audioId?t.local:status?.id.startsWith('YT:')?'YouTube Music':
    status?.id.startsWith('SC:')?'SoundCloud':song?.album || t.local;
  const dark=colors.dark;
  return <View style={[s.grow,{backgroundColor:colors.bg}]}>
    <View pointerEvents="none" style={[StyleSheet.absoluteFill,{height,backgroundColor:dark?'#111420':'#e5ebf8'}]}>
      <Reveal key={song?.cover || 'fallback'} style={StyleSheet.absoluteFill} duration={520}>
        {!!song?.cover && <Image source={{uri:song.cover}} blurRadius={32} resizeMode="cover"
          style={[StyleSheet.absoluteFill,{transform:[{scale:1.16}]}]} fadeDuration={0}/>}
        <View style={[StyleSheet.absoluteFill,{backgroundImage:dark?
          'linear-gradient(180deg, #0507139e 0%, #08091454 20%, #07081391 42%, #080911dc 58%, #08090efc 86%, #08090e 100%)':
          'linear-gradient(180deg, #f8faffb8 0%, #f8faff66 26%, #f8faffa6 45%, #eef2f7e6 63%, #eef2f7 93%)'}]}/>
      </Reveal>
    </View>
    <SafeAreaView style={s.grow}>
      <View style={[s.space,{paddingHorizontal:pad-12,minHeight:56}]}>
        <Button testID="player-close" name="chevron-down" label={t.back} size={27} press={()=>router.canGoBack()?router.back():router.replace('/')}/>
        <View style={[s.center,s.grow]}>
          <Label size={10} weight="bold" style={{letterSpacing:1.55}}>{t.player.toUpperCase()}</Label>
          <Label size={14} weight="bold" numberOfLines={1}>{source}</Label>
        </View>
        <Button name="ellipsis-horizontal" label={t.more} press={()=>status && setMenu(status.id)}/>
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[s.content,{paddingHorizontal:pad,maxWidth:456}]}>
        <Issue/>
        {status && <>
          <Reveal key={"art"+status.id} offset={12} duration={360}>
          <View style={[styles.art,{marginTop:height<720?10:22,marginBottom:height<720?18:28,
            boxShadow:dark?'0px 12px 26px #00000066':'0px 12px 26px #14234736'}]}>
            <PlayerArt key={status.id} id={status.id} cover={song?.cover} size={size}/>
          </View>
          </Reveal>
          <View style={[s.row,{gap:6,marginRight:-9}]}>
            <View style={s.grow}>
              <Label weight="heavy" size={width<360?23:26} numberOfLines={2}>{song?.title || status.id}</Label>
              <Label muted size={16} numberOfLines={2} style={{marginTop:4}}>{song?.artist || t.unknown}</Label>
            </View>
            <Like id={status.id}/>
          </View>
          <Progress/>
          <Controls/>
          <Actions key={status.id} id={status.id}/>
          <DownloadStatus/>
          <Lyrics key={'lyrics'+status.id} id={status.id} expanded={expanded} expand={expand}>
            <Progress/><Controls small/>
          </Lyrics>
          <UpNext/>
        </>}
      </ScrollView>
    </SafeAreaView>
  </View>;
}

const styles=StyleSheet.create({
  art:{alignSelf:'center',borderRadius:9},
  dot:{width:4,height:4,borderRadius:2,position:'absolute',bottom:4},
  card:{borderRadius:18,paddingHorizontal:18,marginTop:14},
});
