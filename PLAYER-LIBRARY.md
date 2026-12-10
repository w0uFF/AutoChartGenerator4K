# Player library and osu!mania export

From the WuffBeat home screen, choose **Free Play**. **Wuffmania4K** is the default four-key rhythm mode (formerly PulseFour). The **Game mode** picker also offers experimental WuffHero and KibbleRunVR. Campaign uses Wuffmania4K. In Free Play or Campaign, choose **Controls** to open the key bindings directly.

Use **Free Play** to open the Wuffmania4K library. Search by title or artist, filter by source or estimated star range, and compare the estimated stars beside each chart. Imported music, covers, scores and run history stay in the current browser profile. Removing a local import never changes the original file. History keeps prior results; watching a replay still needs the original audio and the exact chart on that device.

Use **Save name** on the main menu to keep a nickname in this browser between sessions. You can change it at any time. Existing replays keep the name recorded with the run; no account or sign-in is needed.

- **Export osu!mania (.osz):** select a local import and press the export button. The pack contains one song and a 4-key Mania map for each available difficulty. MP3 and Ogg Vorbis are carried through byte for byte; other formats already decoded by the browser are converted to Vorbis locally. Note times and hold endpoints are rounded to the closest millisecond. Open the `.osz` in osu!, rather than extracting the individual maps manually.
- **Remove imported songs:** select one or several songs in Free Play, or remove just the selected song from its details. The confirmation lists the affected imports.
- **Cover art:** embedded art appears when present and supported. Use **Change cover** to save a replacement for the local library, and **Restore cover** to use the embedded image or the default. This does not edit the MP3 or other source file.
- **History → Watch replay:** newly finished runs include recorded inputs and their original key labels. Replays always show the inputs and never change scores or campaign progress. For normal gameplay, choose the overlay setting under **Settings → Display**.

Exports are for local play and are not submitted to osu! or represented as ranked-ready. Only share a file containing audio if you have permission to share that audio. See the [official osu! file-format documentation](https://osu.ppy.sh/wiki/en/Client/File_formats).

When importing a local file, use **Optional cover for a local file** to choose artwork up front, or skip it to use artwork embedded in the audio. The current YouTube helper saves the video's public thumbnail as the default cover for its track, when available. You can replace either kind of cover with **Change cover**. **Restore cover** returns to the YouTube thumbnail, embedded artwork or fallback artwork. All cover changes stay in this browser profile and do not rewrite the audio file.

Song previews now play automatically by default when you choose a song. You can pause the preview or disable **Settings → Audio → Auto-preview songs**. Previously saved choices are not changed. The browser does not need to play audio before the first player interaction.

While a song is imported or charts are generated, the game shows the current step. The list shows completed stages, not an estimated percentage. You can hide the window while the game finishes, but keep the tab open.

**History** shows each run with its song cover, difficulty and recorded player nickname. The video and replay actions stay beside the score. **Import or generate** is above the song list in Free Play.

**Chart Studio** in Free Play opens the selected difficulty for manual editing. Start with a copy or a blank difficulty, place and adjust taps and holds on the waveform, set tempo and snapping, undo/redo and playtest without affecting any score. Saving creates a new local copy with its own scores and preserves the source. **Import or generate → Generate from audio** offers **Auto** and **Manual**. Manual opens a blank chart. After Auto completes, continue without changes or open a copy in Chart Studio. The generated originals stay in the local library.

In **Chart Studio**, press **Space** on the timeline or workspace to play or pause the audio. Space still types normally in text fields, and keyboard-focused buttons keep their standard controls.

## Import osu!mania 4K maps

In **Free Play → Import or generate → Import a map → Choose map files**, select an `.osz` pack with audio or a standalone `.osu` file and its original audio. Wuffmania4K plays the original chart, including chords, holds, and difficulty names. Compatible extra difficulties are grouped into additional library rows rather than dropped. Unsupported modes and key counts are skipped. The maps, audio, available cover, scores, and replays remain local.

## Bulk import and local sharing

**Generate from audio → Choose audio files** accepts up to 20 audio files. **Import a map → Choose map files** accepts up to 20 `.osz` or `.pfmap` packs. Files are processed one at a time, and an unreadable file does not prevent the rest from importing. A standalone `.osu` still needs its matching audio; import those individually.

Select a local, generated, or Studio map in Free Play and choose **Export shareable map (.pfmap)**. The download contains the track audio, available charts and optional cover, not your scores or replays. Another player can import that exact file without regenerating the charts. Only share content you have permission to distribute. No community upload service is connected.

## osu! Songs folders and bulk exports

Choose **Import or generate → Import a map → Choose osu! Songs folder** to scan a folder you select for osu!stable 4K charts. Select up to 20 found entries at a time. The scan reads only map data within the selected folder; it imports the referenced audio and artwork locally when you confirm. For osu!lazer, export `.osz` packs in osu! and use the pack importer.

Choose **Export maps** in Free Play, select up to 20 local tracks, and download one ZIP containing `.pfmap` or `.osz` packages. Each package includes its audio and available charts. The ZIP is limited to 128 MiB. Both actions work in the browser without the optional Windows app.

## Campaign saves

Campaign opens a local save picker. Choose **Load save** or **New game**. Each slot has a renameable nickname, separate campaign progress, completed objectives and campaign best scores. Existing progress is migrated without deleting the old data. Free Play still uses the main-menu nickname. No login is required.
