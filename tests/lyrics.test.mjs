import test from 'node:test';
import assert from 'node:assert/strict';
import { currentLine, chooseLyrics, lyricLines } from '../src/lyricModel.ts';
import { lrc } from '../src/online.ts';

test('lyrics follow playback before the intro, across blank lines, and after backwards seek',()=>{
  const rows=lyricLines('[offset:120]\n[00:02.30][00:13]First\n[00:07]\n[00:09]Second',lrc);
  assert.deepEqual(rows.map(row=>row.at),[2180,8880,12880]);
  assert.deepEqual([0,2180,7500,8880,18000,3000].map(t=>currentLine(rows,t)),[-1,0,0,1,2,0]);
});

test('plain text has no seek targets and malformed imports are rejected',()=>{
  const rows=lyricLines('[ar:Band]\nTitle\r\n\nLast',lrc);
  assert.equal(currentLine(rows,4000),-1);
  assert.deepEqual(rows.map(row=>row.at),[-1,-1]);
  for(const body of ['','\u0000file','[ti:Title]','x'.repeat(262145),'x\n'.repeat(1501)])
    assert.deepEqual(lyricLines(body,lrc),[]);
});

test('a different cut must not drive the highlighted line',()=>{
  const other={duration:90,syncedLyrics:'wrong',plainLyrics:'plain'};
  const close={duration:109,syncedLyrics:'close'};
  const exact={duration:110,syncedLyrics:'exact'};
  assert.equal(chooseLyrics([other,close,exact],110000),'exact');
  assert.equal(chooseLyrics([other],110000),'plain');
  assert.equal(chooseLyrics([],110000),'');
});
