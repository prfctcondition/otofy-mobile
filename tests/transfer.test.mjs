import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { schema } from '../src/schema.ts';
import { parseTransfer, codeFor, backup } from '../src/transfer.ts';
import { preview, commitTransfer, migration, bindFile } from '../src/importPlan.ts';

const a = { title: 'По волнам', artist: 'Два', source: 'YT', sourceId: 'abcdefghijk', durationSec: 120 };
const b = { ...a, title: 'Три', source: 'SC', sourceId: '234' };
const file = { format: 'otofy-backup', version: 1, likedTracks: [b],
  playlists: [{ title: 'Список', tracks: [a,b,a] }],
  followedArtists: [{name:'Echo', source:'SC'}], savedAlbums: [{title:'Sky', artist:'Echo',source:'YT'}] };
function setup() {
  const db = new DatabaseSync(':memory:');
  db.exec(schema);
  db.exec(migration);
  const api = {
    runSync: (sql,...args) => { const r = db.prepare(sql).run(...args); return { ...r, lastInsertRowId: r.lastInsertRowid }; },
    withTransactionSync(work) {
      db.exec('BEGIN');
      try { work(); db.exec('COMMIT'); }
      catch (error) { if (db.isTransaction) db.exec('ROLLBACK'); throw error; }
    },
  };
  const all = sql => db.prepare(sql).all();
  const plan = (copy=true, data=file) => preview(parseTransfer(JSON.stringify(data)), {},
    all('SELECT * FROM playlists').map(l => ({...l,items: all('SELECT * FROM entries WHERE playlistId='+l.id+' ORDER BY position')})),
    new Set(all('SELECT fingerprint FROM transferred').map(r=>r.fingerprint)),
    copy);
  return { db, api, all, plan };
}

test('preview is read-only, second import is idempotent and repeated occurrences stay ordered', () => {
  const {db,api,all,plan} = setup();
  const p = plan();
  assert.equal(p.missing,2);
  assert.equal(all('SELECT * FROM tracks').length,0);
  assert.deepEqual(commitTransfer(api,p), { tracks:2, likes:1, playlists:1, extras:2 });
  assert.deepEqual(commitTransfer(api,plan()), { tracks:0, likes:0, playlists:0, extras:0 });
  assert.deepEqual(all('SELECT trackId FROM entries ORDER BY position').map(e=>e.trackId),['YT:abcdefghijk','SC:234','YT:abcdefghijk']);
  assert.ok(all('SELECT uri FROM tracks').every(t=>!t.uri));
  db.close();
});

test('same name can be skipped or copied, interrupted import rolls back everything', () => {
  const {db,api,all,plan} = setup();
  db.exec("INSERT INTO playlists(name) VALUES ('список')");
  assert.equal(plan(false).skipped,1);
  assert.equal(plan().rows[0].name,'Список (2)');
  db.exec("CREATE TRIGGER stop BEFORE INSERT ON entries WHEN NEW.position=1 BEGIN SELECT RAISE(ABORT,'disk full'); END");
  assert.throws(()=>commitTransfer(api,plan()),/disk full/);
  for (const table of ['tracks','entries','transferred','likes','desktop']) assert.equal(all('SELECT * FROM '+table).length,0);
  assert.equal(all('SELECT * FROM playlists').length,1);
  db.close();
});

test('relink preserves metadata and references, reimport does not recreate unbound entry', () => {
  const {db,api,all,plan} = setup();
  commitTransfer(api,plan());
  bindFile(api,'SC:234',{ id:'f', uri:'file:///audio/f', duration:12000, bytes:50, cover:'' });
  assert.equal(all('SELECT localId FROM bindings')[0].localId,'f');
  assert.equal(all("SELECT title FROM tracks WHERE id='SC:234'")[0].title,'Три');
  assert.equal(all('SELECT * FROM likes')[0].trackId,'SC:234');
  assert.equal(all('SELECT * FROM entries ORDER BY position')[1].trackId,'SC:234');
  assert.equal(commitTransfer(api,plan()).tracks,0);
  db.close();
});

test('OTO matches desktop zlib and alphabet, rejects corrupt data, invalid fields, unknown version and inflation bomb', () => {
  const code = codeFor('Музыка',[a,b]);
  const compressed = json => 'OTO-' + deflateSync(json).toString('base64').replaceAll('+','.').replaceAll('/','_').replace(/=+$/,'').match(/.{1,4}/g).join('-');
  assert.deepEqual(parseTransfer(code),parseTransfer(compressed(JSON.stringify({version:1,title:'Музыка',creator:'Otofy Mobile',tracks:[a,b]}))));
  assert.equal(parseTransfer(code).playlists[0].tracks[0].title,a.title);
  for (const bad of [code.slice(0,-5), 'OTO-?!', '{', '[]', JSON.stringify({...file,version:2}),
    compressed(' '.repeat(8388609)), compressed(JSON.stringify({ version:2,title:'x',tracks:[] })),
    JSON.stringify({...file, likedTracks:[{...a,sourceId:'https://example.org/token'}]})]) {
    assert.throws(()=>parseTransfer(bad));
  }
});

test('alpha exporter allows only five fields, resolves playlist-only tracks, never trusts downloaded flags', () => {
  const storage = new Map();
  const localStorage = {getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
  const run = name=>Function('localStorage','return '+readFileSync('migration/'+name+'.js','utf8'))(localStorage);
  run('fixture');
  const json = JSON.stringify(run('snapshot'));
  assert.ok(!json.includes('excluded'));
  const alpha = parseTransfer(json);
  assert.deepEqual(alpha.playlists[0].tracks.map(t=>t.sourceId),['1234','abcdefghijk','1234']);
  assert.equal(alpha.skipped,1);
  assert.equal(alpha.unverified,1);
  assert.equal(alpha.recents.length,2);
});

test('backup strips device paths, credentials and links, includes loose tracks', () => {
  const song = { id:'f', title:'X', artist:'A', duration:1200, source:'file', sourceId:'C:\\User\\private.mp3',
    uri:'file:///private', cover:'token', streamUrl:'signed' };
  const json = backup({f:song},[],[]);
  assert.doesNotMatch(json,/private|token|signed|User/);
  assert.equal(parseTransfer(json).library.length,1);
});

test('SQLITE_FULL rolls back a large import and preserves the previous library', () => {
  const {db,api,all,plan} = setup();
  commitTransfer(api,plan());
  const snapshot = () => ['tracks','likes','entries','playlists','transferred','desktop']
    .map(table=>all('SELECT * FROM '+table));
  const before = snapshot();
  const limit = all('PRAGMA page_count')[0].page_count;
  db.exec('PRAGMA max_page_count='+limit);
  const large = plan(true,{...file, playlists:[{title:'Large',tracks:Array.from({length:250},
    (_,i)=>({...b,sourceId:String(i+1000),title:'x'.repeat(160)}))}]});
  assert.throws(()=>commitTransfer(api,large), {errcode:13});
  assert.deepEqual(snapshot(),before);
  db.exec('PRAGMA max_page_count=10000');
  assert.equal(commitTransfer(api,large).tracks,250);
  db.close();
});
