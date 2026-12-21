import test from 'node:test';
import assert from 'node:assert/strict';
import {summarize} from '../src/stats.ts';
import {playlistUrl,reconcile,spotifyExport,uniqueHits} from '../src/external.ts';
import {genres,presets} from '../src/catalogData.ts';
import {languages,labels} from '../src/locales.ts';

test('period statistics separate time checkpoints from play starts and preserve repeated listens',()=>{
  const time=new Date(2026,1,1,19,23).getTime();
  const result=summarize([0,30000,800,0,5000].map(ms=>({ms,time,trackId:'a'})),()=> 'artist');
  assert.equal(result.total,35800);
  assert.equal(result.plays,2);
  assert.equal(result.peak,19);
  assert.deepEqual(result.artists,[['artist',2]]);
  assert.deepEqual(result.days,[['2026-02-01',35800]]);
  assert.equal(summarize([],()=> '').total,0);
});

test('public playlist identity discards tracking parameters and rejects unrelated domains',()=>{
  assert.equal(playlistUrl('https://www.youtube.com/playlist?list=PLabc&si=123'),'https://music.youtube.com/playlist?list=PLabc');
  assert.equal(playlistUrl('https://soundcloud.com/artist/sets/mix?utm=x'),'https://soundcloud.com/artist/sets/mix');
  assert.equal(playlistUrl('https://soundcloud.com.evil/a/sets/mix'),undefined);
  assert.equal(playlistUrl('https://soundcloud.com/a/sets/mix/s-private'),undefined);
  assert.equal(playlistUrl('https://youtube.com/watch?v=abc'),undefined);
});

test('manual sync preserves local deletions and local-only tracks across repeated updates',()=>{
  const result=reconcile(['a','b','c'],['c','a','local'],['b','c','d']);
  assert.deepEqual(result.added,['d']);
  assert.deepEqual(result.removed,['a']);
  assert.deepEqual(result.hidden,['b']);
  assert.deepEqual(result.merged,['c','local','d']);
  const second=reconcile(['b','c','d'],result.merged,['b','c','d']);
  assert.deepEqual(second.merged,result.merged);
  assert.deepEqual(second.added,[]);
  assert.deepEqual(reconcile(['a','b'],['a','b'],['b','a']).merged,['b','a']);
});

test('Spotify metadata only, playlist and saved collection, no imported URLs or credentials',()=>{
  const track={trackName:'Song',artistName:'Band',trackUri:'file:///private',token:'secret'};
  const data=spotifyExport(JSON.stringify({playlists:[{name:'List',items:[{track},{episode:{}},{track}]}]}));
  assert.deepEqual(data,[{name:'List',tracks:[{title:'Song',artist:'Band'},{title:'Song',artist:'Band'}]}]);
  assert.equal(spotifyExport(JSON.stringify({tracks:[{artist:'A',track:'B'}]}))[0].tracks[0].title,'B');
  assert.throws(()=>spotifyExport('invalid'));
  assert.deepEqual(uniqueHits([{id:'SC:12',duration:1},{id:'SC:12',duration:2},{id:'bad',duration:2}]),[{id:'SC:12',duration:1}]);
});

test('45 genres in five categories, 14 ten-band presets, eight locales',()=>{
  assert.equal(new Set(genres.map(g=>g.id)).size,45);
  assert.equal(new Set(genres.map(g=>g.category)).size,5);
  assert.ok(genres.every(g=>g.searchQueries.length&&g.tags.length));
  assert.equal(presets.length,14);
  assert.ok(presets.every(p=>p.bands.length===10&&p.bands.every(db=>Math.abs(db)<=12)));
  assert.equal(languages.length,8);
  assert.ok(Object.values(labels).every(row=>row.length===6&&row.every(Boolean)));
});
