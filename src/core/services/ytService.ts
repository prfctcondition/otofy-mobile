import { Innertube, ClientType } from 'youtubei.js';
import { Track, ArtistItem } from '../types';
import { cleanArtistAndTitle } from './trackParser';

export const APPLE_VISION_PRO_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15 (Apple Vision Pro; visionOS 1.2)';

let innertubeSearch: Innertube | null = null;
let searchInitPromise: Promise<Innertube> | null = null;

let innertubeStream: Innertube | null = null;
let streamInitPromise: Promise<Innertube> | null = null;

export async function getSearchInnertube(): Promise<Innertube> {
  if (innertubeSearch) return innertubeSearch;
  if (searchInitPromise) return searchInitPromise;

  searchInitPromise = (async () => {
    try {
      const yt = await Innertube.create({
        client_type: ClientType.WEB,
        user_agent: APPLE_VISION_PRO_UA,
      });
      yt.session.context.client.deviceMake = 'Apple';
      yt.session.context.client.deviceModel = 'Apple Vision Pro';
      yt.session.context.client.userAgent = APPLE_VISION_PRO_UA;
      innertubeSearch = yt;
      return yt;
    } catch (err) {
      console.error('[YTService] Search Innertube init error:', err);
      searchInitPromise = null;
      throw err;
    }
  })();

  return searchInitPromise;
}

export async function getStreamInnertube(): Promise<Innertube> {
  if (innertubeStream) return innertubeStream;
  if (streamInitPromise) return streamInitPromise;

  streamInitPromise = (async () => {
    try {
      const yt = await Innertube.create({
        client_type: ClientType.VISIONOS,
        user_agent: APPLE_VISION_PRO_UA,
      });
      yt.session.context.client.deviceMake = 'Apple';
      yt.session.context.client.deviceModel = 'Apple Vision Pro';
      yt.session.context.client.userAgent = APPLE_VISION_PRO_UA;
      innertubeStream = yt;
      return yt;
    } catch (err) {
      console.error('[YTService] VisionOS Innertube init error:', err);
      streamInitPromise = null;
      throw err;
    }
  })();

  return streamInitPromise;
}

function computeRelevanceScore(rawTitle: string, rawArtist: string, authorObj: any, query: string): number {
  let score = 1000;
  const lowerTitle = (rawTitle || '').toLowerCase();
  const lowerArtist = (rawArtist || '').toLowerCase();
  const lowerQuery = query.toLowerCase();

  // Official artist channel boost (+1,000,000)
  if (authorObj?.is_verified_artist || authorObj?.is_verified) {
    score += 1000000;
  }
  if (lowerArtist.endsWith('- topic') || lowerArtist.endsWith('vevo')) {
    score += 800000;
  }
  if (
    lowerTitle.includes('(official audio)') ||
    lowerTitle.includes('(official music video)') ||
    lowerTitle.includes('(official video)') ||
    lowerTitle.includes('[official audio]') ||
    lowerTitle.includes('[official music video]')
  ) {
    score += 500000;
  } else if (lowerTitle.includes('official')) {
    score += 150000;
  }

  // Exact query matching bonus
  if (lowerTitle.includes(lowerQuery) || lowerArtist.includes(lowerQuery)) {
    score += 50000;
  }

  // Demote noise: 1 hour loops, covers, tutorials, reactions, nightcore, 8d audio
  const junkPatterns = [
    '1 hour',
    '10 hour',
    'hour loop',
    'loop',
    'reaction',
    'cover',
    'karaoke',
    'instrumental cover',
    'guitar cover',
    'piano cover',
    'tutorial',
    'lesson',
    'how to play',
    'nightcore',
    'slowed + reverb',
    'slowed and reverb',
    'bass boosted',
    '8d audio',
    'ringtone',
  ];
  for (const junk of junkPatterns) {
    if (lowerTitle.includes(junk) && !lowerQuery.includes(junk)) {
      score -= 900000;
      break;
    }
  }

  return score;
}

export async function searchYouTube(query: string): Promise<Track[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  try {
    const yt = await getSearchInnertube();
    const scoredTracks: Array<{ track: Track; score: number }> = [];

    // 1. Primary search: full YouTube video and music results
    const searchRes = await yt.search(trimmed).catch((e) => {
      console.warn('[YTService] YouTube search caught error:', e);
      return null;
    });

    const videos = (searchRes?.videos || []) as any[];

    if (videos.length > 0) {
      for (const item of videos) {
        const videoId = item.id || item.videoId;
        if (!videoId) continue;
        const rawTitle =
          item.title?.text || (typeof item.title === 'string' ? item.title : 'Untitled');
        const rawArtist =
          item.author?.name || (typeof item.author === 'string' ? item.author : 'YouTube Artist');
        const { title, artist } = cleanArtistAndTitle(rawTitle, rawArtist);
        const durSec = item.duration?.seconds || 180;
        const thumbs = item.thumbnails || [];
        const coverUrl =
          thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

        const score = computeRelevanceScore(rawTitle, rawArtist, item.author, trimmed);

        scoredTracks.push({
          score,
          track: {
            id: `yt-${videoId}`,
            title,
            artist: artist || rawArtist || 'Unknown Artist',
            album: 'YouTube Music',
            duration: durSec,
            coverUrl,
            source: 'yt',
            bitrate: '320 kbps Opus',
          },
        });
      }
    }

    // 2. Fallback: try YouTube Music search if general search produced no tracks
    if (scoredTracks.length === 0) {
      const musicRes = await yt.music.search(trimmed, { type: 'song' }).catch(() => null);
      const songs = (musicRes?.contents || []) as any[];
      for (const item of songs) {
        const videoId = item.id || item.videoId;
        if (!videoId) continue;
        const rawTitle =
          item.title?.text || (typeof item.title === 'string' ? item.title : 'Untitled');
        const rawArtist = Array.isArray(item.artists)
          ? item.artists.map((a: any) => a.name).join(', ')
          : item.author?.name || item.author || '';
        const { title, artist } = cleanArtistAndTitle(rawTitle, rawArtist);
        const durSec = item.duration?.seconds || 180;
        const thumbs = item.thumbnails || item.thumbnail?.thumbnails || [];
        const coverUrl =
          thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

        const score = computeRelevanceScore(rawTitle, rawArtist, item.author, trimmed);

        scoredTracks.push({
          score,
          track: {
            id: `yt-${videoId}`,
            title,
            artist: artist || rawArtist || 'Unknown Artist',
            album: item.album?.name || 'YouTube Music',
            duration: durSec,
            coverUrl,
            source: 'yt',
            bitrate: '320 kbps Opus',
          },
        });
      }
    }

    // Sort tracks by computed relevance score (official artist channels first)
    scoredTracks.sort((a, b) => b.score - a.score);
    return scoredTracks.map((item) => item.track);
  } catch (err) {
    console.warn('[YTService] Search failed:', err);
    return [];
  }
}

export async function searchYouTubeArtists(query: string): Promise<ArtistItem[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  try {
    const yt = await getSearchInnertube();
    const searchRes = await yt.search(trimmed, { type: 'channel' }).catch(() => null);
    const channels = (searchRes?.channels || []) as any[];

    return channels.map((c: any) => {
      const id = c.id || c.channel_id;
      const name = c.author?.name || c.title?.text || c.title || 'Artist';
      const thumbs = c.author?.thumbnails || c.thumbnails || [];
      const avatarUrl = thumbs[thumbs.length - 1]?.url;
      const subscribers = c.subscribers?.text || c.video_count?.text || 'Official Channel';
      const verified = !!(c.author?.is_verified_artist || c.author?.is_verified);

      return {
        id: `yt-channel-${id}`,
        name,
        avatarUrl,
        subscribers,
        verified,
        source: 'youtube' as const,
        channelUrl: `https://www.youtube.com/channel/${id}`,
      };
    });
  } catch (err) {
    console.warn('[YTService] searchYouTubeArtists failed:', err);
    return [];
  }
}

export async function resolveYouTubeStream(
  videoId: string
): Promise<{ streamUrl: string; duration: number; format: string } | null> {
  const cleanId = videoId.replace(/^yt-/, '');

  // 1. High-fidelity direct resolution via VisionOS (Apple Vision Pro) client
  try {
    const ytStream = await getStreamInnertube();
    const info = await ytStream.getBasicInfo(cleanId);
    const audios = (info.streaming_data?.adaptive_formats || []).filter(
      (f: any) => f.has_audio && !f.has_video && f.url
    );

    if (audios.length > 0) {
      // Prioritize standard AAC mp4a (itag 140) for universal hardware playback, then highest bitrate
      const aacAudio = audios.find((f: any) => f.itag === 140 && f.url);
      const chosen =
        aacAudio ||
        [...audios].sort((a: any, b: any) => (b.bitrate || 0) - (a.bitrate || 0))[0];

      const durSec =
        Math.round(Number(chosen.approx_duration_ms || 0) / 1000) ||
        Math.round(info.basic_info?.duration || 0);

      return {
        streamUrl: chosen.url,
        duration: durSec,
        format: chosen.mime_type?.includes('opus') ? 'opus' : 'aac',
      };
    }
  } catch (err) {
    console.warn('[YTService] VisionOS client resolve error:', err);
  }

  // 2. Secondary fallback via iOS client with Vision Pro UA
  try {
    const ytIos = await Innertube.create({
      client_type: ClientType.IOS,
      user_agent: APPLE_VISION_PRO_UA,
    });
    ytIos.session.context.client.deviceMake = 'Apple';
    ytIos.session.context.client.deviceModel = 'Apple Vision Pro';
    const info = await ytIos.getBasicInfo(cleanId);
    const audios = (info.streaming_data?.adaptive_formats || []).filter(
      (f: any) => f.has_audio && !f.has_video && f.url
    );
    if (audios.length > 0) {
      const aacAudio = audios.find((f: any) => f.itag === 140 && f.url);
      const chosen =
        aacAudio ||
        [...audios].sort((a: any, b: any) => (b.bitrate || 0) - (a.bitrate || 0))[0];
      return {
        streamUrl: chosen.url,
        duration: Math.round(info.basic_info?.duration || 0),
        format: chosen.mime_type?.includes('opus') ? 'opus' : 'aac',
      };
    }
  } catch (err) {
    console.warn('[YTService] iOS fallback resolve error:', err);
  }

  return null;
}
