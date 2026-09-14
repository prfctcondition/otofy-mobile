import { Track, Playlist, LyricsLine, LyricsData, EqualizerBand, AudioSource, ArtistItem } from './types';
import { IOtofyService, StreamResolution, LibraryData } from './IOtofyService';
import * as scResolver from './services/scResolver';
import { searchYouTube, searchYouTubeArtists, resolveYouTubeStream } from './services/ytService';
import { getTrackLyrics, cleanTitle } from './services/lyricsService';

export class RealOtofyService implements IOtofyService {
  private likedTrackIds: Set<string>;
  private downloadedTrackIds: Set<string>;
  private cachedTracks: Map<string, Track> = new Map();
  private recentTrackIds: string[] = [];
  private userPlaylists: Playlist[] = [];

  constructor() {
    this.likedTrackIds = new Set();
    this.downloadedTrackIds = new Set();
    this.loadFromStorage();
  }

  private loadFromStorage(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const savedLikes = localStorage.getItem('otofy_mobile_liked');
        if (savedLikes) {
          this.likedTrackIds = new Set(JSON.parse(savedLikes));
        }
        const savedDownloads = localStorage.getItem('otofy_mobile_downloaded');
        if (savedDownloads) {
          this.downloadedTrackIds = new Set(JSON.parse(savedDownloads));
        }
        const savedRecents = localStorage.getItem('otofy_mobile_recents');
        if (savedRecents) {
          this.recentTrackIds = JSON.parse(savedRecents);
        }
        const savedTracks = localStorage.getItem('otofy_mobile_cached_tracks');
        if (savedTracks) {
          const parsed = JSON.parse(savedTracks) as Track[];
          parsed.forEach((t) => this.cachedTracks.set(t.id, t));
        }
        const savedPlaylists = localStorage.getItem('otofy_mobile_playlists');
        if (savedPlaylists) {
          this.userPlaylists = JSON.parse(savedPlaylists);
        }
      }
    } catch {}
  }

  private saveToStorage(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem('otofy_mobile_liked', JSON.stringify([...this.likedTrackIds]));
        localStorage.setItem('otofy_mobile_downloaded', JSON.stringify([...this.downloadedTrackIds]));
        localStorage.setItem('otofy_mobile_recents', JSON.stringify(this.recentTrackIds.slice(0, 50)));
        localStorage.setItem(
          'otofy_mobile_cached_tracks',
          JSON.stringify([...this.cachedTracks.values()].slice(-150))
        );
        localStorage.setItem('otofy_mobile_playlists', JSON.stringify(this.userPlaylists));
      }
    } catch {}
  }

  async search(query: string, source: 'all' | AudioSource): Promise<Track[]> {
    const q = query.trim();

    if (!q) {
      // Return user's own cached/recent tracks when query is empty
      const userTracks = [...this.cachedTracks.values()].map((t) => ({
        ...t,
        isLiked: this.likedTrackIds.has(t.id),
        isDownloaded: this.downloadedTrackIds.has(t.id),
      }));
      if (source !== 'all') {
        return userTracks.filter((t) => t.source === source);
      }
      return userTracks;
    }

    const shouldSearchYT = source === 'all' || source === 'yt';
    const shouldSearchSC = source === 'all' || source === 'sc';

    const [ytRes, scRes] = await Promise.allSettled([
      shouldSearchYT ? searchYouTube(q) : Promise.resolve([]),
      shouldSearchSC ? scResolver.search(q) : Promise.resolve([]),
    ]);

    const results: Track[] = [];

    // 1. YouTube Results (already sorted by official channel boost)
    if (ytRes.status === 'fulfilled' && Array.isArray(ytRes.value)) {
      ytRes.value.forEach((t) => {
        const enriched: Track = {
          ...t,
          isLiked: this.likedTrackIds.has(t.id),
          isDownloaded: this.downloadedTrackIds.has(t.id),
        };
        this.cachedTracks.set(enriched.id, enriched);
        results.push(enriched);
      });
    }

    // 2. SoundCloud Results
    if (scRes.status === 'fulfilled' && Array.isArray(scRes.value)) {
      scRes.value.forEach((item) => {
        const track: Track = {
          id: `sc-${item.sourceId}`,
          title: item.title,
          artist: item.artist,
          album: item.album || 'SoundCloud Single',
          duration: item.durationSec || 180,
          coverUrl:
            item.artworkUrl ||
            'https://images.unsplash.com/photo-1514565131-fce0801e5785?q=80&w=800&auto=format&fit=crop',
          source: 'sc',
          bitrate: '256 kbps AAC',
          isLiked: this.likedTrackIds.has(`sc-${item.sourceId}`),
          isDownloaded: this.downloadedTrackIds.has(`sc-${item.sourceId}`),
          releaseYear: item.releaseYear ? parseInt(item.releaseYear, 10) : undefined,
        };
        this.cachedTracks.set(track.id, track);
        results.push(track);
      });
    }

    this.saveToStorage();
    return results;
  }

  async searchArtists(query: string): Promise<ArtistItem[]> {
    const q = query.trim();
    if (!q) return [];

    const [ytArtistsRes, scArtistsRes] = await Promise.allSettled([
      searchYouTubeArtists(q),
      scResolver.searchArtists(q),
    ]);

    const artists: ArtistItem[] = [];

    if (ytArtistsRes.status === 'fulfilled' && Array.isArray(ytArtistsRes.value)) {
      artists.push(...ytArtistsRes.value);
    }
    if (scArtistsRes.status === 'fulfilled' && Array.isArray(scArtistsRes.value)) {
      artists.push(...scArtistsRes.value);
    }

    // Sort verified artists to the top
    artists.sort((a, b) => (b.verified ? 1 : 0) - (a.verified ? 1 : 0));
    return artists;
  }

  async resolveStream(track: Track): Promise<StreamResolution> {
    // Register as recently played (up to 50 tracks)
    this.recentTrackIds = this.recentTrackIds.filter((id) => id !== track.id);
    this.recentTrackIds.unshift(track.id);
    if (this.recentTrackIds.length > 50) this.recentTrackIds.pop();
    this.cachedTracks.set(track.id, track);
    this.saveToStorage();

    // 1. YouTube Resolution
    if (track.source === 'yt' || track.id.startsWith('yt-')) {
      const videoId = track.id.replace(/^yt-/, '');
      try {
        const resolved = await resolveYouTubeStream(videoId);
        if (resolved && resolved.streamUrl) {
          return {
            streamUrl: resolved.streamUrl,
            duration: resolved.duration || track.duration,
            bitrate: '320 kbps Opus',
          };
        }
      } catch (err) {
        console.warn('[RealOtofyService] Failed to resolve YouTube stream:', err);
      }
    }

    // 2. SoundCloud Resolution
    if (track.source === 'sc' || track.id.startsWith('sc-')) {
      const scId = track.id.replace(/^sc-/, '');
      try {
        const resolved = await scResolver.resolve(scId);
        if (resolved && resolved.url) {
          return {
            streamUrl: resolved.url,
            duration: resolved.duration || track.duration,
            bitrate: resolved.format || '256 kbps AAC',
          };
        }
      } catch (err) {
        console.warn('[RealOtofyService] Failed to resolve SoundCloud stream:', err);
      }
    }

    // Fallback if existing streamUrl
    if (track.streamUrl && !track.streamUrl.includes('.internal')) {
      return {
        streamUrl: track.streamUrl,
        duration: track.duration,
        bitrate: track.bitrate || 'Standard Audio',
      };
    }

    throw new Error(`Could not resolve audio stream for track: ${track.title}`);
  }

  async getRadioRecommendations(seedTrack: Track): Promise<Track[]> {
    try {
      const related = await this.search(seedTrack.artist, 'all');
      return related.filter((t) => t.id !== seedTrack.id);
    } catch {
      return [];
    }
  }

  async getLyrics(track: Track): Promise<LyricsData> {
    try {
      const lyricsResult = await getTrackLyrics(
        track.title,
        track.artist,
        track.duration,
        track.id
      );

      // 1. Fully synchronized LRC lyrics
      if (lyricsResult?.parsedLines && lyricsResult.parsedLines.length > 0) {
        return {
          lines: lyricsResult.parsedLines.map((line) => ({
            timeMs: Math.round(line.time * 1000),
            text: line.text,
          })),
          isSynced: true,
          provider: 'LRCLIB (Synced)',
        };
      }

      // 2. Plain text lyrics (NO synthetic auto-scroll flyaway!)
      if (lyricsResult?.plainLyrics) {
        const plainLines = lyricsResult.plainLyrics
          .split('\n')
          .map((l) => l.trim())
          .filter((l) => l.length > 0);
        return {
          lines: plainLines.map((text, idx) => ({
            timeMs: idx,
            text,
          })),
          isSynced: false,
          provider: 'LRCLIB (Plain)',
        };
      }
    } catch (err) {
      console.warn('[RealOtofyService] Lyrics lookup failed:', err);
    }

    return {
      lines: [{ timeMs: 0, text: `♪ [${cleanTitle(track.title)} - ${track.artist}]` }],
      isSynced: false,
    };
  }

  async getLibrary(): Promise<LibraryData> {
    const allCached = [...this.cachedTracks.values()].map((t) => ({
      ...t,
      isLiked: this.likedTrackIds.has(t.id),
      isDownloaded: this.downloadedTrackIds.has(t.id),
    }));

    const likedTracks = allCached.filter((t) => this.likedTrackIds.has(t.id));
    const recentTracks = this.recentTrackIds
      .map((id) => this.cachedTracks.get(id))
      .filter((t): t is Track => Boolean(t))
      .map((t) => ({
        ...t,
        isLiked: this.likedTrackIds.has(t.id),
        isDownloaded: this.downloadedTrackIds.has(t.id),
      }));

    return {
      playlists: this.userPlaylists,
      likedTracks,
      recentTracks,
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
    this.saveToStorage();
    return newPl;
  }

  async addTrackToPlaylist(playlistId: string, track: Track): Promise<void> {
    const pl = this.userPlaylists.find((p) => p.id === playlistId);
    if (pl) {
      pl.tracks = pl.tracks || [];
      if (!pl.tracks.some((t) => t.id === track.id)) {
        pl.tracks.push(track);
        pl.trackCount = pl.tracks.length;
        pl.updatedAt = 'Just now';
        this.saveToStorage();
      }
    }
  }

  async removeTrackFromPlaylist(playlistId: string, trackId: string): Promise<void> {
    const pl = this.userPlaylists.find((p) => p.id === playlistId);
    if (pl && pl.tracks) {
      pl.tracks = pl.tracks.filter((t) => t.id !== trackId);
      pl.trackCount = pl.tracks.length;
      pl.updatedAt = 'Just now';
      this.saveToStorage();
    }
  }

  async deletePlaylist(playlistId: string): Promise<void> {
    this.userPlaylists = this.userPlaylists.filter((p) => p.id !== playlistId);
    this.saveToStorage();
  }

  async toggleLike(trackId: string): Promise<boolean> {
    let newState = false;
    if (this.likedTrackIds.has(trackId)) {
      this.likedTrackIds.delete(trackId);
      newState = false;
    } else {
      this.likedTrackIds.add(trackId);
      newState = true;
    }
    this.saveToStorage();
    return newState;
  }

  async downloadTrack(track: Track): Promise<void> {
    this.downloadedTrackIds.add(track.id);
    this.cachedTracks.set(track.id, { ...track, isDownloaded: true });
    this.saveToStorage();
  }

  async setEqualizerBands(bands: EqualizerBand[]): Promise<void> {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem('otofy_mobile_eq', JSON.stringify(bands));
      }
    } catch {}
  }

  async setCrossfadeDuration(seconds: number): Promise<void> {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem('otofy_mobile_crossfade', seconds.toString());
      }
    } catch {}
  }
}
