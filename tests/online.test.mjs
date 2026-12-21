import test from 'node:test';
import assert from 'node:assert/strict';
import {waveTracks,rank,link,lrc,audio,request,pages,lookup} from '../src/online.ts';

test('desktop ranking, modifiers and raw mode',()=>{
  const a={artist:'Artist',title:'New song'}, b={...a,title:'New song slowed reverb'};
  const rows=[b,{artist:'x',title:'z'},a];
  assert.deepEqual(rank('Artist - New song',rows,false),[a]);
  assert.deepEqual(rank('New song',rows,true),[a,b]);
  assert.equal(rank('New song slowed',rows,false)[0],b);
  assert.deepEqual(rank('New song',[b],false),[b]);
  assert.equal(rank('Artist',[{artist:'X',title:'Artist'},a],false)[0],a);
});
test('URL allowlist and public results',()=>{
  assert.equal(link('youtu.be/abcdef').source,'YT');
  assert.equal(link('https://on.soundcloud.com/xyz').source,'SC');
  assert.equal(link('https://youtube.com.evil/a'),undefined);
  assert.equal(link('https://youtube.com@evil/a'),undefined);
  assert.equal(pages('SC','<h2><a href="/abc/xyz">A &amp; B</a></h2>')[0].title,'A & B');
});
test('gated audio never becomes playable or downloadable',()=>{
  const t={id:'Abc12',duration:40,user:{name:'A'},is_streamable:true,is_downloadable:true,access:{stream:true,download:true}};
  assert.equal(audio(t).id,'LOCAL:audius-Abc12');
  assert.equal(audio({...t,is_stream_gated:true}).id,undefined);
  assert.equal(audio({...t,is_download_gated:true}).downloads,false);
  assert.equal(audio({...t,id:'../foo'}).id,undefined);
});
test('LRC timestamps, offsets, repeats and plain text',()=>{
  assert.deepEqual(lrc('[offset:+50]\n[01:12.34][00:01.1]A'),[{at:1050,text:'A'},{at:72290,text:'A'}]);
  assert.deepEqual(lrc('plain'),[]);
});
test('HTTP errors, retry, cache and cancellation',async t=>{
  const c=new AbortController();
  const mock=t.mock.method(globalThis,'fetch',async()=>new Response('{"data":[]}',{status:200}));
  for(const status of [401,429,403]){
    mock.mock.mockImplementationOnce(async()=>new Response('',{status}));
    await assert.rejects(lookup('Audius','q',c.signal),new RegExp(String(status)));
  }
  await lookup('Audius','q',c.signal);
  await lookup('Audius','Q',c.signal);
  assert.equal(mock.mock.callCount(),4);
  c.abort();
  await assert.rejects(request('x',c.signal),/Cancelled/);
});

test('wave alternates artists, removes duplicates and skips the seed',()=>{
  const rows = 'abcdef'.split('').map(id=>({id}));
  const mix = waveTracks([[rows[0],rows[2],rows[3]],[rows[1],rows[2],rows[4]]],[rows[5]],'a');
  assert.deepEqual(mix.map(r=>r.id),['b','c','d','f','e']);
});

test('desktop token coverage handles apostrophes, repeated words and full-width input', () => {
  const song = { artist: 'The Cure', title: "Friday I'm in Love" };
  const unrelated = { artist: 'Different', title: 'Springtime' };
  assert.deepEqual(rank('Ｆｒｉｄａｙ I’m in love love', [unrelated, song], false), [song]);
  assert.deepEqual(rank('spring time', [unrelated], false), [unrelated]);
  assert.deepEqual(rank('ring artist', [unrelated], false), []);
});

test('merge duplicate catalog IDs without collapsing different sources',()=>{
  const song={artist:'Artist',title:'Song',id:'YT:abcdefghijk'};
  const other={...song,id:'SC:123'};
  assert.deepEqual(rank('Song',[song,{...song},other],true),[song,other]);
});

test('artist and title outrank a reupload and karaoke for a plain text search',()=>{
  const reupload={artist:'samuelsmith',title:'Skrillex bangarang'};
  const cover={artist:"Singer's Edge Karaoke",title:'Bangarang (Originally Performed by Skrillex)'};
  const official={artist:'Skrillex',title:'Bangarang (feat. Sirah)'};
  const rows=[reupload,cover,official];
  for (const q of ['Skrillex Bangarang','Bangarang Skrillex','Skrillex - Bangarang']) {
    assert.equal(rank(q,rows,false)[0],official);
  }
  assert.ok(rank('Bangarang karaoke',rows,false).includes(cover));
});
