# WuffBeat · Rhythm Lab

[**Play WuffBeat for free**](https://w0uff.github.io/AutoChartGenerator4K/)

WuffBeat is a browser rhythm game that turns your music into playable beatmaps. **PulseFour** is its four-key rhythm mode, with taps and long notes. No installation is required to play or to import local files.

## Play

- **Free Play:** Preview songs and search by title or artist. Filter by source and difficulty, from Easy to Insane. Each chart shows an estimated osu!mania-style star rating calculated locally, not an official osu! rating.
- **Campaign:** Create or load a profile and play the four tracks in **Starter Playlist** in order. Clearing all four unlocks **L’Empire du Gaming**, a 14-track chapter with four chart difficulties per song. Campaign saves and scores are kept separate from Free Play. Distinct optional quest medals unlock Copper Signal notes (4 in Starter Playlist) and the Vinyl Gold HUD (10 across Campaign). Earned skins stay available on this browser and never equip automatically. In the profile list, use **Export backup** or **Import backup** to move campaign progress and rewards to another browser. Imports never overwrite existing profiles. Music, videos and replays are not part of this backup.
- **History:** Review past runs and watch replays with the input overlay. Export new replay videos on browsers that support recording; MP4 availability depends on the browser and its codecs.

## Use your own music or maps

In Free Play, choose **All songs**, **Official Songs**, **My songs**, or an official chapter to filter the song library. In Campaign, clear all four tracks in **Starter Playlist** to unlock **L’EMPIRE DU GAMING**. Campaign locks never limit Free Play. The shared banner player keeps the preview going between pages. Use its previous, play/pause and next controls. The volume button mutes only the menu preview; hover or focus it to set the level. In **Options → Skins**, choose an existing shareable skin and export it as a WuffBeat package or an osu!mania .osk. You can import either format. Campaign rewards stay exclusive to Campaign. Launching gameplay stops preview audio. Use **Playlists → Manage** to make a local playlist that mixes official and imported songs. Deleting a playlist never deletes songs or scores.

Open **Import or generate** in Free Play. **Generate from audio** is selected by default on the left; **Import a map** is on the right.

- **Generate from audio:** Choose a local audio file. **Auto** generates playable charts; choose full charts with holds or tap-only charts. **Manual** starts a blank chart in **Chart Studio**, where you can also edit generated charts, playtest, save a separate copy, and recover local drafts.
- **Import a map:** Open PulseFour `.pfmap` packs or osu!mania 4K `.osz` packs. You can also import one `.osu` with its original audio, or choose an osu! Songs folder to find 4K maps. Importing an existing map preserves its notes. Share maps as `.pfmap` or export to osu!mania as `.osz`.
- **Import from YouTube or SoundCloud:** Use the optional **Local Bridge** for Windows, Linux x86-64/ARM64, or macOS to import a public track or video you have permission to download. Some links may not work. For Bandcamp purchases or free releases, download the audio from Bandcamp and choose the local file. Local files, gameplay, and saved tracks do not require the Bridge. See the [link import guide](YOUTUBE-IMPORT.md) for setup and limitations.

To skip an introduction or outro, enable **Trim intro or outro** before picking a single local song or importing a link. Preview the audio and choose the range to keep. WuffBeat generates or opens a new trimmed copy; your original file stays unchanged.

Auto-generated charts are a starting point. Use Chart Studio when you want to refine the timing or place notes by hand.

## Make it yours

Calibrate timing, adjust scroll speed and direction, bind two keys per lane, and reposition or hide HUD elements in the live editor. Mix note and HUD styles, or import an osu!mania 4K skin. Set interface volume and gameplay effects separately. **Note Hit** plays at the start and successful end of a hold; there is no looping hold sound, and misses are currently silent.

Imported songs, campaign progress, drafts, and runs stay in the current browser profile. Clearing site data removes those local saves.

[Controls](CONTROLS.md) · [Library and map sharing](PLAYER-LIBRARY.md) · [Skins](SKINS.md) · [Replay video](REPLAY-VIDEO.md)

WuffBeat is in active development. Feedback and bug reports are welcome.

## Roadmap

**PulseFour is the current focus.** It is WuffBeat's four-key rhythm mode. The priority is to build a solid foundation for play, chart editing, and automatic chart generation before expanding the game.

Longer term, WuffBeat is planned to support other rhythm-game modes beyond osu!mania-style four-key play. Each mode will get an automatic chart generator adapted to its own controls and chart patterns. Ideas for future exploration include:

- **Strum mode, inspired by Guitar Hero:** hold the right fret inputs and strum in time, rather than tapping each note.
- **An Audiosurf-inspired ride:** move through a course generated from the music and react to its rhythmic patterns.

These are concepts, not announced modes or release dates.

## License and reuse

WuffBeat is free to play and its source is publicly available. The [WuffBeat Free Reuse License](LICENSE) permits free reuse and modification of covered code. It prohibits resale, paid access, and bundling the covered code into paid products. Redistributed versions must carry the [attribution notice](NOTICE), credit w0uFF with a link to [WuffBeat](https://wuffbeat.org/) or this repository, and make the corresponding WuffBeat source and modifications available free of charge.

This is a **source-available** license, not an open-source license as defined by the Open Source Initiative. Music, visual assets, branding, and third-party components are not relicensed by it.

## Credits

Created by **w0uFF**.

AI-assisted coding: GPT (OpenAI).

For Android and iPadOS, see the [mobile app and crossplay plan](MOBILE-CROSSPLAY.md). The browser game remains available without an app.
