# WuffBeat · Isolated four-player test

This branch is not deployed to wuffbeat.org. It keeps the existing v1 duel and Campaign Co-op protocols separate from a new free-for-all test for two to four players.

## Run on your PC

1. Switch your clone to the `beta/four-player` branch.
2. Run `beta/group/Start-Group-Test.cmd`, or run `node beta/group/run-local.mjs` from the repository root with Node.js 22 or later.
3. Open [the local test build](http://127.0.0.1:8789/?preview=multiplayer&group-beta=1) in separate tabs/windows and choose **Multiplayer → Group rooms · test build**. Create one room, then join with its eight-character code. Choose a built-in song, set each difficulty, and ready up.

The local process is loopback-only and holds room state in memory. It is not a public test server. Real cross-network tests need a separate hosted HTTPS signaling endpoint using the Worker under `beta/group/server` and an isolated site origin allowed by that Worker. The beta accepts that endpoint through the `group-room-server` query parameter; it does not point at or modify WuffBeat's public Worker. The Worker relays offers and answers only; native gameplay uses WebRTC without a fallback traffic relay. A restrictive network may need a beta TURN service before remote testing can work reliably.

Read [Group Test 1 patch notes](PATCH-NOTES.md) for what works and what still needs real-device validation.
