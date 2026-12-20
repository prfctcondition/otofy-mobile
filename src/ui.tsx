import { artwork, distinctCovers, type Artwork } from './mosaic';
import { useMemo } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { type ComponentProps, type PropsWithChildren } from 'react';
import { Image, Pressable, StyleSheet, Text, View, useWindowDimensions, type TextProps } from 'react-native';
import { useOtofy } from './context';


export type Glyph = ComponentProps<typeof Ionicons>['name'];
export function Icon({ name, color, size = 23 }: { name: Glyph; color?: string; size?: number }) {
  const { colors } = useOtofy();
  return <Ionicons accessible={false} name={name} color={color ?? colors.ink} size={size} />;
}
export function Button({ name, label, press, color, size, disabled, testID }: {
  name: Glyph; label: string; press: () => void; color?: string; size?: number; disabled?: boolean; testID?: string;
}) {
  return <Pressable testID={testID} accessibilityLabel={label} accessibilityRole="button"
    disabled={disabled} onPress={press} style={({ pressed }) => [s.icon, { opacity: pressed || disabled ? .4 : 1 }]}>
    <Icon name={name} color={color} size={size} />
  </Pressable>;
}
export function Label({ children, size = 16, weight = 'regular', muted, style, ...rest }: TextProps & {
  size?: number; weight?: 'regular' | 'bold' | 'heavy' | 'mono'; muted?: boolean;
}) {
  const { prefs, colors, fontsReady } = useOtofy();
  const latin = typeof children==='string' ? !/[а-яё]/i.test(children) : prefs.language==='en';
  const font = weight === 'mono' ? 'timer' : (latin ? 'jakarta' : 'inter') + weight;
  return <Text {...rest} style={[{ color: muted ? colors.muted : colors.ink, fontSize: size,
    fontFamily: fontsReady ? font : undefined, includeFontPadding:false, lineHeight:Math.ceil(size*(size>=26?1.18:1.32)), letterSpacing:size>=26?-1.15:size>=16?-.42:-.18 }, style]}>{children}</Text>;
}
export function Heading({ children }: PropsWithChildren) {
  return <Label weight="heavy" size={23} style={{ marginTop: 16, marginBottom: 10 }}>{children}</Label>;
}
export function Background() {
  const { colors } = useOtofy();
  const { width, height } = useWindowDimensions();
  const diameter = Math.min(width, 630);
  return <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg, overflow: 'hidden' }]} pointerEvents="none">
    {[
      { x: .1, y: .05, paint: '#6366f147, #38bdf81a 50%', alpha: colors.dark ? .16 : .64 },
      { x: .55, y: .45, paint: '#38bdf838, #818cf814 50%', alpha: colors.dark ? .12 : .56 },
      { x: .95, y: .92, paint: '#e879f940, #c084fc14 50%', alpha: colors.dark ? .16 : .64 },
    ].map(({ x, y, paint, alpha }) => <View key={x} style={{ position: 'absolute', width: diameter,
      height: diameter, top: height * y - diameter / 2, left: width * x - diameter / 2, opacity: alpha,
      backgroundImage: 'radial-gradient(circle closest-side, ' + paint + ', transparent)' }} />)}
  </View>;
}

// The supplied artwork is a sprite. Only the square illustration is displayed,
// with live cover images replacing individual cells as the collection fills up.
export function Mosaic({kind,size,covers=[],tile=false}:{tile?:boolean;kind:Artwork;size:number;covers?:string[]}) {
  const [x,y,w,h] = artwork[kind];
  const height = tile ? Math.round(size*h/w) : size;
  const positions = kind==='wave' || kind==='hyperpop' ? [0,1,3] :
    kind==='weekly' ? [0,3] : kind==='daily' ? [0,2] : [0,1,2];
  return <View style={{width:size,height,overflow:'hidden',borderRadius:kind==='wave'?2:7}}
    accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Image source={require('../design/mosaic-dark.png')} resizeMode="stretch" resizeMethod="none" fadeDuration={0}
      style={{position:'absolute',width:size*1536/w,height:height*1024/h,left:-size*x/w,top:-height*y/h}} />
    {positions.map((cell,index)=>covers[index] && <View key={cell} style={{
      width:'50%',height:'50%',position:'absolute',left:cell%2?'50%':0,top:cell>=2?'50%':0,
      filter:kind==='wave'||kind==='weekly'||kind==='daily'||(kind==='night'&&cell===2)?'grayscale(1)':undefined,
    }}>
      <Image source={{uri:covers[index]}} fadeDuration={0} resizeMode="cover" style={StyleSheet.absoluteFill} />
    </View>)}
  </View>;
}

export function Art({ id, size, ids }: { id: string; size: number; ids?: string[] }) {
  const { songs,history } = useOtofy();
  const cover = songs[id]?.cover;
  const images = useMemo(()=>ids ? distinctCovers(ids,songs,history) : [],[ids,songs,history]);
  const palette = ['#4141d8','#a02961','#145e75','#7151a6','#215f58'];
  const accent = palette[id.charCodeAt(0) % palette.length] ?? palette[0];
  const system = id==='liked' || id==='history' || id==='downloads';
  if (!system && (ids || id==='wave')) return <Mosaic kind={id==='wave'?'wave':'night'} size={size} covers={images} />;
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[s.center, { overflow:'hidden',width:size,height:size,borderRadius:8,
      backgroundColor:id==='liked'?'#f43f5e':system?'#142347':accent }]}>
    {system ? <Icon name={id==='liked'?'heart':id==='history'?'time-outline':'download-outline'} color="white" size={size*.48}/>
      : id==='dawn'||id==='dusk' ? <Image source={require('../assets/demo.png')} fadeDuration={0} style={{
        position:'absolute',width:'200%',height:'200%',left:id==='dawn'?0:'-100%',top:0}}/>
      : cover ? <Image source={{uri:cover}} style={StyleSheet.absoluteFill}/>
      : <Icon name="musical-notes" color="white" size={size*.48}/>}
  </View>;
}

export function SquareButton({name,label,press,disabled,testID}:{name:Glyph;label:string;press:()=>void;disabled?:boolean;testID?:string}) {
  const {colors} = useOtofy();
  return <View style={[s.center,{borderRadius:11,borderWidth:1,borderColor:colors.dark?'#ffffffbb':'#fff',
    backgroundColor:colors.dark?'#000000':'#ffffff65',height:40,width:48}]}>
    <Button {...{name,label,press,disabled,testID}} size={22}/>
  </View>;
}

export function Pill({label,press,disabled,testID,wide,icon='play'}:{
  label:string;press:()=>void;disabled?:boolean;testID?:string;wide?:boolean;icon?:Glyph;
}) {
  const {colors} = useOtofy();
  return <Pressable testID={testID} accessibilityRole="button" disabled={disabled} onPress={press}
    style={({pressed})=>[s.center,{minHeight:48,opacity:disabled || pressed ? .5 : 1,flexShrink:1}]}>
    <View style={[s.center,s.row,{backgroundColor:colors.primary,borderRadius:wide?12:28,
      paddingHorizontal:wide?24:16,minWidth:wide?122:100,minHeight:wide?40:36,paddingVertical:6,gap:8,
      boxShadow:colors.dark?undefined:'0px 5px 14px #1423471a'}]}>
      <Icon name={icon} color={colors.onPrimary} size={16}/>
      <Label weight="heavy" size={15} style={{color:colors.onPrimary,flexShrink:1}}>{label}</Label>
    </View>
  </Pressable>;
}

export function Primary({ label, press, icon = 'play', disabled, testID }: {
  label: string; press: () => void; icon?: Glyph; disabled?: boolean; testID?: string;
}) {
  const { colors } = useOtofy();
  return <Pressable accessibilityRole="button" testID={testID} onPress={press} disabled={disabled}
    style={({ pressed }) => [s.primary, { backgroundColor: colors.primary, opacity: pressed || disabled ? .5 : 1 }]}>
    <Icon name={icon} color={colors.onPrimary} size={18} />
    <Label weight="bold" size={15} style={{ color: colors.onPrimary, flexShrink: 1 }}>{label}</Label>
  </Pressable>;
}

export const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  space: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  grow: { flex: 1 },
  content: { width: '100%', maxWidth: 620, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 24 },
  icon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  primary: { alignItems: 'center', justifyContent: 'center', minHeight: 48, borderRadius: 28,
    flexDirection: 'row', paddingHorizontal: 18, paddingVertical: 8, gap: 7 },
});
