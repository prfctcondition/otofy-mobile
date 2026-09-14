import { Track, Playlist, LyricsLine, LyricsData, EqualizerBand, AudioSource, ArtistItem } from './types';

export interface StreamResolution {
  streamUrl: string;
  duration: number;
  bitrate: string;
}

export interface LibraryData {
  playlists: Playlist[];
  likedTracks: Track[];
  recentTracks: Track[];
}

export interface IOtofyService {
  /**
   * Search tracks across streaming platforms
   */
  search(query: string, source: 'all' | AudioSource): Promise<Track[]>;

  /**
   * Search official channels and artists across platforms
   */
  searchArtists(query: string): Promise<ArtistItem[]>;

  /**
   * Resolve high-bitrate streaming URL and metadata for playback
   */
  resolveStream(track: Track): Promise<StreamResolution>;

  /**
   * Get auto-generated radio recommendations based on seed track
   */
  getRadioRecommendations(seedTrack: Track): Promise<Track[]>;

  /**
   * Get synchronized karaoke lyrics with precise millisecond markers
   */
  getLyrics(track: Track): Promise<LyricsData>;

  /**
   * Fetch user's local and cloud music library
   */
  getLibrary(): Promise<LibraryData>;

  /**
   * Create a new custom playlist
   */
  createPlaylist(
    name: string,
    description?: string,
    color?: string,
    icon?: string,
    coverUrl?: string
  ): Promise<Playlist>;

  /**
   * Add a track to an existing playlist
   */
  addTrackToPlaylist(playlistId: string, track: Track): Promise<void>;

  /**
   * Remove a track from an existing playlist
   */
  removeTrackFromPlaylist(playlistId: string, trackId: string): Promise<void>;

  /**
   * Delete a playlist
   */
  deletePlaylist(playlistId: string): Promise<void>;

  /**
   * Toggle like/favorite state of a track
   * Returns updated like state (true if liked, false if unliked)
   */
  toggleLike(trackId: string): Promise<boolean>;

  /**
   * Cache/download track for offline playback
   */
  downloadTrack(track: Track): Promise<void>;

  /**
   * Update 10-band hardware/software equalizer levels
   */
  setEqualizerBands(bands: EqualizerBand[]): Promise<void>;

  /**
   * Configure gapless playback crossfade transition duration in seconds
   */
  setCrossfadeDuration(seconds: number): Promise<void>;
}
