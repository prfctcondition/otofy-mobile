import assert from 'node:assert/strict';
import test from 'node:test';
import { clock, matches, profileFrom } from '../src/model.ts';

test('restore preferences without obsolete demo history', () => {
  const p = profileFrom({ language: 'en', theme: 'unknown', history: ['dusk', 'x', 'dusk'], liked: 4 });
  assert.deepEqual(p, { language: 'en', theme: 'system', reducedMotion: false });
});
test('case-insensitive search matches multiple words and Cyrillic', () => {
  assert.ok(matches(' OTO   daw ', 'Dawn', 'Otofy'));
  assert.ok(matches('Элек', 'электроника'));
  assert.ok(!matches('dusk', 'Dawn'));
  assert.equal(clock(65000), '1:05');
});
