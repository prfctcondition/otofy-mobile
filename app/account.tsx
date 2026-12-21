import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Account } from '../src/Account';
import { useOtofy } from '../src/context';
import { Background, Button, Label, s } from '../src/ui';

export default function AccountScreen() {
  const { prefs, t } = useOtofy();
  return <View style={s.grow}>
    <Background />
    <SafeAreaView style={s.grow}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
        <View style={[s.row, { minHeight: 64, gap: 8 }]}>
          <Button name="arrow-back" label={t.back} press={() => router.back()} />
          <Label size={25} weight="heavy" style={s.grow}>
            {prefs.language === 'ru' ? 'Аккаунт и синхронизация' : 'Account & Cloud Sync'}
          </Label>
        </View>
        <Account />
      </ScrollView>
    </SafeAreaView>
  </View>;
}
