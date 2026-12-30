import type { SQLiteDatabase } from 'expo-sqlite';

export const cloudSchema = `
CREATE TABLE IF NOT EXISTS cloud_lists(local INTEGER PRIMARY KEY REFERENCES playlists(id) ON DELETE CASCADE, client TEXT UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS cloud_tracks(remote TEXT PRIMARY KEY, local TEXT NOT NULL REFERENCES tracks(id));
CREATE TABLE IF NOT EXISTS cloud_state(id INTEGER PRIMARY KEY, revision INTEGER, snapshot TEXT, device TEXT);
INSERT OR IGNORE INTO cloud_state VALUES(1,0,'[]','android-'||lower(hex(randomblob(10))));
CREATE TABLE IF NOT EXISTS cloud_outbox(id INTEGER PRIMARY KEY AUTOINCREMENT, payload TEXT NOT NULL);
`;
type DB = Pick<SQLiteDatabase,'runSync'|'getFirstSync'|'getAllSync'|'withTransactionSync'>;
type Track = {source:'YT'|'SC';sourceId:string;title:string;artist:string;album:string;durationSec:number;artworkUrl?:string};
type Item = Track & {added:number;client:string};
type List = {client:string;name:string;pinned:number;items:Item[]};
export type Delta = {currentRev:number;
  tracks:(Track & {id:number})[];
  playlists:{clientId:string;title:string;isPinned:boolean;deletedAt?:string}[];
  playlistTracks:{trackId:number;playlistClientId:string;position:number;addedAt:number;deletedAt?:string}[]};
const liked = 'pl-liked';
const ignored = new Set(['pl-history','pl-downloads','pl-cached']);
const key = (t:Track) => t.source+':'+t.sourceId;

export function state(db:DB) {
  return db.getFirstSync<{revision:number;snapshot:string;device:string}>('SELECT * FROM cloud_state WHERE id=1')!;
}

function snapshot(db:DB) {
  db.runSync(`INSERT OR IGNORE INTO cloud_lists SELECT id,'android-'||lower(hex(randomblob(16))) FROM playlists
    WHERE id NOT IN (SELECT local FROM cloud_lists)`);
  const lists = db.getAllSync<List>('SELECT client,name,pinned FROM cloud_lists JOIN playlists ON playlists.id=local ORDER BY local');
  lists.push({client:liked,name:'Liked Songs',pinned:0,items:[]});
  const byId = new Map(lists.map(p=>{p.items=[];return [p.client,p];}));
  const items = db.getAllSync<Item>(`SELECT client,source,sourceId,title,artist,album,round(duration/1000.0) AS durationSec,
    CASE WHEN cover LIKE 'https://%' AND instr(cover,'?')=0 THEN cover END AS artworkUrl, stamp AS added
    FROM (SELECT client,trackId,addedAt stamp,position FROM entries JOIN cloud_lists ON playlistId=local
    UNION ALL SELECT 'pl-liked',trackId,added,-added FROM likes) JOIN tracks ON tracks.id=trackId
    WHERE source IN ('YT','SC') ORDER BY client,position`);
  for (const t of items) byId.get(t.client)?.items.push(t);
  return lists;
}

function unique(items:Item[]) {
  const map = new Map<string,Item>();
  for (const t of items) if (!map.has(key(t))) map.set(key(t),t);
  return map;
}

// The desktop protocol identifies a membership by playlist and track, not occurrence.
export function enqueue(db:DB) {
  db.withTransactionSync(()=>{
    const before:List[] = JSON.parse(state(db).snapshot);
    const previous = new Map(before.map(p=>[p.client,p]));
    const after = snapshot(db);
    const push = (op:object) => db.runSync('INSERT INTO cloud_outbox(payload) VALUES (?)',JSON.stringify(op));
    for (const list of after) {
      const clientId = list.client, old = previous.get(clientId);
      previous.delete(clientId);
      const prior = unique(old?.items || []), next = unique(list.items);
      const changed = clientId===liked ? !prior.size && next.size>0 :
        !old || old.name!==list.name || old.pinned!==list.pinned;
      if (changed) {
        push({type:'upsert_playlist',clientId,title:list.name,isPinned:!!list.pinned});
      }
      const playlistClientId = clientId;
      for (const [id,t] of prior) if (!next.has(id)) {
        push({type:'remove_track',playlistClientId,source:t.source,sourceId:t.sourceId});
      }
      const items = Array.from(next.values(),(t,position)=>{
        const {source,sourceId,title,artist,album,durationSec,artworkUrl} = t;
        if (!prior.has(key(t))) push({type:'add_track',playlistClientId,position,addedAt:Math.floor(t.added/1000),
          track:{source,sourceId,title,artist,album,durationSec,artworkUrl:artworkUrl || undefined}});
        return {source,sourceId,position};
      });
      if (clientId!==liked && prior.size && items.length && [...prior.keys()].join('|')!==[...next.keys()].join('|')) {
        push({type:'reorder_tracks',playlistClientId,items});
      }
    }
    // Anti-wipe guard: if local DB unexpectedly lost all playlists (e.g. reset/race), never push mass delete_playlist ops to cloud
    const priorNonLiked = before.filter(p => p.client !== liked).length;
    const nextNonLiked = after.filter(p => p.client !== liked).length;
    const blockMassDeletePush = priorNonLiked >= 3 && nextNonLiked === 0 && previous.size >= 3;
    if (!blockMassDeletePush) {
      for (const clientId of previous.keys()) if (clientId!==liked) push({type:'delete_playlist',clientId});
    }
    db.runSync('UPDATE cloud_state SET snapshot=? WHERE id=1',JSON.stringify(after));
  });
}

export function applyDelta(db:DB,d:Delta) {
  if (!Number.isSafeInteger(d.currentRev) || d.currentRev<state(db).revision ||
      ![d.tracks,d.playlists,d.playlistTracks].every(Array.isArray)) throw Error('Invalid sync delta');
  db.withTransactionSync(()=>{
    for (const t of d.tracks) {
      const id = key(t);
      if (!/^(YT:[\w-]{11}|SC:\d{1,18})$/.test(id)) continue;
      const cover = t.artworkUrl?.startsWith('https://') ? t.artworkUrl.split('?')[0] : '';
      db.runSync(`INSERT INTO tracks VALUES (?,?,?,?,?,?,?,0,'',?,?) ON CONFLICT(id) DO UPDATE SET
        title=excluded.title,artist=excluded.artist,album=excluded.album,cover=excluded.cover WHERE tracks.uri=''`,
        id,t.source,t.sourceId,(t.title || 'Untitled').slice(0,512),(t.artist || '').slice(0,512),(t.album || '').slice(0,512),
        Math.max(1,Math.round((t.durationSec||0)*1000)),cover,Date.now());
      db.runSync('INSERT OR REPLACE INTO cloud_tracks VALUES (?,?)',String(t.id),id);
    }
    const local = (id:string)=>db.getFirstSync<{local:number}>('SELECT local FROM cloud_lists WHERE client=?',id)?.local;
    const localCount = db.getFirstSync<{c:number}>('SELECT count(*) AS c FROM cloud_lists')?.c ?? 0;
    const deleteTargets = d.playlists.filter(p => p.deletedAt && p.clientId && p.clientId !== liked && !ignored.has(p.clientId) && local(p.clientId));
    const blockMassDeletePull = localCount >= 4 && deleteTargets.length >= Math.ceil(localCount * 0.75);
    for (const p of d.playlists) {
      if (!p.clientId || p.clientId===liked || ignored.has(p.clientId)) continue;
      const id = local(p.clientId);
      if (p.deletedAt) {
        if (id && !blockMassDeletePull) db.runSync('DELETE FROM playlists WHERE id=?',id);
      } else if (id) db.runSync('UPDATE playlists SET name=?,pinned=? WHERE id=?',p.title || 'Playlist',Number(!!p.isPinned),id);
      else {
        const row = db.runSync('INSERT INTO playlists(name,pinned) VALUES (?,?)',p.title || 'Playlist',Number(!!p.isPinned));
        db.runSync('INSERT INTO cloud_lists VALUES (?,?)',row.lastInsertRowId,p.clientId);
      }
    }
    // A delta can assign the same position to concurrent additions. Resolve ties
    // identically on every device while preserving repeated local occurrences.
    const touched = new Set<number>();
    for (const m of d.playlistTracks) {
      const id = db.getFirstSync<{local:string}>('SELECT local FROM cloud_tracks WHERE remote=?',String(m.trackId))?.local;
      if (!id) continue;
      const stamp = m.addedAt>0 ? m.addedAt*1000 : Date.now();
      if (m.playlistClientId===liked) {
        if (m.deletedAt) db.runSync('DELETE FROM likes WHERE trackId=?',id);
        else db.runSync('INSERT OR REPLACE INTO likes VALUES (?,?)',id,stamp);
      } else {
        const list = local(m.playlistClientId);
        if (!list) continue;
        touched.add(list);
        if (m.deletedAt) db.runSync('DELETE FROM entries WHERE playlistId=? AND trackId=?',list,id);
        else if (!db.runSync('UPDATE entries SET position=? WHERE playlistId=? AND trackId=?',m.position||0,list,id).changes) {
          db.runSync('INSERT INTO entries(playlistId,trackId,position,addedAt) VALUES (?,?,?,?)',list,id,m.position||0,stamp);
        }
      }
    }
    for (const list of touched) {
      const collisions = db.getFirstSync('SELECT 1 FROM entries WHERE playlistId=? GROUP BY position HAVING count(*)>1 LIMIT 1',list);
      if (!collisions) continue;
      const ordered = db.getAllSync<{id:number}>(
        'SELECT id FROM entries WHERE playlistId=? ORDER BY position,trackId,id',list);
      ordered.forEach(({id},index)=>db.runSync('UPDATE entries SET position=? WHERE id=?',index,id));
    }
    db.runSync('UPDATE cloud_state SET revision=?,snapshot=? WHERE id=1',d.currentRev,JSON.stringify(snapshot(db)));
  });
}

export async function exchange(db:DB,authenticated:(path:string,body?:object)=>Promise<Partial<Delta> & {ok?:boolean;rev?:number}>) {
  const {device,revision} = state(db);
  enqueue(db);
  for (;;) {
    const batch = db.getAllSync<{id:number;payload:string}>('SELECT * FROM cloud_outbox ORDER BY id LIMIT 200');
    if (!batch.length) break;
    const response = await authenticated('sync/push',{deviceId:device,ops:batch.map(r=>JSON.parse(r.payload))});
    if (response.ok!==true || !Number.isSafeInteger(response.rev)) throw Error('Missing acknowledgement');
    db.runSync('DELETE FROM cloud_outbox WHERE id<=?',batch[batch.length-1].id);
  }
  const delta = await authenticated('sync/pull?since_rev='+revision);
  // A user can edit the library while the request is in flight.
  enqueue(db);
  if (db.getFirstSync('SELECT 1 FROM cloud_outbox LIMIT 1')) return 'pending';
  if (delta.currentRev!==revision || (delta.playlists?.length || delta.playlistTracks?.length)) {
    applyDelta(db,delta as Delta);
    return 'changed';
  }
  return 'idle';
}
