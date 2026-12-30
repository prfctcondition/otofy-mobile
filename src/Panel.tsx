import { router } from 'expo-router';
import { type PropsWithChildren } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOtofy } from './context';
import { Background, Button, Label, SpringPressable, s } from './ui';

export function Panel({title,children}:PropsWithChildren<{title:string}>) {
  const {t}=useOtofy();
  return <View style={s.grow}><Background/><SafeAreaView style={s.grow}>
    <View style={[s.row,{paddingHorizontal:6,minHeight:60}]}>
      <Button name="arrow-back" label={t.back} press={()=>router.back()}/>
      <Label style={s.grow} weight="heavy" size={23} accessibilityRole="header">{title}</Label>
    </View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.content,{gap:10}]}>{children}</ScrollView>
  </SafeAreaView></View>;
}

export function Choice({title,active,press}:{title:string;active:boolean;press:()=>void}) {
  const {colors}=useOtofy();
  return <SpringPressable onPress={press} accessibilityRole="button" accessibilityState={{selected:active}} scaleTo={0.94}
    style={[s.center,{minHeight:40,paddingHorizontal:15,borderRadius:999,
      backgroundColor:active?colors.primary:colors.chip,
      borderWidth:1,borderColor:active?colors.primary:colors.border}]}>
    <Label weight="bold" size={13} style={{color:active?colors.onPrimary:colors.ink}}>{title}</Label>
  </SpringPressable>;
}
