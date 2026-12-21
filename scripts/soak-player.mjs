// Start a queue of short tracks on an unlocked emulator. Uses no device data beyond the active session.
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';

const serial=process.argv[2];
assert.match(serial ?? '',/^emulator-\d+$/);
const shell=(...args)=>execFileSync('adb',['-s',serial,'shell',...args],{encoding:'utf8',timeout:30000});
const duration=Number(process.argv[3] || 30)*60000;
assert.ok(duration>0 && duration<=3600000);
function session(){
  const raw=shell('dumpsys','media_session').split(/package=com\.otofy\.mobile\.preview/)[1]?.slice(0,2400);
  assert.ok(raw,'Session missing');
  const state=raw.match(/state=PlaybackState \{state=([A-Z_]+)/)?.[1];
  const title=raw.match(/description=([^\r\n]+)/)?.[1];
  const position=Number(raw.match(/position=(\d+)/)?.[1]);
  return {state,title,position};
}
const first=session();
assert.equal(first.state,'PLAYING');
let previous=first, transitions=0, stalled=0;
const start=Date.now();
try {
  shell('input','keyevent','KEYCODE_SLEEP');
  do {
    await wait(6000);
    const current=session();
    assert.match(shell('dumpsys','power'),/mWakefulness=(Asleep|Dozing)/);
    if(current.title && current.title!==previous.title){
      transitions++;
      console.log('transition',transitions,'at',Math.round((Date.now()-start)/1000),'seconds');
    }
    stalled=current.state==='PLAYING' && (current.position!==previous.position || current.title!==previous.title)?0:stalled+1;
    assert.ok(stalled<4,'Playback stalled or session stopped');
    previous=current;
  } while(Date.now()-start<duration);
  console.log('Screen off seconds',Math.round((Date.now()-start)/1000),'automatic transitions',transitions);
  if(duration>=1800000) assert.ok(transitions>=5,'Need at least five automatic transitions');
} finally {
  shell('cmd','media_session','dispatch','pause');
  shell('input','keyevent','KEYCODE_WAKEUP');
}
