import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { genres } from './catalogData';
import { useOtofy } from './context';
import { Button, Icon, Label, Primary, s } from './ui';

const CATEGORY_ORDER = [
  'Hip-Hop & Rap',
  'Rock, Metal & Alt',
  'Electronic & Internet',
  'Bass & Dubstep',
  'Hard & Rave',
];

export function GenrePickerModal({
  visible,
  initial,
  onSave,
  onClose,
}: {
  visible: boolean;
  initial: string[];
  onSave: (genreIds: string[]) => void;
  onClose: () => void;
}) {
  const { colors, prefs, t } = useOtofy();
  const ru = prefs.language === 'ru';
  const [selected, setSelected] = useState<string[]>(initial);

  const grouped = useMemo(() => {
    return CATEGORY_ORDER.map(cat => ({
      category: cat,
      items: genres.filter(g => g.category === cat),
    })).filter(g => g.items.length > 0);
  }, []);

  const toggle = (id: string) => {
    setSelected(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  return (
    <Modal visible={visible} animationType={prefs.reducedMotion ? 'none' : 'slide'} onRequestClose={onClose}>
      <SafeAreaView style={[s.grow, { backgroundColor: colors.bg }]}>
        <View style={[s.space, { paddingHorizontal: 16, minHeight: 58, borderBottomWidth: 1, borderColor: colors.border }]}>
          <View style={[s.row, { gap: 8 }]}>
            <Icon name="sparkles" size={19} color={colors.ink} />
            <Label weight="heavy" size={18}>{ru ? 'Любимые жанры' : 'Favorite Genres'}</Label>
          </View>
          <Button name="close" label={t.close} press={onClose} />
        </View>

        <ScrollView contentContainerStyle={{ padding: 16, gap: 18 }}>
          <Label muted size={13}>
            {ru
              ? 'Выберите любые жанры — Otofy соберёт еженедельные подборки и будет тихо обновлять их каждые 7 дней.'
              : 'Pick any genres you love — Otofy generates weekly mixes and quietly refreshes them every 7 days.'}
          </Label>
          {grouped.map(group => (
            <View key={group.category} style={{ gap: 10 }}>
              <Label weight="heavy" size={15}>{group.category}</Label>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {group.items.map(g => {
                  const active = selected.includes(g.id);
                  return (
                    <Pressable
                      key={g.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => toggle(g.id)}
                      style={({ pressed }) => [
                        s.row,
                        {
                          paddingHorizontal: 13,
                          paddingVertical: 9,
                          borderRadius: 14,
                          gap: 8,
                          backgroundColor: active ? colors.primary : colors.panel,
                          borderWidth: 1,
                          borderColor: active ? colors.primary : colors.border,
                          opacity: pressed ? 0.72 : 1,
                        },
                      ]}
                    >
                      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: active ? colors.onPrimary : g.accentColor }} />
                      <Label weight="bold" size={13} style={{ color: active ? colors.onPrimary : colors.ink }}>
                        {g.name}
                      </Label>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}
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
            },
          ]}
        >
          <Label weight="bold" size={13}>
            {ru ? `Выбрано: ${selected.length}` : `Selected: ${selected.length}`}
          </Label>
          <Primary
            icon="checkmark"
            label={t.save}
            press={() => {
              onSave(selected);
              onClose();
            }}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}
