import { router } from 'expo-router';
import { type PropsWithChildren } from 'react';
import { ScrollView, View, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOtofy } from './context';
import { Background, Button, Label, s } from './ui';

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
  return <Pressable onPress={press} accessibilityRole="button" accessibilityState={{selected:active}}
    style={[s.center,{minHeight:48,paddingHorizontal:16,borderRadius:24,backgroundColor:active?colors.primary:colors.raised}]}>
    <Label weight="bold" size={14} style={{color:active?colors.onPrimary:colors.ink}}>{title}</Label>
  </Pressable>;
}
