import { Track, Playlist, LyricsLine, LyricsData, EqualizerBand, AudioSource, ArtistItem } from './types';
import { IOtofyService, StreamResolution, LibraryData } from './IOtofyService';

const MOCK_TRACKS: Track[] = [];
const MOCK_PLAYLISTS: Playlist[] = [];

const MOCK_LYRICS: Record<string, LyricsLine[]> = {};

export class MockOtofyService implements IOtofyService {
  private likedTrackIds: Set<string> = new Set();
  private downloadedTrackIds: Set<string> = new Set();
  private userPlaylists: Playlist[] = [];
  private currentEqualizerBands: EqualizerBand[] = [
    { frequency: 32, gain: 2.5 },
    { frequency: 64, gain: 3.0 },
    { frequency: 125, gain: 1.5 },
    { frequency: 250, gain: 0 },
    { frequency: 500, gain: -1.0 },
    { frequency: 1000, gain: 0.5 },
    { frequency: 2000, gain: 1.8 },
    { frequency: 4000, gain: 2.5 },
    { frequency: 8000, gain: 3.5 },
    { frequency: 16000, gain: 4.0 },
  ];
  private crossfadeSeconds = 3.0;

  private async simulateDelay(ms = 350): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, ms));
  }

  async search(query: string, source: 'all' | AudioSource): Promise<Track[]> {
    await this.simulateDelay(350);

    const q = query.trim().toLowerCase();
    let results = MOCK_TRACKS.map(t => ({
      ...t,
      isLiked: this.likedTrackIds.has(t.id),
      isDownloaded: this.downloadedTrackIds.has(t.id),
    }));

    if (source !== 'all') {
      results = results.filter(t => t.source === source);
    }

    if (!q) {
      return results;
    }

    return results.filter(
      t =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q) ||
        (t.genre && t.genre.toLowerCase().includes(q))
    );
  }

  async searchArtists(query: string): Promise<ArtistItem[]> {
    await this.simulateDelay(350);
    return [];
  }

  async resolveStream(track: Track): Promise<StreamResolution> {
    await this.simulateDelay(350);
    return {
      streamUrl: `https://stream.otofy.internal/v2/${track.id}.flac`,
      duration: track.duration,
      bitrate: track.bitrate || '1411 kbps FLAC Lossless',
    };
  }

  async getRadioRecommendations(seedTrack: Track): Promise<Track[]> {
    await this.simulateDelay(350);
    return MOCK_TRACKS
      .filter(t => t.id !== seedTrack.id)
      .map(t => ({
        ...t,
        isLiked: this.likedTrackIds.has(t.id),
        isDownloaded: this.downloadedTrackIds.has(t.id),
      }));
  }

  async getLyrics(track: Track): Promise<LyricsData> {
    await this.simulateDelay(350);
    if (MOCK_LYRICS[track.id]) {
      return { lines: MOCK_LYRICS[track.id], isSynced: true };
    }
    const durMs = track.duration * 1000;
    return {
      isSynced: true,
      lines: [
        { timeMs: 0, text: `♪ [${track.genre || 'Atmospheric Soundscape'}]` },
        { timeMs: Math.floor(durMs * 0.08), text: `Lost in the resonance of ${track.artist}` },
        { timeMs: Math.floor(durMs * 0.18), text: 'Floating through reflections of the midnight street' },
        { timeMs: Math.floor(durMs * 0.28), text: `Whispers of ${track.title} on repeat` },
        { timeMs: Math.floor(durMs * 0.40), text: 'Night settles down over the silent city' },
        { timeMs: Math.floor(durMs * 0.52), text: 'Monochrome frequencies in pure harmony' },
        { timeMs: Math.floor(durMs * 0.65), text: 'Dissolving into the obsidian dark' },
        { timeMs: Math.floor(durMs * 0.78), text: 'Every heartbeat leaving a silver spark' },
        { timeMs: Math.floor(durMs * 0.90), text: '♪ [Fading into serene silence]' },
      ],
    };
  }

  async getLibrary(): Promise<LibraryData> {
    await this.simulateDelay(350);
    const enrichedTracks = MOCK_TRACKS.map(t => ({
      ...t,
      isLiked: this.likedTrackIds.has(t.id),
      isDownloaded: this.downloadedTrackIds.has(t.id),
    }));

    return {
      playlists: [...this.userPlaylists, ...MOCK_PLAYLISTS],
      likedTracks: enrichedTracks.filter(t => this.likedTrackIds.has(t.id)),
      recentTracks: enrichedTracks.slice(0, 5),
    };
  }

  async createPlaylist(
    name: string,
    description = '',
    color = '#6366f1',
    icon = 'Music',
    coverUrl = ''
  ): Promise<Playlist> {
    const newPl: Playlist = {
      id: `pl-${Date.now()}`,
      name,
      description,
      color,
      icon,
      coverUrl,
      trackCount: 0,
      tracks: [],
      updatedAt: 'Just now',
    };
    this.userPlaylists.unshift(newPl);
    return newPl;
  }

  async addTrackToPlaylist(playlistId: string, track: Track): Promise<void> {
    const pl = this.userPlaylists.find((p) => p.id === playlistId);
    if (pl) {
      pl.tracks = pl.tracks || [];
      if (!pl.tracks.some((t) => t.id === track.id)) {
        pl.tracks.push(track);
        pl.trackCount = pl.tracks.length;
      }
    }
  }

  async removeTrackFromPlaylist(playlistId: string, trackId: string): Promise<void> {
    const pl = this.userPlaylists.find((p) => p.id === playlistId);
    if (pl && pl.tracks) {
      pl.tracks = pl.tracks.filter((t) => t.id !== trackId);
      pl.trackCount = pl.tracks.length;
    }
  }

  async deletePlaylist(playlistId: string): Promise<void> {
    this.userPlaylists = this.userPlaylists.filter((p) => p.id !== playlistId);
  }

  async toggleLike(trackId: string): Promise<boolean> {
    await this.simulateDelay(350);
    if (this.likedTrackIds.has(trackId)) {
      this.likedTrackIds.delete(trackId);
      return false;
    } else {
      this.likedTrackIds.add(trackId);
      return true;
    }
  }

  async downloadTrack(track: Track): Promise<void> {
    await this.simulateDelay(350);
    this.downloadedTrackIds.add(track.id);
  }

  async setEqualizerBands(bands: EqualizerBand[]): Promise<void> {
    this.currentEqualizerBands = [...bands];
  }

  async setCrossfadeDuration(seconds: number): Promise<void> {
    this.crossfadeSeconds = seconds;
  }
}
