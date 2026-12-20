import assert from 'node:assert/strict';
import test from 'node:test';
import { changeList, clock, matches, profileFrom } from '../src/model.ts';

test('restore only valid preferences and known tracks', () => {
  const p = profileFrom({ language: 'en', theme: 'unknown', history: ['dusk', 'x', 'dusk'], liked: 4 });
  assert.deepEqual(p, { language: 'en', theme: 'system', history: ['dusk'], liked: [], reducedMotion: false });
});
test('recent list moves replayed tracks to the top without changing likes', () => {
  const initial = profileFrom({ liked: ['dawn'], history: ['dusk', 'dawn'] });
  const replay = changeList(initial, 'history', 'dawn');
  assert.deepEqual(replay.history, ['dawn', 'dusk']);
  assert.deepEqual(changeList(replay, 'liked', 'dawn').liked, []);
  assert.deepEqual(initial.liked, ['dawn']);
});
test('case-insensitive search matches multiple words and Cyrillic', () => {
  assert.ok(matches(' OTO   daw ', 'Dawn', 'Otofy'));
  assert.ok(matches('Элек', 'электроника'));
  assert.ok(!matches('dusk', 'Dawn'));
  assert.equal(clock(65000), '1:05');
});
