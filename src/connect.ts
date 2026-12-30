import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as secure from 'expo-secure-store';
import player, { type Action, type Edit, type Entry, type PlaybackState, type Song } from '../modules/otofy-player';
import type { Hit } from './online';

const STORAGE_KEY = 'otofy.lan_connect.v1';
const DEFAULT_PORT = 49217;

export type ConnectPlatform = 'desktop' | 'android' | 'ios' | 'web';

export interface ConnectTrackSummary {
  id: string;
  source: 'YT' | 'SC' | 'LOCAL';
  sourceId?: string;
  title: string;
  artist: string;
  artists?: string[];
  album?: string;
  durationSec: number;
  artworkUrl?: string;
  externalUrl?: string;
}

export interface ConnectPlaybackState {
  track: ConnectTrackSummary | null;
  isPlaying: boolean;
  positionSec: number;
  durationSec: number;
  volume: number;
  isMuted: boolean;
  isShuffle: boolean;
  repeatMode: 'off' | 'all' | 'one';
  queue: ConnectTrackSummary[];
  queueIndex: number;
  updatedAtMs: number;
}

export interface ConnectDeviceInfo {
  deviceId: string;
  name: string;
  platform: ConnectPlatform;
  isLocal: boolean;
  isOnline: boolean;
  isActive: boolean;
  lastSeenMs: number;
  state: ConnectPlaybackState | null;
}

export interface DiscoveredServer {
  serverId: string;
  name: string;
  host: string;
  port: number;
  ips: string[];
  isEmulatorHost?: boolean;
}

export type ConnectCommandAction =
  | 'play'
  | 'pause'
  | 'toggle'
  | 'next'
  | 'prev'
  | 'seek'
  | 'volume'
  | 'mute'
  | 'shuffle'
  | 'repeat'
  | 'play_track'
  | 'queue_add';

export interface ConnectCommandPayload {
  action: ConnectCommandAction;
  targetDeviceId?: string;
  positionSec?: number;
  volume?: number;
  muted?: boolean;
  enabled?: boolean;
  mode?: 'off' | 'all' | 'one';
  track?: ConnectTrackSummary;
  queue?: ConnectTrackSummary[];
  autoPlay?: boolean;
}

interface SavedConnect {
  host: string;
  port: number;
  token: string;
  serverId: string;
  serverName: string;
  deviceId: string;
  deviceName: string;
}

function loadSaved(): SavedConnect | null {
  try {
    const raw = secure.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedConnect>;
    if (!parsed.host || !parsed.token || !parsed.deviceId) return null;
    return {
      host: parsed.host,
      port: parsed.port || DEFAULT_PORT,
      token: parsed.token,
      serverId: parsed.serverId || '',
      serverName: parsed.serverName || 'Otofy Desktop',
      deviceId: parsed.deviceId,
      deviceName: parsed.deviceName || 'Otofy Android',
    };
  } catch {
    return null;
  }
}

function makeDeviceId(): string {
  return 'android-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

function getDefaultDeviceName(): string {
  const model = (Platform.constants as { Model?: string } | undefined)?.Model;
  return model ? `${model} (Otofy)` : 'Otofy Android';
}

export function songToConnectSummary(song: Song | undefined): ConnectTrackSummary | null {
  if (!song) return null;
  if (song.id.startsWith('YT:')) {
    const vid = song.id.slice(3);
    return {
      id: `yt-${vid}`,
      source: 'YT',
      sourceId: vid,
      title: song.title || 'Untitled',
      artist: song.artist || 'Unknown Artist',
      album: song.album || '',
      durationSec: Math.round((song.duration || 0) / 1000),
      artworkUrl: song.cover || undefined,
      externalUrl: `https://music.youtube.com/watch?v=${vid}`,
    };
  }
  if (song.id.startsWith('SC:')) {
    const sid = song.id.slice(3);
    return {
      id: `sc-${sid}`,
      source: 'SC',
      sourceId: sid,
      title: song.title || 'Untitled',
      artist: song.artist || 'Unknown Artist',
      album: song.album || '',
      durationSec: Math.round((song.duration || 0) / 1000),
      artworkUrl: song.cover || undefined,
    };
  }
  return {
    id: song.id,
    source: 'LOCAL',
    sourceId: song.sourceId || song.id,
    title: song.title || 'Untitled',
    artist: song.artist || 'Unknown Artist',
    album: song.album || '',
    durationSec: Math.round((song.duration || 0) / 1000),
    artworkUrl: song.cover || undefined,
  };
}

export function connectSummaryToHit(t: ConnectTrackSummary | null | undefined): Hit | null {
  if (!t) return null;
  if (t.source === 'YT') {
    const raw = (t.sourceId || t.id || '').replace(/^(yt-|YT:)/i, '').trim();
    const match = raw.match(/[A-Za-z0-9_-]{11}/);
    if (!match) return null;
    const vid = match[0];
    return {
      id: `YT:${vid}`,
      source: 'YT',
      title: t.title || 'Untitled',
      artist: t.artist || '',
      duration: Math.max(1000, Math.round((t.durationSec || 0) * 1000)),
      cover: t.artworkUrl || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
      url: t.externalUrl || `https://music.youtube.com/watch?v=${vid}`,
    };
  }
  if (t.source === 'SC') {
    const raw = (t.sourceId || t.id || '').replace(/^(sc-|SC:)/i, '').trim();
    const match = raw.match(/\d{1,18}/);
    if (!match) return null;
    const sid = match[0];
    return {
      id: `SC:${sid}`,
      source: 'SC',
      title: t.title || 'Untitled',
      artist: t.artist || '',
      duration: Math.max(1000, Math.round((t.durationSec || 0) * 1000)),
      cover: t.artworkUrl || '',
      url: t.externalUrl || '',
    };
  }
  return null;
}

type StatusSlice = Pick<PlaybackState, 'id' | 'index' | 'playing' | 'buffering' | 'error' | 'repeat' | 'shuffle'>;

export interface ConnectBridge {
  status: StatusSlice | undefined;
  songs: Record<string, Song>;
  queue: Entry[];
  getPosition: () => { position: number; duration: number };
  send: (action: Action, value?: number) => void;
  edit: (action: Edit, key?: number, ids?: string[], catalog?: Record<string, Song>) => void;
  remember: (rows: Hit[]) => { ids: string[]; catalog: Record<string, Song> };
}

async function probeHost(host: string, port = DEFAULT_PORT, timeoutMs = 1300): Promise<DiscoveredServer | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`http://${host}:${port}/api/connect/info`, { signal: ctrl.signal });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      service?: string;
      serverId?: string;
      name?: string;
      port?: number;
    };
    if (!data?.ok || data.service !== 'otofy-connect') return null;
    return {
      serverId: data.serverId || host,
      name: data.name || 'Otofy Desktop',
      host,
      port: data.port || port,
      ips: [host],
      isEmulatorHost: host === '10.0.2.2',
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export function useConnect(bridge: ConnectBridge) {
  const [saved, setSaved] = useState<SavedConnect | null>(loadSaved);
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState('');
  const [devices, setDevices] = useState<ConnectDeviceInfo[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState<string>('');
  const [discovering, setDiscovering] = useState(false);
  const [discovered, setDiscovered] = useState<DiscoveredServer[]>([]);
  const [liveNow, setLiveNow] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const bridgeRef = useRef(bridge);
  const pendingSeekRef = useRef<{ trackId: string; posMs: number; autoPlay: boolean } | null>(null);
  useEffect(() => {
    bridgeRef.current = bridge;
  });

  const handleIncomingCommand = useCallback((cmd: ConnectCommandPayload) => {
    const b = bridgeRef.current;
    switch (cmd.action) {
      case 'play':
        b.send('play', 0);
        break;
      case 'pause':
        b.send('pause', 0);
        break;
      case 'toggle':
        b.send(b.status?.playing ? 'pause' : 'play', 0);
        break;
      case 'next':
        b.send('next', 0);
        break;
      case 'prev':
        b.send('previous', 0);
        break;
      case 'seek':
        if (typeof cmd.positionSec === 'number' && Number.isFinite(cmd.positionSec)) {
          b.send('seek', Math.max(0, Math.round(cmd.positionSec * 1000)));
        }
        break;
      case 'shuffle':
        if (typeof cmd.enabled === 'boolean' && Boolean(b.status?.shuffle) !== cmd.enabled) {
          b.edit('shuffle');
        }
        break;
      case 'repeat': {
        const target = cmd.mode === 'one' ? 1 : cmd.mode === 'all' ? 2 : 0;
        const current = b.status?.repeat ?? 0;
        if (current !== target) {
          // Cycle up to 2 times to reach target repeat mode
          const steps = (target - current + 3) % 3;
          for (let i = 0; i < steps; i++) b.edit('repeat');
        }
        break;
      }
      case 'play_track': {
        const listRaw = Array.isArray(cmd.queue) && cmd.queue.length > 0 ? cmd.queue : cmd.track ? [cmd.track] : [];
        const hits = listRaw.map(connectSummaryToHit).filter((h): h is Hit => h !== null);
        if (!hits.length && cmd.track) {
          const single = connectSummaryToHit(cmd.track);
          if (single) hits.push(single);
        }
        if (!hits.length) break;
        const targetHit = connectSummaryToHit(cmd.track);
        const startIdx = targetHit ? Math.max(0, hits.findIndex(h => h.id === targetHit.id)) : 0;
        const { ids, catalog } = b.remember(hits);
        if (!ids.length) break;
        b.edit('set', startIdx, ids, catalog);
        const posMs = typeof cmd.positionSec === 'number' && cmd.positionSec > 1 ? Math.round(cmd.positionSec * 1000) : 0;
        const targetId = ids[startIdx] || ids[0];
        if (posMs > 0 || cmd.autoPlay === false) {
          pendingSeekRef.current = { trackId: targetId, posMs, autoPlay: cmd.autoPlay !== false };
        }
        break;
      }
      case 'queue_add': {
        const hit = connectSummaryToHit(cmd.track);
        if (!hit) break;
        const { ids, catalog } = b.remember([hit]);
        if (ids.length) b.edit('append', 0, ids, catalog);
        break;
      }
    }
  }, []);

  const reportMobileState = useCallback((overridePlaying?: boolean) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== 1) return;
    const b = bridgeRef.current;
    const st = b.status;
    const pos = b.getPosition();
    const activeSong = st?.id ? b.songs[st.id] : undefined;
    const repeatMode: 'off' | 'all' | 'one' = st?.repeat === 1 ? 'one' : st?.repeat === 2 ? 'all' : 'off';
    const queueSummaries = b.queue
      .slice(0, 25)
      .map(entry => songToConnectSummary(b.songs[entry.id]))
      .filter((x): x is ConnectTrackSummary => x !== null);

    const payload: ConnectPlaybackState = {
      track: songToConnectSummary(activeSong),
      isPlaying: overridePlaying !== undefined ? overridePlaying : Boolean(st?.playing),
      positionSec: Math.max(0, (pos.position || 0) / 1000),
      durationSec: Math.max(0, (pos.duration || activeSong?.duration || 0) / 1000),
      volume: 1,
      isMuted: false,
      isShuffle: Boolean(st?.shuffle),
      repeatMode,
      queue: queueSummaries,
      queueIndex: st?.index ?? 0,
      updatedAtMs: Date.now(),
    };

    try {
      ws.send(JSON.stringify({ type: 'connect:report_state', state: payload }));
    } catch {
      /* ignore closed socket */
    }
  }, []);

  // Connect & maintain WebSocket lifecycle when paired
  useEffect(() => {
    if (!saved) {
      wsRef.current?.close();
      wsRef.current = null;
      return;
    }

    let closed = false;
    let attempt = 0;
    let wsQuickFails = 0;
    let httpMode = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let pingTimer: ReturnType<typeof setInterval> | undefined;
    let reportTimer: ReturnType<typeof setInterval> | undefined;
    let httpPollTimer: ReturnType<typeof setInterval> | undefined;

    const cleanupTimers = () => {
      if (retryTimer) clearTimeout(retryTimer);
      if (pingTimer) clearInterval(pingTimer);
      if (reportTimer) clearInterval(reportTimer);
      if (httpPollTimer) clearInterval(httpPollTimer);
    };

    const pollHttpState = async () => {
      if (closed || !saved) return;
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 3000);
      try {
        const res = await fetch(`http://${saved.host}:${saved.port}/api/connect/state`, {
          headers: { Authorization: `Bearer ${saved.token}` },
          signal: ctrl.signal,
        });
        if (res.status === 401) {
          void secure.deleteItemAsync(STORAGE_KEY).catch(() => {});
          setSaved(null);
          setConnected(false);
          setConnecting(false);
          setDevices([]);
          setActiveDeviceId('');
          setError('Pairing revoked on Desktop');
          return;
        }
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = (await res.json()) as {
          ok?: boolean;
          activeDeviceId?: string;
          devices?: ConnectDeviceInfo[];
        };
        if (closed) return;
        setConnected(true);
        setConnecting(false);
        setError('');
        if (Array.isArray(data.devices)) setDevices(data.devices);
        if (typeof data.activeDeviceId === 'string') setActiveDeviceId(data.activeDeviceId);
      } catch {
        if (!closed) setConnected(false);
      } finally {
        clearTimeout(t);
      }
    };

    const startHttpFallback = () => {
      if (closed || httpMode) return;
      httpMode = true;
      void pollHttpState();
      if (httpPollTimer) clearInterval(httpPollTimer);
      httpPollTimer = setInterval(() => {
        if (AppState.currentState === 'active') void pollHttpState();
      }, 1000);
    };

    const scheduleReconnect = () => {
      if (closed || httpMode) return;
      setConnected(false);
      setConnecting(false);
      if (retryTimer) clearTimeout(retryTimer);
      if (AppState.currentState !== 'background') {
        const currentAttempt = attempt++;
        const delay = Math.min(15000, 1200 * 2 ** Math.min(3, currentAttempt));
        retryTimer = setTimeout(() => {
          if (closed || !saved) return;
          // Auto-rediscover PC IP on Wi-Fi if IP changed (DHCP) so user never has to re-pair
          if (currentAttempt >= 1 && currentAttempt % 2 === 1 && saved.serverId) {
            void (async () => {
              try {
                const [udpRaw, emuHost] = await Promise.all([
                  player.discoverConnect().catch(() => '[]'),
                  probeHost('10.0.2.2', saved.port, 900),
                ]);
                const candidates: { serverId?: string; host: string; port: number }[] = [];
                try {
                  const list = JSON.parse(udpRaw) as {
                    serverId?: string;
                    port?: number;
                    ips?: string[];
                    senderIp?: string;
                  }[];
                  for (const item of list) {
                    const h = item.senderIp || item.ips?.[0];
                    if (h) candidates.push({ serverId: item.serverId, host: h, port: item.port || DEFAULT_PORT });
                  }
                } catch {
                  /* ignore */
                }
                if (emuHost) candidates.push({ serverId: emuHost.serverId, host: emuHost.host, port: emuHost.port });
                const match = candidates.find(c => c.serverId === saved.serverId);
                if (!closed && match && (match.host !== saved.host || match.port !== saved.port)) {
                  const updated: SavedConnect = { ...saved, host: match.host, port: match.port };
                  await secure.setItemAsync(STORAGE_KEY, JSON.stringify(updated)).catch(() => {});
                  setSaved(updated);
                  return;
                }
              } catch {
                /* ignore */
              }
              if (!closed) openSocket();
            })();
            return;
          }
          openSocket();
        }, delay);
      }
    };

    const openSocket = () => {
      if (closed || !saved || httpMode) return;
      if (wsRef.current && wsRef.current.readyState < 2) return;
      let openedAt = 0;
      const url =
        `ws://${saved.host}:${saved.port}/ws` +
        `?token=${encodeURIComponent(saved.token)}` +
        `&deviceId=${encodeURIComponent(saved.deviceId)}` +
        `&name=${encodeURIComponent(saved.deviceName)}` +
        `&platform=android`;

      try {
        const socket = new WebSocket(url);
        wsRef.current = socket;

        socket.onopen = () => {
          if (closed || wsRef.current !== socket) return;
          openedAt = Date.now();
          attempt = 0;
          setConnected(true);
          setConnecting(false);
          setError('');
          reportMobileState();
          if (pingTimer) clearInterval(pingTimer);
          pingTimer = setInterval(() => {
            if (socket.readyState === 1) {
              try {
                socket.send(JSON.stringify({ type: 'ping' }));
              } catch {
                /* ignore */
              }
            }
          }, 15000);
          if (reportTimer) clearInterval(reportTimer);
          reportTimer = setInterval(() => {
            if (bridgeRef.current.status?.playing) reportMobileState();
          }, 1000);
        };

        socket.onmessage = ev => {
          if (closed || wsRef.current !== socket) return;
          wsQuickFails = 0;
          try {
            const msg = JSON.parse(String(ev.data)) as {
              type?: string;
              activeDeviceId?: string;
              devices?: ConnectDeviceInfo[];
              action?: ConnectCommandAction;
            } & Partial<ConnectCommandPayload>;

            if (msg.type === 'connect:state') {
              if (Array.isArray(msg.devices)) setDevices(msg.devices);
              if (typeof msg.activeDeviceId === 'string') setActiveDeviceId(msg.activeDeviceId);
            } else if (msg.type === 'connect:command' && msg.action) {
              handleIncomingCommand(msg as ConnectCommandPayload);
            }
          } catch {
            /* ignore malformed frames */
          }
        };

        socket.onclose = ev => {
          if (wsRef.current === socket) wsRef.current = null;
          if (pingTimer) clearInterval(pingTimer);
          if (reportTimer) clearInterval(reportTimer);
          if (ev.code === 4001) {
            // Revoked from Desktop
            void secure.deleteItemAsync(STORAGE_KEY).catch(() => {});
            setSaved(null);
            setConnected(false);
            setConnecting(false);
            setDevices([]);
            setActiveDeviceId('');
            setError('Pairing revoked on Desktop');
            return;
          }
          // Only fall back to HTTP if WS repeatedly dies immediately (legacy unpatched Desktop)
          if (openedAt === 0 || Date.now() - openedAt < 2000) {
            wsQuickFails++;
            if (wsQuickFails >= 3) {
              startHttpFallback();
              return;
            }
          }
          scheduleReconnect();
        };

        socket.onerror = () => {
          if (wsRef.current === socket) {
            try {
              socket.close();
            } catch {
              /* ignore */
            }
          }
        };
      } catch {
        startHttpFallback();
      }
    };

    const appSub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        attempt = 0;
        if (httpMode) void pollHttpState();
        else openSocket();
      }
    });

    openSocket();

    return () => {
      closed = true;
      appSub.remove();
      cleanupTimers();
      try {
        wsRef.current?.close();
      } catch {
        /* ignore */
      }
      wsRef.current = null;
    };
  }, [saved, handleIncomingCommand, reportMobileState]);

  // Apply pending transfer seek as soon as ExoPlayer finishes buffering the handed-off track
  useEffect(() => {
    const pending = pendingSeekRef.current;
    if (!pending || !bridge.status) return;
    if (bridge.status.id === pending.trackId && !bridge.status.buffering) {
      pendingSeekRef.current = null;
      if (pending.posMs > 0) bridgeRef.current.send('seek', pending.posMs);
      if (!pending.autoPlay) bridgeRef.current.send('pause', 0);
    }
  }, [bridge.status]);

  // Enforce strict single-active-device invariant + push structural playback changes from Mobile to Desktop
  useEffect(() => {
    if (!connected) return;
    // If Desktop (or another device) is active, Phone MUST NEVER play audio locally
    if (activeDeviceId && saved?.deviceId && activeDeviceId !== saved.deviceId) {
      if (bridge.status?.playing) {
        bridgeRef.current.send('pause', 0);
      }
      return;
    }
    reportMobileState();
  }, [
    connected,
    bridge.status?.id,
    bridge.status?.playing,
    bridge.status?.index,
    bridge.status?.shuffle,
    bridge.status?.repeat,
    bridge.queue.length,
    activeDeviceId,
    saved?.deviceId,
    reportMobileState,
  ]);

  const discover = useCallback(async () => {
    setDiscovering(true);
    setError('');
    try {
      const results = new Map<string, DiscoveredServer>();
      const [udpRaw, emuHost] = await Promise.all([
        player.discoverConnect().catch(() => '[]'),
        probeHost('10.0.2.2', DEFAULT_PORT, 1000),
      ]);

      try {
        const list = JSON.parse(udpRaw) as {
          serverId?: string;
          name?: string;
          port?: number;
          ips?: string[];
          senderIp?: string;
        }[];
        for (const item of list) {
          const host = item.senderIp || item.ips?.[0];
          if (!host) continue;
          const id = item.serverId || host;
          results.set(id, {
            serverId: id,
            name: item.name || 'Otofy Desktop',
            host,
            port: item.port || DEFAULT_PORT,
            ips: Array.isArray(item.ips) && item.ips.length ? item.ips : [host],
            isEmulatorHost: host === '10.0.2.2',
          });
        }
      } catch {
        /* ignore bad json */
      }

      if (emuHost && !results.has(emuHost.serverId)) {
        results.set(emuHost.serverId, emuHost);
      }

      setDiscovered(Array.from(results.values()));
      return Array.from(results.values());
    } finally {
      setDiscovering(false);
    }
  }, []);

  const pair = useCallback(async (rawAddress: string, pin: string): Promise<{ ok: boolean; error?: string }> => {
    setError('');
    const cleaned = rawAddress.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
    if (!cleaned) return { ok: false, error: 'Missing IP address' };
    const [hostPart, portPart] = cleaned.split(':');
    const host = hostPart.trim();
    const port = portPart ? parseInt(portPart, 10) || DEFAULT_PORT : DEFAULT_PORT;
    const deviceId = saved?.deviceId || makeDeviceId();
    const deviceName = getDefaultDeviceName();

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    try {
      const res = await fetch(`http://${host}:${port}/api/connect/pair`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: pin.trim(), deviceId, deviceName, platform: 'android' }),
        signal: ctrl.signal,
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        token?: string;
        serverId?: string;
        serverName?: string;
        error?: string;
      } | null;

      if (!res.ok || !data?.ok || !data.token) {
        const msg = data?.error || `HTTP ${res.status}`;
        setError(msg);
        return { ok: false, error: msg };
      }

      const next: SavedConnect = {
        host,
        port,
        token: data.token,
        serverId: data.serverId || host,
        serverName: data.serverName || 'Otofy Desktop',
        deviceId,
        deviceName,
      };
      await secure.setItemAsync(STORAGE_KEY, JSON.stringify(next));
      setSaved(next);
      return { ok: true };
    } catch {
      const msg = 'Connection failed. Check IP, Wi-Fi, and that Otofy Desktop is running.';
      setError(msg);
      return { ok: false, error: msg };
    } finally {
      clearTimeout(timer);
    }
  }, [saved?.deviceId]);

  const disconnect = useCallback(async () => {
    try {
      wsRef.current?.close();
    } catch {
      /* ignore */
    }
    wsRef.current = null;
    await secure.deleteItemAsync(STORAGE_KEY).catch(() => {});
    setSaved(null);
    setConnected(false);
    setDevices([]);
    setActiveDeviceId('');
    setError('');
  }, []);

  const sendRemoteCommand = useCallback(
    (cmd: ConnectCommandPayload) => {
      const ws = wsRef.current;
      if (ws && ws.readyState === 1) {
        try {
          ws.send(JSON.stringify({ type: 'connect:command', ...cmd }));
          return true;
        } catch {
          /* fall through to HTTP */
        }
      }
      if (!saved) return false;
      void fetch(`http://${saved.host}:${saved.port}/api/connect/command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saved.token}` },
        body: JSON.stringify(cmd),
      }).catch(() => {});
      return true;
    },
    [saved]
  );

  const transferPlayback = useCallback(
    (toDeviceId: string) => {
      const leavingPhone = Boolean(saved?.deviceId && toDeviceId !== saved.deviceId);
      const wasPlayingOnPhone = Boolean(bridgeRef.current.status?.playing);
      if (leavingPhone) {
        // Flush freshest state (with pre-pause playing flag & exact position) BEFORE pausing Phone locally
        reportMobileState(wasPlayingOnPhone);
        if (wasPlayingOnPhone) bridgeRef.current.send('pause', 0);
      }
      setActiveDeviceId(toDeviceId);
      setDevices(prev => prev.map(d => ({ ...d, isActive: d.deviceId === toDeviceId })));
      const ws = wsRef.current;
      if (ws && ws.readyState === 1) {
        try {
          ws.send(JSON.stringify({ type: 'connect:transfer', toDeviceId }));
          return true;
        } catch {
          /* fall through to HTTP */
        }
      }
      if (!saved) return false;
      if (toDeviceId === saved.deviceId) {
        const dState = devices.find(d => d.isLocal || d.platform === 'desktop')?.state;
        if (dState?.track) {
          void sendRemoteCommand({ action: 'pause', targetDeviceId: 'desktop-local' });
          handleIncomingCommand({
            action: 'play_track',
            track: dState.track,
            queue: dState.queue?.length ? dState.queue : [dState.track],
            positionSec: dState.positionSec,
            autoPlay: dState.isPlaying,
          });
          return true;
        }
      }
      void fetch(`http://${saved.host}:${saved.port}/api/connect/transfer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saved.token}` },
        body: JSON.stringify({ toDeviceId }),
      }).catch(() => {});
      return true;
    },
    [saved, devices, sendRemoteCommand, handleIncomingCommand, reportMobileState]
  );

  const playRemoteTracks = useCallback(
    (trackList: Song[], startIndex = 0) => {
      const summaries = trackList
        .map(s => songToConnectSummary(s))
        .filter((x): x is ConnectTrackSummary => x !== null);
      if (!summaries.length) return false;
      const idx = Math.max(0, Math.min(startIndex, summaries.length - 1));
      return sendRemoteCommand({
        action: 'play_track',
        targetDeviceId: activeDeviceId || 'desktop-local',
        track: summaries[idx],
        queue: summaries.slice(0, 40),
        positionSec: 0,
        autoPlay: true,
      });
    },
    [activeDeviceId, sendRemoteCommand]
  );

  const desktopDevice = useMemo(
    () => devices.find(d => d.isLocal || d.platform === 'desktop') || null,
    [devices]
  );

  const selfDeviceId = saved?.deviceId || '';
  const isControllingRemote = Boolean(
    connected && activeDeviceId && selfDeviceId && activeDeviceId !== selfDeviceId && desktopDevice
  );
  const rawRemoteState = isControllingRemote ? desktopDevice?.state ?? null : null;

  // Smoothly interpolate Desktop playback position every 500ms while playing
  useEffect(() => {
    if (!rawRemoteState?.isPlaying) return;
    const id = setInterval(() => setLiveNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [rawRemoteState?.isPlaying, rawRemoteState?.updatedAtMs]);

  const remoteState = useMemo(() => {
    if (!rawRemoteState) return null;
    if (!rawRemoteState.isPlaying || !rawRemoteState.updatedAtMs || liveNow <= rawRemoteState.updatedAtMs) {
      return rawRemoteState;
    }
    const elapsedSec = Math.max(0, (liveNow - rawRemoteState.updatedAtMs) / 1000);
    const maxDur = rawRemoteState.durationSec || rawRemoteState.track?.durationSec || 0;
    const pos = maxDur > 0 ? Math.min(maxDur, (rawRemoteState.positionSec || 0) + elapsedSec) : (rawRemoteState.positionSec || 0) + elapsedSec;
    return { ...rawRemoteState, positionSec: pos };
  }, [rawRemoteState, liveNow]);

  return {
    saved,
    connected,
    connecting,
    error,
    devices,
    activeDeviceId,
    selfDeviceId,
    desktopDevice,
    isControllingRemote,
    remoteState,
    discovering,
    discovered,
    discover,
    pair,
    disconnect,
    sendRemoteCommand,
    transferPlayback,
    playRemoteTracks,
  };
}
