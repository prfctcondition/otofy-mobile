import { languages,languageNames } from './locales';
import { Genres, Scene } from './Explore';
import { Home, Discover, isMix, CollectionHero, Shelves } from './Discover';
import { Online, DownloadStatus } from './OnlinePanel';
import { eligible } from './downloads';
import { router, useFocusEffect } from 'expo-router';
import { TabReset } from './TabReset';
import { useContext, useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, FlatList, Keyboard, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOtofy } from './context';
import { matches } from './model';
import * as db from './library';
import { TrackRow } from './transport';
import { Art, Mosaic, Background, Button, Icon, Label, Primary, s } from './ui';

type Page = 'home' | 'search' | 'library';
type Category = 'all' | 'songs' | 'artists' | 'albums' | 'lists';
type Group = { key: string; name: string; ids: string[]; category: Category; list?: db.Playlist };
const sortKeys = ['order','byName','byDate','byTime'] as const;

function Chips<T extends string>({ data, current, change }: {
  data: readonly T[]; current: T; change: (key: T) => void;
}) {
  const { colors, t } = useOtofy();
  return <ScrollView horizontal style={{ flexGrow: 0 }} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
    contentContainerStyle={{ gap: 8, paddingVertical: 8 }}>
    {data.map(key => <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: key === current }}
      onPress={() => change(key)} style={[s.center, { paddingHorizontal: 15, minHeight: 48, borderRadius: 28,
        backgroundColor: current === key ? colors.primary : colors.raised }]}>
      <Label weight="bold" size={14} style={{ color: current === key ? colors.onPrimary : colors.ink }}>
        {String(t[key as keyof typeof t])}
      </Label>
    </Pressable>)}
  </ScrollView>;
}

function Filter({ value, change }: { value: string; change: (q: string) => void }) {
  const { colors, t } = useOtofy();
  return <View style={[s.row, { borderRadius: 16, backgroundColor: colors.raised, paddingLeft: 14, gap: 10 }]}>
    <Icon name="search" color={colors.muted} />
    <TextInput testID="filter" style={[s.grow, { minHeight: 52, fontSize: 16, color: colors.ink }]}
      placeholder={t.placeholder} placeholderTextColor={colors.muted} value={value} onChangeText={change} />
    {!!value && <Button name="close" label={t.reset} press={() => change('')} />}
  </View>;
}

function Import() {
  const { t, busy, pick, colors } = useOtofy();
  return busy ? <ActivityIndicator color={colors.ink} /> :
    <Primary label={t.files} testID="import" icon="folder-open-outline" press={pick} />;
}

function Welcome() {
  const { prefs, setPrefs, t, colors } = useOtofy();
  return <SafeAreaView style={s.grow}>
    <ScrollView contentContainerStyle={[s.content, { flexGrow: 1, justifyContent: 'center', gap: 16 }]}>
      <Label size={32} weight="heavy">otofy</Label>
      <Art id="wave" size={156} />
      <Label size={26} weight="heavy">{t.welcome}</Label>
      <Label muted>{t.intro}</Label>
      <View style={[s.row,{flexWrap:'wrap'}]}>
        {languages.map(language => <Pressable key={language} accessibilityRole="button"
          style={[s.center, { minHeight: 48, paddingHorizontal: 14, borderRadius: 24,
            backgroundColor: prefs.language === language ? colors.raised : undefined }]}
          onPress={() => setPrefs(p => ({ ...p, language }))}>
          <Label>{languageNames[language]}</Label></Pressable>)}
      </View>
      <Chips data={['system','dark','light'] as const} current={prefs.theme}
        change={theme => setPrefs(p => ({ ...p, theme }))} />
      <Import />
      <Pressable testID="skip" accessibilityRole="button" style={[s.center, { minHeight: 52 }]}
        onPress={() => setPrefs(p => ({ ...p, welcome: false }))}><Label>{t.skip}</Label></Pressable>
    </ScrollView>
  </SafeAreaView>;
}

function GroupRow({ group, open }: { group: Group; open: (key: string) => void }) {
  const { t, mutate } = useOtofy();
  const list = group.list;
  return <View style={s.row}>
    <Pressable accessibilityRole="button" onPress={() => open(group.key)} testID={'collection-' + group.key}
      style={[s.row, s.grow, { gap: 14, minHeight: 74 }]}>
      {group.category === 'artists' || group.category === 'albums'
        ? <Art id={group.ids[0]} size={54} />
        : <Art id={group.key} ids={group.ids} size={54} />}
      <View style={s.grow}>
        <Label weight="bold" size={17} numberOfLines={2}>{group.name}</Label>
        <Label muted size={14}>{t.songCount(group.ids.length)}</Label>
      </View>
      {!list && <Icon name="chevron-forward" size={18} />}
    </Pressable>
    {list && <Button name={list.pinned ? 'pin' : 'pin-outline'} label={list.pinned ? t.unpin : t.pin}
      press={() => mutate(() => db.pin(list.id))} />}
  </View>;
}

function Catalog({ page, groups, open, group, back }: {
  page: Page; groups: Group[]; open: (key: string) => void; group?: Group; back: () => void;
}) {
  const { t, colors, prefs, download, job, songs, search, setMenu, mutate, edit, clearHistory, ready } = useOtofy();
  const [fuzzy, setFuzzy] = useState(false);
  const [tools,setTools] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Category>('all');
  const [sort, setSort] = useState<typeof sortKeys[number]>('order');
  const [selection, select] = useState<number[] | null>(null);
  const [undo, setUndo] = useState<db.ListItem[] | null>(null);
  const list = group?.list;
  const rows = useMemo(() => {
    const found = query.trim() ? new Set(search(query, fuzzy)) : null;
    const ids = group?.ids ?? groups.find(g => g.key === 'songs')!.ids;
    const entries = ids.map((id, i) => ({ id, i }));
    const filtered = found ? entries.filter(e => found.has(e.id)) : entries;
    if (sort === 'byName') filtered.sort((a,b) => songs[a.id].title.localeCompare(songs[b.id].title));
    if (sort === 'byDate') filtered.sort((a,b) => (list?.items[b.i].addedAt ?? songs[b.id].added)
      - (list?.items[a.i].addedAt ?? songs[a.id].added));
    if (sort === 'byTime') filtered.sort((a,b) => songs[a.id].duration - songs[b.id].duration);
    return filtered;
  }, [group, groups, query, fuzzy, sort, search, songs, list]);
  const ids = rows.map(r => r.id);
  const playable = ids.some(id => songs[id]?.uri);
  const matchesGroups = group ? [] : groups.filter(g =>
    (filter === 'all'
      ? page !== 'library' || g.category === 'all' || g.category === 'lists'
      : filter === g.category) && matches(query, g.name));
  if (sort === 'byName') matchesGroups.sort((a,b) => a.name.localeCompare(b.name));
  const include = group || filter === 'songs' || (filter === 'all' && (page === 'search' || !!query));
  type Row = Group | { id: string; i: number; index: number };
  const data: Row[] = include ? rows.map((r,index) => ({ ...r, index })) : [];
  if (query || page === 'search') data.push(...matchesGroups);
  else data.unshift(...matchesGroups);
  const selected = rows.filter(r => selection?.includes(r.i));
  function update(items: db.ListItem[], remember = false) {
    if (list && mutate(() => db.updateList(list.id, items))) {
      setUndo(remember ? list.items : null);
      select(null);
    }
  }
  function move(i: number, step: number) {
    if (!list) return;
    const items = [...list.items];
    items.splice(i + step, 0, ...items.splice(i, 1));
    update(items);
  }
  function confirm(text: string, operation: () => void) {
    Alert.alert(text, undefined, [{ text: t.cancel }, { text: t.delete, style: 'destructive', onPress: operation }]);
  }
  return <FlatList keyboardShouldPersistTaps="handled" contentContainerStyle={s.content} data={data}
    keyExtractor={item => 'key' in item ? item.key : item.id + '-' + item.i}
    ListHeaderComponent={<>
      <View style={[s.row, { minHeight: group?48:66, marginHorizontal:group?-10:0,paddingRight: __DEV__ ? 44 : 0 }]}>
        {group ? <>
          <Button name="arrow-back" label={t.back} press={back}/>
          <View style={s.grow}/>
          <Button name={tools?'close':'ellipsis-horizontal'} label={tools?t.close:t.more} press={()=>setTools(v=>!v)}/>
        </> : <>
          <Label weight="heavy" size={32} numberOfLines={1} adjustsFontSizeToFit style={s.grow}>{t[page]}</Label>
          {page==='library' && <Button name="cloud-outline" testID="cloud-account" label="Otofy Cloud"
            press={()=>router.navigate('/account')}/>}
          {page==='library' && <Button name="swap-horizontal" testID="transfer" label={t.transfer}
            press={()=>router.navigate('/transfer')}/>}
          <Button name="add-circle-outline" testID="create" label={t.create}
            press={()=>setMenu({ids:[],create:true})}/>
        </>}
      </View>
      {!group && page==='library' && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:10,paddingBottom:8}}>
        <Primary icon="stats-chart-outline" testID="stats" label={t.stats} press={()=>router.navigate('/stats')}/>
        <Primary icon="sync-outline" testID="external" label={t.external} press={()=>router.navigate('/external')}/>
      </ScrollView>}
      {group && <CollectionHero name={group.name} count={group.ids.length}
        duration={group.ids.reduce((n,id)=>n+songs[id].duration,0)} disabled={!ready||!playable}
        play={()=>edit('set',0,ids)} mix={()=>edit('mix',0,ids)}
        download={()=>{
          const available=[...new Set(group.ids)].filter(id=>eligible(id) && !songs[id].audioId);
          if (!available.length) {
            Alert.alert(t.downloads,prefs.language==='ru'?'Нет доступных для загрузки треков. Локальные файлы уже на устройстве.':'No eligible downloads. Local files are already on this device.');
            return;
          }
          if (job) { Alert.alert(job); return; }
          void download(available.map(id=>({id,source:id.startsWith('YT:')?'YT':id.startsWith('SC:')?'SC':'Audius',title:songs[id].title,artist:songs[id].artist,
            duration:songs[id].duration,cover:songs[id].cover,url:'',downloads:true})));
        }}>
        {size=><Art id={group.key} ids={group.ids} size={size}/>}
      </CollectionHero>}
      {group && tools && <View style={[s.row,{justifyContent:'center',flexWrap:'wrap',marginBottom:8}]}>
        {list && <>
          <Button name="share-social-outline" label={t.code} disabled={!list.items.length}
            press={()=>router.push({pathname:'/transfer',params:{list:list.id}})}/>
          <Button name="pencil" label={t.rename} press={()=>setMenu({ids:[],list})}/>
          <Button name="trash-outline" label={t.delete}
            press={()=>confirm(t.delete+' «'+list.name+'»?',()=>{if(mutate(()=>db.remove(list.id)))back();})}/>
        </>}
        {group.key==='history' && <Button name="trash-outline" label={t.clearHistory} press={()=>confirm(t.confirm,clearHistory)}/>}
      </View>}

      {!group && page==='library' && prefs.pinnedGenre && !query && filter==='all' &&
        <Pressable accessibilityRole="button" onPress={()=>open('hyperpop')} style={[s.row,{minHeight:64,gap:12}]}>
          <Mosaic kind="hyperpop" size={48}/>
          <Label weight="bold" style={s.grow}>Hyperpop</Label><Icon name="bookmark"/>
        </Pressable>}
      <DownloadStatus />
      {(!group || tools || !!query) && <Filter value={query} change={q => { setQuery(q); setFuzzy(false); select(null); }} />}
      {!group && page === 'search' && <Online query={query.trim()} change={setQuery} />}
      {!group && page==='search' && !query && <Shelves open={open}/>}
      {fuzzy && <View style={s.space}><Label muted>{t.similar}</Label>
        <Button name="close" label={t.reset} press={() => { setFuzzy(false); select(null); }} />
      </View>}
      {!group && <Chips data={['all','songs','lists','artists','albums'] as const} current={filter}
        change={key => { setFilter(key); select(null); }} />}
      {(!group || tools || selection) && <View style={s.row}>
        <Pressable style={[s.row, { gap: 6, minHeight: 48, flex: 1 }]} accessibilityRole="button"
          onPress={() => setSort(sortKeys[(sortKeys.indexOf(sort) + 1) % (!include ? 2 : 4)])}>
          <Icon name="swap-vertical" size={18} /><Label muted size={14}>{t[sort]}</Label>
        </Pressable>
        {!!include && !!ids.length && <Button name={selection ? 'close' : 'checkbox-outline'} label={selection ? t.cancel : t.select}
          press={() => select(selection ? null : [])} />}
      </View>}
      {undo && <Primary label={t.undo} icon="arrow-undo" press={() => update(undo)} />}
      {selection && <View style={[s.row, { backgroundColor: colors.raised, borderRadius: 16, paddingHorizontal: 10 }]}>
        <Label style={s.grow}>{t.songCount(selected.length)}</Label>
        <Button name="checkmark-done" label={t.all} press={() => select(rows.map(r => r.i))} />
        <Button name="add-circle-outline" label={t.add} disabled={!selected.length}
          press={() => { setMenu({ ids: selected.map(r => r.id) }); select(null); }} />
        <Button name="list" label={t.append} disabled={!selected.length}
          press={() => { edit('append', 0, selected.map(r => r.id)); select(null); }} />
        {list && <Button name="trash-outline" label={t.remove} disabled={!selected.length}
          press={() => update(list.items.filter((_,i) => !selection.includes(i)), true)} />}
      </View>}
    </>}
    ListEmptyComponent={<View style={[s.center, { paddingVertical: 36, gap: 12 }]}>
      <Icon name="musical-notes-outline" size={36} />
      <Label weight="bold">{query ? t.noResults : group?.key === 'liked' ? t.noLikes : t.empty}</Label>
      {!!include && !fuzzy && query.trim().length >= 3 && query.length <= 96 &&
        <Primary label={t.similar} icon="search-outline" press={() => setFuzzy(true)} />}
      <Label muted>{query ? t.tryAgain : group?.key === 'history' ? t.historyHint : t.goSearch}</Label>
    </View>}
    renderItem={({ item }) => {
      if ('key' in item) return <GroupRow group={item} open={open} />;
      const { id, i, index } = item;
      return <TrackRow id={id} play={() => edit('set', index, ids)} checked={selection?.includes(i)}
        choose={() => select(prev => prev?.includes(i) ? prev.filter(n => n !== i) : [...prev ?? [], i])}
        controls={group && !selection ? <>
          {list && tools && !query && sort === 'order' && <>
            <Button name="arrow-up" label={t.up} disabled={!i} press={() => move(i,-1)} />
            <Button name="arrow-down" label={t.down} disabled={i === list.items.length - 1} press={() => move(i,1)} />
          </>}
          <Button name="ellipsis-horizontal" label={t.more} press={() => setMenu(id)} />
        </> : undefined} />;
    }} />;
}

export function Browse({ page }: { page: Page }) {
  const { cloud } = useOtofy();
  const reset = useContext(TabReset)[page === 'home' ? 'index' : page] ?? 0;
  return <ProfileBrowse key={(cloud.profile || 'guest') + ':' + reset} page={page} />;
}

function ProfileBrowse({ page }: { page: Page }) {
  const { songs, lists, liked, history, t, prefs } = useOtofy();
  const [key, setKey] = useState('');
  const groups = useMemo(() => {
    const all = Object.keys(songs);
    const result: Group[] = [
      { key: 'songs', name: t.songs, ids: all, category: 'all' },
      { key: 'liked', name: t.liked, ids: liked, category: 'lists' },
      { key: 'downloads', name: t.downloads, ids: all.filter(id => !!songs[id].audioId || songs[id].source === 'file' && !!songs[id].uri), category: 'lists' },
      { key: 'history', name: t.history, ids: history, category: 'lists' },
    ];
    for (const list of lists) {
      const row: Group = { key: 'p' + list.id, name: list.name, ids: list.items.map(i => i.trackId), category: 'lists', list };
      if (list.pinned) result.unshift(row); else result.push(row);
    }
    for (const field of ['artist','album'] as const) {
      const grouped = new Map<string,string[]>();
      for (const song of Object.values(songs)) {
        const name = song[field]?.trim();
        if (!name || (field === 'album' && /^(unknown( album)?|<unknown>|неизвестный альбом)$/i.test(name))) continue;
        if (!grouped.has(name)) grouped.set(name, []);
        grouped.get(name)!.push(song.id);
      }
      for (const [name, ids] of grouped) result.push({ key: field + ':' + name,
        name, ids, category: field === 'artist' ? 'artists' : 'albums' });
    }
    return result;
  }, [songs, lists, liked, history, t]);
  const group = groups.find(g => g.key === key);
  const back = useCallback(()=>setKey(key.startsWith('genre:')?'genres':key==='sugar'||key==='glitch'?'hyperpop':''),[key]);
  useFocusEffect(useCallback(() => {
    if (!key) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => sub.remove();
  }, [key,back]));
  const open = (id: string) => { Keyboard.dismiss(); setKey(id); };
  return <View style={s.grow}>
    <Background />
    {prefs.welcome ? <Welcome /> : <SafeAreaView style={s.grow} edges={['top','left','right']}>
      <View style={s.grow}>
        <View style={[s.grow,{opacity:key?0:1}]} importantForAccessibility={key?'no-hide-descendants':'auto'} pointerEvents={key?'none':'auto'}>
        {page === 'home' ? <ScrollView contentContainerStyle={s.content}>
          <View style={[s.space, { minHeight: 52, marginBottom:4, marginRight:-8,paddingRight: __DEV__ ? 44 : 0 }]}>
            <Label weight="heavy" size={36}>otofy</Label>
            <Button name="settings-outline" label={t.settings} testID="settings" press={() => router.navigate('/settings')} />
          </View>
          <Home open={open} />
        </ScrollView> : <Catalog page={page} open={open} groups={groups} back={back} />}
        </View>
        {key==='genres' && <View style={{position:'absolute',inset:0}}><Genres open={open} back={back}/></View>}
        {/^(genre|daily|mood):/.test(key) && <View style={{position:'absolute',inset:0}}><Scene key={key} id={key} back={back}/></View>}
        {isMix(key) && <View style={{position:'absolute',inset:0}}>
          <Discover key={key} kind={key} open={open} back={back}/>
        </View>}
        {group && <View style={{ position: 'absolute', inset:0 }}>
          <Catalog key={key} page={page} open={open} groups={groups} group={group} back={back} />
        </View>}
      </View>
    </SafeAreaView>}
  </View>;
}
