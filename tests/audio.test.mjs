import test from 'node:test';
import assert from 'node:assert/strict';
import demo from '../plugins/demo-audio.js';

test('two distinct 16-second PCM files, mono 16-bit, no clipping', () => {
  const clips = Object.values(demo.patterns).map(demo.render);
  assert.equal(clips.length, 2);
  assert.ok(!clips[0].equals(clips[1]));
  for (const wav of clips) {
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
    assert.equal(wav.readUInt32LE(40), wav.length - 44);
    assert.equal(wav.readUInt32LE(24), 22050);
    assert.equal(wav.readUInt16LE(22), 1);
    assert.equal(wav.readUInt16LE(34), 16);
    assert.equal(wav.length - 44, 16 * 22050 * 2);
    let peak = 0;
    for (let i = 44; i < wav.length; i += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(i)));
    assert.ok(peak > 1000 && peak < 10000);
  }
});
