// Start on the full player with a paused online track. Use an unlocked test emulator.
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import { screen, reveal } from './home-screen.mjs';

const serial=process.argv[2];
assert.match(serial ?? '',/^emulator-\d+$/);
const shell=(...args)=>execFileSync('adb',['-s',serial,'shell',...args],{encoding:'utf8',timeout:30000});
const box=(xml,id)=>{
  const bounds=xml.match(new RegExp('resource-id="'+id+'"[^>]*bounds="([^"]+)"'))?.[1];
  assert.ok(bounds,'Missing '+id);
  return bounds.match(/\d+/g).map(Number);
};
async function tap(xml,id) {
  const [x,y,r,b]=box(xml,id);
  shell('input','tap',String((x+r)>>1),String((y+b)>>1));
  await wait(850);
}
const player=screen(shell);
assert.ok(player.includes('resource-id="player-toggle"'));
assert.doesNotMatch(player,/resource-id="mini-toggle"/);
assert.match(player,/android.widget.SeekBar/);
await tap(await reveal(shell,'lyrics-expand'),'lyrics-expand');
const full=screen(shell);
assert.ok(full.includes('resource-id="lyrics-close"'));
assert.ok(full.includes('resource-id="player-toggle"'));
assert.match(full,/android.widget.SeekBar/);
await tap(full,'lyrics-close');
await tap(await reveal(shell,'player-queue',false),'player-queue');
assert.match(screen(shell),/Сохранить очередь|Save queue/i);
shell('input','keyevent','4');
await wait(850);
assert.ok(screen(shell).includes('resource-id="player-close"'));
console.log('Full player → lyrics → playback controls → queue → player passed');
