import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import * as online from '../src/online.ts';
import * as pages from '../src/pages.ts';
test('download queue keeps playlist order, skips bound files, repeats and invalid ids',async()=>{
  const {downloadQueue}=await import('../src/downloads.ts');
  const rows=['YT:abcdefghijk','SC:10','SC:10','YT:bad','SC:11','LOCAL:audius-Abc','local'].map(id=>({id}));
  assert.deepEqual(downloadQueue(rows,{'SC:11':{audioId:'file'}}).map(r=>r.id),
    ['YT:abcdefghijk','SC:10','LOCAL:audius-Abc']);
});


function catalog(player, fetch) {
  const js = ts.transpileModule(readFileSync('src/catalogs.ts','utf8'), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
  }).outputText;
  const mod = {};
  new Function('exports','require','fetch',js)(mod, name =>
    name === './pages' ? pages : name === './online' ? online : player,fetch);
  return mod.searchPage;
}

function track(n) {
  return {musicResponsiveListItemRenderer:{
    playlistItemData:{videoId:String(n).padStart(11,'0')},
    flexColumns:['Song '+n,'Artist'].map(text=>({musicResponsiveListItemFlexColumnRenderer:{
      text:{runs:[{text,navigationEndpoint:{browseEndpoint:{browseId:'UCtest'}}}]}
    }})),
    fixedColumns:[{musicResponsiveListItemFixedColumnRenderer:{text:{runs:[{text:'3:02'}]}}}]
  }};
}

test('browse continues a long playlist in order and merges overlaps by video ID',async()=>{
  const search = catalog({},async (_,options)=>{
    const req = JSON.parse(options.body);
    if (req.continuation) {
      assert.equal(req.continuation,'page2');
      return Response.json({appendContinuationItemsAction:{continuationItems:[track(99),track(100)]}});
    }
    assert.equal(req.browseId,'VLPLTest');
    return Response.json({contents:Array.from({length:100},(_,i)=>track(i)),
      continuations:[{nextContinuationData:{continuation:'page2'}}]});
  });
  const url = 'https://music.youtube.com/playlist?list=PLTest';
  const signal = new AbortController().signal;
  const first = await search('YT',url,signal);
  const last = await search('YT',url,signal,false,first.next);
  const rows = pages.appendRows(first.rows,last.rows);
  assert.equal(last.next,undefined);
  assert.equal(rows.length,101);
  assert.equal(rows.at(-1).title,'Song 100');
  assert.equal(rows[0].duration,182000);
  assert.equal(rows[0].artistUrl,'https://music.youtube.com/channel/UCtest');
});

test('native search abort cancels the matching request, retries cold, then pages by offset',async()=>{
  let id, cancelled;
  const offsets = [];
  const search = catalog({
    soundCloud:async(q,direct,offset,key)=>{
      offsets.push(offset);
      if (!id) {id=key;return new Promise(()=>{});}
      return JSON.stringify({rows:[{id:'SC:'+offset}],offset:offset+20,more:offset===0});
    },
    cancelSearch:key=>{cancelled=key;}
  });
  const c = new AbortController();
  const waiting = search('SC','music',c.signal);
  c.abort();
  await assert.rejects(waiting,/Cancelled/);
  assert.ok(id);
  assert.equal(cancelled,id);
  const signal = new AbortController().signal;
  const first = await search('SC','music',signal);
  const last = await search('SC','music',signal,false,first.next);
  assert.deepEqual(offsets,[0,0,20]);
  assert.equal(last.next,undefined);
  assert.equal((await search('SC','music',signal)).rows[0].id,'SC:0');
});

test('failed continuation can be retried without losing first page',async()=>{
  let fail = true;
  const search = catalog({},async()=>{
    if (fail) {fail=false;return new Response('',{status:429});}
    return Response.json([track(10)]);
  });
  const args = ['YT','Song',new AbortController().signal,false,{kind:'search',token:'next'}];
  await assert.rejects(search(...args),/HTTP 429/);
  assert.equal((await search(...args)).rows[0].title,'Song 10');
});

test('batch pauses between files, resumes and cancels while paused or active', async()=>{
  const {DownloadBatch} = await import('../src/downloads.ts');
  const batch = new DownloadBatch();
  assert.equal(await batch.ready(),true);
  assert.equal(batch.toggle(),true);
  let started = false;
  const second = batch.ready().then(ok=>{started=ok;});
  await Promise.resolve();
  assert.equal(started,false);
  assert.equal(batch.toggle(),false);
  await second;
  assert.equal(started,true);
  batch.toggle();
  const waiting = batch.ready();
  batch.cancel();
  assert.equal(await waiting,false);
  const active = new DownloadBatch();
  let stopped = false;
  active.signal.addEventListener('abort',()=>{stopped=true;});
  active.cancel();
  assert.equal(stopped,true);
  assert.equal(await active.ready(),false);
});
