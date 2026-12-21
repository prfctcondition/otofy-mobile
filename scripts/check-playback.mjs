// Run against an unlocked test emulator with the Home screen already visible.
import { screen } from './home-screen.mjs';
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
  for (let attempt = 0; attempt < 50; attempt++) {
    snapshot = session();
    if (snapshot.includes('description=' + title) && snapshot.includes('state=' + state)) {
      console.log(title, state);
      return;
    }
    await wait(300);
  }
  throw new Error('Expected ' + title + ' ' + state + '\n' + snapshot);
}

const xml = screen(shell);
if (!xml.includes('resource-id="mini-open"')) {
  const box = xml.match(/resource-id="wave-play"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
  assert.ok(box, 'Show My Wave on Home or start a queue with two tracks');
  const [x,y,right,bottom] = box.slice(1).map(Number);
  shell('input','tap',String((x+right)>>1),String((y+bottom)>>1));
} else {
  shell('cmd','media_session','dispatch','play');
}
try {
  await expectTrack('', 'PLAYING');
  const title = session().match(/description=([^\r\n]+)/)?.[1];
  assert.ok(title);
  key('MEDIA_PAUSE');
  await expectTrack(title, 'PAUSED');
  key('MEDIA_PLAY');
  await expectTrack(title, 'PLAYING');
  key('SLEEP');
  await wait(1800);
  assert.match(shell('dumpsys','power'), /mWakefulness=(Asleep|Dozing)/);
  shell('cmd','media_session','dispatch','next');
  for (let i=0; i<50 && session().includes('description='+title); i++) await wait(300);
  await expectTrack('', 'PLAYING');
  assert.ok(!session().includes('description='+title), 'Expected a different next track');
  shell('cmd','media_session','dispatch','pause');
  await expectTrack('', 'PAUSED');
  assert.match(shell('dumpsys','power'), /mWakefulness=(Asleep|Dozing)/);
  console.log('Background transition and media keys passed');
} finally {
  key('WAKEUP');
}
