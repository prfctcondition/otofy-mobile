import { EqualizerBand } from '../core/types';
import Hls from 'hls.js';

interface PlayerSlot {
  id: 'A' | 'B';
  audioEl: HTMLAudioElement;
  hls: Hls | null;
  currentStreamUrl: string | null;
}

class WebAudioEngine {
  private isPlaying = false;
  private masterVolume = 1.0;
  private isMuted = false;
  private onTimeUpdateCallback: ((time: number) => void) | null = null;
  private onTrackEndedCallback: (() => void) | null = null;
  private onCrossfadeTriggerCallback: (() => void) | null = null;
  private currentTime = 0;
  private currentDuration = 180;
  private crossfadeSeconds = 3.0;
  private isCrossfading = false;
  private crossfadeTriggered = false;
  private crossfadeTimer: any = null;

  private activeSlotId: 'A' | 'B' = 'A';
  private slotA: PlayerSlot;
  private slotB: PlayerSlot;

  constructor() {
    this.slotA = this.createSlot('A');
    this.slotB = this.createSlot('B');
  }

  private createSlot(id: 'A' | 'B'): PlayerSlot {
    const audioEl = new Audio();
    audioEl.preload = 'auto';
    audioEl.volume = 1.0;
    audioEl.muted = false;

    // IMPORTANT: External CDN streams (googlevideo.com / sndcdn.com) are cross-origin.
    // If connected to WebAudio createMediaElementSource, the browser silences all audio to zero.
    // Native HTMLAudioElement directly decodes and plays all cross-origin audio with full hardware output.

    audioEl.addEventListener('timeupdate', () => {
      if (this.activeSlotId === id && !audioEl.paused) {
        this.currentTime = audioEl.currentTime;
        if (this.onTimeUpdateCallback) {
          this.onTimeUpdateCallback(this.currentTime);
        }

        // Check if crossfade should trigger for upcoming track
        if (
          !this.isCrossfading &&
          !this.crossfadeTriggered &&
          this.crossfadeSeconds > 0 &&
          this.currentDuration > 15 &&
          this.currentDuration - this.currentTime <= this.crossfadeSeconds + 0.5
        ) {
          this.crossfadeTriggered = true;
          if (this.onCrossfadeTriggerCallback) {
            this.onCrossfadeTriggerCallback();
          }
        }
      }
    });

    audioEl.addEventListener('ended', () => {
      if (this.activeSlotId === id) {
        this.isPlaying = false;
        if (this.onTrackEndedCallback) {
          this.onTrackEndedCallback();
        }
      }
    });

    audioEl.addEventListener('error', (e) => {
      const err = audioEl.error;
      console.warn(`[AudioEngine] Slot ${id} playback error:`, err?.code, err?.message, e);
      if (this.activeSlotId === id) {
        this.isPlaying = false;
      }
    });

    return {
      id,
      audioEl,
      hls: null,
      currentStreamUrl: null,
    };
  }

  public setTimeUpdateListener(cb: (time: number) => void) {
    this.onTimeUpdateCallback = cb;
  }

  public setTrackEndedListener(cb: () => void) {
    this.onTrackEndedCallback = cb;
  }

  public setCrossfadeTriggerListener(cb: () => void) {
    this.onCrossfadeTriggerCallback = cb;
  }

  public setCrossfadeSeconds(sec: number) {
    this.crossfadeSeconds = Math.max(0, sec);
  }

  public startPlayback(duration: number, startTime = 0, streamUrl?: string, asCrossfade = false) {
    this.currentDuration = duration;
    this.currentTime = startTime;

    const isPlayableUrl =
      streamUrl &&
      (streamUrl.startsWith('http://') || streamUrl.startsWith('https://') || streamUrl.startsWith('blob:')) &&
      !streamUrl.includes('.internal');

    if (!isPlayableUrl) {
      return;
    }

    this.isPlaying = true;

    if (asCrossfade && this.crossfadeSeconds > 0) {
      this.performCrossfade(duration, startTime, streamUrl!);
    } else {
      this.performDirectPlay(duration, startTime, streamUrl!);
    }
  }

  private performDirectPlay(duration: number, startTime: number, streamUrl: string) {
    if (this.crossfadeTimer) {
      clearInterval(this.crossfadeTimer);
      this.crossfadeTimer = null;
    }
    this.isCrossfading = false;
    this.crossfadeTriggered = false;

    const activeSlot = this.activeSlotId === 'A' ? this.slotA : this.slotB;
    const idleSlot = this.activeSlotId === 'A' ? this.slotB : this.slotA;

    // Pause idle slot
    if (idleSlot?.audioEl) {
      idleSlot.audioEl.pause();
      idleSlot.audioEl.volume = this.masterVolume;
    }

    if (!activeSlot) return;

    activeSlot.audioEl.volume = this.masterVolume;
    activeSlot.audioEl.muted = this.isMuted;
    this.loadSlotMedia(activeSlot, streamUrl, startTime);
  }

  private performCrossfade(duration: number, startTime: number, nextStreamUrl: string) {
    const currentActiveSlot = this.activeSlotId === 'A' ? this.slotA : this.slotB;
    const nextSlot = this.activeSlotId === 'A' ? this.slotB : this.slotA;

    if (!currentActiveSlot || !nextSlot) {
      this.performDirectPlay(duration, startTime, nextStreamUrl);
      return;
    }

    if (this.crossfadeTimer) {
      clearInterval(this.crossfadeTimer);
      this.crossfadeTimer = null;
    }

    this.isCrossfading = true;
    const fadeDur = Math.max(1, this.crossfadeSeconds);
    const targetVol = this.masterVolume;

    // 1. Prepare next slot with volume 0 and load media
    nextSlot.audioEl.volume = 0;
    nextSlot.audioEl.muted = this.isMuted;
    this.loadSlotMedia(nextSlot, nextStreamUrl, startTime);

    // 2. Smoothly crossfade volume between slots
    const stepMs = 50;
    const totalMs = fadeDur * 1000;
    let elapsed = 0;

    this.crossfadeTimer = setInterval(() => {
      elapsed += stepMs;
      const progress = Math.min(1, elapsed / totalMs);

      if (currentActiveSlot.audioEl) {
        currentActiveSlot.audioEl.volume = Math.max(0, targetVol * (1 - progress));
      }
      if (nextSlot.audioEl) {
        nextSlot.audioEl.volume = Math.min(targetVol, targetVol * progress);
      }

      if (progress >= 1) {
        clearInterval(this.crossfadeTimer);
        this.crossfadeTimer = null;
        if (currentActiveSlot.audioEl) {
          currentActiveSlot.audioEl.pause();
          currentActiveSlot.audioEl.volume = targetVol;
        }
        if (nextSlot.audioEl) {
          nextSlot.audioEl.volume = targetVol;
        }
        this.activeSlotId = nextSlot.id;
        this.isCrossfading = false;
        this.crossfadeTriggered = false;
      }
    }, stepMs);
  }

  private loadSlotMedia(slot: PlayerSlot, streamUrl: string, startTime: number) {
    if (slot.hls) {
      slot.hls.destroy();
      slot.hls = null;
    }

    const isHls = streamUrl.includes('.m3u8') || streamUrl.includes('/hls');

    if (isHls && Hls.isSupported()) {
      slot.currentStreamUrl = streamUrl;
      slot.hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
      });
      slot.hls.loadSource(streamUrl);
      slot.hls.attachMedia(slot.audioEl);
      slot.hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (startTime > 0) {
          try {
            slot.audioEl.currentTime = startTime;
          } catch {}
        }
        slot.audioEl.play().catch((err) => console.warn('[AudioEngine] HLS play error:', err));
      });
    } else {
      slot.currentStreamUrl = streamUrl;
      slot.audioEl.src = streamUrl;
      slot.audioEl.load();
      if (startTime > 0) {
        try {
          slot.audioEl.currentTime = startTime;
        } catch {}
      }
      slot.audioEl.play().catch((err) => console.warn('[AudioEngine] Play error:', err));
    }
  }

  public pausePlayback() {
    this.isPlaying = false;
    if (this.crossfadeTimer) {
      clearInterval(this.crossfadeTimer);
      this.crossfadeTimer = null;
    }
    if (this.slotA?.audioEl) this.slotA.audioEl.pause();
    if (this.slotB?.audioEl) this.slotB.audioEl.pause();
  }

  public seek(seconds: number) {
    this.currentTime = Math.max(0, Math.min(seconds, this.currentDuration));
    const activeSlot = this.activeSlotId === 'A' ? this.slotA : this.slotB;
    if (activeSlot?.audioEl) {
      try {
        activeSlot.audioEl.currentTime = this.currentTime;
      } catch {}
    }
    if (this.onTimeUpdateCallback) {
      this.onTimeUpdateCallback(this.currentTime);
    }
  }

  public setVolume(volume: number) {
    this.masterVolume = Math.max(0, Math.min(1, volume));
    if (this.slotA?.audioEl && !this.isCrossfading) {
      this.slotA.audioEl.volume = this.masterVolume;
    }
    if (this.slotB?.audioEl && !this.isCrossfading) {
      this.slotB.audioEl.volume = this.masterVolume;
    }
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (this.slotA?.audioEl) this.slotA.audioEl.muted = muted;
    if (this.slotB?.audioEl) this.slotB.audioEl.muted = muted;
  }

  public updateEqualizerBands(bands: EqualizerBand[]) {
    // Equalizer band state hook
  }
}

export const audioEngine = new WebAudioEngine();
