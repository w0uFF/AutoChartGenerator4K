# Mobile apps and crossplay

**Status:** The browser game remains available on desktop and mobile. Native Android and iPad/iPhone builds are not released. WuffBeat does not display an install prompt without a real platform-specific release link.

## One player pool

Android, iOS/iPadOS, Windows, Linux, and macOS use the same six-character room, signaling service, and two-player game protocol. The room must not care whether a player is using the web or an app. Keep direct WebRTC where it works and use the same encrypted relay where it does not. Choose the exact chart and audio by their existing hashes; only transfer what the guest is missing. Both clients show the same countdown, live opponent score and final comparison.

The lobby's platform label is optional display metadata, not trusted evidence and never a matchmaking criterion. Existing clients ignoring that metadata can still join.

## Native releases

- Share the game renderer, storage format, multiplayer protocol, and touch controls. Bundle the game in each native app; use native file import and share/export instead of asking players to launch a separate helper.
- Keep permissions minimal and import local audio files and beatmap packs on-device. Implement link import as a native capability per supported provider, with the necessary authorization and store review. Do not copy the desktop YouTube/SoundCloud downloader into store builds by default. See [Apple guideline 5.2.3](https://developer.apple.com/app-store/review/guidelines/) and [Google Play intellectual property rules](https://support.google.com/googleplay/android-developer/answer/9888072?hl=en).
- Start with a signed Android beta APK and a signed iPad/iPhone development build. Use TestFlight/App Store as appropriate for distribution; do not enter a paid developer agreement or submit a store release implicitly.
- When a build is ready, configure the site to offer the Android or iOS/iPadOS link matching the device. Keep Play in browser available without login or install. Do not offer app installation from inside the installed app.

## Release tests

Run both host and guest roles with browser-to-browser, Android app-to-desktop browser, iPad app-to-desktop browser, and Android app-to-iPad app. Test Android and iPad browser paths separately from native paths. Test direct and relay connections, no-transfer default songs, an imported chart and audio transfer, simultaneous downbeats, score visibility, and reconnect or an actionable disconnect message. Test touch holds, app background/resume, a browser-to-app save export/import, and desktop builds without a platform badge as an interop fallback.
