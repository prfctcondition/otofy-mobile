import { cloudSchema } from './cloudData';
import { migration, commitTransfer, preview, bindFile, type Preview } from './importPlan';
import { backup, type Collection } from './transfer';
import { File, Paths } from 'expo-file-system';
import { openDatabaseSync } from 'expo-sqlite';
import player, { type Song } from '../modules/otofy-player';
import { profileFrom } from './model';
import { schema, removeDemos, trimHistory, recentHistory } from './schema';

export type ListItem = { id: number; trackId: string; addedAt: number };
export type Playlist = { id: number; name: string; pinned: number; items: ListItem[] };
export type WeeklyMixCache = {
  genreId: string;
  title: string;
  genreLabel: string;
  subtitle: string;
  generatedAt: number;
  weekSeed: number;
  coverArtworks: string[];
  topArtists: string[];
  tracks: {
    id: string;
    source: 'YT' | 'SC' | 'Audius';
    title: string;
    artist: string;
    url: string;
    duration?: number;
    cover?: string;
  }[];
};
export type WaveCache = {
  artistsKey: string;
  tracks: WeeklyMixCache['tracks'];
};
export type Settings = {
  sound?: { bands: number[]; mono: boolean; normalize: boolean; fade: number };
  pins?: string[];
  waveArtists?: string[];
  waveArtistAvatars?: Record<string, string>;
  waveCache?: WaveCache;
  favoriteGenres?: string[];
  weeklyMixes?: Record<string, WeeklyMixCache>;
  pinnedGenre?: boolean;
  language: import('./locales').Language;
  theme: 'system' | 'dark' | 'light';
  reducedMotion: boolean;
  welcome: boolean;
};
export let db = openDatabaseSync('otofy.db');
let owner = '';
export function switchProfile(id:string, prefs?:Settings) {
  if (id && !/^[a-f0-9-]{36}$/i.test(id)) throw Error('Invalid account');
  const previous = db, oldOwner = owner;
  db = openDatabaseSync(id ? 'otofy-'+id+'.db' : 'otofy.db');
  owner = id;
  try {
    initialize();
    if (prefs) saveSettings({...prefs,welcome:false});
  } catch (e) { db=previous; owner=oldOwner; throw e; }
}
const run = (sql: string, ...args: (string | number)[]) => db.runSync(sql, ...args);

export function insertSong(song: Song, source = 'file') {
  if (source === 'file' && db.getFirstSync('SELECT 1 FROM bindings WHERE localId=?',song.id)) return 0;
  return run(`INSERT INTO tracks VALUES (?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET uri=excluded.uri,bytes=excluded.bytes,
    cover=excluded.cover,duration=excluded.duration WHERE tracks.uri=''`, song.id, source, song.sourceId ?? song.id,
    song.title, song.artist, song.album, song.duration, song.bytes, song.uri, song.cover, song.added).changes;
}
export function saveSettings(p: Settings) {
  run('INSERT OR REPLACE INTO settings VALUES (1,?)', JSON.stringify(p));
}
export function initialize(): Settings {
  db.execSync('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;');
  if (db.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version === 0) {
    const file = new File(Paths.document, 'mosaic-v1.json');
    let legacy: unknown;
    try { if (!owner && file.exists) legacy = JSON.parse(file.textSync()); } catch { /* Leave original file untouched. */ }
    const p = profileFrom(legacy);
    db.withTransactionSync(() => {
      db.execSync(schema);
      saveSettings({ language: p.language, reducedMotion: p.reducedMotion, theme: p.theme, welcome: !legacy });
    });
  }
  if (db.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version === 1) {
    db.withTransactionSync(() => db.execSync(migration));
  }
  if (db.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version === 2) {
    db.withTransactionSync(() => db.execSync(removeDemos));
  }
  db.execSync('CREATE TABLE IF NOT EXISTS localLyrics (trackId TEXT PRIMARY KEY REFERENCES tracks(id) ON DELETE CASCADE, body TEXT NOT NULL)');
  db.execSync(`CREATE TABLE IF NOT EXISTS listening(event TEXT PRIMARY KEY, trackId TEXT NOT NULL, time INTEGER NOT NULL, ms INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS listenTime ON listening(time);
    CREATE TABLE IF NOT EXISTS externalLists(playlistId INTEGER PRIMARY KEY REFERENCES playlists(id) ON DELETE CASCADE, url TEXT UNIQUE, snapshot TEXT);`);
  if (owner) db.execSync(cloudSchema);
  return JSON.parse(db.getFirstSync<{value: string}>('SELECT value FROM settings WHERE id=1')!.value);
}

export const catalog = () => Object.fromEntries(db.getAllSync<Song>(
  'SELECT tracks.*,bindings.localId AS audioId FROM tracks LEFT JOIN bindings ON tracks.id=bindings.externalId ORDER BY added DESC,tracks.rowid').map(song => [song.id, !song.uri && /^(LOCAL:audius-[a-zA-Z0-9]{3,24}|YT:[\w-]{11}|SC:\d{1,18})$/.test(song.id)
    ? { ...song, uri: (song.source === 'LOCAL' ? 'audius' : song.source) + '://' + song.sourceId } : song] as const));
export function lists() {
  const values = db.getAllSync<Playlist>('SELECT * FROM playlists ORDER BY pinned DESC,id DESC');
  const map = new Map(values.map(p => { p.items = []; return [p.id, p]; }));
  for (const item of db.getAllSync<ListItem & { playlistId: number }>(
    'SELECT * FROM entries ORDER BY playlistId,position')) map.get(item.playlistId)?.items.push(item);
  return values;
}
export function add(ids: string[], name: string, playlist?: number) {
  db.withTransactionSync(() => {
    const id = playlist ?? run('INSERT INTO playlists(name) VALUES (?)', name.trim()).lastInsertRowId;
    let pos = db.getFirstSync<{pos: number}>(
      'SELECT COALESCE(MAX(position),-1)+1 AS pos FROM entries WHERE playlistId=?', id)!.pos;
    const statement = db.prepareSync('INSERT INTO entries(playlistId,trackId,position,addedAt) VALUES (?,?,?,?)');
    try { for (const track of ids) statement.executeSync(id, track, pos++, Date.now()); }
    finally { statement.finalizeSync(); }
  });
}
export function updateList(id: number, items: ListItem[]) {
  db.withTransactionSync(() => {
    run('DELETE FROM entries WHERE playlistId=?', id);
    const statement = db.prepareSync('INSERT INTO entries VALUES (?,?,?,?,?)');
    try { items.forEach((item, i) => statement.executeSync(item.id, id, item.trackId, i, item.addedAt)); }
    finally { statement.finalizeSync(); }
  });
}
export const rename = (id: number, name: string) => run('UPDATE playlists SET name=? WHERE id=?', name.trim(), id);
export const pin = (id: number) => run('UPDATE playlists SET pinned=1-pinned WHERE id=?', id);
export const remove = (id: number) => run('DELETE FROM playlists WHERE id=?', id);
const ids = (sql: string) => db.getAllSync<{trackId: string}>(sql).map(row => row.trackId);
export const likes = () => ids('SELECT trackId FROM likes ORDER BY added DESC');
export function toggleLike(id: string) {
  db.withTransactionSync(() => {
    if (!run('DELETE FROM likes WHERE trackId=?', id).changes) run('INSERT INTO likes VALUES (?,?)', id, Date.now());
  });
}
export const history = () => ids(recentHistory);
export const clear = () => run('DELETE FROM history');

// Acknowledge only committed events. Replaying a batch after process death is idempotent.
export async function collect() {
  const original = db;
  const batch: {key: string; id: string; time: number; ms?: number}[] = JSON.parse(await player.history());
  if (original !== db || !batch.length) return;
  db.withTransactionSync(() => {
    for (const e of batch) {
      if (!e.ms) run('INSERT OR IGNORE INTO history SELECT ?,?,? WHERE EXISTS (SELECT 1 FROM tracks WHERE id=?)', e.key, e.id, e.time, e.id);
      if (e.ms !== undefined) run('INSERT OR IGNORE INTO listening VALUES (?,?,?,?)',e.key,e.id,e.time,e.ms);
    }
    run(trimHistory);
  });
  await player.acknowledge(batch[batch.length - 1].key);
}

export function prepare(data: Collection, copy: boolean) {
  const known = new Set(db.getAllSync<{fingerprint: string}>('SELECT fingerprint FROM transferred').map(r => r.fingerprint));
  const plan = preview(data, catalog(), lists(), known, copy);
  targets.set(plan, db);
  return plan;
}
const targets = new WeakMap<Preview, typeof db>();
export function restore(plan: Preview) {
  if (targets.get(plan) !== db) throw Error('Profile changed');
  const result = commitTransfer(db, plan);
  targets.delete(plan);
  return result;
}
export const link = (old: string, local: Omit<Song, 'added'>) => bindFile(db, old, local);

export function exportLibrary() {
  const extras = (kind: string) => db.getAllSync<{payload: string}>(
    'SELECT payload FROM desktop WHERE kind=?', kind).map(r => JSON.parse(r.payload));
  return backup(catalog(), lists(), likes(), extras('followedArtists'), extras('savedAlbums'));
}

export function saveOnline(rows: import('./online').Hit[], ids: string[]) {
  db.withTransactionSync(() => insertOnline(rows,ids));
}
function insertOnline(rows: import('./online').Hit[], ids: string[]) {
    for (const row of rows) {
      if (!row.id || !row.duration) continue;
      const clean = (s:string) => s.replace(/[\x00-\x1f]/g,' ').trim().slice(0,512);
      insertSong({id:row.id,sourceId:row.id.split(':')[1],title:clean(row.title) || row.source,artist:clean(row.artist),
        album:'',duration:Math.round(row.duration),bytes:0,uri:'',cover:row.cover || '',added:Date.now()},row.id.split(':')[0]);
      ids.push(row.id);
    }
}

export function saveExternal(rows:import('./online').Hit[], ids:string[], name:string, local:Playlist|undefined, url:string, snapshot?:string) {
  db.withTransactionSync(()=>{
    const remote:string[]=[];
    insertOnline(rows,remote);
    const id=local?.id??run('INSERT INTO playlists(name) VALUES (?)',name).lastInsertRowId;
    if(local){
      const saved=db.getFirstSync<{snapshot:string}>('SELECT snapshot FROM externalLists WHERE playlistId=? AND url=?',id,url);
      const current=db.getAllSync<{trackId:string}>('SELECT trackId FROM entries WHERE playlistId=? ORDER BY position',id);
      if(!saved || saved.snapshot!==snapshot || JSON.stringify(current.map(r=>r.trackId))!==JSON.stringify(local.items.map(i=>i.trackId)))throw Error('Stale playlist');
      run('DELETE FROM entries WHERE playlistId=?',id);
    }
    const now=Date.now();
    ids.forEach((track,i)=>run('INSERT INTO entries(playlistId,trackId,position,addedAt) VALUES (?,?,?,?)',id,track,i,now));
    if(url)run('INSERT INTO externalLists VALUES (?,?,?) ON CONFLICT(playlistId) DO UPDATE SET snapshot=excluded.snapshot',id,url,JSON.stringify(remote));
  });
}

export function localLyrics(id:string) {
  return db.getFirstSync<{body:string}>('SELECT body FROM localLyrics WHERE trackId=?',id)?.body;
}

export function replaceLyrics(id:string, body?:string) {
  if (body) run('INSERT OR REPLACE INTO localLyrics(trackId,body) VALUES (?,?)',id,body);
  else run('DELETE FROM localLyrics WHERE trackId=?',id);
}
