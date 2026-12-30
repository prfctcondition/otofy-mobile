import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOtofy } from '../src/context';
import { Background, Button, GlassCard, Icon, Label, Primary, SecondaryButton, SpringPressable, s } from '../src/ui';

export default function ConnectScreen() {
  const { colors, t, prefs, lanConnect } = useOtofy();
  const ru = prefs.language === 'ru';
  const [address, setAddress] = useState(
    lanConnect.saved ? `${lanConnect.saved.host}:${lanConnect.saved.port}` : ''
  );
  const [pin, setPin] = useState('');
  const [pairing, setPairing] = useState(false);
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (!lanConnect.saved) {
      void lanConnect.discover().then(found => {
        if (found.length > 0 && !address) {
          setAddress(`${found[0].host}:${found[0].port}`);
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePair = async () => {
    setLocalError('');
    if (!address.trim()) {
      setLocalError(ru ? 'Введите IP-адрес ПК из настроек Otofy Desktop' : 'Enter Desktop IP address');
      return;
    }
    if (pin.trim().length !== 6) {
      setLocalError(ru ? 'Введите 6-значный PIN-код с ПК' : 'Enter the 6-digit PIN from Desktop');
      return;
    }
    setPairing(true);
    try {
      const res = await lanConnect.pair(address, pin);
      if (!res.ok) {
        setLocalError(res.error || (ru ? 'Не удалось подключиться' : 'Failed to connect'));
      } else {
        setPin('');
      }
    } finally {
      setPairing(false);
    }
  };

  const desktopState = lanConnect.desktopDevice?.state;
  const volPercent = Math.round((desktopState?.volume ?? 0.8) * 100);

  return (
    <View style={s.grow}>
      <Background />
      <SafeAreaView style={s.grow}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[s.content, { paddingHorizontal: 18, gap: 14 }]}
        >
          <View style={[s.row, { marginLeft: -12, minHeight: 64, gap: 4 }]}>
            <Button name="chevron-back" label={t.back} press={() => router.back()} />
            <Label size={26} weight="heavy" style={s.grow} accessibilityRole="header">
              Otofy Connect
            </Label>
          </View>

          {lanConnect.saved ? (
            <>
              <GlassCard style={{ padding: 16, gap: 12 }}>
                <View style={[s.row, { gap: 12 }]}>
                  <View
                    style={[
                      s.center,
                      {
                        width: 46,
                        height: 46,
                        borderRadius: 15,
                        backgroundColor: colors.primary,
                      },
                    ]}
                  >
                    <Icon name="wifi" size={22} color={colors.onPrimary} />
                  </View>
                  <View style={s.grow}>
                    <Label weight="heavy" size={17} numberOfLines={1}>
                      {lanConnect.saved.serverName}
                    </Label>
                    <View style={[s.row, { gap: 6, marginTop: 2 }]}>
                      <View
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: 4,
                          backgroundColor: lanConnect.connected ? '#10b981' : '#f59e0b',
                        }}
                      />
                      <Label muted size={12}>
                        {lanConnect.connected
                          ? ru
                            ? `Подключено · ${lanConnect.saved.host}:${lanConnect.saved.port}`
                            : `Connected · ${lanConnect.saved.host}:${lanConnect.saved.port}`
                          : lanConnect.connecting
                            ? ru
                              ? 'Подключение…'
                              : 'Connecting…'
                            : ru
                              ? 'Ожидание ПК в Wi-Fi…'
                              : 'Waiting for Desktop on Wi-Fi…'}
                      </Label>
                    </View>
                  </View>
                </View>

                {lanConnect.connected && lanConnect.devices.length > 0 && (
                  <View style={{ gap: 8, marginTop: 4 }}>
                    <Label
                      size={11}
                      weight="heavy"
                      muted
                      style={{ letterSpacing: 0.8, textTransform: 'uppercase' }}
                    >
                      {ru ? 'Воспроизводить на устройстве' : 'Play on device'}
                    </Label>
                    {lanConnect.devices.map(d => {
                      const isSelf = d.deviceId === lanConnect.selfDeviceId;
                      const active = d.isActive;
                      return (
                        <SpringPressable
                          key={d.deviceId}
                          onPress={() => lanConnect.transferPlayback(d.deviceId)}
                          scaleTo={0.97}
                          style={[
                            s.row,
                            {
                              padding: 12,
                              borderRadius: 16,
                              gap: 12,
                              backgroundColor: active ? colors.primary : colors.raised,
                              borderWidth: 1,
                              borderColor: active ? colors.primary : colors.border,
                            },
                          ]}
                        >
                          <View
                            style={[
                              s.center,
                              {
                                width: 38,
                                height: 38,
                                borderRadius: 12,
                                backgroundColor: active
                                  ? colors.dark
                                    ? 'rgba(0,0,0,0.14)'
                                    : 'rgba(255,255,255,0.18)'
                                  : colors.chip,
                              },
                            ]}
                          >
                            <Icon
                              name={
                                d.platform === 'desktop'
                                  ? 'desktop-outline'
                                  : d.platform === 'web'
                                    ? 'globe-outline'
                                    : 'phone-portrait-outline'
                              }
                              size={19}
                              color={active ? colors.onPrimary : colors.ink}
                            />
                          </View>
                          <View style={s.grow}>
                            <Label
                              weight="heavy"
                              size={14}
                              numberOfLines={1}
                              style={{ color: active ? colors.onPrimary : colors.ink }}
                            >
                              {isSelf ? (ru ? 'Этот телефон' : 'This phone') : d.name}
                            </Label>
                            <Label
                              size={12}
                              numberOfLines={1}
                              style={{
                                color: active
                                  ? colors.dark
                                    ? 'rgba(0,0,0,0.68)'
                                    : 'rgba(255,255,255,0.78)'
                                  : colors.muted,
                              }}
                            >
                              {d.state?.track
                                ? `${d.state.track.title} — ${d.state.track.artist}`
                                : active
                                  ? ru
                                    ? 'Активное устройство'
                                    : 'Active device'
                                  : ru
                                    ? 'Нажмите, чтобы перенести звук'
                                    : 'Tap to transfer playback'}
                            </Label>
                          </View>
                          {active && <Icon name="checkmark-circle" size={20} color={colors.onPrimary} />}
                        </SpringPressable>
                      );
                    })}
                  </View>
                )}

                {lanConnect.isControllingRemote && desktopState && (
                  <View
                    style={{
                      marginTop: 4,
                      paddingTop: 12,
                      borderTopWidth: 1,
                      borderTopColor: colors.border,
                      gap: 10,
                    }}
                  >
                    <View style={s.space}>
                      <Label size={13} weight="bold">
                        {ru ? 'Громкость ПК' : 'Desktop Volume'}
                      </Label>
                      <Label size={12} weight="mono" muted>
                        {volPercent}%
                      </Label>
                    </View>
                    <View style={[s.row, { gap: 8 }]}>
                      <Button
                        name="volume-low-outline"
                        label="-10%"
                        press={() =>
                          lanConnect.sendRemoteCommand({
                            action: 'volume',
                            volume: Math.max(0, (desktopState.volume ?? 0.8) - 0.1),
                          })
                        }
                      />
                      <View
                        style={{
                          flex: 1,
                          height: 6,
                          borderRadius: 3,
                          backgroundColor: colors.rail,
                          overflow: 'hidden',
                        }}
                      >
                        <View
                          style={{
                            width: `${volPercent}%`,
                            height: '100%',
                            backgroundColor: colors.ink,
                          }}
                        />
                      </View>
                      <Button
                        name="volume-high-outline"
                        label="+10%"
                        press={() =>
                          lanConnect.sendRemoteCommand({
                            action: 'volume',
                            volume: Math.min(1, (desktopState.volume ?? 0.8) + 0.1),
                          })
                        }
                      />
                    </View>
                  </View>
                )}

                <View style={{ marginTop: 4 }}>
                  <SecondaryButton
                    icon="unlink-outline"
                    label={ru ? 'Отключить ПК' : 'Disconnect Desktop'}
                    press={() => void lanConnect.disconnect()}
                  />
                </View>
              </GlassCard>
            </>
          ) : (
            <>
              <GlassCard style={{ padding: 16, gap: 12 }}>
                <View style={s.space}>
                  <Label weight="heavy" size={16} style={s.grow}>
                    {ru ? 'Компьютеры в Wi-Fi' : 'Desktops on Wi-Fi'}
                  </Label>
                  <SpringPressable
                    disabled={lanConnect.discovering}
                    onPress={() => void lanConnect.discover()}
                    style={[
                      s.row,
                      {
                        paddingHorizontal: 12,
                        paddingVertical: 7,
                        borderRadius: 999,
                        backgroundColor: colors.chip,
                        borderWidth: 1,
                        borderColor: colors.border,
                        gap: 6,
                      },
                    ]}
                  >
                    {lanConnect.discovering ? (
                      <ActivityIndicator size="small" color={colors.ink} />
                    ) : (
                      <Icon name="refresh" size={15} color={colors.ink} />
                    )}
                    <Label size={12} weight="bold">
                      {ru ? 'Найти' : 'Scan'}
                    </Label>
                  </SpringPressable>
                </View>

                {lanConnect.discovered.length > 0 ? (
                  <View style={{ gap: 8 }}>
                    {lanConnect.discovered.map(srv => {
                      const addr = `${srv.host}:${srv.port}`;
                      const selected = address.trim() === addr;
                      return (
                        <Pressable
                          key={srv.serverId}
                          onPress={() => setAddress(addr)}
                          style={[
                            s.row,
                            {
                              padding: 12,
                              borderRadius: 14,
                              gap: 10,
                              backgroundColor: selected ? colors.primary : colors.raised,
                              borderWidth: 1,
                              borderColor: selected ? colors.primary : colors.border,
                            },
                          ]}
                        >
                          <Icon
                            name="desktop-outline"
                            size={20}
                            color={selected ? colors.onPrimary : colors.ink}
                          />
                          <View style={s.grow}>
                            <Label
                              weight="heavy"
                              size={14}
                              style={{ color: selected ? colors.onPrimary : colors.ink }}
                            >
                              {srv.name}
                              {srv.isEmulatorHost ? ' (Host PC)' : ''}
                            </Label>
                            <Label
                              size={12}
                              weight="mono"
                              style={{
                                color: selected
                                  ? colors.dark
                                    ? 'rgba(0,0,0,0.65)'
                                    : 'rgba(255,255,255,0.75)'
                                  : colors.muted,
                              }}
                            >
                              {addr}
                            </Label>
                          </View>
                          {selected && <Icon name="checkmark-circle" size={18} color={colors.onPrimary} />}
                        </Pressable>
                      );
                    })}
                  </View>
                ) : (
                  <Label muted size={13}>
                    {lanConnect.discovering
                      ? ru
                        ? 'Ищем запущенный Otofy Desktop в локальной сети…'
                        : 'Scanning local network for Otofy Desktop…'
                      : ru
                        ? 'ПК не найден автоматически. Убедитесь, что Otofy Desktop запущен и включён Local Wi-Fi Control, или введите адрес вручную.'
                        : 'No Desktop found automatically. Ensure Otofy Desktop is running with Local Wi-Fi Control enabled, or enter the address manually.'}
                  </Label>
                )}

                <Pressable
                  onPress={() => setAddress('10.0.2.2:49217')}
                  style={[
                    s.row,
                    {
                      alignSelf: 'flex-start',
                      paddingHorizontal: 11,
                      paddingVertical: 6,
                      borderRadius: 999,
                      backgroundColor: colors.chip,
                      borderWidth: 1,
                      borderColor: colors.border,
                      gap: 6,
                    },
                  ]}
                >
                  <Icon name="terminal-outline" size={14} color={colors.muted} />
                  <Label size={12} weight="bold" muted>
                    {ru ? 'Эмулятор → ПК (10.0.2.2:49217)' : 'Emulator → Host PC (10.0.2.2:49217)'}
                  </Label>
                </Pressable>
              </GlassCard>

              <GlassCard style={{ padding: 16, gap: 12 }}>
                <Label weight="heavy" size={16}>
                  {ru ? 'Подключение по PIN' : 'Pair with PIN'}
                </Label>
                <Label muted size={13}>
                  {ru
                    ? 'Откройте Настройки → Local Wi-Fi Control (Otofy Connect) в Otofy Desktop и введите адрес и 6-значный PIN.'
                    : 'Open Settings → Local Wi-Fi Control (Otofy Connect) in Otofy Desktop and enter the address and 6-digit PIN.'}
                </Label>

                <View style={{ gap: 6 }}>
                  <Label size={12} weight="bold" muted>
                    {ru ? 'Адрес ПК (IP:порт)' : 'Desktop Address (IP:port)'}
                  </Label>
                  <TextInput
                    value={address}
                    onChangeText={setAddress}
                    placeholder="192.168.1.10:49217"
                    placeholderTextColor={colors.dim}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={{
                      minHeight: 48,
                      borderRadius: 14,
                      paddingHorizontal: 14,
                      backgroundColor: colors.raised,
                      borderWidth: 1,
                      borderColor: colors.border,
                      color: colors.ink,
                      fontSize: 15,
                      fontFamily: 'timer',
                    }}
                  />
                </View>

                <View style={{ gap: 6 }}>
                  <Label size={12} weight="bold" muted>
                    {ru ? '6-значный PIN' : '6-digit PIN'}
                  </Label>
                  <TextInput
                    value={pin}
                    onChangeText={v => setPin(v.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    placeholderTextColor={colors.dim}
                    keyboardType="number-pad"
                    maxLength={6}
                    style={{
                      minHeight: 52,
                      borderRadius: 14,
                      paddingHorizontal: 14,
                      backgroundColor: colors.raised,
                      borderWidth: 1,
                      borderColor: colors.border,
                      color: colors.ink,
                      fontSize: 22,
                      letterSpacing: 8,
                      textAlign: 'center',
                      fontFamily: 'timer',
                    }}
                  />
                </View>

                {!!(localError || lanConnect.error) && (
                  <Label size={13} weight="bold" style={{ color: '#f43f5e' }}>
                    {localError || lanConnect.error}
                  </Label>
                )}

                <Primary
                  icon="link-outline"
                  label={
                    pairing
                      ? ru
                        ? 'Подключение…'
                        : 'Connecting…'
                      : ru
                        ? 'Подключить ПК'
                        : 'Connect Desktop'
                  }
                  disabled={pairing}
                  press={() => void handlePair()}
                />
              </GlassCard>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
