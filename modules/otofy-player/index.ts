import { NativeModule, requireNativeModule } from 'expo-modules-core';

export type Song = {
  audioId?: string; source?: string; sourceId?: string;
  id: string; title: string; artist: string; album: string; duration: number;
  bytes: number; uri: string; cover: string; added: number;
};
export type Entry = { key: number; id: string };
export type PlaybackState = {
  revision: number; id: string; index: number; playing: boolean; buffering: boolean;
  position: number; duration: number; error: string | null;
  repeat: number; shuffle: boolean; queue?: Entry[]; pendingHistory: boolean;
};
type Events = {
  downloadProgress: (event:{id:string;percent:number}) => void;
  state: (snapshot: PlaybackState) => void;
  failure: (error: { message: string }) => void;
};
export type Action = 'play' | 'pause' | 'previous' | 'next' | 'seek';
export type Edit = 'bind' | 'profile' | 'set' | 'mix' | 'soon' | 'append' | 'jump' | 'up' | 'down' | 'remove' | 'clear' | 'shuffle' | 'repeat';

declare class OtofyPlayer extends NativeModule<Events> {
  avatar(uri:string,x:number,y:number,zoom:number): Promise<string>;
  soundCloud(query:string, direct:boolean, offset:number, key:string): Promise<string>;
  cancelSearch(key:string): void;
  soundCloudDownload(id:string): Promise<string>;
  offlineAudio(id:string,title:string,artist:string,duration:number):Promise<Omit<Song,'added'>>;
  cancelAudio():void;
  exportAudio(hash:string,title:string,artist:string):Promise<void>;
  networkReport(): string;
  listeningCache(clear:boolean):Promise<number>;
  copyPlaybackError(): Promise<void>;
  connect(): Promise<void>;
  command(action: Action, value: number): Promise<void>;
  readTransfer(uri: string): Promise<string>;
  saveTransfer(json: string): Promise<boolean>;
  copyCode(code: string): Promise<void>;
  importAudio(uri: string, name: string): Promise<Omit<Song, 'added'>>;
  edit(action: Edit, key: number, songs: Pick<Song, 'id' | 'title' | 'artist' | 'duration' | 'audioId' | 'cover' | 'album'>[]): Promise<void>;
  sound(json:string):Promise<void>;
  spectrum(enabled:boolean):Promise<number[]>;
  flushTime():Promise<void>;
  history(): Promise<string>;
  acknowledge(key: string): Promise<void>;
  discoverConnect(): Promise<string>;
}
export default requireNativeModule<OtofyPlayer>('OtofyPlayer');
