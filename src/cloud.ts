import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import * as secure from 'expo-secure-store';
import { exchange, enqueue, state } from './cloudData';
import * as library from './library';
import player from '../modules/otofy-player';

const base = 'https://otofy-cloud.otofy.workers.dev/v1/';
const key = 'otofy.account.v1';
type Account = {id:string;name:string;access:string;refresh:string};
let initial: Account|null = null;
try {
  const saved = secure.getItem(key);
  if (saved) {
    const account:Account = JSON.parse(saved);
    library.switchProfile(account.id);
    initial = account;
  }
} catch { /* Leave guest data available if Android cannot unlock the session. */ }

async function call(path:string,body?:object,token?:string) {
  const abort = new AbortController();
  const timer = setTimeout(()=>abort.abort(),20000);
  try {
    const result = await fetch(base+path,{
      method:body?'POST':'GET',signal:abort.signal,
      headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
      body:body ? JSON.stringify(body) : undefined
    });
    if (!result.ok) throw Error('HTTP '+result.status);
    return await result.json();
  } finally { clearTimeout(timer); }
}

export function useCloud(prefs:library.Settings,refresh:()=>void) {
  const [account,setAccount] = useState(initial);
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState('');
  const [last,setLast] = useState('');
  const lock = useRef(false);
  const wake = useRef<()=>void>(()=>{});
  const ru = prefs.language==='ru';
  async function run(task:()=>Promise<void>) {
    if (lock.current) return;
    lock.current=true; setLoading(true); setError('');
    try { await task(); }
    catch (e) {
      const code = e instanceof Error && /^HTTP \d+$/.test(e.message) ? ' · '+e.message : '';
      setError((ru?'Не удалось подключиться. Проверьте сеть и вход в аккаунт':'Check your network and account sign-in')+code);
    } finally { lock.current=false; setLoading(false); }
  }
  function change(email?:string,password?:string) {
    return run(async()=>{
      let next:Account|null=null;
      if (email && password) {
        const session = await call('auth/login',{email:email.trim(),password});
        if (!session.access_token) throw Error('Login failed');
        const user = await call('auth/me',undefined,session.access_token);
        if (!user.id) throw Error('Missing profile');
        next = {id:user.id,name:user.username || user.email,access:session.access_token,refresh:session.refresh_token};
      }
      if (account) enqueue(library.db);
      await player.edit('profile',0,[]);
      library.switchProfile(next?.id || '',prefs);
      try {
        if (next) secure.setItem(key,JSON.stringify(next));
        else await secure.deleteItemAsync(key);
      } catch (e) {
        library.switchProfile(account?.id || '',prefs);
        throw e;
      }
      initial=next; setAccount(next); setLast(''); refresh();
    });
  }
  const sync = () => run(async()=>{
    if (!account) return;
    const db = library.db;
    let active = account;
    async function authenticated(path:string,body?:object) {
      try { return await call(path,body,active.access); }
      catch (e) {
        if (!(e instanceof Error) || e.message!=='HTTP 401' || !active.refresh) throw e;
        const tokens = await call('auth/refresh',{refresh_token:active.refresh});
        if (!tokens.access_token) throw Error('HTTP 401');
        active = {...active,access:tokens.access_token,refresh:tokens.refresh_token || active.refresh};
        secure.setItem(key,JSON.stringify(active));
        initial=active; setAccount(active);
        return call(path,body,active.access);
      }
    }
    const result = await exchange(db,authenticated);
    if (result==='pending') { wake.current(); return; }
    if (result==='changed') refresh();
    setLast(new Date().toLocaleTimeString());
  });
  const latest = useRef(sync);
  useEffect(()=>{latest.current=sync;});
  useEffect(()=>{
    if (!account) return;
    let pending: ReturnType<typeof setTimeout>;
    const schedule = () => {
      clearTimeout(pending);
      pending = setTimeout(()=>{if (lock.current) schedule(); else void latest.current();},800);
    };
    wake.current=schedule;
    schedule();
    const listener = AppState.addEventListener('change',s=>{if(s==='active') schedule();});
    const interval = setInterval(()=>{if(AppState.currentState==='active') schedule();},60000);
    const device = state(library.db).device;
    const Socket = WebSocket as unknown as new (url:string,protocols:string[],options:{headers:Record<string,string>})=>WebSocket;
    let socket:WebSocket|undefined;
    let retry: ReturnType<typeof setTimeout>;
    let closed=false;
    function connect() {
      if (!account || closed) return;
      socket = new Socket(base.replace('https:','wss:')+'sync/ws?device=mobile&deviceId='+device,[],
        {headers:{Authorization:'Bearer '+account.access}});
      socket.onmessage=e=>{
        try { if (JSON.parse(e.data).type==='sync:updated') schedule(); } catch { /* Ignore unknown frames. */ }
      };
      socket.onclose=()=>{if(!closed) retry=setTimeout(connect,30000);};
    }
    connect();
    return ()=>{
      closed=true; socket?.close(); listener.remove(); clearTimeout(pending); clearTimeout(retry);
      clearInterval(interval); wake.current=()=>{};
    };
  },[account]);
  return {profile:account?.id,name:account?.name,loading,error,last,change,sync,dirty:()=>wake.current()};
}
