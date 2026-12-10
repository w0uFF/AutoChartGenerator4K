# Personalize Wuffmania4K

- **Settings → Controls:** assign one primary key and optionally a second key per lane. Both keys act on the same lane. Releasing one while the other is held does not end a long note. A physical key can be assigned only once. To clear a second key, select its slot and press Delete.
- **Settings → Timing:** start calibration and tap along with the click. The first clicks are warm-up; steady taps produce a timing-offset suggestion. Use the suggested offset and save. This estimates audio-to-input timing, not display latency in isolation.
- **Settings → Display:** choose the direction notes travel. Top to bottom is the default; Bottom to top, both side scrolls, and Perspective highway use the same chart and hit times. Side scrolls rotate the hallway art and use a landscape field. Perspective uses raised note tiles, hold trails and rails on a frameless field. Move the HUD or playfield using the in-game editor. The layout is stored in this browser profile and applies during gameplay and on-screen replays. Video exports use a fixed 720p composition so titles and playback read clearly; they still show the recorded input keys.

The app never sends calibration responses, key presses or personalized positions to a server.


Open **Settings** from the pause menu whenever you need to adjust your setup. HUD placement, visibility, scroll direction, hallway and volume changes apply to the paused song. Timing, bindings, renderer and other settings take effect on the next run. Closing Settings returns to the pause menu; **Resume** uses the usual countdown.
**Settings → Display → Edit HUD in game** opens the actual playfield with the selected song and current skin. Use Play to preview the real chart without saving a score. Pick **All HUD** to move the visible widgets together, **Playfield** to shift the lanes and hallway, or open **Individual HUD elements** for precise placement and visibility. Drag, nudge with the arrow keys, or enter positions directly. Save applies the layout; Cancel restores it. From a paused run, the editor uses the frozen playfield and returns you to the pause menu without advancing the song.

## Menu theme and sound effects

- **Display → Menu theme** defaults to **Calm**. The menu art and chrome use a quieter charcoal, cream and copper palette. **Vivid Arcade** restores the saturated illustration treatment. Note skins and judgment colors are independent.
- **Audio → Interface sounds** controls the hover cue and generation-complete chime independently of music. Generation plays once per successful audio batch, and does not play for existing map imports.
- **Audio → Gameplay sounds** has a separate mix. Toggle hit and miss cues, choose Original, Soft or Arcade for each, and audition the current choice before saving. Note cues are mixed quietly by design, especially the miss cue. Sound effects do not change chart timing or scoring.
