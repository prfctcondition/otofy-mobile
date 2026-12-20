import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { schema, trimHistory, recentHistory } from '../src/schema.ts';
import { indexCatalog } from '../src/search.ts';

function database() {
  const db = new DatabaseSync(':memory:');
  db.exec(schema);
  db.exec("INSERT INTO tracks VALUES ('a','file','hash','Night','Artist','Album',2000,12,'uri','',10)");
  return db;
}

test('duplicate sources, repeated playlist positions, cascade and rollback', () => {
  const db = database();
  assert.throws(() => db.exec("INSERT INTO tracks VALUES ('b','file','hash','Other','','',1,1,'','','')"));
  db.exec("INSERT INTO playlists(name) VALUES ('Mix'); INSERT INTO entries VALUES (1,1,'a',1,10),(2,1,'a',0,11)");
  const entries = () => db.prepare('SELECT id FROM entries ORDER BY position').all().map(row => row.id);
  assert.deepEqual(entries(), [2,1]);
  db.exec('BEGIN; DELETE FROM entries');
  assert.throws(() => db.exec("INSERT INTO entries VALUES (1,1,'missing',0,0)"));
  db.exec('ROLLBACK');
  assert.deepEqual(entries(), [2,1]);
  db.exec('DELETE FROM playlists');
  assert.deepEqual(entries(), []);
  assert.equal(db.prepare('SELECT id FROM tracks').get().id, 'a');
  db.close();
});

test('history has 100 events, shows 50 and ignores replayed journal records', () => {
  const db = database();
  const add = db.prepare("INSERT OR IGNORE INTO history VALUES (?,'a',?)");
  for (let i=0; i<125; i++) add.run(String(i), i);
  db.exec(trimHistory);
  assert.equal(add.run('124',124).changes,0);
  assert.equal(db.prepare('SELECT MIN(time) AS oldest FROM history').get().oldest,25);
  assert.equal(db.prepare(recentHistory).all().length,50);
  db.close();
});

test('local index matches title, artist and album on 10k rows', () => {
  const search = indexCatalog(Array.from({ length: 10000 }, (_,i) =>
    ({ id: String(i), title: 'Волна ' + i, artist: 'Artist', album: 'Mix' })));
  assert.deepEqual(search('  ВОЛ 9999 mix ARt '), ['9999']);
  assert.equal(search('mix').length,10000);
  assert.deepEqual(search('not found'),[]);
});

test('optional desktop-style typo matching on imported metadata keeps exact search unchanged', () => {
  const search = indexCatalog([{ id:'a', title:'Полёт', artist:'Echo', album:'Nightfall' }]);
  assert.deepEqual(search('ehco'),[]);
  assert.deepEqual(search('ehco полет',true),['a']);
  assert.deepEqual(search('nihgtfal',true),['a']);
  assert.deepEqual(search('blue',true),[]);
});
