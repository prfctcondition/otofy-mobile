<div align="center">

  <img src="./assets/otofy.png" alt="Otofy Mobile icon" width="92" />

  <h1>音 · Otofy Mobile</h1>

  <p>
    Local-first Android music player with YouTube Music &amp; SoundCloud streaming,<br />
    My Wave, Weekly Picks, synced lyrics, offline downloads, and Otofy Connect.<br />
    No ads, no subscriptions, no tracking.
  </p>

  <p>
    <a href="https://github.com/prfctcondition/otofy-mobile/releases/latest">
      <img src="https://img.shields.io/github/v/release/prfctcondition/otofy-mobile?label=Release&color=1c3061&style=flat-square" alt="Latest release" />
    </a>
    <img src="https://img.shields.io/badge/Platform-Android-27272A?style=flat-square" alt="Android" />
    <a href="https://github.com/prfctcondition/otofy">
      <img src="https://img.shields.io/badge/Companion-Otofy%20Desktop-1c3061?style=flat-square" alt="Otofy Desktop" />
    </a>
  </p>

  <p>
    <a href="https://github.com/prfctcondition/otofy-mobile/releases/latest">
      <strong>Download APK (Android)</strong>
    </a>
    &nbsp;·&nbsp;
    <a href="https://github.com/prfctcondition/otofy">
      <strong>Otofy Desktop (Windows / Linux)</strong>
    </a>
    &nbsp;·&nbsp;
    <a href="#building-from-source">Build from source</a>
  </p>

</div>

---

## Features

### Streaming & Discovery
- **YouTube Music & SoundCloud**: Unified search with `All`, `YT Music`, `SoundCloud`, `Local`, and `Clean / Raw` ranking modes, plus direct artist cards and link resolution.
- **My Wave**: Personal endless stream calibrated to your selected artists (with artist portrait picker, live generation progress modal, and Remix).
- **Weekly Picks & 45+ Genres**: Auto-refreshed 7-day genre mixes tailored to your favorite genres, Discover Weekly, and a full 45+ scene genre explorer.
- **Track Radio**: One-tap smart radio built from YouTube Music automix and SoundCloud related tracks, appended seamlessly to your queue.

### Audio Engine & Playback
- **Native Android Media3 (ExoPlayer)**: High-quality Opus (`itag 251`) and AAC playback with background foreground service, HD lockscreen/notification artwork, and one-tap Close button in notifications.
- **Crossfade & DSP**: Default `1s` equal-power crossfade (`0–12s` configurable) with early stream preloading, 10-band graphic equalizer (`32 Hz` – `16 kHz`, `±12 dB`) with presets, mono mode, and smooth RMS loudness normalization.
- **Synced Lyrics**: LRCLIB synchronized lyrics with candidate picker, smooth line highlight, and tap-to-seek.
- **Offline & Local Audio**: Download tracks for offline listening, export audio to `Music/Otofy`, or import local audio files from your device.

### Otofy Connect & Cloud Sync
- **Otofy Connect (PC ↔ Phone over Wi-Fi)**: Pair once with [Otofy Desktop](https://github.com/prfctcondition/otofy) via 6-digit PIN and auto-discovery (`UDP :49218` + `WS :49217`). Control desktop playback from your phone, control your phone from your PC, and seamlessly transfer tracks + queue + exact timestamp between devices. Automatically reconnects whenever both devices are on the same Wi-Fi.
- **Optional Otofy Cloud**: Sync likes, playlists, and profile avatars with Otofy Desktop without mandatory sign-in.
- **Listening Statistics**: Track plays, total listening time, 24-hour & day-of-week activity charts, and top tracks/artists.

### Design & Customization
- **True OLED Dark & Light Themes**: Neutral `#000000` OLED dark mode and crisp `#1c3061` light mode with circular expanding reveal transitions.
- **8 Languages**: English, Русский, Deutsch, Español, Français, Português, 日本語, 中文.
- **Built-in Update Checker**: Check GitHub Releases directly from Settings to download new APK builds.

---

## Installation

1. Download `Otofy-Android.apk` from the [latest release](https://github.com/prfctcondition/otofy-mobile/releases/latest).
2. Open the APK on your Android device (allow installation from unknown sources if prompted).
3. Optional: to link with your PC, open **Settings → Otofy Connect** on Android and **Settings → Local Wi-Fi Control** in Otofy Desktop (`v1.2.44+`).

---

## Building from Source

### Prerequisites
- Node.js `20+`
- JDK `17`
- Android SDK (`platforms;android-35`, `build-tools;35.0.0`, NDK)

### Build Release APK
```bash
npm install
npm run typecheck
npm run lint
cd android
OTOFY_VARIANT=preview ./gradlew :app:assembleRelease
```

The built APK is output to:
```
android/app/build/outputs/apk/release/app-release.apk
```
