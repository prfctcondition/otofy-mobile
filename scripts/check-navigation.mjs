import {screen, reveal} from './home-screen.mjs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';

const serial = process.argv[2];
assert.match(serial ?? '', /^emulator-\d+$/, 'Provide a test emulator serial');
const shell = (...args) => execFileSync('adb', ['-s', serial, 'shell', ...args], {
  encoding: 'utf8', timeout: 30000,
});
function tap(xml, id) {
  const node = xml.match(new RegExp('<node [^>]*resource-id="' + id + '"[^>]*>'))?.[0];
  const box = node?.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/);
  assert.ok(box, 'Missing ' + id);
  const [x, y, right, bottom] = box.slice(1).map(Number);
  shell('input', 'tap', String((right + x) >> 1), String((bottom + y) >> 1));
}
function position() {
  // MediaSession may only publish a fresh position when playback state changes.
  shell('cmd', 'media_session', 'dispatch', 'pause');
  const dump = shell('dumpsys', 'media_session');
  const session = dump.split(/package=com.otofy.mobile.(?:dev|preview)/)[1];
  assert.ok(session?.includes('state=PAUSED'), 'Track did not pause');
  return Number(session.match(/position=(\d+)/)?.[1]);
}
const home = screen(shell);
tap(home, 'tab-library');
await wait(600);
const library = screen(shell);
assert.match(library, /resource-id="collection-songs"/);
shell('input', 'keyevent', 'KEYCODE_BACK');
await wait(650);
if (!home.includes('resource-id="mini-toggle"')) {
  tap(home,'wave-play');
  await reveal(shell,'mini-toggle');
}
shell('cmd','media_session','dispatch','play');
await wait(3500);
const before = position();
shell('cmd', 'media_session', 'dispatch', 'play');
tap(home, 'tab-library');
await wait(1200);
shell('input', 'keyevent', 'KEYCODE_BACK');
await wait(900);
const after = position();
assert.ok(after > before && before > 0, `Position was reset: ${before} → ${after}`);
await wait(600);
const returned = await reveal(shell, 'wave-play', false);
assert.match(returned, /resource-id="wave-play"/);
tap(returned, 'mini-open');
await wait(900);
const full = screen(shell);
assert.doesNotMatch(full, /resource-id="tab-library"/);
assert.match(full, /android.widget.SeekBar|android.widget.Button/);
shell('input', 'keyevent', 'KEYCODE_BACK');
await wait(600);
assert.match(screen(shell), /resource-id="mini-toggle"/);
console.log('Home → Library → Back, player open/close passed at', before, '→', after, 'ms');
