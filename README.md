<div align="center">
  <img src="assets/wuffbeat/dog-mark-664.png" width="72" height="72" alt="WuffBeat dog logo">
  <h1>WuffBeat: Rhythm Lab</h1>
  <h2>Browser Rhythm Game &amp; Beatmap Generator</h2>
  <p>Turn your music into playable beatmaps. Tap lanes, strum a guitar, catch kibble in VR, or run an obstacle course on the beat.</p>
  <p><strong><a href="https://wuffbeat.org/">Play WuffBeat</a></strong> · <strong><a href="https://wuffbeat.org/?view=patch-notes">Patch Notes</a></strong> · <a href="#player-guides">Player Guides</a></p>
  <p>Free to play · In beta · No installation required</p>
  <a href="https://wuffbeat.org/"><img src="assets/docs/wuffbeat-4k-brahtan-holds.jpg" width="760" alt="Brahtan dances beside a four-lane pattern with two pink hold notes on the Ethereal Prism highway"></a>
  <p><sub>Chart shown: <a href="https://github.com/stepmania/stepmania/tree/5_1-new/Songs/StepMania%205/Goin'%20Under">Goin’ Under (Hard)</a> · Music by NegaRen · Steps by Fraxtil, from StepMania.</sub></p>
</div>

The goal with WuffBeat is simple: pick any song and turn it into a playable map in one click, no matter what kind of rhythm game you want to play.

## Game modes

| Mode | How it plays | Where to start |
| --- | --- | --- |
| **WuffMania** | Tap and hold notes across four lanes with a keyboard or controller. | Free Play, Campaign, and private multiplayer with Free-for-All or Campaign Co-op. |
| **WuffHero** · Experimental | Hold frets and strum with a guitar controller or keyboard. Choose **Strum 4K** or **Strum 5K**. | Choose **WuffHero** in Free Play, solo Campaign, or private Free-for-All and Campaign Co-op. |
| **WuffbeatVR** · Experimental | Catch kibble on the beat with both paws and dodge obstacles in a compatible browser with immersive WebXR and two motion controllers. | Choose **WuffbeatVR** in Free Play, play solo **Collections** in Campaign, or switch a private Free-for-All lobby to **1v1 VR**. |
| **WuffRun** · Experimental | Jump, slide and paw your way through a 2D rhythm obstacle course. | **Free Play → WuffRun** (solo only). Generate courses from audio in Chart Studio. |

WuffBeat shares a music library across modes. The generator adapts the beatmaps to how each mode plays.

## What’s playable today

[![WuffBeat Game Recap: What’s playable today](assets/docs/wuffbeat-game-recap.png)](https://wuffbeat.org/?view=patch-notes#v6-71)

<details>
<summary>Read the recap as text</summary>

- **Play in your browser.** Play WuffMania 4K, WuffHero (Strum 4K or 5K), WuffbeatVR, or the WuffRun rhythm platformer. WuffHero, WuffbeatVR and WuffRun are experimental. VR needs a compatible WebXR browser and two motion controllers, for example on Steam Frame, Meta Quest, PICO 4 Ultra or VIVE Focus 3 / XR Elite.
- **Play solo or with friends.** Play Free Play or Campaign, or try solo VR Collections. WuffRun is solo Free Play only. Host a private 2–4-player Free-for-All or Campaign Co-op room in WuffMania or experimental WuffHero. Switch the same Free-for-All room to WuffbeatVR for a 1v1 match with no spectators.
- **Bring your own music.** Import local audio without installing anything, then generate a beatmap. The optional WuffBridge adds imports from supported YouTube and SoundCloud links. Chart Studio auto-generates WuffRun courses; manual editing is not available for WuffRun.
- **Make it yours.** Choose Classic 2D or Perspective 3D in WuffMania and WuffHero. Customize WuffMania with an osu!mania 4K skin or art you make yourself. [Learn to make and import skins](https://wuffbeat.org/?view=guide#guide-custom-skin). Pick a Stage Dog and earn cosmetics with Medal Points.
- **Review your runs.** Track scores, ranks and timing in local History. Watch saved replays and export videos from eligible WuffMania and WuffRun runs.
- **Learn the rules.** The [Player Guide](https://wuffbeat.org/?view=guide) covers controls, calibration, importing and more. Its Scoring &amp; timing chapter explains how each mode judges hits and counts your result.

</details>

## Get started

1. Open **[WuffBeat.org](https://wuffbeat.org/)** and choose **Free Play** to pick a game mode, or **Campaign** to start a solo run or a Collection.
2. Pick a built-in song, or import your own audio in **Free Play** or **Chart Studio**.
3. To play with a friend, open **Multiplayer**, create a private lobby, and share the invite link.

> [!NOTE]
> Imported songs, Campaign saves, drafts, and run history are stored in your browser. Export a Campaign backup before clearing site data or switching browsers. A Campaign backup does not include music, recordings, or replays.

## Player guides

| Guide | What it covers |
| --- | --- |
| [Controls](CONTROLS.md) | Input and gameplay controls |
| [Library and map sharing](PLAYER-LIBRARY.md) | Songs, playlists, and beatmap files |
| [Skins](SKINS.md) | Customization and compatible skin formats |
| [Replay video](REPLAY-VIDEO.md) | Watching and exporting runs |
| [YouTube and SoundCloud imports](YOUTUBE-IMPORT.md) | Optional WuffBridge setup and supported links |

<details>
<summary>Do I need the WuffBridge?</summary>

No. You can play, generate charts, and import local audio without it. The optional Bridge is only for importing audio from supported links that you have permission to download. See the [link import guide](YOUTUBE-IMPORT.md) for platform support and limitations.

</details>

## Development and feedback

Read the **[public patch notes](https://wuffbeat.org/?view=patch-notes)** for shipped changes. The [mobile and crossplay plan](MOBILE-CROSSPLAY.md) describes work in progress, not a release promise.

For a bug report, include the game version, browser and OS, the steps to reproduce it, and what you expected to happen. Please don’t attach private saves or recordings unless you mean to share them publicly. For code changes, use a focused pull request with a short summary and what you tested.

## License and credits

Created by **w0uFF**, with AI-assisted coding from GPT (OpenAI).

WuffBeat is **free to play** and **source-available** under the [WuffBeat Free Reuse License](LICENSE). The license permits noncommercial reuse of covered code with [attribution](NOTICE) and requires that redistributed versions make the corresponding source and modifications available free of charge. It does not permit resale, paid access, or bundling the covered code into paid products. Music, artwork, branding, and third-party components are not relicensed by it.
