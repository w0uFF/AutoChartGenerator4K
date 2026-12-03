# Publish the PulseFour demo on GitHub Pages

1. Use a new public repository such as PulseFour if publishing on GitHub Free. Commit the **contents** of this folder to the default branch, so `index.html` and `.nojekyll` are at the root. Keep the included Three.js module and license; they are the only vendored dependency files.
2. In **Settings → Pages**, choose **Deploy from a branch**, select the default branch and **/(root)**, then save.
3. When Pages reports a successful deployment, open the displayed URL and verify preview playback, a demo run and a local import after refresh. A deployment has not been made by packaging this archive.

The package is static and contains only the playable demo, two original synthesized demo tracks, a hold practice fixture and runtime assets. Keep the Windows ZIP, desktop song catalog, user uploads and test artifacts out of the public repository. Imported audio and scores stay in the current browser profile, not in GitHub or a shared leaderboard.

[GitHub Pages publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
