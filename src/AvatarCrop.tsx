import { useState, useRef } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOtofy } from './context';
import { centered, frame, move, type Crop } from './crop';
import { Button, Label, Primary, s } from './ui';

export function AvatarCrop({uri,close}:{uri:string;close:()=>void}) {
  const {cloud,prefs,colors,t}=useOtofy();
  const ru=prefs.language==='ru';
  const {width,height}=useWindowDimensions();
  const side=Math.floor(Math.min(width-48,Math.max(176,height*.42),380));
  const [size,measure]=useState({width:1,height:1});
  const [ready,setReady]=useState(false);
  const [saving,setSaving]=useState(false);
  const [crop,set]=useState<Crop>(centered);
  const [error,fail]=useState(false);
  const origin=useRef({crop,x:0,y:0,distance:0});
  const bounds=frame(size.width,size.height,side,crop);
  const zoom=(delta:number)=>set(c=>({...c,zoom:Math.min(4,Math.max(1,c.zoom+delta))}));
  const nudge=(x:number,y:number)=>set(c=>move(c,x*side/10,y*side/10,bounds.width,bounds.height,side));
  return <Modal visible animationType={prefs.reducedMotion?'none':'slide'} onRequestClose={()=>{if(!saving)close();}}>
    <SafeAreaView style={{flex:1,backgroundColor:colors.bg}}>
      <ScrollView contentContainerStyle={[s.content,{gap:10}]}>
        <View style={[s.row,{minHeight:62}]}>
          <Button name="close" label={t.cancel} disabled={saving} press={close}/>
          <Label weight="heavy" size={20} style={[s.grow,{textAlign:'center'}]}>{ru?'Фото профиля':'Profile photo'}</Label>
          <Button name="refresh" label={t.reset} press={()=>set(centered)}/>
        </View>
        <View style={{alignSelf:'center',height:side,width:side,overflow:'hidden',borderRadius:24,backgroundColor:colors.raised}}
          onStartShouldSetResponder={()=>true} onResponderTerminationRequest={()=>false}
          onResponderGrant={({nativeEvent:e})=>{origin.current={crop,x:e.pageX,y:e.pageY,distance:0};}}
          onResponderMove={({nativeEvent:e})=>{
            const ref=origin.current;
            if(e.touches.length>1) {
              const [a,b]=e.touches;
              const d=Math.hypot(a.pageX-b.pageX,a.pageY-b.pageY);
              if(!ref.distance) {ref.distance=d;ref.crop=crop;}
              if(ref.distance) set({...ref.crop,zoom:Math.max(1,Math.min(4,ref.crop.zoom*d/ref.distance))});
            } else if(!ref.distance) {
              set(move(ref.crop,e.pageX-ref.x,e.pageY-ref.y,bounds.width,bounds.height,side));
            }
          }}>
          <Image source={{uri}} pointerEvents="none" style={[{position:'absolute'},bounds]}
            onLoad={e=>{measure(e.nativeEvent.source);setReady(true);}} onError={()=>fail(true)}/>
          <View pointerEvents="none" style={[StyleSheet.absoluteFill,{borderRadius:side/2,borderWidth:1,borderColor:'#ffffffaa'}]}/>
        </View>
        <Label muted size={14} style={{textAlign:'center'}}>{error?(ru?'Не удалось обработать фото':'Could not process photo'):
          ru?'Переместите фото и измените масштаб':'Drag to reposition and pinch to zoom'}</Label>
        <View style={[s.row,s.center,{gap:10}]}>
          <Button name="remove-circle-outline" label={ru?'Отдалить':'Zoom out'} disabled={crop.zoom<=1} press={()=>zoom(-.25)}/>
          <Label weight="bold" accessibilityLiveRegion="polite">{Math.round(crop.zoom*100)}%</Label>
          <Button name="add-circle-outline" label={ru?'Приблизить':'Zoom in'} disabled={crop.zoom>=4} press={()=>zoom(.25)}/>
        </View>
        <View style={[s.row,s.center]}>
          <Button name="arrow-back" label={ru?'Влево':'Move left'} press={()=>nudge(-1,0)}/>
          <Button name="arrow-up" label={ru?'Вверх':'Move up'} press={()=>nudge(0,-1)}/>
          <Button name="arrow-down" label={ru?'Вниз':'Move down'} press={()=>nudge(0,1)}/>
          <Button name="arrow-forward" label={ru?'Вправо':'Move right'} press={()=>nudge(1,0)}/>
        </View>
        <Primary icon="checkmark" label={saving?'…':ru?'Сохранить фото':'Save photo'} disabled={saving||cloud.loading||!ready}
          press={async()=>{
            setSaving(true);
            try {if(await cloud.uploadAvatar(uri,crop)) close(); else fail(true);}
            finally {setSaving(false);}
          }}/>
        <Pressable accessibilityRole="button" disabled={saving} onPress={close} style={[s.center,{minHeight:48}]}><Label>{t.cancel}</Label></Pressable>
      </ScrollView>
    </SafeAreaView>
  </Modal>;
}
