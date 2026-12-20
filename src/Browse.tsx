import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, BackHandler, Keyboard, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOtofy } from './context';
import { matches, title, tracks, type Library } from './model';
import { TrackRow } from './transport';
import { Art, Background, Button, Heading, Icon, Label, Primary, s } from './ui';

type Page = 'home' | 'search' | 'library';
type Open = (key: Library) => void;

function CollectionLink({ id, open, shortcut = false }: { id: Library; open: Open; shortcut?: boolean }) {
  const { t, prefs, colors } = useOtofy();
  const count = id === 'liked' || id === 'history' ? prefs[id].length : tracks.length;
  return <Pressable onPress={() => open(id)} testID={'collection-' + id} accessibilityRole="button"
    style={({ pressed }) => [s.row, { gap: 14, minHeight: shortcut ? 60 : 72, paddingVertical: 6,
      paddingHorizontal: 4, opacity: pressed ? .55 : 1 }]}>
    {shortcut ? <Icon name={id === 'liked' ? 'heart-outline' : 'time-outline'} size={28} /> : <Art id={id} size={56} />}
    <View style={s.grow}>
      <Label weight="bold" size={18}>{t[id]}</Label>
      <Label muted size={14}>{id === 'history' ? t.recent : t.songCount(count)}</Label>
    </View>
    <Icon name="chevron-forward" color={colors.muted} size={19} />
  </Pressable>;
}

function Home({ open }: { open: Open }) {
  const { colors, t, status, ready, toggle, select, setMenu } = useOtofy();
  const { width, fontScale } = useWindowDimensions();
  const available = Math.min(width, 620) - 32;
  const narrow = available / fontScale < 308;
  const size = Math.floor((available - 12) / 2);
  return <>
    <View style={[styles.hero, { flexDirection: narrow ? 'column-reverse' : 'row',
      backgroundColor: colors.dark ? '#101012' : '#fffffff2', borderColor: colors.border,
      backgroundImage: colors.dark ? 'linear-gradient(135deg, #121214, #0a0a0c, #050507)' : undefined }]}>
      <View style={{ flex: narrow ? undefined : 1, gap: 9, alignItems: narrow ? 'center' : 'flex-start' }}>
        <Label weight="heavy" size={27}>{t.wave}</Label>
        <Label muted size={14}>{t.waveText}</Label>
        <Primary label={status?.playing ? t.pause : t.listen} testID="wave-play"
          icon={status?.playing ? 'pause' : 'play'} disabled={!ready} press={toggle} />
        <Pressable accessibilityRole="button" onPress={() => setMenu('queue')} style={[s.row, { gap: 6, minHeight: 48 }]}>
          <Icon name="options-outline" size={18} />
          <Label size={13} style={{ flexShrink: 1 }}>{t.pick}</Label>
        </Pressable>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={t.wave} onPress={() => open('wave')}>
        <Art id="wave" size={Math.min(222, Math.floor(available * (narrow ? .65 : .45)))} />
      </Pressable>
    </View>
    <CollectionLink shortcut id="liked" open={open} />
    <CollectionLink shortcut id="history" open={open} />
    <Heading>{t.forYou}</Heading>
    <View style={[s.space, { alignItems: 'flex-start' }]}>
      {tracks.map(id => <Pressable key={id} disabled={!ready} onPress={() => select(id)}
        testID={'track-' + id} accessibilityRole="button" accessibilityLabel={'0' + (tracks.indexOf(id) + 1) + ', ' + title[id]}
        onLongPress={() => setMenu(id)} style={({ pressed }) => ({ width: size, opacity: pressed ? .65 : 1 })}>
        <Art id={id} size={size} />
        <Label weight="bold" size={17} style={{ marginTop: 6 }}>{title[id]}</Label>
        <Label muted size={14}>Otofy · 0:16</Label>
      </Pressable>)}
    </View>
    <Heading>{t.genres}</Heading>
    <CollectionLink id="genre" open={open} />
  </>;
}

function Catalog({ open, page }: { open: Open; page: Page }) {
  const { colors, t } = useOtofy();
  const [query, setQuery] = useState('');
  const filters = ['all', 'songs', 'lists', 'artists', 'albums'] as const;
  const [filter, setFilter] = useState<typeof filters[number]>('all');
  const groups = [
    { id: 'liked', type: 'lists' }, { id: 'history', type: 'lists' },
    { id: 'wave', type: 'lists' }, { id: 'artist', type: 'artists' }, { id: 'album', type: 'albums' },
  ] as const;
  const found = tracks.filter(id => (filter === 'all' || filter === 'songs') && matches(query, title[id], 'Otofy'));
  const collections = groups.filter(g => (filter === 'all' || filter === g.type) && matches(query, t[g.id]));
  const songs = found.length > 0 && <View>
    <Heading>{t.songs}</Heading>
    {found.map(id => <TrackRow key={id} id={id} />)}
  </View>;
  return <>
    <View style={[s.row, styles.input, { backgroundColor: colors.panel, borderColor: colors.border }]}>
      <Icon name="search" color={colors.muted} />
      <TextInput testID="query" style={[s.grow, { color: colors.ink, fontSize: 16, minHeight: 50 }]}
        value={query} onChangeText={setQuery} placeholder={t.placeholder} accessibilityLabel={t.placeholder}
        placeholderTextColor={colors.muted} autoCorrect={false} returnKeyType="search" />
      {!!query && <Button name="close-circle" label={t.reset} press={() => setQuery('')} />}
    </View>
    <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8, paddingVertical: 8 }}>
      {filters.map(key => <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: key === filter }}
        onPress={() => setFilter(key)} style={s.center}>
        <View style={[styles.chip, { backgroundColor: key === filter ? colors.ink : colors.raised, borderColor: colors.border }]}>
          <Label size={14} weight="bold" style={{ color: key === filter ? colors.onPrimary : colors.ink }}>{t[key]}</Label>
        </View>
      </Pressable>)}
    </ScrollView>
    {page === 'search' && songs}
    {collections.length > 0 && <Heading>{t.highlights}</Heading>}
    {collections.map(({ id }) => <CollectionLink key={id} id={id} open={open} />)}
    {page === 'library' && songs}
    {!found.length && !collections.length && <View style={styles.empty}>
      <Icon name="search" size={42} />
      <Heading>{t.noResults}</Heading>
      <Label muted style={styles.centerText}>{t.tryAgain}</Label>
      <Primary icon="close" label={t.reset} press={() => { setQuery(''); setFilter('all'); }} />
    </View>}
  </>;
}

function Detail({ id, back }: { id: Library; back: () => void }) {
  const { prefs, setPrefs, t, select, ready } = useOtofy();
  const { width } = useWindowDimensions();
  const ids = id === 'liked' || id === 'history' ? prefs[id] : tracks;
  const clear = () => Alert.alert(t.confirm, undefined, [
    { text: t.cancel, style: 'cancel' },
    { text: t.reset, style: 'destructive', onPress: () => setPrefs(p => ({ ...p, history: [] })) },
  ]);
  return <View style={StyleSheet.absoluteFill}>
    <Background />
    <ScrollView contentContainerStyle={s.content}>
      <View style={s.space}>
        <Button label={t.back} name="arrow-back" press={back} />
        {id === 'history' && ids.length > 0 && <Button label={t.clearHistory} name="trash-outline" press={clear} />}
      </View>
      <View style={[s.center, { gap: 12, marginBottom: 16 }]}>
        <Art id={id} size={Math.min(230, Math.round(width * .55))} />
        <Label size={30} weight="heavy" style={styles.centerText}>{t[id]}</Label>
        {ids.length ? <>
          <Label muted style={styles.centerText}>{id === 'wave' ? t.waveInfo : t.songCount(ids.length)}</Label>
          <Primary label={t.play} press={() => select(ids[0])} disabled={!ready} />
        </> : <>
          <Label weight="bold">{id === 'liked' ? t.noLikes : t.emptyHistory}</Label>
          <Label muted style={styles.centerText}>{id === 'liked' ? t.addHint : t.historyHint}</Label>
          <Primary icon="search" label={t.goSearch} press={() => { back(); router.navigate('/search'); }} />
        </>}
      </View>
      {ids.map(track => <TrackRow id={track} key={track} />)}
    </ScrollView>
  </View>;
}

export function Browse({ page }: { page: Page }) {
  const [collection, setCollection] = useState<Library | null>(null);
  const { t } = useOtofy();
  useFocusEffect(useCallback(() => {
    if (!collection) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { setCollection(null); return true; });
    return () => sub.remove();
  }, [collection]));
  return <View style={s.grow}>
    <Background />
    <SafeAreaView style={s.grow} edges={['top', 'left', 'right']}>
      <View style={s.grow}>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled"
          importantForAccessibility={collection ? 'no-hide-descendants' : 'auto'}>
          <View style={[s.space, { minHeight: 66, paddingRight: __DEV__ ? 44 : 0 }]}>
            <Label weight="heavy" size={30} style={s.grow}>{page === 'home' ? 'otofy' : t[page]}</Label>
            <Button name="settings-outline" label={t.settings} testID="settings" press={() => router.navigate('/settings')} />
          </View>
          {page === 'home' ? <Home open={setCollection} /> :
            <Catalog page={page} open={id => { Keyboard.dismiss(); setCollection(id); }} />}
        </ScrollView>
        {collection && <Detail id={collection} back={() => setCollection(null)} />}
      </View>
    </SafeAreaView>
  </View>;
}

const styles = StyleSheet.create({
  hero: { borderWidth: 1, borderRadius: 16, padding: 12, alignItems: 'center', gap: 10, marginBottom: 12 },
  input: { paddingLeft: 14, gap: 10, borderWidth: 1, borderRadius: 18 },
  chip: { borderWidth: 1, borderRadius: 24, paddingVertical: 10, paddingHorizontal: 15, minHeight: 48, justifyContent: 'center' },
  empty: { alignItems: 'center', gap: 14, paddingVertical: 48, paddingHorizontal: 16 },
  centerText: { textAlign: 'center' },
});
