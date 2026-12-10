# Replay video export

Use **Export video** beside a replay in **History** or after a completed solo run. Choose MP4 or WebM from the format picker, depending on browser support. Selecting a format starts or queues the export immediately. Follow progress or cancel from the bottom-right corner of WuffBeat. Keep the game tab open; it does not need to stay active. You can browse WuffBeat or start another run, although rendering may slow down while you play. Background export supports songs up to ten minutes. Real-time capture is only used for live Auto-record.

Add up to 20 more videos from History while a video is rendering. The WuffBeat tab shows progress and the number waiting. Exports render in order, one at a time. Open the queue to remove a waiting video without stopping the current one. Automatic downloads start once the render batch finishes and no run is active, so a browser save prompt cannot interrupt a run or hold up the next render. You can still download completed videos individually from the export card. If your browser blocks downloads, use the links in the export card or **History → Latest video → Download video**. This card shows the latest successful recording, whether recorded automatically during play or exported from a replay. New replay exports also show **Download video** next to their run in History. When storage allows it, this stays available after reopening the page. A new export for the same run replaces its cached copy, not files that you already downloaded. If browser storage is full, download from the current page before closing it.

If encoding fails, History shows the error and a retry. MP4 is preferred where the browser supports it, with an explicit WebM fallback. Recording or retrying never changes the run, scores, or campaign progress.

Video is 1280 × 720 and includes the playfield, score, accuracy and the song. It is generated locally and not sent to YouTube. Share only recordings for which you have permission to publish the sound and art.

## Multiplayer replay export

Open **History → Export video** beside a saved Free-for-All or Campaign Co-op replay. The export uses that replay’s layout, with every player’s playfield, stats, judgments, and visible Stage Dogs. A complete saved replay is required, including its original audio, charts, and opponent snapshots. Older 1v1 replays remain available if their recordings are intact.

## Automatic capture while playing

Turn on **Settings → General → Auto-record runs** to capture your next solo Free Play or Campaign runs as you play. It is off by default. For Free-for-All and Campaign Co-op, export the saved replay from History instead. It records game graphics and song audio, not your screen, microphone or webcam. The download is available from the results screen and from that run in History; no need to replay the song to make the file. The game prefers MP4 and uses WebM when MP4 isn’t supported by the browser. In solo Campaign with Stage Dogs, each finished stage is a separate video; cinematic and between-stage menus are not included.

During live auto-recording, switching away stops the recording, but your run and its replay are not deleted. You can manually export the replay in History if you still want a video. A normal solo in-game pause does not cancel recording; the paused interval is not captured. The warning, status and controls are page UI and are not included in the exported video.

The browser keeps up to five videos linked to runs, within a 512 MiB cache shared by live recordings and new replay exports. Download files you want to keep. Clearing site data removes the cached copies.

## Playing or downloading a video

In **History → Edit replay look**, choose the panel style, show or hide Performance, and preview the result on your last replay. These presentation choices apply to older replay layouts and group replays. Solo replays with a saved appearance and new live recordings follow the gameplay layout instead. In the same menu, optional **Note hit sounds** can be enabled for the shared replay/video mix, using Original, Soft or Arcade. Live gameplay sound settings are independent. The game, song, difficulty, and player names stay visible. Already exported videos do not change.

Watch Replay and new recordings use the same WuffBeat presentation, including the on-stage countdown. The saved hallway, note skin, combo and judgment positions are respected; solo replays with a saved appearance also keep the gameplay layout and highway framing. The recorder starts before the countdown begins, so the first note and song audio come after the intro. Wuffmania4K writes an index before saving the file so video players can jump to a different position. This runs on the device and does not re-encode the audio or video. MP4 with H.264 and AAC is preferred when the browser supports capturing those codecs.

Download an older video again from History to try indexing the existing recording without replaying it. Indexing preserves the recorded content, so an opening pause already present in an old recording is not cut from that file. Export its replay again to get the new intro; redownloading the cached video does not add one.

The background encoder and video indexing worker use [Mediabunny 1.66.5](https://github.com/Vanilagy/mediabunny) (MPL-2.0). Its unmodified licensed source is available in the [Mediabunny 1.66.5 source package](https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.5.tgz); see `licenses/Mediabunny-MPL-2.0.txt`.

Set a nickname under **Settings → General**. Videos show the song title, difficulty and the name saved with the run. Changing your nickname does not rename older runs; unnamed runs show **Player**. New video filenames use the saved mode instead of Wuffmania4K (for example, WuffBeat - Free-for-All (3 Players) - Song - Hard.mp4). The song dock keeps the track title and difficulty visible in the video. Solo auto-recording uses at least a three-second lead-in even if the player selected a shorter gameplay countdown.

New runs remember the equipped note and HUD skins along with scroll direction, playfield position, hallway and HUD settings. Watching a replay restores that look. The video compositor uses the run's actual score, combo and judgment sprites, respecting hidden feedback. Older runs without a saved appearance use the current skin; removed local skin packs fall back to Arrow Neon. A video that was already downloaded must be exported again.

The replay performance panel separates current combo from maximum combo. Exported videos show running totals for Marvelous, Perfect, Great, Good, Bad and Miss; they are based on the actual replayed hits and misses.

New exports remove measured recorder startup delay before the countdown when detected, keeping the opening keyframe, the full countdown and audio timing. Previously downloaded files are unchanged; re-export the replay for the updated capture. Only live auto-recording requires the game tab to stay in the foreground.

Note hits are on by default for watched replays and newly recorded or exported videos. Change the sound or disable it in **History → Edit Replay Look**. Existing videos are not rewritten; export their saved replay to make a new video.

Turn on **Options → General → Auto-record runs** to reveal quick controls for note hit sounds. The recording uses your gameplay skin, including a locally imported skin.

Replays and newly rendered recordings use the existing **Gameplay sounds** volume in **Options → Audio**. Their **Play note hit sounds** checkbox decides whether taps are included; UI effects and music levels are separate. Changing the setting does not rewrite an existing video.
