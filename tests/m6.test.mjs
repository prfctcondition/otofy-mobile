import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {centered,frame,move} from '../src/crop.ts';
import {indexCatalog} from '../src/search.ts';

test('avatar pan bounds match native normalized square crop at all zoom levels',()=>{
  for (const [w,h] of [[1200,600],[600,1200],[1000,1000]]) {
    for(const zoom of [1,1.5,4]) {
      const start={...centered,zoom};
      const preview=frame(w,h,300,start);
      for(const delta of [-10000,0,10000]) {
        const crop=move(start,delta,-delta,preview.width,preview.height,300);
        const box=frame(w,h,300,crop);
        assert.ok(box.left<=0 && box.top<=0 && box.left+box.width>=300 && box.top+box.height>=300);
        const size=Math.min(w,h)/zoom;
        assert.ok(Math.abs(Math.abs(box.left)*size/300-(w-size)*crop.x)<1e-6);
        assert.ok(Math.abs(Math.abs(box.top)*size/300-(h-size)*crop.y)<1e-6);
      }
    }
  }
});

test('recent fuzzy matches survive caller mutations and expire with the catalog',()=>{
  const item={id:'a',title:'Drive',artist:'Singer',album:''};
  const find=indexCatalog({a:item});
  find('dirve',true).pop();
  assert.deepEqual(find('dirve',true),['a']);
  assert.deepEqual(find('dirve'),[]);
  assert.deepEqual(indexCatalog({})('dirve',true),[]);
});

test('Cloud replaces a disconnected channel, drops stale events and closes on background',()=>{
  const js=ts.transpileModule(readFileSync('src/cloud.ts','utf8'),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}
  }).outputText;
  const effects=[],channels=[],timers=new Map();
  let listener;
  const app={currentState:'active',addEventListener:(_,cb)=>{listener=cb;return {remove(){}};}};
  const deps={
    react:{useEffect:fn=>effects.push(fn),useRef:current=>({current}),useState:v=>[v,()=>{}]},
    'react-native':{AppState:app},'base64-js':{},'expo-secure-store':{getItem:()=>JSON.stringify({id:'test',access:'example'})},
    './library':{switchProfile(){}},'./cloudData':{state:()=>({device:'phone'})},'../modules/otofy-player':{}
  };
  class Socket {
    readyState=1;
    constructor(){channels.push(this);}
    close(){this.readyState=3;this.onclose();}
  }
  const mod={};
  new Function('exports','require','WebSocket','setTimeout','clearTimeout','setInterval','clearInterval',js)(
    mod,k=>deps[k],Socket,(f,t)=>{timers.set(f,t);return f;},f=>timers.delete(f),()=>1,()=>{});
  mod.useCloud({language:'ru'},()=>{});
  const cleanup=effects.map(fn=>fn());
  assert.equal(channels.length,1);
  channels[0].onerror();
  assert.ok([...timers.values()].includes(2000));
  const retry=[...timers.keys()].find(f=>timers.get(f)===2000);
  retry();
  assert.equal(channels.length,2);
  channels[1].onopen();
  channels[0].onclose();
  assert.equal(timers.size,1);
  listener('background');
  assert.equal(channels[1].readyState,3);
  listener('active');
  listener('active');
  assert.equal(channels.length,3);
  cleanup.forEach(f=>f?.());
  assert.equal(timers.size,0);
});

test('multiword fuzzy queries do not mutate a shared word mask or change catalog order',()=>{
  const find=indexCatalog(Object.fromEntries(['Night Drive 17','Night Train 42','Day Train 17']
    .map((title,i)=>[String(i),{title,id:String(i),artist:'',album:''}])));
  assert.deepEqual(find('Nihgt 17',true),['0']);
  assert.deepEqual(find('nihgt 42',true),['1']);
  assert.deepEqual(find('17',true),['0','2']);
  for(let i=100;i<120;i++) find(String(i),true);
  assert.deepEqual(find('NIHGT',true),['0','1']);
});
