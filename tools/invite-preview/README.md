# Optional personalized invite preview

GitHub Pages already serves a generic invite card at `/invite/`. The client keeps the join credentials and the local invitation label in the fragment. Nothing changes for existing links.

To show the host in the actual preview title, deploy this Worker in the site's Cloudflare account and attach routing only to `wuffbeat.org/invite/*` (see [Workers Routes](https://developers.cloudflare.com/workers/configuration/routing/routes/)). Check a response for `/invite/?host=Brahtan`: it should contain `Join Brahtan’s lobby | WuffBeat`. Leave the static Pages document in place for fallback.

After verification, add `data-invite-preview="personalized"` on the main site's `#multiplayerView`. That adds **only** the host's public lobby nickname to the query. The code remains in the URL fragment and is not sent to the Worker. The nickname in the preview is a display label, not a proof of the sender's identity. The artwork is the standard multiplayer invite artwork; personalization is in the preview title.
