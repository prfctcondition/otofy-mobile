import { fromByteArray, toByteArray } from 'base64-js';
import { deflate, Inflate } from 'pako';
import sha256 from 'js-sha256';
import type { Song } from '../modules/otofy-player';
import type { Playlist } from './library';

const maxBytes = 8 * 1024 * 1024;
export const maxCode = 200000;
export type Source = 'YT' | 'SC' | 'LOCAL';
export type WireTrack = {
  source: Source; sourceId: string; title: string; artist: string; album: string;
  durationSec: number; url: string; addedAt: number;
};
export type WirePlaylist = { title: string; isPinned: boolean; tracks: WireTrack[] };
type Extra = { name?: string; title?: string; artist?: string; browseId: string; source?: Source; artworkUrl?: string };
export type Collection = {
  kind: 'backup' | 'code' | 'alpha'; playlists: WirePlaylist[]; likedTracks: WireTrack[];
  library: WireTrack[]; recents: WireTrack[]; followedArtists: Extra[]; savedAlbums: Extra[];
  skipped: number; unverified: number;
};

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('Invalid Otofy data');
}
function object(v: unknown) {
  check(v && typeof v === 'object' && !Array.isArray(v));
  return v as Record<string, unknown>;
}
function list(v: unknown, limit = 20000): unknown[] {
  check(Array.isArray(v) && v.length <= limit);
  return v;
}
function field(v: unknown, optional = false, max = 512) {
  if (optional && v == null) return '';
  check(typeof v === 'string' && v.length <= max && !/[\x00-\x1f]/.test(v));
  const value = v.trim();
  check(optional || value);
  return value;
}
function sourceId(source: Source, v: unknown) {
  const id = field(v, false, 2048);
  if (source === 'LOCAL' && !/^[\w.-]{1,128}$/.test(id)) return 'ref-' + sha256(id);
  check(/^[\w.-]{1,128}$/.test(id));
  return id;
}
function timestamp(v: unknown) {
  const value = typeof v === 'string' ? Date.parse(v) : v;
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value < 8640000000000000 ? value : 0;
}
function track(value: unknown): WireTrack {
  const row = object(value);
  const { source, durationSec } = row;
  check(source === 'SC' || source === 'YT' || source === 'LOCAL');
  const id = sourceId(source, row.sourceId);
  check(typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec > 0 && durationSec <= 604800);
  // Never reuse a stream URL, signed link, desktop path or artwork URI as a media source.
  return { source, sourceId: id, title: field(row.title), artist: field(row.artist, true),
    album: field(row.album, true), durationSec, addedAt: timestamp(row.addedAt),
    url: source === 'YT' ? 'https://music.youtube.com/watch?v=' + id : '' };
}
function extra(value: unknown, album: boolean): Extra {
  const row = object(value);
  const source = row.source === 'SC' || row.source === 'YT' ? row.source : undefined;
  const browseId = field(row.browseId, true, 256);
  check(!browseId || /^[\w.-]+$/.test(browseId));
  return album ? { title: field(row.title), artist: field(row.artist, true), source, browseId, artworkUrl: '' }
    : { name: field(row.name), source, browseId };
}

function decodeCode(text: string) {
  check(text.length <= maxCode && /^OTO-[a-zA-Z0-9._-]+$/i.test(text));
  const body = text.slice(4).replace(/-/g, '').replace(/\./g, '+').replace(/_/g, '/');
  check(body.length > 0 && body.length % 4 !== 1);
  const input = toByteArray(body.padEnd(Math.ceil(body.length / 4) * 4, '='));
  check(fromByteArray(input).replace(/=+$/, '') === body);
  const stream = new Inflate({ windowBits: 15, chunkSize: 16384 });
  const chunks: Uint8Array[] = [];
  let length = 0;
  stream.onData = block => {
    const bytes = block instanceof Uint8Array ? block : new Uint8Array(block);
    length += bytes.byteLength;
    check(length <= maxBytes);
    chunks.push(bytes);
  };
  check(stream.push(input, true) && !stream.err);
  const output = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { output.set(chunk, offset); offset += chunk.length; }
  return new TextDecoder().decode(output);
}

export function codeFor(title: string, tracks: WireTrack[]) {
  const json = JSON.stringify({ version: 1, title: field(title), creator: 'Otofy Mobile',
    tracks: tracks.map(({ title, artist, source, sourceId, durationSec }) => ({ title, artist, durationSec, source, sourceId })) });
  check(tracks.length > 0 && tracks.length <= 20000 && new TextEncoder().encode(json).length <= maxBytes);
  const body = fromByteArray(deflate(json)).replace(/\+/g, '.').replace(/\//g, '_').replace(/=+$/, '');
  const code = 'OTO-' + body.match(/.{1,4}/g)!.join('-');
  check(code.length <= maxCode);
  return code;
}

function readAlpha(row: Record<string, unknown>, data: Collection) {
  check(['cached_tracks','playlists','liked','downloaded','recents'].some(k => Array.isArray(row['otofy_mobile_' + k])));
  const cache = new Map<string, WireTrack>();
  function save(raw: unknown) {
    const item = object(raw);
    const id = field(item.id);
    const source = item.source === 'yt' ? 'YT' : item.source === 'sc' ? 'SC' : item.source === 'flac' ? 'LOCAL' : null;
    const queued = track({ ...item, source, sourceId: id.replace(/^(yt|sc)-/, ''), durationSec: item.duration });
    cache.set(id, queued);
    return queued;
  }
  function recover(raw: unknown) {
    try { return [save(raw)]; } catch { data.skipped++; return []; }
  }
  const get = (name: string) => list(row['otofy_mobile_' + name] ?? []);
  get('cached_tracks').forEach(recover);
  data.playlists = get('playlists').map(value => {
    const p = object(value);
    return { title: field(p.name), isPinned: p.isPinned === true, tracks: list(p.tracks ?? []).flatMap(recover) };
  });
  const resolve = (v: unknown) => {
    const song = cache.get(field(v));
    if (!song) data.skipped++;
    return song ? [song] : [];
  };
  data.likedTracks = get('liked').flatMap(resolve);
  data.recents = get('recents').slice(0, 100).flatMap(resolve);
  data.library = [...cache.values()];
  data.unverified = get('downloaded').length;
}

export function parseTransfer(input: string): Collection {
  check(input.length <= maxBytes);
  const text = input.trim();
  const code = /^OTO-/i.test(text);
  check(code || new TextEncoder().encode(text).length <= maxBytes);
  const row = object(JSON.parse(code ? decodeCode(text) : text));
  check(row.version === 1);
  const data: Collection = { kind: 'backup', playlists: [], likedTracks: [], library: [], recents: [],
    followedArtists: [], savedAlbums: [], skipped: 0, unverified: 0 };
  if (code) {
    data.kind = 'code';
    data.playlists = [{ title: field(row.title), isPinned: false, tracks: list(row.tracks).map(track) }];
  } else if (row.format === 'otofy-alpha') {
    data.kind = 'alpha';
    readAlpha(row, data);
  } else {
    check(row.format === 'otofy-backup');
    data.likedTracks = list(row.likedTracks).map(track);
    data.playlists = list(row.playlists, 2000).map(raw => {
      const p = object(raw);
      return { title: field(p.title), isPinned: p.isPinned === true, tracks: list(p.tracks).map(track) };
    });
    data.followedArtists = list(row.followedArtists ?? [], 10000).map(a => extra(a, false));
    data.savedAlbums = list(row.savedAlbums ?? [], 10000).map(a => extra(a, true));
    data.library = list(row.mobileTracks ?? []).map(track);
  }
  const count = data.playlists.reduce((n, p) => n + p.tracks.length, data.likedTracks.length + data.library.length);
  check(data.playlists.length <= 2000 && count <= 40000);
  return data;
}

export function wire(song: Song): WireTrack {
  const source = song.source === 'SC' || song.source === 'YT' ? song.source : 'LOCAL';
  return track({ source, sourceId: song.sourceId ?? song.id, title: song.title, artist: song.artist,
    album: song.album, durationSec: song.duration / 1000, addedAt: song.added });
}

export function backup(songs: Record<string, Song>, lists: Playlist[], liked: string[],
  followedArtists: Extra[] = [], savedAlbums: Extra[] = []) {
  const used = new Set(liked);
  const playlists = lists.map(p => ({ title: p.name, isPinned: !!p.pinned, tracks: p.items.map(i => {
    used.add(i.trackId);
    return { ...wire(songs[i.trackId]), addedAt: i.addedAt };
  }) }));
  const likedTracks = liked.map(id => wire(songs[id]));
  const mobileTracks = Object.values(songs).filter(s => !used.has(s.id) && s.source !== 'demo').map(wire);
  const json = JSON.stringify({ format: 'otofy-backup', version: 1, exportedAt: new Date().toISOString(),
    appVersion: '0.2.0', playlists, likedTracks, followedArtists, savedAlbums, mobileTracks,
    stats: { playlistsCount: lists.length, likedTracksCount: liked.length,
      totalTracksCount: playlists.reduce((n,p) => n + p.tracks.length, liked.length),
      followedArtistsCount: followedArtists.length, savedAlbumsCount: savedAlbums.length } });
  check(lists.length <= 2000 && lists.every(p => p.items.length <= 20000) && liked.length <= 20000 && mobileTracks.length <= 20000);
  check(lists.reduce((n,p) => n + p.items.length, liked.length + mobileTracks.length) <= 40000);
  check(new TextEncoder().encode(json).length <= maxBytes);
  return json;
}
