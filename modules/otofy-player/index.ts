import { NativeModule, requireNativeModule } from 'expo-modules-core';

export type PlaybackState = {
  revision: number;
  id: 'dawn' | 'dusk';
  title: string;
  playing: boolean;
  buffering: boolean;
  position: number;
  duration: number;
  error: string | null;
};

type Events = {
  state: (snapshot: PlaybackState) => void;
  failure: (error: { message: string }) => void;
};

export type Action = 'play' | 'pause' | 'previous' | 'next' | 'select' | 'seek';

declare class OtofyPlayer extends NativeModule<Events> {
  connect(): Promise<void>;
  command(action: Action, value: number): Promise<void>;
}

export default requireNativeModule<OtofyPlayer>('OtofyPlayer');
