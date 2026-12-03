# Replay video export

Use **Export video** in the results of a completed run or beside a replay in **History**. Select a format and keep the tab visible while the game records the replay. This takes approximately as long as the track.

At the end, **History → Latest video → Download video** retrieves the file. This card shows the latest successful recording, whether recorded automatically during play or exported from a replay. The most recent manual export is kept in this browser profile when storage allows it, so reopening the page does not hide the download. If browser storage is full, download from the current page before closing it. The next successful manual export replaces that manual copy; any file you already downloaded is unaffected.

If encoding fails, History shows the error and a retry. MP4 is preferred where the browser supports it, with an explicit WebM fallback. Recording or retrying never changes the run, scores, or campaign progress.

Video is 1280 × 720 and includes the playfield, recorded lane inputs, score, accuracy and the song. It is generated locally and not sent to YouTube. Share only recordings for which you have permission to publish the sound and art.

## Automatic capture while playing

Turn on **Settings → Video → Automatically record runs** to capture your next Free Play or Campaign runs as you play. It is off by default. It records game graphics, keys and song audio, not your screen, microphone or webcam. The download is available from the results screen and from that run in History; no need to replay the song to make the file. The game prefers MP4 and uses WebM when MP4 isn’t supported by the browser.

Keep the game tab visible and focused. Switching away stops recording, but your run and its replay are not deleted. You can manually export the replay in History if you still want a video. A normal in-game pause does not cancel recording; the paused interval is not captured. The warning, status and controls are page UI and are not included in the exported video.

The browser keeps up to five auto-recordings, within a 512 MiB cache, separate from the latest manual export. Download files you want to keep. Clearing site data removes the cached copies.

## Playing or downloading a video

New exports start at the music instead of recording the countdown or an artificial warm-up. PulseFour writes an index before saving the file so video players can jump to a different position. This runs on the device and does not re-encode the audio or video. MP4 with H.264 and AAC is preferred when the browser supports capturing those codecs.

Download an older video again from History to try indexing the existing recording without replaying it. Indexing preserves the recorded content, so an opening pause already present in an old recording is not cut from that file. Export its replay again if you want the new start timing.

The video indexing worker uses [Mediabunny 1.66.5](https://github.com/Vanilagy/mediabunny) (MPL-2.0). Its unmodified licensed source is available in the [Mediabunny 1.66.5 source package](https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.5.tgz); see `licenses/Mediabunny-MPL-2.0.txt`.

Set a nickname under **Settings → Profile**. Videos show the song title, difficulty and the name saved with the run. Changing your nickname does not rename older runs; unnamed runs show **Player**. Watch Replay and replay exports begin with a three-second countdown before the first note and song audio. Live auto-recordings still start with the music and include the same song, difficulty and player name.
