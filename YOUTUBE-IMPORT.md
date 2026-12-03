# YouTube import on Windows

Open **Import your own song → Use a YouTube link**. PulseFour checks whether the Windows helper is already running. If it is stopped, reopen the same helper and select **Check connection**. It reuses the setup files already on your PC.

On first use, expand **First-time setup (Windows 64-bit)** and open the downloaded helper. Setup uses roughly 67 MB in your Windows user directory and does not require administrator access. The browser may ask for permission to contact the helper on this PC. This build is unsigned; Windows may display an unrecognized-app warning. Only run software you trust.

Once it starts, look for the PulseFour icon near the Windows clock, including under the hidden-icons arrow. Right-click it to open the game or stop the helper. You can also stop it from the YouTube dialog. It only starts when you open it, not automatically at Windows sign-in. If upgrading, stop the old helper and open the new one; existing dependencies are reused.

When the status says **Ready on this PC**, paste a single video link, confirm you may download it, and select **Import link**. There is no YouTube sign-in or cookie access, and no song is uploaded to a PulseFour server. YouTube changes can still cause particular links to fail.

Review the [helper source code](downloads/PulseFour-YouTube-Setup-Covers-source.zip) and [SHA-256 checksum](downloads/PulseFour-YouTube-Setup-Covers.exe.sha256) for the [Windows download](downloads/PulseFour-YouTube-Setup-Covers.exe). The [VirusTotal report](https://www.virustotal.com/gui/file/aedcf12c67a9d02cbaecf7bb9ed7035c9b7fad821c905e7939ce8232a5815217?nocache=1) is for that exact executable. The initial scan flagged it in 4 of 67 engines. Rebuilding from the published source ZIP reproduced the downloadable EXE byte for byte. The report covers the launcher, not the yt-dlp and Deno dependencies it downloads and verifies on setup. The detections have not been independently cleared; don’t bypass antivirus warnings. File import does not require this executable.

**Without installing anything:** download one of your own videos as MP4 from [YouTube Studio](https://support.google.com/youtube/answer/56100), then select **Import a file**. An authorized audio or MP4 file from another source also works. The [official YouTube APIs](https://developers.google.com/youtube/terms/developer-policies-guide) do not provide a public audio-extraction route, and GitHub Pages cannot run a server-side extractor.

Completed YouTube imports are saved in **Free Play** in the same browser profile and site address. A stopped helper is not needed to replay them. If browser storage rejects the save, PulseFour marks the import **Session only** and lets you retry saving or download the audio. Browser site-data deletion and private-mode storage limits still apply.

The current Windows helper also fetches the public thumbnail for a video you import. PulseFour keeps the thumbnail in your local library; it isn't loaded from YouTube each time you browse songs. If the image is unavailable, the audio import still works.
