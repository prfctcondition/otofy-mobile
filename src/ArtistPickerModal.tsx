import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { searchArtists } from './catalogs';
import { useOtofy } from './context';
import { Button, Icon, Label, Primary, s } from './ui';

type SeedArtist = { name: string; genre: string; accent: string; avatarUrl?: string };

const CATEGORIES = ['All', 'Hip-Hop', 'Phonk', 'Rock', 'Electronic', 'Pop', 'Indie', 'Metal'] as const;

// Exact curated artist catalog & real portrait URLs from Otofy Desktop OnboardingModal.tsx
export const CURATED_ARTISTS: SeedArtist[] = [
  { name: 'Kordhell', genre: 'Phonk', accent: '#9f1239', avatarUrl: 'https://yt3.googleusercontent.com/7-4MjHxfx_2QHaTmct11HA42FscZIo_HldDrj3tUFeSjKHzT0hP-G6KUv_t7YDavim_mEPQ4uQ=s200-c' },
  { name: 'DVRST', genre: 'Phonk', accent: '#be123c', avatarUrl: 'https://yt3.googleusercontent.com/6rrXBMoUBEKwVPKNR4jbo_dafu0L0TQkhbBteyk2IZdLIzzdEz6lxklTOkuSQnNRz__eQQcTZjO53GzB=s200-c' },
  { name: 'Ghostface Playa', genre: 'Phonk', accent: '#6d28d9', avatarUrl: 'https://yt3.googleusercontent.com/yRmwlYY7ow3Tl0NFQreDJpUTxZ90nNwzyHrvLaWXClOqIeUfKWeT9_tO4nKhgV0MmBzKlLBPWUU=s200-c' },
  { name: 'Shadxwbxrn', genre: 'Phonk', accent: '#c2410c', avatarUrl: 'https://yt3.googleusercontent.com/BcZMenqET5GTMLyCLXZRwbysy0DNYXY3zvIw1pAM3jiDq-J86djJjmwzYy1IlaT9mi-jD4h2Yw=s200-c' },
  { name: 'INTERWORLD', genre: 'Phonk', accent: '#0e7490', avatarUrl: 'https://yt3.googleusercontent.com/oCvzk0TlYyRPtP_rVg4yPmFKjhOAzF7iOMvGQH9n0bpWv2ZBAlCbjTrml4Z5pXXf1q69lWyauA=s200-c' },
  { name: 'The Weeknd', genre: 'Pop', accent: '#b91c1c', avatarUrl: 'https://lh3.googleusercontent.com/U-SAmNOu4TynE818gLCfKsuHZ0U5YNEtO9mrjSI9WCCKERs98LzrCal5kajBBTQNwdcisoB2Bn-pHp4=s200-c' },
  { name: 'Travis Scott', genre: 'Hip-Hop', accent: '#92400e', avatarUrl: 'https://yt3.googleusercontent.com/r9k_FpAswxhQnl_cudiaT2ocWFccR6SzEFXgZ9a12iR5eDPSILlIL2EQewyQ-yYSt1JFyH1pqnoBXxs=s200-c' },
  { name: 'Drake', genre: 'Hip-Hop', accent: '#1d4ed8', avatarUrl: 'https://yt3.googleusercontent.com/MxNjcRJ-uK4Xvx7u90IhEFLQM8x9LIGTA9VCKHq5U4Wn2jOgiWaMtg-qz329SIzqnCyhdCCB3MpdAGs=s200-c' },
  { name: 'Kendrick Lamar', genre: 'Hip-Hop', accent: '#047857', avatarUrl: 'https://yt3.googleusercontent.com/uB8Magh99SvDyT_mcDYeNYxlVZ_F9WN-cJtAFMHw_Q-_N_8y5-uZiay8-EZSKKloNoWxymBzVehSF4PN=s200-c' },
  { name: 'Kanye West', genre: 'Hip-Hop', accent: '#27272a', avatarUrl: 'https://lh3.googleusercontent.com/IFlc3sf6sHV3TAZ_5vhyHQiKb9D4AdSlDkiTSgsRiicnzLASXwVr1n22EEg6Vtd2XBlyJslm8xlYiA=s200-c' },
  { name: 'Eminem', genre: 'Hip-Hop', accent: '#334155', avatarUrl: 'https://lh3.googleusercontent.com/JFI6JZrS-Lco4UdpqDfHY5Wgwy51VXWxmNdI7bCBU5CDlIpN6WWyisZ7MGlpjbrxEGYMFpsqoR_UwcE=s200-c' },
  { name: 'Post Malone', genre: 'Hip-Hop', accent: '#b45309', avatarUrl: 'https://lh3.googleusercontent.com/48LfK4z6o-CCEWgHQnQfg0ltcT9tbZSN0qjSh0FSJsJI5GF48j2-pH219ciG1ML-PI80ZGD4Vz6sjg=s200-c' },
  { name: 'Juice WRLD', genre: 'Hip-Hop', accent: '#a21caf', avatarUrl: 'https://yt3.googleusercontent.com/6YKQ7fDb3ISfzNUjpJnXX1FLw9EQ8eK5qHa07VANJtkaGagUtqtHiAOKz2AJ1AoASNacrCeg8pd35ao=s200-c' },
  { name: 'Lil Peep', genre: 'Hip-Hop', accent: '#db2777', avatarUrl: 'https://yt3.googleusercontent.com/TbvXoTXJz8a2xfkJxZsI0riSyrUSibnVHBFxhHTeJefWY-2-60x0VhUPkO89uF3CGOPLalsTTM-OlEeI=s200-c' },
  { name: 'Miyagi & Эндшпиль', genre: 'Hip-Hop', accent: '#92400e', avatarUrl: 'https://yt3.googleusercontent.com/wUMilVdi6oF6T4Wgb-tXRmVh11b7bPtXWg3ZbMLS33GicZ6q-4YbuWRUIgsuf47QleZmGfEr9sEw8ShzVQ=s200-c' },
  { name: 'Oxxxymiron', genre: 'Hip-Hop', accent: '#0369a1', avatarUrl: 'https://yt3.googleusercontent.com/VQFSi8rivXGVoh_8IOz3TuyZ_ZEgYHtZTHHLHUTwszOEfbjIdr_0PcJY20Zc5U1pprsv4oae8u-mxxU=s200-c' },
  { name: 'PHARAOH', genre: 'Hip-Hop', accent: '#5b21b6', avatarUrl: 'https://lh3.googleusercontent.com/jZrLc4z8raQg-YEmh7tO9Y8FUTyEnRNvkLLfSs-BsEB5Do2U_qRM1uXvpAixJnizItPZVrOgnVg9C9g=s200-c' },
  { name: 'SALUKI', genre: 'Hip-Hop', accent: '#3f3f46', avatarUrl: 'https://yt3.googleusercontent.com/iyfGkGXSKiQTIypgBHjls-hluup_Z-OIEWlaj5HJUQfkZKHzYk4CrUGcpbCnKfBAxH9mv_kZzXF8Sw=s200-c' },
  { name: 'Linkin Park', genre: 'Rock', accent: '#1d4ed8', avatarUrl: 'https://lh3.googleusercontent.com/uE72emEZFH3TVtCZoIFYKmnf7vsb42RYQxb4X-lonyqPQuS_mLtKpLfBQ5JdHwUijfQo06BtSB7LoQ=s200-c' },
  { name: 'Nirvana', genre: 'Rock', accent: '#ca8a04', avatarUrl: 'https://yt3.googleusercontent.com/yoFwkvvbmM3u7q0VM_HpjCnsaViQx3gWuycm5OsdmRqWBHL4LyIpNQ5kemdcoW7zrGETTutR_5c_xk8=s200-c' },
  { name: 'Rammstein', genre: 'Metal', accent: '#991b1b', avatarUrl: 'https://lh3.googleusercontent.com/5n-50qHOrMGyff90gyOB-6BXtoBTXQlBojztu06xVhk1_PhdFVF4XB_0wzjrWMiLVA0USgv-san0j0k=s200-c' },
  { name: 'Deftones', genre: 'Metal', accent: '#115e59', avatarUrl: 'https://lh3.googleusercontent.com/7eRx2PBSECk4sHidGdOV2QHLS6KYEM7o_xWqNhQ-ZbMzUovN0S6mkVVtMVEXlqctZ5q9fOwB7_2Itgg=s200-c' },
  { name: 'Arctic Monkeys', genre: 'Indie', accent: '#92400e', avatarUrl: 'https://yt3.googleusercontent.com/kbPRnnOmWPXIb35ygxKvXt2a_745AVUkAUeFMqOUxbKx8T_I0f1JUfK3G43-_xUldK16-KrU2cj43i0=s200-c' },
  { name: 'The Neighbourhood', genre: 'Indie', accent: '#3f3f46', avatarUrl: 'https://lh3.googleusercontent.com/J19IDTPTPVFTr0WvJocjskYePdfGuJLJl8wVqKg1cJ3PRMKRg1k-bGjQ6PF9PbgLnw95APtKV0gXIrw=s200-c' },
  { name: 'Король и Шут', genre: 'Rock', accent: '#b91c1c', avatarUrl: 'https://yt3.googleusercontent.com/xw3xvEHQEWXX8ccMROkcmOjYcYZvKbo7GHzYStl7VRXehxqE-yXirXpSB1KckLYoTsn9UpH4pnfC1aY=s200-c' },
  { name: 'Кино', genre: 'Rock', accent: '#334155', avatarUrl: 'https://yt3.ggpht.com/ytc/AIdro_m7A-puWYGi4-6hzDCgLWIfCyIEg87vsrGOVjJDFuMvUg=s200-c' },
  { name: 'Три дня дождя', genre: 'Rock', accent: '#1e40af', avatarUrl: 'https://yt3.ggpht.com/ytc/AIdro_mh4kt6VaYTL077ddRxOvNlMSs2ouMUvvLAeWbL76NrFwo=s200-c' },
  { name: 'Bring Me The Horizon', genre: 'Metal', accent: '#9f1239', avatarUrl: 'https://yt3.googleusercontent.com/YgsyFk3KZHvI5cYtcGOcWYwbpu_GJc-IbPeWyF_Xzy2JIDwL1cPefog1szowNlvuIJ-_OkpoyWOYxhg=s200-c' },
  { name: 'Daft Punk', genre: 'Electronic', accent: '#ca8a04', avatarUrl: 'https://lh3.googleusercontent.com/qLhu6Py_4_xoBsoubKQsXlhOQGqU9YU1ZRAbFusF0LlrPkXbbpu7bEh-k_ZtE4JwLgubvucAQqcK1hRk=s200-c' },
  { name: 'The Prodigy', genre: 'Electronic', accent: '#65a30d', avatarUrl: 'https://lh3.googleusercontent.com/T6tDVkRwiyBctIvUpMYd8RWaH2V0BsNkqZnmrxxkY8An2t2_htNtHRZeYDJBopu-p3GC2wq1OvHB9F4=s200-c' },
  { name: 'Fred again..', genre: 'Electronic', accent: '#0284c7', avatarUrl: 'https://lh3.googleusercontent.com/A_RYzbdTf179VgAVX6dbbviS9Ff6ryikolaxwOtMFDctcvuo7JWPS_OZtS7N77eS7WNwaWYjOnhNX7g=s200-c' },
  { name: 'Skrillex', genre: 'Electronic', accent: '#7c3aed', avatarUrl: 'https://lh3.googleusercontent.com/VV_UrDtHZTdKt-oP2Gcn4D15Oh2kec4yuGRn7F-S7vx7-tit2QfZNys-kL9uyjK0VovAg96LIscl8_FJ=s200-c' },
  { name: 'Gesaffelstein', genre: 'Electronic', accent: '#27272a', avatarUrl: 'https://yt3.googleusercontent.com/O_rI9mhwQw3m0Sq3RqAb4dHHQV05k30zB1KriF9rS0smdQvhj9bcuQAIQClcDAmO3oIq4a91xN1zPUAD=s200-c' },
  { name: 'Billie Eilish', genre: 'Pop', accent: '#059669', avatarUrl: 'https://lh3.googleusercontent.com/tQC4rOL6xz6FhmFr0ggQExxyGbYSOsyveXVSnPBh2WjEyIzQ9pMHablLJ-0GlMBrLBlBrbWQGmzrV6KN=s200-c' },
  { name: 'Lana Del Rey', genre: 'Pop', accent: '#e11d48', avatarUrl: 'https://lh3.googleusercontent.com/CN-IGGdHB9FLirmRDoFj8VPwVJGd1N-WUP7uGyw7tOdJuE2MLwF-oe8xnr3ExERS6sCo-iviC-g3TtrL=s200-c' },
  { name: 'Joji', genre: 'Indie', accent: '#6b21a8', avatarUrl: 'https://lh3.googleusercontent.com/qMz5INk8KDMl9JNUQck7ijuD-o-aJGFT_tw0KPHcxqNUAs5RZD0lkbLkUMhy3p0VFOoKZecEvkbh1BDp=s200-c' },
  { name: 'Gorillaz', genre: 'Indie', accent: '#0d9488', avatarUrl: 'https://lh3.googleusercontent.com/MQ8sTeoDhSNyEItlabM-Bl1kFgCa4r1Rog38K8nokZ8vAIAgoN0omxEk5G6lXBj5azaaUZAvH7xhuRA=s200-c' },
  { name: 'Cigarettes After Sex', genre: 'Indie', accent: '#27272a', avatarUrl: 'https://yt3.googleusercontent.com/ZPa3GuJRbvtOYYgGfslq7XIyzmATk9rncc2RTOFkLh6n4RyYYeGw-_AjqNpOCaC3a02xFHys5EZe97TY=s200-c' },
  { name: 'Tame Impala', genre: 'Indie', accent: '#db2777', avatarUrl: 'https://lh3.googleusercontent.com/onR0ZnuFE6PwBeNwMiaTQHtz5vIbEIV8GJwDj8nEmOHuOvUj0efwFdAtXpfCOnpm-4GBl1IMgmtUNw=s200-c' },
  { name: 'Radiohead', genre: 'Rock', accent: '#475569', avatarUrl: 'https://lh3.googleusercontent.com/G-Vsaq4pw6Bl5Ny4p_wV9obzu_eyZxynQycvCvQru4Wglzfxg4NO9owDKnSlKys_-WRzPEc0O6ydGA=s200-c' },
];

export const CURATED_AVATAR_MAP: Record<string, string> = Object.fromEntries(
  CURATED_ARTISTS.filter(a => a.avatarUrl).map(a => [a.name.toLowerCase(), a.avatarUrl!])
);

export function ArtistPickerModal({
  visible,
  initial,
  initialAvatars,
  onSave,
  onClose,
}: {
  visible: boolean;
  initial: string[];
  initialAvatars?: Record<string, string>;
  onSave: (artists: string[], avatars: Record<string, string>) => void;
  onClose: () => void;
}) {
  const { colors, prefs, t } = useOtofy();
  const ru = prefs.language === 'ru';
  const [selected, setSelected] = useState<string[]>(initial);
  const [avatars, setAvatars] = useState<Record<string, string>>(() => ({ ...(initialAvatars ?? {}) }));
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('All');
  const [remote, setRemote] = useState<SeedArtist[]>([]);
  const [searching, setSearching] = useState(false);

  // Live YT Music artist search when user types >= 2 chars
  useEffect(() => {
    const q = query.trim();
    if (!visible || q.length < 2) {
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const hits = await searchArtists(q, ctrl.signal, 200);
        if (!ctrl.signal.aborted) {
          setRemote(hits.slice(0, 12).map(h => ({ name: h.name, genre: 'YouTube Music', accent: '#1c3061', avatarUrl: h.avatarUrl })));
        }
      } catch {
        if (!ctrl.signal.aborted) setRemote([]);
      } finally {
        if (!ctrl.signal.aborted) setSearching(false);
      }
    }, 320);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, visible]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length >= 2 && remote.length > 0) {
      const localMatches = CURATED_ARTISTS.filter(a => a.name.toLowerCase().includes(q));
      const seen = new Set(localMatches.map(a => a.name.toLowerCase()));
      return [...localMatches, ...remote.filter(r => !seen.has(r.name.toLowerCase()))];
    }
    return CURATED_ARTISTS.filter(a => {
      if (category !== 'All' && a.genre !== category) return false;
      if (q && !a.name.toLowerCase().includes(q) && !a.genre.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [category, query, remote]);

  const toggle = (artist: SeedArtist) => {
    setSelected(prev => {
      if (prev.includes(artist.name)) return prev.filter(x => x !== artist.name);
      return [...prev, artist.name].slice(0, 12);
    });
    if (artist.avatarUrl) {
      setAvatars(prev => ({ ...prev, [artist.name]: artist.avatarUrl! }));
    }
  };

  return (
    <Modal visible={visible} animationType={prefs.reducedMotion ? 'none' : 'slide'} onRequestClose={onClose}>
      <SafeAreaView style={[s.grow, { backgroundColor: colors.bg }]}>
        <View style={[s.space, { paddingHorizontal: 16, minHeight: 58, borderBottomWidth: 1, borderColor: colors.border }]}>
          <View style={[s.row, { gap: 8 }]}>
            <Icon name="pulse" size={20} color={colors.ink} />
            <Label weight="heavy" size={18}>{ru ? 'Артисты для Моей волны' : 'Favorite Artists'}</Label>
          </View>
          <Button name="close" label={t.close} press={onClose} />
        </View>

        <View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 10 }}>
          <Label muted size={13}>
            {ru
              ? 'Выберите 3 или больше любимых артистов — Моя волна будет строиться строго по вашему выбору.'
              : 'Choose 3 or more favorite artists to calibrate your personal My Wave stream.'}
          </Label>
          <View
            style={[
              s.row,
              {
                borderRadius: 14,
                backgroundColor: colors.panel,
                borderWidth: 1,
                borderColor: colors.border,
                paddingLeft: 12,
                gap: 8,
              },
            ]}
          >
            <Icon name="search" size={18} color={colors.muted} />
            <TextInput
              value={query}
              onChangeText={v => {
                setQuery(v);
                if (v.trim().length < 2) setRemote([]);
              }}
              placeholder={ru ? 'Поиск артиста…' : 'Search artists or bands…'}
              placeholderTextColor={colors.muted}
              style={[s.grow, { minHeight: 46, fontSize: 14, color: colors.ink }]}
            />
            {searching && <ActivityIndicator size="small" color={colors.ink} style={{ marginRight: 10 }} />}
            {!!query && !searching && <Button name="close" label={t.reset} press={() => { setQuery(''); setRemote([]); }} />}
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7, paddingBottom: 4 }}>
            {CATEGORIES.map(cat => {
              const active = category === cat;
              return (
                <Pressable
                  key={cat}
                  onPress={() => setCategory(cat)}
                  style={[
                    s.center,
                    {
                      paddingHorizontal: 13,
                      minHeight: 34,
                      borderRadius: 999,
                      backgroundColor: active ? colors.primary : colors.chip,
                      borderWidth: 1,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Label size={12} weight="bold" style={{ color: active ? colors.onPrimary : colors.ink }}>
                    {cat === 'All' ? t.all : cat}
                  </Label>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {list.map(artist => {
            const picked = selected.includes(artist.name);
            const photo = artist.avatarUrl || avatars[artist.name] || CURATED_AVATAR_MAP[artist.name.toLowerCase()];
            return (
              <Pressable
                key={artist.name}
                accessibilityRole="button"
                accessibilityState={{ selected: picked }}
                onPress={() => toggle(artist)}
                style={({ pressed }) => [
                  s.row,
                  {
                    width: '48.3%',
                    padding: 10,
                    gap: 10,
                    borderRadius: 16,
                    backgroundColor: picked ? colors.primary : colors.panel,
                    borderWidth: 1,
                    borderColor: picked ? colors.primary : colors.border,
                    opacity: pressed ? 0.72 : 1,
                  },
                ]}
              >
                {photo ? (
                  <Image source={{ uri: photo }} style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: artist.accent }} />
                ) : (
                  <View style={[s.center, { width: 38, height: 38, borderRadius: 19, backgroundColor: artist.accent }]}>
                    <Label weight="heavy" size={14} style={{ color: '#ffffff' }}>
                      {artist.name.slice(0, 2).toUpperCase()}
                    </Label>
                  </View>
                )}
                <View style={s.grow}>
                  <Label
                    weight="bold"
                    size={13}
                    numberOfLines={1}
                    style={{ color: picked ? colors.onPrimary : colors.ink }}
                  >
                    {artist.name}
                  </Label>
                  <Label
                    size={11}
                    numberOfLines={1}
                    style={{ color: picked ? (colors.dark ? 'rgba(0,0,0,0.65)' : 'rgba(255,255,255,0.75)') : colors.muted }}
                  >
                    {artist.genre}
                  </Label>
                </View>
                {picked && <Icon name="checkmark-circle" size={18} color={colors.onPrimary} />}
              </Pressable>
            );
          })}
        </ScrollView>

        <View
          style={[
            s.space,
            {
              paddingHorizontal: 16,
              paddingVertical: 12,
              borderTopWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.panel,
              gap: 12,
            },
          ]}
        >
          <View>
            <Label weight="bold" size={13}>
              {ru ? `Выбрано: ${selected.length}` : `Selected: ${selected.length}`}
            </Label>
            {selected.length > 0 && (
              <Pressable onPress={() => setSelected([])}>
                <Label muted size={12}>{ru ? 'Очистить' : 'Clear'}</Label>
              </Pressable>
            )}
          </View>
          <Primary
            icon="checkmark"
            label={t.save}
            press={() => {
              const mergedAvatars: Record<string, string> = { ...avatars };
              for (const name of selected) {
                if (!mergedAvatars[name] && CURATED_AVATAR_MAP[name.toLowerCase()]) {
                  mergedAvatars[name] = CURATED_AVATAR_MAP[name.toLowerCase()];
                }
              }
              onSave(selected, mergedAvatars);
              onClose();
            }}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}
