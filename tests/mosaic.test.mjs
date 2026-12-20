import test from 'node:test';
import assert from 'node:assert/strict';
import { artwork, distinctCovers, durationLabel, rotate } from '../src/mosaic.ts';

test('cover slots avoid duplicates, favor frequent tracks and distinct artists',()=>{
  const songs = {
    a:{artist:'A',cover:'a.jpg'},b:{artist:'A',cover:'b.jpg'},
    c:{artist:'B',cover:'b.jpg'},d:{artist:'D',cover:'d.jpg'},e:{artist:'E',cover:''}
  };
  assert.deepEqual(distinctCovers([],songs),[]);
  assert.deepEqual(distinctCovers(['e','a','a'],songs),['a.jpg']);
  assert.deepEqual(distinctCovers(Object.keys(songs),songs,['b','b','a']),['b.jpg','d.jpg','a.jpg']);
  for (const [x,y,w,h] of Object.values(artwork)) assert.ok(x>=0 && y>=0 && x+w<=1536 && y+h<=1024);
});

test('localized durations and stable rotation across remounts',()=>{
  assert.equal(durationLabel(8280000,true),'2 ч 18 мин');
  assert.equal(durationLabel(8280000,false),'2 h 18 min');
  assert.equal(durationLabel(16000,false),'16 s');
  assert.deepEqual(rotate(['A','B','C'],4),['B','C','A']);
  assert.deepEqual(rotate([],1),[]);
});
