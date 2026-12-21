import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {schema} from '../src/schema.ts';
import {cloudSchema,exchange,enqueue,applyDelta,state} from '../src/cloudData.ts';

function open() {
  const sql = new DatabaseSync(':memory:');
  sql.exec('PRAGMA foreign_keys=ON;'+schema+cloudSchema);
  const db = {
    runSync(query,...args) {
      const row=sql.prepare(query).run(...args);
      return {...row,lastInsertRowId:row.lastInsertRowid};
    },
    getAllSync:(query,...args)=>sql.prepare(query).all(...args),
    getFirstSync:(query,...args)=>sql.prepare(query).get(...args),
    withTransactionSync(work) {
      sql.exec('BEGIN');
      try {work();sql.exec('COMMIT');} catch(e){sql.exec('ROLLBACK');throw e;}
    }
  };
  return {...db,ops:()=>db.getAllSync('SELECT payload FROM cloud_outbox ORDER BY id').map(x=>JSON.parse(x.payload))};
}
const delta = {currentRev:1,tracks:[
  {id:123,source:'YT',sourceId:'abcdefghijk',title:'One',durationSec:10,artist:'A'},
  {id:234,source:'SC',sourceId:'1234',title:'Two',durationSec:20,artist:'B'}],
  playlists:[{clientId:'pc',title:'Music',isPinned:true}],
  playlistTracks:[{playlistClientId:'pc',trackId:234,position:0,addedAt:100},
    {playlistClientId:'pc',trackId:123,position:1,addedAt:101},
    {playlistClientId:'pl-liked',trackId:123,position:0,addedAt:102}]};

test('replay desktop delta, preserve ordering and isolate accounts',()=>{
  const a=open(),b=open();
  applyDelta(a,delta);applyDelta(a,delta);
  assert.deepEqual(a.getAllSync('SELECT * FROM entries ORDER BY position').map(x=>x.trackId),['SC:1234','YT:abcdefghijk']);
  assert.equal(a.getFirstSync('SELECT added FROM likes').added,102000);
  assert.equal(b.getAllSync('SELECT * FROM likes').length,0);
  assert.notEqual(state(a).device,state(b).device);
  enqueue(a);assert.deepEqual(a.ops(),[]);
  applyDelta(a,{currentRev:2,tracks:[],playlists:[{clientId:'pc',deletedAt:1}],
    playlistTracks:[{playlistClientId:'pl-liked',trackId:123,deletedAt:1}]});
  assert.equal(a.getAllSync('SELECT * FROM entries').length,0);
  assert.equal(a.getAllSync('SELECT * FROM likes').length,0);
  enqueue(a);assert.deepEqual(a.ops(),[]);
});

test('outbox persists mutations once, excludes local files and temporary links',()=>{
  const a=open();
  applyDelta(a,delta);
  a.runSync("INSERT INTO tracks VALUES ('local','file','x','secret','a','',400,8,'file:///private','',1)");
  a.runSync("INSERT INTO likes VALUES ('local',3000),('SC:1234',4000)");
  a.runSync("UPDATE playlists SET name='Updated'");
  a.runSync("UPDATE entries SET position=1-position");
  a.runSync("UPDATE tracks SET cover='https://cdn.test/file?token=secret'");
  enqueue(a);enqueue(a);
  assert.deepEqual(a.ops().map(x=>x.type),['upsert_playlist','reorder_tracks','add_track']);
  assert.equal(a.ops()[2].addedAt,4);
  assert.doesNotMatch(JSON.stringify(a.ops()),/secret|private/);
  a.runSync('DELETE FROM likes');a.runSync('DELETE FROM playlists');
  enqueue(a);
  assert.deepEqual(a.ops().slice(3).map(x=>x.type),['remove_track','remove_track','delete_playlist']);
});
test('failed remote transaction rolls back revision and local rows',()=>{
  const a=open();
  assert.throws(()=>applyDelta(a,{...delta,playlistTracks:[null]}));
  assert.equal(state(a).revision,0);
  assert.equal(a.getAllSync('SELECT * FROM tracks').length,0);
});
test('first like after an empty sync creates the desktop liked playlist',()=>{
  const a=open();enqueue(a);
  applyDelta(a,{...delta,playlists:[],playlistTracks:[]});
  a.runSync("INSERT INTO likes VALUES ('SC:1234',10000)");enqueue(a);
  assert.deepEqual(a.ops().map(o=>o.type),['upsert_playlist','add_track']);
  assert.equal(a.ops()[0].clientId,'pl-liked');
});

test('network failure retains batch and the push revision cannot skip simultaneous desktop changes',async()=>{
  const a=open();applyDelta(a,delta);
  a.runSync('DELETE FROM likes');
  await assert.rejects(exchange(a,async()=>{throw Error('offline');}));
  const queued=a.ops();
  assert.equal(queued.length,1);
  const result=await exchange(a,async(path,body)=>{
    if(path==='sync/push'){
      assert.deepEqual(body.ops,queued);
      assert.equal(body.deviceId,state(a).device);
      return {ok:true,rev:4};
    }
    assert.equal(path,'sync/pull?since_rev=1');
    return {...delta,currentRev:4,playlistTracks:[],playlists:[{clientId:'pc',title:'New'}]};
  });
  assert.equal(result,'changed');
  assert.equal(state(a).revision,4);
  assert.equal(a.getFirstSync('SELECT name FROM playlists').name,'New');
  assert.deepEqual(a.ops(),[]);
});
test('edits during pull win over stale results and unacknowledged writes remain queued',async()=>{
  const a=open();applyDelta(a,delta);
  assert.equal(await exchange(a,async()=>{
    a.runSync('DELETE FROM likes');return {...delta,currentRev:2};
  }),'pending');
  assert.equal(state(a).revision,1);
  await assert.rejects(exchange(a,async()=>({ok:false,rev:2})));
  assert.equal(a.ops().length,1);
});

test('first upload splits at 200, keeps the unconfirmed tail and never exports a file',async()=>{
  const a=open();
  a.runSync("INSERT INTO playlists(name) VALUES ('Batch')");
  for(let i=1;i<=201;i++){
    a.runSync("INSERT INTO tracks VALUES (?,'SC',?,'T','A','',90000,0,'','',1)",'SC:'+i,String(i));
    a.runSync('INSERT INTO entries(playlistId,trackId,position,addedAt) VALUES (1,?,?,?)','SC:'+i,i,1000);
  }
  const batches=[];
  await assert.rejects(exchange(a,async(path,body)=>{
    assert.equal(path,'sync/push');
    batches.push(body.ops.length);
    if(batches.length===2) throw Error('offline');
    return {ok:true,rev:200};
  }));
  assert.deepEqual(batches,[200,2]);
  assert.deepEqual(a.ops().map(x=>x.track.sourceId),['200','201']);
  assert.equal(state(a).revision,0);
  await exchange(a,async(path,body)=>{
    if(path==='sync/push'){
      assert.equal(body.ops.length,2);
      return {ok:true,rev:202};
    }
    assert.equal(path,'sync/pull?since_rev=0');
    return {currentRev:202,tracks:[],playlists:[],playlistTracks:[]};
  });
  assert.equal(state(a).revision,202);
  assert.deepEqual(a.ops(),[]);
});

test('simultaneous additions converge regardless of delta order',()=>{
  const results = [open(),open()].map((db,index)=>{
    const rows = delta.playlistTracks.slice(0,2).map(row=>({...row,position:0}));
    applyDelta(db,{...delta,playlistTracks:index ? rows.reverse() : rows});
    enqueue(db);
    assert.deepEqual(db.ops(),[]);
    return db.getAllSync('SELECT trackId,position FROM entries ORDER BY position');
  });
  assert.deepEqual(results[0],results[1]);
  assert.deepEqual(results[0].map(row=>row.position),[0,1]);
});
