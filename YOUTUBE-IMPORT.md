# Import a media link on Windows

From the main menu or Free Play choose **Import or generate**, then **Generate from audio**. Select **Use a media link** to connect to the optional Local Bridge running in the background on your PC. Use one public track or video you have permission to download. The helper does not use a platform account, browser cookies, or a PulseFour upload server.

On the home screen, **Download Local Bridge** is open the first time and can be minimized. After opening the companion, use **Check connection** if the browser has not already granted loopback access. Once a running companion is verified, the panel reads **Local Bridge connected** and lists the link sources reported by that companion. Files and beatmap packs do not require it.

- **YouTube:** single watch, Shorts or youtu.be links. The helper can also save the public video thumbnail.
- **SoundCloud:** a full artist/track URL, not a shortened link or set.
- **Bandcamp:** a single track page at an artist's `.bandcamp.com` address, not an album.
- **Vimeo and Dailymotion:** single public videos with a compatible audio or MP4 stream. Not every public video offers one.

Links requiring accounts, passwords, subscriptions, or DRM are not supported. The helper downloads one item (2 seconds to 30 minutes, up to 64 MiB). Platform changes can affect compatibility. Importing an authorized local audio or MP4 file remains available on any supported browser without the helper.

The non-YouTube sources are experimental and may not download individual public links. Local file import is always available without the helper.

## Set up the optional helper

Open **Download Local Bridge** from the main menu or **About Local Bridge & download** in the import dialog. Download the [Local Bridge](downloads/Rhythm-Alloy-Media-Helper-5.36.exe), review the [source](downloads/Rhythm-Alloy-Media-Helper-5.36-source.zip), and compare the file with the [SHA-256 checksum](downloads/Rhythm-Alloy-Media-Helper-5.36.exe.sha256). The executable is unsigned and has no published scan report yet; do not bypass antivirus warnings.

Open the helper when you want to use it. It installs checksum-verified copies of yt-dlp and Deno in your Windows user folder and may ask you to allow communication from the browser. No administrator access or automatic startup. Use **Stop helper** or right-click its icon near the Windows clock when done. Previously installed dependencies are reused.

The audio, artwork and generated charts stay in your local browser's Free Play library. If the browser cannot save the import, it is marked **Session only** and you can retry saving or download the audio. The helper is not needed to play saved tracks.
