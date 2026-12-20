// Run against an unlocked test emulator with the Home screen already visible.
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';

const serial = process.argv[2];
assert.match(serial ?? '', /^emulator-\d+$/, 'Pass a test emulator serial, e.g. emulator-5554');
const shell = (...args) => execFileSync('adb', ['-s', serial, 'shell', ...args], {
  encoding: 'utf8', timeout: 30000,
});
const key = name => shell('input', 'keyevent', 'KEYCODE_' + name);

function session() {
  const dump = shell('dumpsys', 'media_session');
  const lines = dump.split('\n');
  const start = lines.findIndex(line => /package=com\.otofy\.mobile\.(dev|preview)/.test(line));
  assert.ok(start >= 0, 'No Otofy session. Open the player first.');
  return lines.slice(start, start + 24).join('\n');
}

async function expectTrack(title, state) {
  let snapshot;
  for (let attempt = 0; attempt < 10; attempt++) {
    snapshot = session();
    if (snapshot.includes('description=' + title) && snapshot.includes('state=' + state)) {
      console.log(title, state);
      return;
    }
    await wait(300);
  }
  throw new Error('Expected ' + title + ' ' + state + '\n' + snapshot);
}

const path = '/data/local/tmp/otofy-' + process.pid + '.xml';
shell('uiautomator', 'dump', path);
const xml = shell('cat', path);
shell('rm', path);
const row = xml.match(/<node [^>]*content-desc="[^"]*01[^"]*Dawn[^"]*"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
assert.ok(row && /com\.otofy\.mobile\.(dev|preview)/.test(row[0]), 'Show the Dawn on the home screen');
const [x, y, right, bottom] = row.slice(1).map(Number);
const start = () => shell('input', 'tap', String((x + right) >> 1), String((y + bottom) >> 1));
start();
try {
  await expectTrack('Dawn', 'PLAYING');
  key('MEDIA_PAUSE');
  await expectTrack('Dawn', 'PAUSED');
  key('MEDIA_PLAY');
  await expectTrack('Dawn', 'PLAYING');
  key('MEDIA_NEXT');
  await expectTrack('Dusk', 'PLAYING');
  start();
  await expectTrack('Dawn', 'PLAYING');
  key('SLEEP');
  await wait(18500);
  assert.match(shell('dumpsys', 'power'), /mWakefulness=(Asleep|Dozing)/);
  await expectTrack('Dusk', 'PLAYING');
  // A sleeping emulator may filter generic input events. Dispatch via MediaSession.
  shell('cmd', 'media_session', 'dispatch', 'pause');
  await expectTrack('Dusk', 'PAUSED');
  assert.match(shell('dumpsys', 'power'), /mWakefulness=(Asleep|Dozing)/);
  console.log('Background transition and media keys passed');
} finally {
  key('WAKEUP');
}
