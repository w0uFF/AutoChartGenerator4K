# Replay video export

Use **Export video** in the results of a completed run or beside a replay in **History**. Select a format and keep the tab visible while the game records the replay. This takes approximately as long as the track.

At the end, **History → Latest video export → Download video** retrieves the file. The latest successful export is kept in this browser profile when storage allows it, so reopening the page does not hide the download. If browser storage is full, download from the current page before closing it. The next successful export replaces the cached copy; any file you already downloaded is unaffected.

If encoding fails, History shows the error and a retry. MP4 is preferred where the browser supports it, with an explicit WebM fallback. Recording or retrying never changes the run, scores, or campaign progress.

Video is 1280 × 720 and includes the playfield, recorded lane inputs, score, accuracy and the song. It is generated locally and not sent to YouTube. Share only recordings for which you have permission to publish the sound and art.

## Automatic capture while playing

Turn on **Settings → Video → Automatically record runs** to capture your next Free Play or Campaign runs as you play. It is off by default. It records game graphics, keys and song audio, not your screen, microphone or webcam. The download is available from the results screen and from that run in History; no need to replay the song to make the file. The game prefers MP4 and uses WebM when MP4 isn’t supported by the browser.

Keep the game tab visible and focused. Switching away stops recording, but your run and its replay are not deleted. You can manually export the replay in History if you still want a video. A normal in-game pause does not cancel recording; the paused interval is not captured. The warning, status and controls are page UI and are not included in the exported video.

The browser keeps up to five auto-recordings, within a 512 MiB cache, separate from the latest manual export. Download files you want to keep. Clearing site data removes the cached copies.
