import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { schema, removeDemos } from '../src/schema.ts';
import { migration, preview } from '../src/importPlan.ts';

test('upgrade removes only bundled recordings and keeps playlists, user files and likes', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys=ON;'+schema+migration);
  db.exec("INSERT INTO playlists(name) VALUES ('Keep')");
  for (const [id, source] of [['dawn','demo'], ['dusk','demo'], ['own','file'], ['other','YT']]) {
    db.prepare("INSERT INTO tracks VALUES (?,?,?,'Dawn','Otofy','',16000,0,'','',0)").run(id,source,id);
    db.prepare('INSERT INTO entries(playlistId,trackId,position,addedAt) VALUES (1,?,0,1)').run(id);
    db.prepare('INSERT INTO history VALUES (?,?,1)').run(id,id);
    db.prepare('INSERT INTO likes VALUES (?,1)').run(id);
  }
  db.exec(removeDemos);
  db.exec(removeDemos);
  assert.equal(db.prepare('SELECT name FROM playlists').get().name,'Keep');
  for (const table of ['entries','history','likes']) {
    assert.deepEqual(db.prepare('SELECT trackId FROM '+table+' ORDER BY trackId').all().map(row=>row.trackId),['other','own']);
  }
  assert.equal(db.prepare('SELECT count(*) AS n FROM tracks').get().n,2);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
  db.close();
});

test('legacy backup cannot reintroduce a demo through liked tracks or playlists',()=>{
  const demo={source:'LOCAL',sourceId:'dawn',title:'Dawn',artist:'Otofy'};
  const user={...demo,sourceId:'a'.repeat(64)};
  const data={library:[demo],likedTracks:[demo,user],recents:[demo],playlists:[{title:'Keep',tracks:[demo,user]}]};
  const plan=preview(data,{},[],new Set(),false);
  assert.deepEqual(plan.likes,[user.sourceId]);
  assert.deepEqual(plan.rows[0].ids,[user.sourceId]);
  assert.deepEqual(plan.recent,[]);
});
