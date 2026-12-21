import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, type ViewStyle } from 'react-native';
import { useOtofy } from './context';

export function Reveal({children,style,offset=0,duration=320}:{
  children:ReactNode;style?:ViewStyle;offset?:number;duration?:number;
}) {
  const {prefs}=useOtofy();
  const [amount]=useState(()=>new Animated.Value(prefs.reducedMotion?1:0));
  useEffect(()=>{
    if (prefs.reducedMotion) {amount.setValue(1);return;}
    const transition=Animated.timing(amount,{toValue:1,duration,easing:Easing.out(Easing.cubic),useNativeDriver:true});
    transition.start();
    return ()=>transition.stop();
  },[amount,duration,prefs.reducedMotion]);
  return <Animated.View style={[style,{opacity:amount,transform:[{translateY:amount.interpolate({
    inputRange:[0,1],outputRange:[offset,0]})}]}]}>{children}</Animated.View>;
}
