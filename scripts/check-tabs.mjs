// Start on the home screen with onboarding completed, on a test emulator.
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {screen,reveal} from './home-screen.mjs';

const serial=process.argv[2];
assert.match(serial||'',/^emulator-\d+$/);
const shell=(...args)=>execFileSync('adb',['-s',serial,'shell',...args],{encoding:'utf8',timeout:45000});
const has=(xml,id)=>xml.includes('resource-id="'+id+'"');
async function tap(id,xml=screen(shell)){
  const bounds=xml.match(new RegExp('resource-id="'+id+'"[^>]*bounds="([^"]+)"'))?.[1];
  assert.ok(bounds,'Missing '+id);
  const [x,y,r,b]=bounds.match(/\d+/g).map(Number);
  shell('input','tap',String((x+r)>>1),String((y+b)>>1));
  await wait(1000);
}
const [w,h]=shell('wm','size').match(/\d+x\d+/g).at(-1).split('x').map(Number);
async function scroll(){
  shell('input','swipe',String(w>>1),String(Math.floor(h*.65)),String(w>>1),String(Math.floor(h*.23)),'350');
  await wait(850);
}

if(has(screen(shell),'skip'))await tap('skip');
await tap('tab-library');
await tap('tab-library');
await tap('collection-liked',await reveal(shell,'collection-liked'));
await scroll();
await tap('tab-index');
await tap('tab-library');
assert.ok(!has(screen(shell),'cloud-account'),'Changing tabs dropped the collection');
await tap('tab-library');
assert.ok(has(screen(shell),'cloud-account'),'Library did not return to top');
console.log('Library → Favorites → scroll → switch and return → reselect passed');
await tap('tab-index');
await tap('tab-index');
await tap('collection-history',await reveal(shell,'collection-history'));
await scroll();
await tap('tab-index');
assert.ok(has(screen(shell),'settings'),'Home did not reset');
console.log('Home → History → reselect passed');
await tap('tab-search');
await tap('tab-search');
await tap('genres',await reveal(shell,'genres'));
assert.ok(has(screen(shell),'genre-filter'));
await tap('tab-search');
assert.ok(has(screen(shell),'filter')&&!has(screen(shell),'genre-filter'));
console.log('Search → genres → reselect passed');
await tap('tab-index');
