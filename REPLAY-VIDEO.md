# Replay video export

Use **Export video** in the results of a completed run or beside a replay in **History**. Select a format and keep the tab visible while the game records the replay. This takes about as long as the track, plus the intro.

At the end, **History → Latest video → Download video** retrieves the file. This card shows the latest successful recording, whether recorded automatically during play or exported from a replay. The most recent manual export is kept in this browser profile when storage allows it, so reopening the page does not hide the download. If browser storage is full, download from the current page before closing it. The next successful manual export replaces that manual copy; any file you already downloaded is unaffected.

If encoding fails, History shows the error and a retry. MP4 is preferred where the browser supports it, with an explicit WebM fallback. Recording or retrying never changes the run, scores, or campaign progress.

Video is 1280 × 720 and includes the playfield, recorded lane inputs, score, accuracy and the song. It is generated locally and not sent to YouTube. Share only recordings for which you have permission to publish the sound and art.

## Multiplayer duels

After a completed 1v1, wait for the results to say that the two-player replay is saved. Select **Watch replay** or **Export video** there or in **History**. Your highway stays in the lead and the opponent’s drops, lane inputs, score and combo run alongside it on the same song clock. Campaign skins are shown when equipped; custom opponent skins fall back to Arrow Neon.

Both players need a version that records duel replays. Earlier matches and incomplete opponent recordings cannot be reconstructed. Duel replays and their audio are kept locally, with storage bounded to up to 32 duels and 256 MiB.

## Automatic capture while playing

Turn on **Settings → General → Auto-record runs** to capture your next Free Play, Campaign, 1v1 or Campaign Co-op runs as you play. It is off by default. In multiplayer, it applies only to the player who enabled it and keeps both highways in that player’s video. The video is never sent to the other player. It records game graphics, keys and song audio, not your screen, microphone or webcam. The download is available from the results screen and from that run in History; no need to replay the song to make the file. The game prefers MP4 and uses WebM when MP4 isn’t supported by the browser.

Keep the game tab visible and focused. Switching away stops recording, but your run and its replay are not deleted. You can manually export the replay in History if you still want a video. A normal solo in-game pause does not cancel recording; the paused interval is not captured. The warning, status and controls are page UI and are not included in the exported video.

The browser keeps up to five auto-recordings, within a 512 MiB cache, separate from the latest manual export. Download files you want to keep. Clearing site data removes the cached copies.

## Playing or downloading a video

In **History → Edit replay look**, choose the panel style, show or hide Performance, and preview the result on your last replay. The same saved look applies to manual exports and automatic recordings. In the same menu, optional **Note hit sounds** can be enabled for the shared replay/video mix, using Original, Soft or Arcade. Live gameplay sound settings are independent. The game, song, difficulty, and player names stay visible. Already exported videos do not change.

Watch Replay and new recordings use the same WuffBeat presentation, including the on-stage countdown. The saved hallway, note skin, combo and judgment positions are respected; the surrounding replay panels keep a consistent layout. The recorder starts before the countdown begins, so the first note and song audio come after the intro. PulseFour writes an index before saving the file so video players can jump to a different position. This runs on the device and does not re-encode the audio or video. MP4 with H.264 and AAC is preferred when the browser supports capturing those codecs.

Download an older video again from History to try indexing the existing recording without replaying it. Indexing preserves the recorded content, so an opening pause already present in an old recording is not cut from that file. Export its replay again to get the new intro; redownloading the cached video does not add one.

The video indexing worker uses [Mediabunny 1.66.5](https://github.com/Vanilagy/mediabunny) (MPL-2.0). Its unmodified licensed source is available in the [Mediabunny 1.66.5 source package](https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.5.tgz); see `licenses/Mediabunny-MPL-2.0.txt`.

Set a nickname under **Settings → General**. Videos show the song title, difficulty and the name saved with the run. Changing your nickname does not rename older runs; unnamed runs show **Player**. The header keeps WuffBeat PulseFour, the song, difficulty, and player name visible. Solo auto-recording uses at least a three-second lead-in even if the player selected a shorter gameplay countdown. Multiplayer auto-recording uses the match’s shared countdown and never delays the start.

New runs remember the equipped note and HUD skins along with scroll direction, playfield position, hallway and HUD settings. Watching a replay restores that look. The video compositor uses the run's actual score, combo and judgment sprites, respecting hidden feedback while retaining the recorded key overlay. Older runs without a saved appearance use the current skin; removed local skin packs fall back to Arrow Neon. A video that was already downloaded must be exported again.

The replay performance panel separates current combo from maximum combo. Exported videos show running totals for Marvelous, Perfect, Great, Good, Bad and Miss; they are based on the actual replayed hits and misses.

New exports remove measured recorder startup delay before the countdown when detected, keeping the opening keyframe, the full countdown and audio timing. Previously downloaded files are unchanged; re-export the replay for the updated capture. Keep the recording tab visible and focused.

Note hits are on by default for watched replays and newly recorded or exported videos. Change the sound or disable it in **History → Edit Replay Look**. Existing videos are not rewritten; export their saved replay to make a new video.

Turn on **Options → General → Auto-record runs** to reveal quick controls for note hit sounds and the recorded skin. The default preset changes only the automatic video, not the live or saved replay skin.

Replays and newly rendered recordings use the existing **Gameplay sounds** volume in **Options → Audio**. Their **Play note hit sounds** checkbox decides whether taps are included; UI effects and music levels are separate. Changing the setting does not rewrite an existing video.
