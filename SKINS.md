# 4K skins in Wuffmania4K

Open **Settings → Skins**. Ethereal Prism is the default for new profiles. Existing selections and Arrow Neon remain available. Choose the **Notes & receptors** and **HUD & judgments** independently. Hallway brightness stays in **Display**. Click **Save settings** to equip the choices.

## Appearance presets

Choose a complete starter set in **Options → Customization → Skins → Appearance preset**. It sets notes and receptors, HUD and judgments, the matching highway and the gameplay background. The separate selectors remain available; when you mix components, the preset shows **Custom mix**. Campaign rewards and local imports are still separate.

## Highway skin

In **Options → Customization → Skins → Highway skin**, change the lane surface, rails and hit line independently of notes, judgments and background art. **Ethereal Prism · Foundry** is the default for new profiles. Other highways show their matching preset family first, and the original **Classic Copper** stays available. The preview uses the notes and receptors you currently have selected. Replays remember the selected style; older recordings keep Classic Copper.

## Manage custom skins

In **Options → Customization → Skins → Manage custom skins**, select one or more skins added to this browser and confirm removal. Built-in skins and Campaign rewards are not listed. If an active skin is removed, Arrow Neon is used in its place. Runs and scores are not deleted.

## Gameplay background

In **Options → Customization → Skins → Gameplay background**, choose the art separately from your notes and judgments. Pick a skin or **Default playfield**, choose a PNG, JPEG or WebP under 8 MiB, then select **Save settings**. The next run uses your image. **Restore original art** removes the override for that skin; it does not change note or judgment art. Menu backgrounds do not change. Hallway visibility remains in **Display**.

Native **.wbskin** exports can include the image assigned to the exported skin. Older native skin packs still import. osu!mania **.osk** exports do not include the WuffBeat gameplay background.

## Import, create and export

- **Import:** select an osu!mania 4K `.osk`, `.zip`, or an extracted skin folder. Wuffmania4K reads the 4-key Mania section of `skin.ini`, common lane sprite names, static PNGs and @2x variants. Notes, hold parts, receptors and supported judgment sprites are mapped where available; missing parts get readable fallbacks. The exact osu! HUD layout and animated assets do not transfer. Skins and edits are saved in the current browser profile and never uploaded.
- **Create:** choose a sprite-based skin, set lane colors or replace selected tap, hold or receptor sprites with PNGs. Preview your changes, then save as a local skin. Saving a remix or exporting a skin does not give you rights to redistribute someone else's art.
- **Export:** click **Download .osk** and open the file with osu!. The package has a 4-key Mania section, PNG sprites and selected judgment images when available. It does not export the Wuffmania4K hallway or UI layout. The package was structurally validated and re-imported in Wuffmania4K; native osu! import was not part of this verification.

Choose **osu!stable** or **osu!lazer** before exporting an .osk. Notes and hold art are the same in both variants; receptor and judgment dimensions are adjusted for the selected client. In osu!, select the newly exported copy.

For authors: use a `[Mania]` block with `Keys: 4`, `NoteImage0`–`NoteImage3` for taps, the `H`, `L` and `T` suffixes for hold heads, bodies and tails, and `KeyImage0`–`KeyImage3` with `D` entries for pressed receptors. See the [official osu! skin.ini reference](https://osu.ppy.sh/wiki/en/Skinning/skin.ini).

On wide screens, **Import a skin** and **Custom skins** sit under the note and HUD previews. On narrow screens, they follow the gameplay background settings. **Share a skin** stays full width below.

Open **Options → Customization → Skins** for the controls on this page. The neighboring **Sounds** tab contains custom hit and miss clips, sound choices, and previews. Music and effects volume controls remain in **Options → Audio**.
