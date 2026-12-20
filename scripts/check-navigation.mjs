// Start on the M2 Home screen with both album covers and the mini-player visible.
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';

const serial = process.argv[2];
assert.match(serial ?? '', /^emulator-\d+$/, 'Provide a test emulator serial');
const shell = (...args) => execFileSync('adb', ['-s', serial, 'shell', ...args], {
  encoding: 'utf8', timeout: 30000,
});
function screen() {
  const path = '/data/local/tmp/mosaic-' + process.pid + '.xml';
  shell('uiautomator', 'dump', path);
  const xml = shell('cat', path);
  shell('rm', path);
  assert.match(xml, /package="com.otofy.mobile.(dev|preview)"/);
  return xml;
}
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
  assert.ok(session?.includes('description=Dawn') && session.includes('state=PAUSED'), 'Dawn did not pause');
  return Number(session.match(/position=(\d+)/)?.[1]);
}
const home = screen();
tap(home, 'tab-library');
await wait(600);
const library = screen();
assert.match(library, /resource-id="collection-songs"/);
shell('input', 'keyevent', 'KEYCODE_BACK');
await wait(650);
tap(home, 'track-dawn');
await wait(1500);
const before = position();
shell('cmd', 'media_session', 'dispatch', 'play');
tap(home, 'tab-library');
await wait(1200);
shell('input', 'keyevent', 'KEYCODE_BACK');
await wait(900);
const after = position();
assert.ok(after > before && before > 0, `Position was reset: ${before} → ${after}`);
await wait(600);
const returned = screen();
assert.match(returned, /resource-id="wave-play"/);
tap(returned, 'mini-open');
await wait(900);
const full = screen();
assert.doesNotMatch(full, /resource-id="tab-library"/);
assert.match(full, /text="Dawn"/);
shell('input', 'keyevent', 'KEYCODE_BACK');
await wait(600);
assert.match(screen(), /resource-id="mini-toggle"/);
console.log('Home → Library → Back, player open/close passed at', before, '→', after, 'ms');
