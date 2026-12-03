# PulseFour YouTube helper

A local optional companion. It is not a public downloader, and no YouTube credentials are used. Only download audio when allowed by YouTube's terms or applicable permission. For videos you uploaded, YouTube Studio's official Download option also works with PulseFour's regular file import.

1. Install Python 3. Either put the official [yt-dlp Windows executable](https://github.com/yt-dlp/yt-dlp/releases) in this folder or install the CLI with `py -3 -m pip install -U "yt-dlp[default]"`. Some current YouTube downloads also require a JS runtime, as documented by [yt-dlp](https://github.com/yt-dlp/yt-dlp#dependencies).
2. Run `START-YOUTUBE-HELPER.bat`. On other platforms use `python3 youtube_helper.py`.
3. In PulseFour select **Free Play → Import from YouTube**. Paste a single authorized video URL and the pairing code from the helper window. If the browser asks for local network access, allow it for PulseFour. This gives it access to the helper bound to your loopback interface.
4. The audio goes into the existing local chart import. Leave the helper window open until the transfer is finished. Closing it disables link import. Nothing is submitted to a PulseFour server.

The helper downloads only one public clip at a time, skips playlists and live video, never loads browser cookies, and rejects clips above 30 minutes or downloads above 64 MiB. An expired or unavailable extractor, a protected source, or a browser blocking localhost access can prevent link import. In that case you can still import a file that you downloaded through an authorized route.
