import type { Crop } from './crop';
import { useEffect, useRef, useState } from 'react';
import { toByteArray } from 'base64-js';
import { AppState } from 'react-native';
import * as secure from 'expo-secure-store';
import { exchange, enqueue, state } from './cloudData';
import * as library from './library';
import player from '../modules/otofy-player';

const base = 'https://otofy-cloud.otofy.workers.dev/v1/';
const key = 'otofy.account.v1';
type Account = {id:string;name:string;email?:string;avatarUrl?:string;badge?:string;access:string;refresh:string};
type AuthResult = 'signed_in' | 'confirm_email';
class CloudError extends Error {
  constructor(readonly status:number, readonly code:string) {
    super('HTTP '+status);
  }
}
let initial: Account|null = null;
try {
  const saved = secure.getItem(key);
  if (saved) {
    const account:Account = JSON.parse(saved);
    library.switchProfile(account.id);
    initial = account;
  }
} catch { /* Leave guest data available if Android cannot unlock the session. */ }

type ProfileEdit = { username: string } | { avatar: Uint8Array } | { removeAvatar: true };

async function call(path:string,body?:object,token?:string) {
  const avatar = body instanceof Uint8Array;
  const remove = path==='profile/avatar' && !avatar;
  const abort = new AbortController();
  const timer = setTimeout(()=>abort.abort(),20000);
  try {
    const result = await fetch(base+path,{
      method:remove?'DELETE':body?'POST':'GET',signal:abort.signal,
      headers:{'Content-Type':avatar?'image/webp':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
      body:avatar ? body.buffer as ArrayBuffer : body ? JSON.stringify(body) : undefined
    });
    const data = await result.json().catch(()=>null);
    if (!result.ok) throw new CloudError(result.status,data?.error_code || data?.code || '');
    if (!data) throw Error('Missing cloud response');
    return data;
  } finally { clearTimeout(timer); }
}

export function useCloud(prefs:library.Settings,refresh:()=>void) {
  const [account,setAccount] = useState(initial);
  const [loading,setLoading] = useState(false);
  const [error,setError] = useState('');
  const [connected,setConnected] = useState(false);
  const [pendingChanges,setPendingChanges] = useState(false);
  const [last,setLast] = useState('');
  const lock = useRef(false);
  const wake = useRef<()=>void>(()=>{});
  const ru = prefs.language==='ru';
  async function run<T>(task:()=>Promise<T>, auth=false) {
    if (lock.current) return;
    lock.current=true; setLoading(true); setError('');
    try { return await task(); }
    catch (e) {
      const code = e instanceof Error && /^HTTP \d+$/.test(e.message) ? ' · '+e.message : '';
      if (e instanceof CloudError && e.code==='email_not_confirmed') {
        setError(ru?'Подтвердите адрес по ссылке из письма.':'Confirm your email using the link in your inbox.');
      } else if (e instanceof CloudError && e.status===429) {
        setError(ru?'Слишком много попыток. Попробуйте позже.':'Too many attempts. Try again later.');
      } else if (auth && e instanceof CloudError && e.code==='invalid_credentials') {
        setError(ru?'Неверная почта или пароль.':'Incorrect email or password.');
      } else if (e instanceof CloudError && e.status===401 && !auth) {
        setError(ru?'Сессия истекла. Выйдите и войдите снова.':'Your session expired. Sign out and sign in again.');
      } else setError((ru?'Не удалось подключиться. Проверьте сеть и вход в аккаунт':'Check your network and account sign-in')+code);
    } finally { lock.current=false; setLoading(false); }
  }
  function change(email?:string,password?:string,registration?:{username:string}) {
    return run<AuthResult | undefined>(async()=>{
      let next:Account|null=null;
      if (email && password) {
        const session = await call(registration?'auth/register':'auth/login',{email:email.trim(),password,...registration});
        if (registration && !session.access_token) return 'confirm_email';
        if (!session.access_token) throw Error('Login failed');
        const user = await call('auth/me',undefined,session.access_token);
        if (!user.id) throw Error('Missing profile');
        next = {id:user.id,name:user.username || user.email || 'Otofy',email:user.email,avatarUrl:user.avatarUrl,badge:user.badge,access:session.access_token,refresh:session.refresh_token};
      }
      if (account) enqueue(library.db);
      await player.command('pause',0);
      await player.flushTime();
      await library.collect();
      await player.edit('profile',0,[]);
      library.switchProfile(next?.id || '',prefs);
      try {
        if (next) await secure.setItemAsync(key,JSON.stringify(next));
        else await secure.deleteItemAsync(key);
      } catch (e) {
        library.switchProfile(account?.id || '',prefs);
        throw e;
      }
      initial=next; setAccount(next); setPendingChanges(false); setConnected(false); setLast(''); refresh();
      return next ? 'signed_in' : undefined;
    },Boolean(email));
  }
  const update = (edit?:ProfileEdit) => run(async()=>{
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
        await secure.setItemAsync(key,JSON.stringify(active));
        initial=active; setAccount(active);
        return call(path,body,active.access);
      }
    }
    if (edit) {
      if ('username' in edit) await authenticated('profile/username',edit);
      else await authenticated('profile/avatar','avatar' in edit ? edit.avatar : undefined);
    }
    const result = await exchange(db,authenticated);
    if (result==='pending') { setPendingChanges(true); wake.current(); return; }
    if (result==='changed') refresh();
    setPendingChanges(false);
    setLast(new Date().toLocaleTimeString());
    const profile = await authenticated('auth/me');
    if (profile.id !== active.id) throw Error('Profile mismatch');
    const badge = ['creator','crimson'].includes(profile.badge) ? profile.badge : undefined;
    const updated = {...active, name:profile.username || profile.email || 'Otofy', email:profile.email,
      avatarUrl:profile.avatarUrl || undefined, badge};
    if (JSON.stringify(active)!==JSON.stringify(updated)) {
      await secure.setItemAsync(key,JSON.stringify(updated));
      initial=updated;
      setAccount(updated);
    }
    return true;
  });
  const sync = () => update();

  const latest = useRef(sync);
  useEffect(()=>{latest.current=sync;});
  const access = account?.access;
  useEffect(()=>{
    if (!access) return;
    let pending: ReturnType<typeof setTimeout>;
    const schedule = () => {
      clearTimeout(pending);
      pending = setTimeout(()=>{if (lock.current) schedule(); else void latest.current();},800);
    };
    wake.current=schedule;
    schedule();

    const interval = setInterval(()=>{if(AppState.currentState==='active') schedule();},60000);
    const device = state(library.db).device;
    const Socket = WebSocket as unknown as new (url:string,protocols:string[],options:{headers:Record<string,string>})=>WebSocket;
    let socket:WebSocket|undefined;
    let retry: ReturnType<typeof setTimeout>;
    let closed=false,attempt=0;
    function reconnect() {
      if(closed) return;
      setConnected(false);
      clearTimeout(retry);
      if(AppState.currentState!=='background') retry=setTimeout(connect,Math.min(60000,2000*2**Math.min(5,attempt++)));
    }
    function connect() {
      if (!access || closed || (socket && socket.readyState<2)) return;
      clearTimeout(retry);
      try {
        const channel=socket=new Socket(base.replace('https:','wss:')+'sync/ws?device=mobile&deviceId='+device,[],
          {headers:{Authorization:'Bearer '+access}});
        channel.onopen=()=>{ if (!closed && socket===channel) { attempt=0;setConnected(true);schedule(); } };
        channel.onmessage=e=>{
          if(closed || socket!==channel) return;
          try { if (JSON.parse(e.data).type==='sync:updated') schedule(); } catch { /* Ignore unknown frames. */ }
        };
        channel.onclose=()=>{if(socket===channel) reconnect();};
        channel.onerror=()=>{if(socket===channel){socket=undefined;channel.close();reconnect();}};
      } catch {reconnect();}
    }
    const listener=AppState.addEventListener('change',s=>{
      if(s==='active') {attempt=0;connect();schedule();}
      if(s==='background') {
        clearTimeout(retry);
        const old=socket;
        socket=undefined;
        old?.close();
        setConnected(false);
      }
    });
    connect();
    return ()=>{
      closed=true; socket?.close(); listener.remove(); clearTimeout(pending); clearTimeout(retry);
      clearInterval(interval); wake.current=()=>{};
    };
  },[access]);
  async function uploadAvatar(uri:string,crop:Crop={x:.5,y:.5,zoom:1}) {
    try {
      const encoded=await player.avatar(uri,crop.x,crop.y,crop.zoom);
      if (initial?.id!==account?.id) return;
      if (lock.current) {
        setError(ru?'Дождитесь завершения синхронизации и повторите выбор фото.':'Finish syncing and select the image again.');
        return;
      }
      return update({avatar:toByteArray(encoded)});
    } catch { setError(ru?'Не удалось обработать фото':'Could not process image'); }
  }
  return {connected,pendingChanges,update,uploadAvatar,badge:account?.badge,profile:account?.id,name:account?.name,email:account?.email,avatarUrl:account?.avatarUrl,loading,error,clearError:()=>setError(''),last,change,sync,dirty:()=>{if(account){setPendingChanges(true);wake.current();}}};
}
