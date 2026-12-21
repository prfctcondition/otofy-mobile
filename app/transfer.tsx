import { getDocumentAsync } from 'expo-document-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import player from '../modules/otofy-player';
import { useOtofy } from '../src/context';
import type { Preview } from '../src/importPlan';
import * as db from '../src/library';
import { codeFor, maxCode, parseTransfer, wire } from '../src/transfer';
import { Art, Background, Button, Heading, Icon, Label, Primary, s } from '../src/ui';

export default function Transfer() {
  const { t, colors, refresh, songs, lists, cloud } = useOtofy();
  const { list } = useLocalSearchParams<{ list?: string }>();
  const playlist = lists.find(p => p.id === Number(list));
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<Preview>();
  const [copy, setCopy] = useState(true);
  const panel = { padding: 16, gap: 12, borderRadius: 18, backgroundColor: colors.panel,
    borderWidth: 1, borderColor: colors.border };
  const conflicts = plan?.rows.filter(row => row.conflict).length ?? 0;
  const stats = (pairs: [string,number][]) => pairs.map(([label,n]) => label + ' · ' + n).join('\n');
  async function run(work: () => Promise<void>, error: string) {
    if (busy) return;
    Keyboard.dismiss();
    setBusy(true);
    try { await work(); }
    catch { Alert.alert(t.transfer, error); }
    finally { setBusy(false); }
  }
  async function read(file: boolean) {
    const target = db.db;
    let source = text;
    if (file) {
      const result = await getDocumentAsync({ type: '*/*', copyToCacheDirectory: false });
      if (result.canceled) return;
      source = await player.readTransfer(result.assets[0].uri);
    }
    if (target !== db.db) throw Error('Profile changed');
    const data = parseTransfer(source);
    setPlan(db.prepare(data, true));
    setCopy(true);
  }
  async function save() {
    if (await player.saveTransfer(db.exportLibrary())) Alert.alert(t.exported);
  }
  async function apply() {
    if (!plan) return;
    const result = db.restore(plan);
    if (result.playlists || result.likes || result.extras) cloud.dirty();
    refresh();
    setPlan(undefined);
    setText('');
    Alert.alert(t.importedOk, stats([[t.lists,result.playlists],[t.songs,result.tracks],[t.liked,result.likes],
      [t.metadata,result.extras],[t.unavailable,plan.missing],[t.omitted,plan.skipped + plan.data.skipped],
      [t.unchecked,plan.data.unverified]]));
  }
  const back = () => plan ? setPlan(undefined) : router.back();
  return <View style={s.grow}>
    <Background />
    <SafeAreaView style={s.grow}>
      <ScrollView key={plan ? 'review' : 'start'} keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.content, { gap: 16 }]}>
        <View style={[s.row, { minHeight: 66 }]}>
          <Button name="arrow-back" label={t.back} press={back} disabled={busy} />
          <Label size={25} weight="heavy" style={s.grow}>{plan ? t.review : playlist ? t.code : t.transfer}</Label>
        </View>
        {busy && <ActivityIndicator color={colors.ink} />}
        {playlist ? <View style={panel}>
          <Art id={'p' + playlist.id} ids={playlist.items.map(i => i.trackId)} size={120} />
          <Label weight="heavy" size={24}>{playlist.name}</Label>
          <Label muted>{t.songCount(playlist.items.length)}</Label>
          <Label muted>{t.hint}</Label>
          <Primary icon="copy-outline" label={t.copyCode} disabled={busy} press={() => run(async () => {
            const code = codeFor(playlist.name, playlist.items.map(i => wire(songs[i.trackId])));
            await player.copyCode(code);
            Alert.alert(t.copied);
          }, t.tooLong)} />
        </View> : plan ? <>
          <View style={panel}>
            <Label weight="bold" size={20}>{plan.data.kind === 'alpha' ? t.fromAlpha : plan.data.kind === 'code' ? 'OTO-…' : 'Otofy · .oto'}</Label>
            <Label>{stats([[t.lists,plan.rows.length-plan.skipped],[t.songs,plan.tracks.size],
              [t.liked,plan.likes.length],[t.history,plan.recent.length],[t.unavailable,plan.missing],
              [t.metadata,plan.data.followedArtists.length + plan.data.savedAlbums.length],
              [t.omitted,plan.skipped + plan.data.skipped],[t.unchecked,plan.data.unverified]])}</Label>
            {!!plan.missing && <Label muted size={14}>{t.missingHint}</Label>}
            <Label muted size={14}>{t.noChange}</Label>
            {conflicts > 0 && <>
              <Label weight="bold">{t.sameName} · {conflicts}</Label>
              {[true,false].map(flag => <Pressable key={String(flag)} accessibilityRole="radio"
                accessibilityState={{checked: copy === flag}} style={[s.row,{minHeight: 48, gap: 10}]}
                onPress={() => { setPlan(db.prepare(plan.data,flag)); setCopy(flag); }}>
                <Icon name={copy === flag ? 'radio-button-on' : 'radio-button-off'} />
                <Label style={s.grow}>{flag ? t.copyList : t.skipLists}</Label>
              </Pressable>)}
            </>}
          </View>
          <Primary testID="apply-transfer" label={t.apply} icon="download-outline" disabled={busy}
            press={() => run(apply, t.transferError)} />
          <Pressable onPress={back} accessibilityRole="button" style={[s.center,{minHeight: 48}]}><Label>{t.cancel}</Label></Pressable>
          {plan.rows.map(p => <View key={p.fingerprint} style={panel}>
            <Label weight="bold" size={18}>{p.name}</Label>
            <Label muted>{t.songCount(p.ids.length)}{p.skip ? ' · ' + (p.duplicate ? t.already : t.omitted) : ''}</Label>
            {p.tracks.slice(0, 4).map((song,i) => <Label key={i} size={14} numberOfLines={1}>
              {i + 1}. {song.title} · {song.artist || t.unknown}
            </Label>)}
          </View>)}
        </> : <>
          <View style={panel}>
            <Label muted>{t.hint}</Label>
            <Primary testID="read-backup" label={t.importFile} icon="folder-open-outline" disabled={busy}
              press={() => run(() => read(true), t.invalid)} />
            <Primary testID="export-backup" label={t.exportFile} icon="download-outline" disabled={busy}
              press={() => run(save, t.transferError)} />
          </View>
          <View style={panel}>
            <Heading>{t.code}</Heading>
            <TextInput accessibilityLabel={t.code} testID="oto-code" multiline autoCorrect={false} autoCapitalize="none" maxLength={maxCode+1}
              value={text} onChangeText={setText} placeholder={t.enterCode} placeholderTextColor={colors.muted}
              style={{ backgroundColor: colors.raised, color: colors.ink, fontSize: 15, padding: 12, borderRadius: 14,
                textAlignVertical: 'top', minHeight: 108, maxHeight: 160 }} />
            <Primary label={t.inspect} icon="search-outline" disabled={!text.trim() || busy}
              press={() => run(() => read(false), t.invalid)} />
          </View>
        </>}
      </ScrollView>
    </SafeAreaView>
  </View>;
}
