# Group Test 1 · Private free-for-all

This is a separate test branch based on WuffBeat 7.61 Beta. Nothing from this group test is enabled in the public build.

## At a glance

- Experimental invite-code rooms for **2 to 4 players**. Play the same built-in song, choose difficulty individually, and compare scores after a synchronized start.
- Keep the local view orientation on every playfield. Phones can show four equal playfields in a 2×2 layout.
- Dogs use **80%** of their normal size with three players and **65%** with four, subject to available space. The regular solo and 1v1 sizes are unchanged.

## Details

Use Multiplayer → **Group rooms · test build**. The host chooses a song; players ready up after the chart loads. The test lobby is separate from the current public 1v1 and Campaign Co-op. Groups do not affect Campaign progress, leaderboards or existing saves. Custom song transfers and group replay/video are not in this test.

## Remote test launcher

The optional Windows launcher creates a temporary HTTPS invite for the group test. It shares only the test build and room signaling; gameplay still connects directly between players. No change to the public site.

## Verification and limits

The Worker admission/seat tests, group countdown and result tests, and a four-browser gameplay run with simulated data channels passed. That run exercises the actual WuffBeat playfields and scoring, not only a lobby mockup. Native WebRTC signaling was exchanged, but the cloud browser provided no usable ICE candidates, so real-device connections still need testing. Group transport does not yet have a gameplay traffic relay if peer-to-peer fails.
