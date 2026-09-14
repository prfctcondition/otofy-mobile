export interface SavedAuthSession {
  youtube?: {
    cookies: string;
    username?: string;
    connectedAt: number;
    visitorData?: string;
  };
  soundcloud?: {
    cookies: string;
    oauthToken?: string;
    username?: string;
    connectedAt: number;
  };
}

const STORAGE_KEY = 'otofy_auth_session';

class AuthService {
  private sessionData: SavedAuthSession = {};

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          this.sessionData = JSON.parse(raw);
        }
      }
    } catch (err) {
      console.warn('[AuthService] Failed to load auth_session:', err);
      this.sessionData = {};
    }
  }

  private save(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.sessionData));
      }
    } catch (err) {
      console.warn('[AuthService] Failed to save auth_session:', err);
    }
  }

  public getSession(): SavedAuthSession {
    return { ...this.sessionData };
  }

  public getYoutubeCookie(): string | undefined {
    return this.sessionData.youtube?.cookies;
  }

  public getYoutubeVisitorData(): string | undefined {
    return undefined;
  }

  public getSoundcloudToken(): string | undefined {
    return this.sessionData.soundcloud?.oauthToken;
  }

  public getSoundcloudCookie(): string | undefined {
    return this.sessionData.soundcloud?.cookies;
  }

  public setYoutubeAuth(cookies: string, username?: string): void {
    this.sessionData.youtube = {
      cookies,
      username: username || 'Google Account',
      connectedAt: Date.now(),
    };
    this.save();
  }

  public setSoundcloudAuth(cookies: string, oauthToken?: string, username?: string): void {
    this.sessionData.soundcloud = {
      cookies,
      oauthToken,
      username: username || 'SoundCloud User',
      connectedAt: Date.now(),
    };
    this.save();
  }

  public clearAuth(platform: 'youtube' | 'soundcloud'): void {
    if (platform === 'youtube') {
      delete this.sessionData.youtube;
    } else if (platform === 'soundcloud') {
      delete this.sessionData.soundcloud;
    }
    this.save();
  }

  public getAccountStatus(): {
    youtube: { connected: boolean; username?: string };
    soundcloud: { connected: boolean; username?: string };
  } {
    return {
      youtube: {
        connected: Boolean(this.sessionData.youtube?.cookies),
        username: this.sessionData.youtube?.username,
      },
      soundcloud: {
        connected: Boolean(this.sessionData.soundcloud?.oauthToken || this.sessionData.soundcloud?.cookies),
        username: this.sessionData.soundcloud?.username,
      },
    };
  }
}

export const authService = new AuthService();
export default authService;
