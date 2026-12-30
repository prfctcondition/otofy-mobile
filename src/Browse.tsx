import { languages,languageNames } from './locales';
import { Account } from './Account';
import { CURATED_ARTISTS, CURATED_AVATAR_MAP } from './ArtistPickerModal';
import { genres } from './catalogData';
import { Genres, Scene } from './Explore';
import { Home, Discover, isMix, CollectionHero } from './Discover';
import { Online, DownloadStatus } from './OnlinePanel';
import { eligible } from './downloads';
import { router, useFocusEffect } from 'expo-router';
import { TabReset } from './TabReset';
import { useContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Animated, BackHandler, Easing, FlatList, Image, Keyboard, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOtofy } from './context';
import { matches } from './model';
import * as db from './library';
import { TrackRow } from './transport';
import { Art, GlassCard, Mosaic, Background, Button, Icon, Label, Primary, s, type Glyph } from './ui';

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
    {data.map(key => {
      const active = current === key;
      return <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: active }}
        onPress={() => change(key)} style={[s.center, {
          paddingHorizontal: 15, minHeight: 40, borderRadius: 999,
          backgroundColor: active ? colors.primary : colors.chip,
          borderWidth: 1, borderColor: active ? colors.primary : colors.border,
        }]}>
        <Label weight="bold" size={13} style={{ color: active ? colors.onPrimary : colors.ink }}>
          {String(t[key as keyof typeof t])}
        </Label>
      </Pressable>;
    })}
  </ScrollView>;
}

function Filter({ value, change }: { value: string; change: (q: string) => void }) {
  const { colors, t } = useOtofy();
  return <View style={[s.row, {
    borderRadius: 16,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.border,
    paddingLeft: 14,
    gap: 10,
  }]}>
    <Icon name="search" size={19} color={colors.muted} />
    <TextInput testID="filter" style={[s.grow, { minHeight: 48, fontSize: 15, color: colors.ink }]}
      placeholder={t.placeholder} placeholderTextColor={colors.muted} value={value} onChangeText={change} />
    {!!value && <Button name="close" label={t.reset} press={() => change('')} />}
  </View>;
}

const MAINSTREAM_CATS = ['Hip-Hop & Rap', 'Rock, Metal & Alt', 'Electronic & Internet', 'Bass & Dubstep', 'Hard & Rave'];

function Welcome() {
  const { prefs, setPrefs, switchTheme, t, colors } = useOtofy();
  const ru = prefs.language === 'ru';
  const [step, setStep] = useState<0 | 1 | 2 | 3 | 4>(0);
  const stepsScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    stepsScrollRef.current?.scrollTo({ x: Math.max(0, step * 112 - 36), animated: !prefs.reducedMotion });
  }, [step, prefs.reducedMotion]);
  const [pickedGenres, setPickedGenres] = useState<string[]>(prefs.favoriteGenres ?? []);
  const [pickedArtists, setPickedArtists] = useState<string[]>(prefs.waveArtists ?? []);

  const stepLabels = ru
    ? ['1. Язык и тема', '2. Возможности', '3. Облако', '4. Жанры', '5. Артисты']
    : ['1. Language & Theme', '2. Features', '3. Cloud', '4. Genres', '5. Artists'];

  const orderedGenres = useMemo(
    () =>
      [...genres].sort(
        (a, b) =>
          (MAINSTREAM_CATS.indexOf(a.category) === -1 ? 99 : MAINSTREAM_CATS.indexOf(a.category)) -
          (MAINSTREAM_CATS.indexOf(b.category) === -1 ? 99 : MAINSTREAM_CATS.indexOf(b.category))
      ),
    []
  );

  const finish = () => {
    const avatars: Record<string, string> = { ...(prefs.waveArtistAvatars ?? {}) };
    for (const name of pickedArtists) {
      if (!avatars[name] && CURATED_AVATAR_MAP[name.toLowerCase()]) {
        avatars[name] = CURATED_AVATAR_MAP[name.toLowerCase()];
      }
    }
    setPrefs(p => ({
      ...p,
      favoriteGenres: pickedGenres.length ? pickedGenres : p.favoriteGenres,
      waveArtists: pickedArtists,
      waveArtistAvatars: avatars,
      welcome: false,
    }));
  };

  const features: { icon: Glyph; tag: string; title: string; desc: string }[] = [
    {
      icon: 'pulse',
      tag: 'PERSONAL STREAM',
      title: ru ? 'Персональная «Моя волна»' : 'Personal My Wave',
      desc: ru
        ? 'Бесконечный поток музыки, который строится строго под ваших любимых артистов и вкус.'
        : 'An endless personal stream tailored strictly to your favorite artists.',
    },
    {
      icon: 'compass-outline',
      tag: 'INFINITE LIBRARY',
      title: ru ? 'YouTube Music + SoundCloud' : 'YouTube Music + SoundCloud',
      desc: ru
        ? 'Миллионы треков, альбомов, 45 жанровых сцен и еженедельные подборки без подписок.'
        : 'Millions of tracks, albums, 45 genre scenes, and weekly mixes without subscriptions.',
    },
    {
      icon: 'sparkles-outline',
      tag: 'PREMIUM EXPERIENCE',
      title: ru ? 'Синхронные тексты и чистый звук' : 'Synced Lyrics & Pure Audio',
      desc: ru
        ? 'Тексты песен в реальном времени (LRCLIB), Opus-качество, 10-полосный EQ и OLED-стекло.'
        : 'Real-time synced lyrics (LRCLIB), Opus audio, 10-band EQ, and OLED glass design.',
    },
  ];

  const nextLabel =
    step === 0
      ? ru ? 'Далее: Возможности' : 'Next: Features'
      : step === 1
        ? ru ? 'Далее: Облако' : 'Next: Cloud'
        : step === 2
          ? ru ? 'Далее: Жанры' : 'Next: Genres'
          : step === 3
            ? ru ? 'Далее: Артисты' : 'Next: Artists'
            : ru ? 'Начать слушать' : 'Start Listening';

  return <SafeAreaView style={s.grow}>
    <View style={[s.space, { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8 }]}>
      <View style={[s.row, { gap: 8 }]}>
        <Image source={require('../assets/otofy.png')} style={{ width: 26, height: 26, borderRadius: 7 }} />
        <Label size={17} weight="heavy">OTOFY SETUP</Label>
      </View>
      <Pressable testID="skip" accessibilityRole="button" onPress={finish} style={[s.center, { minHeight: 38, paddingHorizontal: 10 }]}>
        <Label muted size={13} weight="bold">{t.skip}</Label>
      </Pressable>
    </View>

    <ScrollView ref={stepsScrollRef} horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 6, paddingBottom: 10 }}>
      {stepLabels.map((lbl, idx) => {
        const active = step === idx;
        return <Pressable key={lbl} onPress={() => setStep(idx as 0 | 1 | 2 | 3 | 4)} style={[s.center, {
          paddingHorizontal: 12, minHeight: 32, borderRadius: 999,
          backgroundColor: active ? colors.primary : colors.chip,
          borderWidth: 1, borderColor: active ? colors.primary : colors.border,
        }]}>
          <Label size={12} weight="bold" style={{ color: active ? colors.onPrimary : colors.ink }}>{lbl}</Label>
        </Pressable>;
      })}
    </ScrollView>

    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.content, { flexGrow: 1, gap: 14, paddingTop: 6 }]}>
      {step === 0 && <>
        <Label size={26} weight="heavy">{ru ? 'Добро пожаловать в Otofy' : 'Welcome to Otofy'}</Label>
        <Label muted size={14}>{ru ? 'Настройте язык интерфейса и тему оформления для комфортного прослушивания.' : 'Choose your preferred language and appearance theme.'}</Label>

        <Label weight="heavy" size={12} muted style={{ textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 4 }}>{t.language}</Label>
        <View style={[s.row, { flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' }]}>
          {languages.map(language => {
            const active = prefs.language === language;
            return <Pressable key={language} accessibilityRole="button"
              style={[s.center, {
                width: '48.5%', minHeight: 42, paddingHorizontal: 12, borderRadius: 14,
                backgroundColor: active ? colors.primary : colors.panel,
                borderWidth: 1, borderColor: active ? colors.primary : colors.border,
              }]}
              onPress={() => setPrefs(p => ({ ...p, language }))}>
              <Label weight="bold" size={13} style={{ color: active ? colors.onPrimary : colors.ink }}>{languageNames[language]}</Label>
            </Pressable>;
          })}
        </View>

        <Label weight="heavy" size={12} muted style={{ textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 4 }}>{ru ? 'Тема оформления' : 'Appearance Theme'}</Label>
        <View style={{ gap: 10 }}>
          {[
            { id: 'light' as const, icon: 'sunny-outline' as Glyph, title: ru ? 'Светлая тема' : 'Light Theme', sub: 'Crystal Liquid Glass', desc: ru ? 'Кристальное жидкое стекло с чистым дневным контрастом' : 'Crystal liquid glass with crisp daytime contrast' },
            { id: 'dark' as const, icon: 'moon-outline' as Glyph, title: ru ? 'Тёмная тема' : 'Dark Theme', sub: 'Obsidian OLED Black', desc: ru ? 'Глубокий обсидиановый OLED чёрный' : 'Deep obsidian OLED black' },
          ].map(th => {
            const active = prefs.theme === th.id;
            return <Pressable key={th.id} accessibilityRole="button"
              onPress={e => switchTheme(th.id, { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
              style={{
                padding: 14, borderRadius: 18, gap: 6,
                backgroundColor: colors.panel,
                borderWidth: active ? 2 : 1, borderColor: active ? colors.primary : colors.border,
              }}>
              <View style={s.space}>
                <View style={[s.row, { gap: 10 }]}>
                  <View style={[s.center, { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.chip, borderWidth: 1, borderColor: colors.border }]}>
                    <Icon name={th.icon} size={20} />
                  </View>
                  <View>
                    <Label weight="heavy" size={15}>{th.title}</Label>
                    <Label muted size={11}>{th.sub}</Label>
                  </View>
                </View>
                {active && <Icon name="checkmark-circle" size={22} color={colors.ink} />}
              </View>
              <Label muted size={12}>{th.desc}</Label>
            </Pressable>;
          })}
        </View>
      </>}

      {step === 1 && <>
        <Label size={24} weight="heavy">{ru ? 'Все возможности Otofy' : 'Everything Otofy has to offer'}</Label>
        <Label muted size={13}>{ru ? 'Современный аудиоплеер с неограниченным доступом к музыке и умными рекомендациями.' : 'A modern music player with unrestricted streaming and smart discovery.'}</Label>
        <View style={{ gap: 10 }}>
          {features.map(f => (
            <GlassCard key={f.tag} style={{ padding: 16, gap: 8 }}>
              <View style={[s.row, { gap: 12 }]}>
                <View style={[s.center, { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.primary }]}>
                  <Icon name={f.icon} size={22} color={colors.onPrimary} />
                </View>
                <View style={s.grow}>
                  <Label muted size={10} weight="heavy" style={{ letterSpacing: 0.9 }}>{f.tag}</Label>
                  <Label weight="heavy" size={16}>{f.title}</Label>
                </View>
              </View>
              <Label muted size={13}>{f.desc}</Label>
            </GlassCard>
          ))}
        </View>
      </>}

      {step === 2 && <>
        <View style={[s.row, { gap: 6 }]}>
          <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.chip, borderWidth: 1, borderColor: colors.border }}>
            <Label size={10} weight="heavy" style={{ letterSpacing: 0.8 }}>{ru ? 'НЕОБЯЗАТЕЛЬНО' : 'OPTIONAL'}</Label>
          </View>
        </View>
        <Label size={24} weight="heavy">Otofy Cloud Sync</Label>
        <Label muted size={13}>
          {ru
            ? 'Otofy работает 100% локально без аккаунта. Но с бесплатным Otofy Cloud ваши лайки и плейлисты мгновенно синхронизируются между ПК и телефоном.'
            : 'Otofy works 100% locally without an account. With free Otofy Cloud, likes and playlists sync between Desktop and Mobile.'}
        </Label>
        <Account />
      </>}

      {step === 3 && <>
        <Label size={24} weight="heavy">{ru ? 'Любимые жанры' : 'Favorite Genres'}</Label>
        <Label muted size={13}>{ru ? 'Выберите жанры — Otofy соберёт еженедельные подборки и будет обновлять их каждые 7 дней.' : 'Pick genres you love for Weekly Picks refreshed every 7 days.'}</Label>
        <View style={[s.row, { flexWrap: 'wrap', gap: 8 }]}>
          {orderedGenres.slice(0, 28).map(g => {
            const active = pickedGenres.includes(g.id);
            return <Pressable key={g.id} onPress={() => setPickedGenres(prev => active ? prev.filter(x => x !== g.id) : [...prev, g.id])}
              style={[s.row, {
                paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, gap: 7,
                backgroundColor: active ? colors.primary : colors.panel,
                borderWidth: 1, borderColor: active ? colors.primary : colors.border,
              }]}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: active ? colors.onPrimary : g.accentColor }} />
              <Label size={13} weight="bold" style={{ color: active ? colors.onPrimary : colors.ink }}>{g.name}</Label>
            </Pressable>;
          })}
        </View>
      </>}

      {step === 4 && <>
        <Label size={24} weight="heavy">{ru ? 'Выберите любимых артистов' : 'Choose Favorite Artists'}</Label>
        <Label muted size={13}>{ru ? 'Это настроит вашу персональную «Мою волну» на главном экране.' : 'This calibrates your personal My Wave station.'}</Label>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {CURATED_ARTISTS.slice(0, 24).map(a => {
            const active = pickedArtists.includes(a.name);
            return <Pressable key={a.name} onPress={() => setPickedArtists(prev => active ? prev.filter(x => x !== a.name) : [...prev, a.name].slice(0, 12))}
              style={[s.row, {
                width: '48.3%', padding: 9, borderRadius: 15, gap: 9,
                backgroundColor: active ? colors.primary : colors.panel,
                borderWidth: 1, borderColor: active ? colors.primary : colors.border,
              }]}>
              {a.avatarUrl && <Image source={{ uri: a.avatarUrl }} style={{ width: 34, height: 34, borderRadius: 17 }} />}
              <View style={s.grow}>
                <Label weight="bold" size={12} numberOfLines={1} style={{ color: active ? colors.onPrimary : colors.ink }}>{a.name}</Label>
                <Label size={10} numberOfLines={1} style={{ color: active ? (colors.dark ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.75)') : colors.muted }}>{a.genre}</Label>
              </View>
            </Pressable>;
          })}
        </View>
      </>}
    </ScrollView>

    <View style={[s.space, { paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.panel }]}>
      {step > 0 ? <Pressable onPress={() => setStep((step - 1) as 0 | 1 | 2 | 3)} style={[s.center, { minHeight: 44, paddingHorizontal: 14 }]}>
        <Label weight="bold" size={14}>{t.back}</Label>
      </Pressable> : <View />}
      <Primary
        icon={step === 4 ? 'checkmark' : 'arrow-forward'}
        label={nextLabel}
        press={() => step < 4 ? setStep((step + 1) as 1 | 2 | 3 | 4) : finish()}
      />
    </View>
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
      ? page !== 'library' || g.category === 'lists'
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
      {fuzzy && <View style={s.space}><Label muted>{t.similar}</Label>
        <Button name="close" label={t.reset} press={() => { setFuzzy(false); select(null); }} />
      </View>}
      {!group && <Chips data={(page === 'library' ? ['all','lists','artists','albums'] : ['all','songs','lists','artists','albums']) as readonly Category[]} current={filter}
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
  const { songs, lists, liked, history, t, prefs, switchTheme, colors } = useOtofy();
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
  const [tabFade] = useState(() => new Animated.Value(1));
  const [tabSlide] = useState(() => new Animated.Value(0));
  useFocusEffect(useCallback(() => {
    if (!prefs.reducedMotion) {
      tabFade.setValue(0.65);
      tabSlide.setValue(10);
      Animated.parallel([
        Animated.timing(tabFade, { toValue: 1, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.spring(tabSlide, { toValue: 0, speed: 34, bounciness: 4, useNativeDriver: true }),
      ]).start();
    }
    if (!key) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => sub.remove();
  }, [key, back, prefs.reducedMotion, tabFade, tabSlide]));
  const open = (id: string) => { Keyboard.dismiss(); setKey(id); };
  return <View style={s.grow}>
    <Background />
    {prefs.welcome ? <Welcome /> : <SafeAreaView style={s.grow} edges={['top','left','right']}>
      <Animated.View style={[s.grow, { opacity: tabFade, transform: [{ translateY: tabSlide }] }]}>
        <View style={[s.grow,{opacity:key?0:1}]} importantForAccessibility={key?'no-hide-descendants':'auto'} pointerEvents={key?'none':'auto'}>
        {page === 'home' ? <ScrollView contentContainerStyle={s.content}>
          <View style={[s.space, { minHeight: 56, marginBottom: 8, paddingRight: __DEV__ ? 44 : 0 }]}>
            <View style={[s.row, { gap: 10 }]}>
              <Image source={require('../assets/otofy.png')} style={{ width: 28, height: 28, borderRadius: 7 }} />
              <Label weight="heavy" size={26}>otofy</Label>
            </View>
            <View style={s.row}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={colors.dark ? t.light : t.dark}
                onPress={e => switchTheme(colors.dark ? 'light' : 'dark', { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
                style={({ pressed }) => [s.icon, { opacity: pressed ? 0.45 : 1 }]}
              >
                <Icon name={colors.dark ? 'sunny-outline' : 'moon-outline'} size={22} />
              </Pressable>
              <Button name="settings-outline" label={t.settings} testID="settings" press={() => router.navigate('/settings')} />
            </View>
          </View>
          <Home open={open} />
        </ScrollView> : <Catalog page={page} open={open} groups={groups} back={back} />}
        </View>
        {key==='genres' && <View style={{position:'absolute',inset:0}}><Genres open={open} back={back}/></View>}
        {/^(genre|daily|mood|weekly|wave):/.test(key) && <View style={{position:'absolute',inset:0}}><Scene key={key} id={key} back={back}/></View>}
        {isMix(key) && <View style={{position:'absolute',inset:0}}>
          <Discover key={key} kind={key} open={open} back={back}/>
        </View>}
        {group && <View style={{ position: 'absolute', inset:0 }}>
          <Catalog key={key} page={page} open={open} groups={groups} group={group} back={back} />
        </View>}
      </Animated.View>
    </SafeAreaView>}
  </View>;
}
