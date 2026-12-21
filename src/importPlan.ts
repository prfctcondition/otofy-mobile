import sha256 from 'js-sha256';
import type { Song } from '../modules/otofy-player';
import type { Playlist } from './library';
import type { Collection, WireTrack } from './transfer';

export const migration = `
CREATE TABLE transferred (fingerprint TEXT PRIMARY KEY, playlistId INTEGER NOT NULL REFERENCES playlists(id) ON DELETE CASCADE);
CREATE TABLE bindings (externalId TEXT PRIMARY KEY REFERENCES tracks(id), localId TEXT NOT NULL);
CREATE TABLE desktop (kind TEXT NOT NULL, identity TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(kind,identity));
PRAGMA user_version=2;
`;

function identity(song: WireTrack) {
  const key = song.sourceId;
  if (song.source === 'LOCAL' && /^[0-9a-f]{64}$/.test(key)) return key;
  return song.source + ':' + key;
}

export function preview(data: Collection, songs: Record<string, Song>, lists: Playlist[],
  known: Set<string>, copy: boolean) {
  const keep = (song: WireTrack) => !(song.source==='LOCAL' && song.artist==='Otofy' &&
    (song.sourceId==='dawn' || song.sourceId==='dusk'));
  data = {...data, likedTracks:data.likedTracks.filter(keep), recents:data.recents.filter(keep),
    library:data.library.filter(keep), playlists:data.playlists.map(p=>({...p,tracks:p.tracks.filter(keep)}))};
  const tracks = new Map<string, WireTrack>();
  function include(song: WireTrack) {
    const id = identity(song);
    tracks.set(id, song);
    return id;
  }
  const names = new Set(lists.map(p => p.name.trim().toLowerCase()));
  const counts = new Map<string, number>();
  const rows = data.playlists.map(p => {
    const ids = p.tracks.map(identity);
    const signature = sha256(JSON.stringify([p.title, p.tracks.map(identity)]));
    const ordinal = counts.get(signature) ?? 0;
    counts.set(signature, ordinal + 1);
    const fingerprint = signature + '-' + ordinal;
    const duplicate = known.has(fingerprint) || lists.some(l => l.name === p.title &&
      l.items.length === ids.length && l.items.every((item,i) => item.trackId === ids[i]));
    let name = p.title;
    const conflict = !duplicate && names.has(name.toLowerCase());
    const skip = duplicate || (conflict && !copy);
    if (!skip) {
      let n = 2;
      while (names.has(name.toLowerCase())) name = p.title + ' (' + n++ + ')';
      names.add(name.toLowerCase());
      p.tracks.forEach(include);
    }
    return { ...p, ids, name, duplicate, conflict, skip, fingerprint };
  });
  const likes = data.likedTracks.map(include);
  const recent = data.recents.map(include);
  data.library.forEach(include);
  const missing = [...tracks.keys()].filter(id => !songs[id]?.uri).length;
  return { data, rows, tracks, missing, likes, recent, skipped: rows.filter(r => r.skip).length };
}

export type Preview = ReturnType<typeof preview>;
type Storage = {
  runSync(sql: string, ...args: (number|string)[]): { changes: number; lastInsertRowId: number };
  withTransactionSync(work: () => void): void;
};

export function commitTransfer(db: Storage, plan: Preview) {
  let tracks = 0, likes = 0, playlists = 0, extras = 0;
  const time = Date.now();
  db.withTransactionSync(() => {
    for (const [id,s] of plan.tracks) {
      const source = id === s.sourceId && /^[a-f0-9]{64}$/.test(id) ? 'file' : s.source;
      tracks += db.runSync(`INSERT INTO tracks VALUES (?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(id) DO NOTHING`, id, source, s.sourceId, s.title, s.artist, s.album,
        Math.max(1, Math.round(s.durationSec * 1000)), 0, '', '', s.addedAt || time).changes;
    }
    for (const p of plan.rows) {
      if (p.skip) continue;
      const list = db.runSync('INSERT INTO playlists(name,pinned) VALUES (?,?)', p.name, Number(p.isPinned));
      db.runSync('INSERT INTO transferred VALUES (?,?)', p.fingerprint, list.lastInsertRowId);
      p.ids.forEach((id, i) => db.runSync(
        'INSERT INTO entries(playlistId,trackId,position,addedAt) VALUES (?,?,?,?)',
        list.lastInsertRowId, id, i, p.tracks[i].addedAt || time));
      playlists++;
    }
    plan.likes.forEach((id,i) => {
      likes += db.runSync('INSERT OR IGNORE INTO likes VALUES (?,?)', id, time - i).changes;
    });
    plan.recent.forEach((id,i) => db.runSync('INSERT OR IGNORE INTO history VALUES (?,?,?)',
      'alpha-' + i + '-' + id, id, -1000 - i));
    if (plan.recent.length) db.runSync('DELETE FROM history WHERE rowid IN (SELECT rowid FROM history ORDER BY time DESC,rowid DESC LIMIT -1 OFFSET 100)');
    for (const kind of ['followedArtists','savedAlbums'] as const) {
      for (const record of plan.data[kind]) {
        const key = [record.source, record.browseId || JSON.stringify([record.name, record.title, record.artist])];
        extras += db.runSync('INSERT OR IGNORE INTO desktop VALUES (?,?,?)', kind, JSON.stringify(key), JSON.stringify(record)).changes;
      }
    }
  });
  return { tracks, likes, playlists, extras };
}

export function bindFile(db: Storage, id: string, local: Omit<Song, 'added'>) {
  // Retain original source, title and references. Only Media3 needs the file hash.
  db.withTransactionSync(() => {
    const changed = db.runSync("UPDATE tracks SET uri=?,bytes=?,cover=?,duration=? WHERE id=? AND uri=''",
      local.uri, local.bytes, local.cover, local.duration, id);
    if (!changed.changes) throw new Error('Track is already linked or missing');
    db.runSync('INSERT INTO bindings VALUES (?,?)', id, local.id);
  });
}
