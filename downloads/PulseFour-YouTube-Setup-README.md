# PulseFour YouTube companion for Windows

1. Download and open `PulseFour-YouTube-Setup.exe` on Windows 10 or 11 (x64). This standalone program is unsigned; Windows may show its normal publisher warning. Only open a copy obtained from the PulseFour release you trust. No administrator access, PATH change, browser extension, startup entry, Python, or FFmpeg is needed.
2. The helper stays in the background without opening a console. The first run downloads roughly 67 MB of pinned official dependencies from GitHub and verifies their SHA-256. Verified copies are reused from `%LOCALAPPDATA%\PulseFour\YouTubeImport`. PulseFour shows the setup progress and any download failure.
3. Return to PulseFour, open the YouTube import, and allow local network access in the browser if asked. There is no pairing code to copy. Paste one public watch, Shorts or youtu.be link and confirm that you have permission to download it. Queueing or importing private, unlisted, age-restricted and live videos is not supported. An import can contain 2 seconds to 30 minutes of compatible audio, up to 64 MiB.
4. Choose **Stop helper** in the PulseFour import screen when no import is running. It also stops after 15 minutes without local requests. To remove its files, stop it, delete the downloaded EXE, and remove `%LOCALAPPDATA%\PulseFour\YouTubeImport` in Explorer.

The helper contacts GitHub for dependencies and YouTube for the chosen download. It does not read user cookies, reuse browser sign-ins, or send downloaded audio to a PulseFour server. Audio comes directly back to the originating browser and temporary helper files are removed after the request. The browser’s own PulseFour library may retain the imported song locally. For your own videos, [YouTube Studio’s official download flow](https://support.google.com/youtube/answer/56100) remains an alternative.

## Reproducible build

Use Go 1.26.11. From this directory:

```bash
go test -buildvcs=false ./...
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -buildvcs=false -trimpath -ldflags="-s -w -buildid= -H=windowsgui" -o PulseFour-YouTube-Setup.exe .
sha256sum PulseFour-YouTube-Setup.exe
```

With the above toolchain, the executable built here has SHA-256 `d28d6c8a732558fb41af39829dd24e7610c2509da5f81c4bb5e75d5af49d5cbf`. Cross-build checks confirmed an AMD64 PE Windows GUI-subsystem executable and the Go tests exercised validation and a mock audio transfer. Real Windows execution and a real YouTube import require an authorized Windows test and were not performed here.

## Pinned upstream inputs

| File | Version | SHA-256 | Provenance |
|---|---|---|---|
| `yt-dlp.exe` | 2026.11.23 | `622ed48023cac1daa52a3bf3a6ac38f03514de214b5f0fa069389fd0f6d17e5c` | [Release](https://github.com/yt-dlp/yt-dlp/releases/tag/2026.11.23), [published checksums](https://github.com/yt-dlp/yt-dlp/releases/download/2026.11.23/SHA2-256SUMS) |
| `deno-x86_64-pc-windows-msvc.zip` | v2.9.8 | `cba84b26e0df5ae7f74fc66b86a95b866872a86292ebd84fa1e959927edd93bf` | [Release](https://github.com/denoland/deno/releases/tag/v2.9.8), [published checksum](https://github.com/denoland/deno/releases/download/v2.9.8/deno-x86_64-pc-windows-msvc.zip.sha256sum) |
| `deno.exe` | v2.9.8 | `924397800533d3eb0ed0c889b20ad70e18b970d93acd8135bc043f425e528266` | Computed from the sole `deno.exe` extracted from the verified published ZIP. |

The helper verifies the official artifacts before using them and rechecks the executable hashes before each import. Versions are intentionally pinned; it does not self-update or enable remote yt-dlp scripts. If upstream changes require an update, ship a new helper with audited pinned versions rather than disabling checks.

## Local HTTP contract

The helper listens on IPv4 loopback `127.0.0.1:8937` with that exact Host. It accepts only the PulseFour GitHub Pages origin and `http://localhost:8080` or `http://127.0.0.1:8080` for local work. `GET /v2/setup` returns the setup progress and an ephemeral in-memory code only when ready; `POST /v1/import` requires the code as `X-PulseFour-Code` and explicit consent. `POST /v2/stop` takes no body and uses the same process-session code to stop this helper, not the browser; it refuses while an import is active. The code is discarded on exit. Normal temporary cleanup runs after each import; after an unexpected force-close, the helper clears only its own abandoned jobs in its app Temp folder on next open. An unrelated local native process is outside the web-origin protection model.
