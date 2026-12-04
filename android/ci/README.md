# WuffBeat Android alpha

This isolated debug package bundles the 6.09 web game, shares room signaling with the current browser release, and uses Android's native document picker for local imports. It is not signed for production and is not offered on the live site. Remote media downloading, native file export, and iOS are outside this first milestone.

To build: install an Android SDK with platform 35, JDK 17, and Gradle 8.13. From the repository root run `python3 android/pack-web.py .`, then `gradle -p android :app:assembleDebug`.

The alpha's app-local HTTPS assets retain the game's existing trusted URL and do not load a remotely replaceable game bundle. Only the existing signaling/relay hostname is allowed for network subresources. It uses no native JavaScript interfaces, storage permissions, or media-device permissions. Game storage is local to the app's Android WebView and is separate from the user's browser storage.
